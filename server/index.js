#!/usr/bin/env node
/**
 * Lotl server — v0.3 "Real Lessons" (SPEC-v0.3.md).
 *
 * Pipeline: Stop hook → POST /session-ended → worthiness + listener check →
 * transcript excerpt → Haiku lesson generation (BYOK) → SQLite → SSE push.
 *
 * Zero npm dependencies on purpose: `node server/index.js` just runs.
 * SQLite comes from node:sqlite (Node 22.5+); the API call is plain fetch.
 *
 * Failure philosophy: every failure fails SILENT toward the user — server
 * console logs only. The garage never sees an error state; worst case is
 * simply "no lesson this session."
 */

const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");

let DatabaseSync;
try {
  ({ DatabaseSync } = require("node:sqlite"));
} catch {
  console.error("[lotl] node:sqlite unavailable — Lotl v0.3 needs Node 22.5+");
  process.exit(1);
}

const PORT = 4321;
const HOST = "127.0.0.1"; // localhost ONLY — nothing on the network can reach this
const LOTL_DIR = path.join(os.homedir(), ".lotl");
const DB_PATH = path.join(LOTL_DIR, "lotl.db");
const ENV_PATH = path.join(LOTL_DIR, ".env");
const CONFIG_PATH = path.join(LOTL_DIR, "config.json");

// ANTHROPIC_BASE_URL honored like the official SDKs (useful for testing)
const API_URL =
  (process.env.ANTHROPIC_BASE_URL || "https://api.anthropic.com").replace(/\/$/, "") +
  "/v1/messages";
const MODEL = "claude-haiku-4-5";

const EXCERPT_MAX_CHARS = 32000; // ~8k tokens
const DIFF_MAX_LINES = 150;
const AVOID_LIST_SIZE = 20;

// Haiku 4.5 rates (SPEC-v0.4.md) — hardcoded, update if pricing changes.
const HAIKU_INPUT_PER_MTOK = 1.0;
const HAIKU_OUTPUT_PER_MTOK = 5.0;
function costUsd(inputTokens, outputTokens) {
  return (inputTokens / 1e6) * HAIKU_INPUT_PER_MTOK + (outputTokens / 1e6) * HAIKU_OUTPUT_PER_MTOK;
}

fs.mkdirSync(LOTL_DIR, { recursive: true });

// ---- SQLite (~/.lotl/lotl.db) — replaces the events.jsonl append log ------

const db = new DatabaseSync(DB_PATH);
db.exec(`
  CREATE TABLE IF NOT EXISTS lessons (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    created_at TEXT NOT NULL,
    project TEXT,
    concept TEXT,
    lesson_json TEXT NOT NULL,
    answered INTEGER NOT NULL DEFAULT 0,
    answered_correct INTEGER
  )
`);

const insertLessonStmt = db.prepare(
  "INSERT INTO lessons (created_at, project, concept, lesson_json) VALUES (?, ?, ?, ?)"
);
const recentConceptsStmt = db.prepare(
  "SELECT concept FROM lessons ORDER BY created_at DESC, id DESC LIMIT ?"
);
const answerStmt = db.prepare(
  "UPDATE lessons SET answered = 1, answered_correct = ? WHERE id = ?"
);

// ---- per-session mining cursor (SPEC-v0.4.md §1) ---------------------------
// Stop fires every turn, not once per session — this tracks how many steps
// of a session's transcript have already been mined, so each lesson covers
// only the turn that just finished, not the whole session-so-far.

db.exec(`
  CREATE TABLE IF NOT EXISTS session_progress (
    session_id TEXT PRIMARY KEY,
    steps_mined INTEGER NOT NULL DEFAULT 0,
    updated_at TEXT NOT NULL
  )
`);

const getProgressStmt = db.prepare("SELECT steps_mined FROM session_progress WHERE session_id = ?");
const setProgressStmt = db.prepare(`
  INSERT INTO session_progress (session_id, steps_mined, updated_at) VALUES (?, ?, ?)
  ON CONFLICT(session_id) DO UPDATE SET steps_mined = excluded.steps_mined, updated_at = excluded.updated_at
`);

function stepsMinedFor(sessionId) {
  if (!sessionId) return 0;
  const row = getProgressStmt.get(sessionId);
  return row ? row.steps_mined : 0;
}
function advanceProgress(sessionId, count) {
  if (!sessionId) return;
  setProgressStmt.run(sessionId, count, new Date().toISOString());
}

// ---- spend tracking (SPEC-v0.4.md §2) --------------------------------------

