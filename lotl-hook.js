#!/usr/bin/env node
/**
 * Lotl hook — fired by Claude Code on the Stop event.
 *
 * Kept deliberately dumb: read the event JSON from stdin,
 * relay it to the local Lotl server, exit. All thinking
 * happens server-side. ~30 lines, auditable in one glance.
 */

const LOTL_SERVER = process.env.LOTL_SERVER || "http://127.0.0.1:4321";

async function main() {
  // Claude Code passes the event as JSON on stdin
  let raw = "";
  for await (const chunk of process.stdin) raw += chunk;

  let event;
  try {
    event = JSON.parse(raw);
  } catch {
    // Malformed input — never block Claude Code, just exit quietly
    process.exit(0);
  }

  try {
    await fetch(`${LOTL_SERVER}/session-ended`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        session_id: event.session_id ?? null,
        transcript_path: event.transcript_path ?? null,
        cwd: event.cwd ?? null,
        hook_event_name: event.hook_event_name ?? "Stop",
        received_at: new Date().toISOString(),
      }),
      signal: AbortSignal.timeout(2000), // never hang a Claude Code session
    });
  } catch {
    // Server not running — that's fine, Lotl is optional. Fail silent.
  }

  process.exit(0); // always exit 0: Lotl must never interfere with the session
}

main();
