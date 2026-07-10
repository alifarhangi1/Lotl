#!/usr/bin/env node
/**
 * Lotl server — v0 skeleton.
 *
 * Tonight's scope: receive the Stop event from the hook, log it,
 * persist it to disk. Nothing else. Lesson generation (Haiku call),
 * SQLite, SSE push to the garage tab — all come after the exam.
 *
 * Zero dependencies on purpose: `node server/index.js` just runs.
 */

const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");

const PORT = 4321;
const HOST = "127.0.0.1"; // localhost ONLY — nothing on the network can reach this
const LOTL_DIR = path.join(os.homedir(), ".lotl");
const EVENTS_FILE = path.join(LOTL_DIR, "events.jsonl");

fs.mkdirSync(LOTL_DIR, { recursive: true });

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

const server = http.createServer(async (req, res) => {
  // --- health check ---------------------------------------------------
  if (req.method === "GET" && req.url === "/health") {
    res.writeHead(200, { "Content-Type": "application/json" });
    return res.end(JSON.stringify({ ok: true, lotl: "awake" }));
  }

  // --- session ended: the hook's one job ------------------------------
  if (req.method === "POST" && req.url === "/session-ended") {
    try {
      const event = JSON.parse(await readBody(req));

      // Persist the raw event (append-only log — SQLite replaces this later)
      fs.appendFileSync(EVENTS_FILE, JSON.stringify(event) + "\n");

      console.log(
        `[lotl] session ended · project: ${event.cwd ?? "unknown"} · ` +
          `transcript: ${event.transcript_path ?? "none"}`
      );

      // TODO (post-exam): parse transcript JSONL -> extract tool calls +
      // reasoning -> Haiku call -> lesson JSON -> SQLite -> SSE push to garage
      if (event.transcript_path && fs.existsSync(event.transcript_path)) {
        const lines = fs
          .readFileSync(event.transcript_path, "utf8")
          .trim()
          .split("\n");
        console.log(`[lotl] transcript has ${lines.length} entries — ready to mine`);
      }

      res.writeHead(200, { "Content-Type": "application/json" });
      return res.end(JSON.stringify({ ok: true }));
    } catch (err) {
      res.writeHead(400, { "Content-Type": "application/json" });
      return res.end(JSON.stringify({ ok: false, error: String(err.message) }));
    }
  }

  res.writeHead(404, { "Content-Type": "application/json" });
  res.end(JSON.stringify({ ok: false, error: "not found" }));
});

server.listen(PORT, HOST, () => {
  console.log(`[lotl] listening on http://${HOST}:${PORT} — the garage light is on`);
});