db.exec(`
  CREATE TABLE IF NOT EXISTS api_usage (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    created_at TEXT NOT NULL,
    session_id TEXT,
    input_tokens INTEGER NOT NULL,
    output_tokens INTEGER NOT NULL
  )
`);

const insertUsageStmt = db.prepare(
  "INSERT INTO api_usage (created_at, session_id, input_tokens, output_tokens) VALUES (?, ?, ?, ?)"
);
const allTimeUsageStmt = db.prepare(
  "SELECT COALESCE(SUM(input_tokens),0) AS inputTokens, COALESCE(SUM(output_tokens),0) AS outputTokens FROM api_usage"
);
function allTimeCostUsd() {
  const row = allTimeUsageStmt.get();
  return costUsd(row.inputTokens, row.outputTokens);
}

// ---- persistent config (~/.lotl/config.json) ------------------------------

let config = { setupShown: false };
try {
  config = { ...config, ...JSON.parse(fs.readFileSync(CONFIG_PATH, "utf8")) };
} catch {}

function saveConfig() {
  try {
    fs.writeFileSync(CONFIG_PATH, JSON.stringify(config));
  } catch {}
}

// ---- API key state (SPEC-v0.3.1.md) ---------------------------------------
// Precedence: ANTHROPIC_API_KEY env var, then ~/.lotl/.env. The .env file is
// watched, so adding a key never requires a restart.

let fileKey = null;
let keyRejected = false; // active key failed an auth check

function readEnvFileKey() {
  try {
    const txt = fs.readFileSync(ENV_PATH, "utf8");
    // Lotl can't guarantee the file's creator set safe permissions — fix on read
    try {
      if ((fs.statSync(ENV_PATH).mode & 0o777) !== 0o600) fs.chmodSync(ENV_PATH, 0o600);
    } catch {}
    const m = txt.match(/^\s*ANTHROPIC_API_KEY\s*=\s*(.+?)\s*$/m);
    return m ? m[1].replace(/^["']|["']$/g, "").trim() || null : null;
  } catch {
    return null;
  }
}

const apiKey = () => process.env.ANTHROPIC_API_KEY || fileKey;

function keyState() {
  return {
    keyed: !!apiKey() && !keyRejected,
    keyRejected,
    setupShown: !!config.setupShown,
    allTimeCostUsd: allTimeCostUsd(),
  };
}

// Cheapest possible auth check: count_tokens is free and still 401s on a bad
// key. Network/5xx problems return null (unknown) so we never punish the key
// for a flaky connection.
async function validateKey(key) {
  try {
    const res = await fetch(API_URL.replace(/\/messages$/, "/messages/count_tokens"), {
      method: "POST",
      headers: {
        "x-api-key": key,
        "anthropic-version": "2023-06-01",
        "content-type": "application/json",
      },
      body: JSON.stringify({ model: MODEL, messages: [{ role: "user", content: "hi" }] }),
      signal: AbortSignal.timeout(10000),
    });
    if (res.ok) return true;
    if (res.status === 401 || res.status === 403) return false;
    return null;
  } catch {
    return null;
  }
}

// Watch ~/.lotl/.env (poll ~3s — robust across editors and atomic saves).
// When a key appears or changes: validate, then hot-switch. No restart ever.
async function checkEnvFile(initial = false) {
  const next = readEnvFileKey();
  if (next === fileKey && !initial) return;
  const wasKeyed = keyState().keyed;
  fileKey = next;
  if (process.env.ANTHROPIC_API_KEY) return; // env var takes precedence
  if (!next) {
    keyRejected = false;
    if (wasKeyed) broadcast({ type: "status", ...keyState() });
    return;
  }
  console.log("[lotl] key found in ~/.lotl/.env — validating");
  const valid = await validateKey(next);
  if (valid === false) {
    keyRejected = true;
    console.log("[lotl] that key didn't work — staying in demo mode");
  } else {
    keyRejected = false; // valid, or unknown — give it the benefit of the doubt
    if (valid) console.log("[lotl] key validated — real lessons unlocked");
  }
  const nowKeyed = keyState().keyed;
  broadcast({ type: "status", ...keyState(), unlocked: !wasKeyed && nowKeyed });
}

setInterval(() => checkEnvFile(), 3000).unref();

// ---- launch intro gate (SPEC-launch-intro.md) ------------------------------
// In-memory, not persisted: "once" here means once per running server
// process (i.e. once per `lotl` launch), not once per browser tab. The first
// caller — any tab — gets eligible:true and flips the flag for everyone else,
// so a refresh or a second tab visiting /intro never replays it.

let introConsumed = false;

// ---- SSE clients -----------------------------------------------------------

const sseClients = new Set();

function broadcast(obj) {
  const line = `data: ${JSON.stringify(obj)}\n\n`;
  for (const res of sseClients) {
    try {
      res.write(line);
    } catch {
      sseClients.delete(res);
    }
  }
}

setInterval(() => {
  for (const res of sseClients) {
    try {
      res.write(": ping\n\n");
    } catch {
      sseClients.delete(res);
    }
  }
}, 25000).unref();

// ---- transcript excerpt builder (SPEC §2) ---------------------------------

const MINED_TOOLS = new Set(["Edit", "Write", "Bash"]);

// Pull every Edit/Write/Bash tool_use plus the assistant text surrounding it —
// the reasoning is the goldmine.
function extractSteps(transcriptPath) {
  const raw = fs.readFileSync(transcriptPath, "utf8");
  const steps = [];
  let lastText = "";
  for (const line of raw.split("\n")) {
    if (!line.trim()) continue;
    let entry;
    try {
      entry = JSON.parse(line);
    } catch {
      continue;
    }
    const msg = entry && entry.message;
    if (entry.type !== "assistant" || !msg || !Array.isArray(msg.content)) continue;
    let textInMsg = "";
    for (const block of msg.content) {
      if (block.type === "text" && block.text) {
        textInMsg += block.text + "\n";
      } else if (block.type === "tool_use" && MINED_TOOLS.has(block.name)) {
        steps.push({
          tool: block.name,
          input: block.input || {},
          reasoning: (textInMsg || lastText).trim().slice(0, 1200),
        });
      }
    }
    if (textInMsg.trim()) lastText = textInMsg;
  }
  return steps;
}

function truncateDiff(text) {
  const lines = String(text).split("\n");
  if (lines.length <= DIFF_MAX_LINES) return String(text);
  const keep = Math.floor(DIFF_MAX_LINES / 2);
  return (
    lines.slice(0, keep).join("\n") +
    `\n… [${lines.length - keep * 2} lines truncated] …\n` +
    lines.slice(-keep).join("\n")
  );
}

function renderStep(s) {
  const why = s.reasoning ? `${s.reasoning}\n` : "";
  if (s.tool === "Edit") {
    return (
      `### Edit ${s.input.file_path || "?"}\n${why}` +
      `--- old\n${truncateDiff(s.input.old_string || "")}\n` +
      `+++ new\n${truncateDiff(s.input.new_string || "")}`
    );
  }
  if (s.tool === "Write") {
    return `### Write ${s.input.file_path || "?"}\n${why}${truncateDiff(s.input.content || "")}`;
  }
  return `### Bash\n${why}$ ${String(s.input.command || "").slice(0, 2000)}`;
}

// Secret redaction (SPEC-v0.3.1.md): transcripts will contain secrets —
// .env contents, keys Claude touched mid-session. Redact at excerpt-build
// time so nothing downstream (Haiku prompt, DB, lesson JSON) ever holds one.
function redactSecrets(text) {
  return String(text)
    .replace(/\bsk-[A-Za-z0-9_-]{8,}/g, "[redacted]")
    .replace(
      /([A-Za-z0-9_-]*(?:KEY|TOKEN|SECRET|PASSWORD)[A-Za-z0-9_-]*\s*[=:]\s*)(["']?)[^\s"',;]+/gi,
      "$1$2[redacted]"
    );
}

// Cap the excerpt; when over cap keep the most recent changes and drop the
// oldest first — recent work is what the user remembers being done.
function buildExcerpt(steps) {
  const parts = [];
  let total = 0;
  for (let i = steps.length - 1; i >= 0; i--) {
    const t = renderStep(steps[i]);
    if (parts.length > 0 && total + t.length > EXCERPT_MAX_CHARS) break;
    parts.push(t);
    total += t.length;
    if (total > EXCERPT_MAX_CHARS) break;
  }
  return redactSecrets(parts.reverse().join("\n\n"));
}

// ---- Haiku lesson generation (SPEC §3, BYOK) ------------------------------

function systemPrompt(avoidConcepts) {
  const avoid =
    avoidConcepts.length > 0
      ? `\nDo NOT pick any of these recently-covered concepts: ${avoidConcepts.join(", ")}.`
      : "";
  return `You write one tiny lesson from a real Claude Code session, for a developer who uses AI to write code and wants to understand what it did.

Pick exactly ONE concept from the session — the single highest-leverage thing to understand. It must be anchored to what actually happened in this session; never a generic CS lecture.${avoid}

Voice rules:
- hook_line: playful, one sentence, "Claude did X to your Y" framing (e.g. "Claude slipped a debounce into your search bar.")
- question: one question about why/how, aimed at understanding, not trivia.
- options: exactly 3 plausible options, exactly one correct.
- correct_reveal / wrong_reveal: 1-2 short sentences each, under 30 words total; never shaming; the wrong reveal teaches the right answer. Keep the same warm, concrete explaining style — just trim it, don't thin it out.
- prompt_suggestion: a short imperative the user could paste into their next Claude Code prompt — concrete, session-specific, under 12 words.
- Everything uses "you/your code" framing, as if Claude Code did this in the user's project.

Output ONLY a strict JSON object with exactly these keys, no prose, no markdown fences:
{"concept": "...", "hook_line": "...", "question": "...", "options": ["...", "...", "..."], "correct_index": 0, "correct_reveal": "...", "wrong_reveal": "...", "prompt_suggestion": "..."}`;
}

async function callHaiku(system, user) {
  const res = await fetch(API_URL, {
    method: "POST",
    headers: {
      "x-api-key": apiKey(),
      "anthropic-version": "2023-06-01",
      "content-type": "application/json",
    },
    body: JSON.stringify({
      model: MODEL,
      max_tokens: 1024,
      system,
      messages: [{ role: "user", content: user }],
    }),
    signal: AbortSignal.timeout(30000),
  });
  if (res.status === 401 || res.status === 403) {
    keyRejected = true;
    broadcast({ type: "status", ...keyState() });
    throw new Error(`API auth error ${res.status} — key rejected`);
  }
  if (!res.ok) throw new Error(`API error ${res.status}`);
  const data = await res.json();
  if (data.stop_reason === "refusal") throw new Error("API refusal");
  keyRejected = false;
  const text = (data.content || [])
    .filter((b) => b.type === "text")
    .map((b) => b.text)
    .join("");
  return { text, usage: data.usage || {} };
}

function validateLesson(text) {
  let s = String(text).trim();
  s = s.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  const obj = JSON.parse(s);
  for (const k of ["concept", "hook_line", "question", "correct_reveal", "wrong_reveal", "prompt_suggestion"]) {
    if (typeof obj[k] !== "string" || !obj[k].trim()) throw new Error(`missing field: ${k}`);
  }
  if (!Array.isArray(obj.options) || obj.options.length !== 3 || !obj.options.every((o) => typeof o === "string" && o.trim())) {
    throw new Error("options must be exactly 3 strings");
  }
  if (!Number.isInteger(obj.correct_index) || obj.correct_index < 0 || obj.correct_index > 2) {
    throw new Error("correct_index out of range");
  }
  return obj;
}

async function generateLesson(project, excerpt) {
  const avoid = recentConceptsStmt.all(AVOID_LIST_SIZE).map((r) => r.concept).filter(Boolean);
  const system = systemPrompt(avoid);
  const user = `Project: ${project}\n\nSession excerpt (tool calls Claude Code made, with its reasoning):\n\n${excerpt}`;
  let inputTokens = 0;
  let outputTokens = 0;
  for (let attempt = 1; attempt <= 2; attempt++) {
    const reminder =
      attempt === 1
        ? ""
        : "\n\nYour previous output was not valid JSON. Return ONLY the JSON object — no prose, no markdown fences.";
    const { text, usage } = await callHaiku(system, user + reminder);
    inputTokens += usage.input_tokens || 0;
    outputTokens += usage.output_tokens || 0;
    try {
      return { lesson: validateLesson(text), usage: { inputTokens, outputTokens } };
    } catch (err) {
      console.log(`[lotl] lesson JSON invalid (attempt ${attempt}/2): ${err.message}`);
    }
  }
  return { lesson: null, usage: { inputTokens, outputTokens } }; // dropped silently — server log only
}

// ---- the pipeline ----------------------------------------------------------

function toGarageLesson(id, project, raw) {
  return {
    id,
    concept: raw.concept,
    hook: raw.hook_line,
    meta: `${project} · just now`,
    question: raw.question,
    options: raw.options,
    correctIndex: raw.correct_index,
    revealCorrect: raw.correct_reveal,
    revealWrong: raw.wrong_reveal,
    promptSuggestion: raw.prompt_suggestion,
  };
}

async function processSession(event) {
  try {
    // Listener check first: no audience, no lesson, no API spend. Cursor
    // is untouched — this work is still unseen, picked up whenever a
    // listener reconnects even if that means catching up several turns.
    if (sseClients.size === 0) {
      console.log("[lotl] no garage listening — skipping (no lesson, no API call)");
      return;
    }
    if (!event.transcript_path || !fs.existsSync(event.transcript_path)) {
      console.log("[lotl] no transcript on event — skipping");
      return;
    }
    // Stop fires every turn, not once per session (SPEC-v0.4.md §1) — only
    // look at steps since the last turn we mined for this session_id, so a
    // lesson is about the turn that just finished, not the whole session.
    const allSteps = extractSteps(event.transcript_path);
    const newSteps = allSteps.slice(stepsMinedFor(event.session_id));

    // Worthiness: at least one Edit or Write in THIS turn. Chat-only and
    // pure-Bash turns are marked seen and skipped.
    if (!newSteps.some((s) => s.tool === "Edit" || s.tool === "Write")) {
      console.log("[lotl] turn had no Edit/Write — not lesson-worthy, skipping");
      advanceProgress(event.session_id, allSteps.length);
      return;
    }
    if (!apiKey()) {
      console.log("[lotl] no ANTHROPIC_API_KEY — demo tier only, skipping generation");
      return; // don't advance — nothing was actually mined yet
    }

    const project = event.cwd ? path.basename(event.cwd) : "your-project";
    const excerpt = buildExcerpt(newSteps);
    console.log(
      `[lotl] mining turn · ${newSteps.length} new steps (of ${allSteps.length} total) · ` +
        `excerpt ${excerpt.length} chars · project ${project}`
    );

    const { lesson: raw, usage } = await generateLesson(project, excerpt);
    if (usage.inputTokens || usage.outputTokens) {
      insertUsageStmt.run(new Date().toISOString(), event.session_id ?? null, usage.inputTokens, usage.outputTokens);
    }
    if (!raw) {
      console.log("[lotl] lesson generation failed twice — dropped");
      advanceProgress(event.session_id, allSteps.length);
      return;
    }
    // Ephemeral by principle: if the tab closed mid-generation, the lesson
    // is simply lost. No queueing, no badges — and the cursor does NOT
    // advance, so this turn's work is retried once someone's watching again.
    if (sseClients.size === 0) {
      console.log("[lotl] listener left mid-generation — lesson dropped");
      return;
    }
    const result = insertLessonStmt.run(
      new Date().toISOString(),
      project,
      raw.concept,
      JSON.stringify(raw)
    );
    const id = Number(result.lastInsertRowid);
    const lessonCostUsd = costUsd(usage.inputTokens, usage.outputTokens);
    broadcast({
      type: "lesson",
      lesson: toGarageLesson(id, project, raw),
      usage: { inputTokens: usage.inputTokens, outputTokens: usage.outputTokens, costUsd: lessonCostUsd },
    });
    // In-process signal only (SPEC-global-install-autofocus.md) — bin/lotl.js
    // requires this file into the same process and listens for this to raise
    // the dedicated Chrome window. No-op when run as plain `node
    // server/index.js` (no listener attached), and deliberately NOT an SSE
    // client of our own: this only fires once a lesson has actually broadcast,
    // which already required a real listener per the gate above.
    process.emit("lotl:lesson");
    advanceProgress(event.session_id, allSteps.length);
    console.log(`[lotl] lesson #${id} served · concept: ${raw.concept} · $${lessonCostUsd.toFixed(4)}`);
  } catch (err) {
    console.log(`[lotl] pipeline failed silently: ${err.message}`);
  }
}

// ---- HTTP ------------------------------------------------------------------

function readBody(req) {
  return new Promise((resolve, reject) => {
    let data = "";
    req.on("data", (c) => {
      data += c;
      if (data.length > 1_000_000) reject(new Error("body too large"));
    });
    req.on("end", () => resolve(data));
    req.on("error", reject);
  });
}

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
};

function json(res, code, obj) {
  res.writeHead(code, { "Content-Type": "application/json", ...CORS });
  res.end(JSON.stringify(obj));
}

// ---- static garage app (`app/dist`, built via `npm run build`) ------------
// Only present when launched through `bin/lotl.js` / a built release — the
// day-to-day dev workflow (`node server/index.js` + `vite dev` on its own
// port) never touches this, since app/dist won't exist yet. Client routes
// (e.g. /intro) have no extension, so they fall back to index.html.

const APP_DIST = path.join(__dirname, "..", "app", "dist");
const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".json": "application/json; charset=utf-8",
  ".ico": "image/x-icon",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
};

function serveStatic(req, res) {
  if (req.method !== "GET" || !fs.existsSync(APP_DIST)) return false;
  const urlPath = decodeURIComponent(req.url.split("?")[0]);
  const hasExt = path.extname(urlPath) !== "";
  const filePath = path.join(APP_DIST, hasExt ? urlPath : "/index.html");
  if (!filePath.startsWith(APP_DIST) || !fs.existsSync(filePath)) return false;
  res.writeHead(200, { "Content-Type": MIME_TYPES[path.extname(filePath)] || "application/octet-stream" });
  fs.createReadStream(filePath).pipe(res);
  return true;
}

const server = http.createServer(async (req, res) => {
  if (req.method === "OPTIONS") {
    res.writeHead(204, CORS);
    return res.end();
  }

  if (req.method === "GET" && req.url === "/health") {
    return json(res, 200, { ok: true, lotl: "awake" });
  }

  if (req.method === "GET" && req.url === "/status") {
    return json(res, 200, { ok: true, ...keyState() });
  }

  // --- launch intro eligibility (SPEC-launch-intro.md) -----------------
  if (req.method === "GET" && req.url === "/intro-status") {
    const eligible = !introConsumed;
    introConsumed = true;
    return json(res, 200, { ok: true, eligible });
  }

  // --- SSE: the garage's ear ------------------------------------------
  if (req.method === "GET" && req.url === "/events") {
    res.writeHead(200, {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
      ...CORS,
    });
    res.write(`data: ${JSON.stringify({ type: "hello", ...keyState() })}\n\n`);
    sseClients.add(res);
    console.log(`[lotl] garage connected (${sseClients.size} listening)`);
    req.on("close", () => {
      sseClients.delete(res);
      console.log(`[lotl] garage disconnected (${sseClients.size} listening)`);
    });
    return;
  }

  // --- first-run auto-open flag (persists server-side) ----------------
  if (req.method === "POST" && req.url === "/setup-seen") {
    config.setupShown = true;
    saveConfig();
    return json(res, 200, { ok: true });
  }

  // --- answer recording (fire-and-forget from the garage) -------------
  if (req.method === "POST" && req.url === "/answer") {
    try {
      const body = JSON.parse(await readBody(req));
      if (Number.isInteger(body.id)) {
        answerStmt.run(body.correct ? 1 : 0, body.id);
        console.log(`[lotl] answer recorded · lesson #${body.id} · ${body.correct ? "correct" : "wrong"}`);
      }
      return json(res, 200, { ok: true });
    } catch (err) {
      console.log(`[lotl] bad /answer: ${err.message}`);
      return json(res, 200, { ok: true }); // failures stay invisible to the garage
    }
  }

  // --- session ended: the hook's one job ------------------------------
  if (req.method === "POST" && req.url === "/session-ended") {
    try {
      const event = JSON.parse(await readBody(req));
      console.log(
        `[lotl] session ended · project: ${event.cwd ?? "unknown"} · ` +
          `transcript: ${event.transcript_path ?? "none"}`
      );
      // Respond to the hook immediately (it has a 2s timeout) and mine
      // the transcript in the background.
      json(res, 200, { ok: true });
      processSession(event);
      return;
    } catch (err) {
      return json(res, 400, { ok: false, error: String(err.message) });
    }
  }

  if (serveStatic(req, res)) return;
  json(res, 404, { ok: false, error: "not found" });
});

server.on("error", (err) => {
  if (err.code === "EADDRINUSE") {
    console.error(
      `[lotl] port ${PORT} is already in use — another Lotl server is probably still running. ` +
        `Stop it first, or if this is stale, find and kill whatever's holding :${PORT}.`
    );
    process.exit(1);
  }
  throw err;
});

server.listen(PORT, HOST, () => {
  console.log(`[lotl] listening on http://${HOST}:${PORT} — the garage light is on`);
  console.log(`[lotl] db: ${DB_PATH}`);
  checkEnvFile(true).then(() => {
    console.log(
      apiKey() && !keyRejected
        ? `[lotl] key ${process.env.ANTHROPIC_API_KEY ? "from env var" : "from ~/.lotl/.env"} — real lessons enabled`
        : `[lotl] no key yet — demo mode (watching ${ENV_PATH})`
    );
  });
});
