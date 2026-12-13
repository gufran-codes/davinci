/** Read-only local diagnostics; makes no provider calls and prints no lesson text. */
import { DatabaseSync } from "node:sqlite";
import path from "node:path";
import { z } from "zod";
import { voiceReport } from "../src/lib/voice-report";

const arg = process.argv.find((a) => a.startsWith("--session="));
const sessionId = z.uuid().safeParse(arg?.slice("--session=".length));
if (!sessionId.success)
  throw Error(
    "Provide --session=<session UUID> from the lesson's session response.",
  );
const database = new DatabaseSync(
  process.env.DATABASE_PATH ??
    path.join(process.cwd(), "data", "primer.sqlite"),
  { readOnly: true },
);
try {
  const rows = database
    .prepare(
      "SELECT type, metadata FROM session_events WHERE session_id=? AND type IN ('voice_latency','model_usage') ORDER BY rowid DESC LIMIT 2000",
    )
    .all(sessionId.data) as { type: string; metadata: string }[];
  const turns = voiceReport(
    rows.reverse().map((r) => {
      let metadata: unknown;
      try {
        metadata = JSON.parse(r.metadata);
      } catch {
        metadata = null;
      }
      return { type: r.type, metadata };
    }),
  );
  console.log(
    JSON.stringify(
      {
        note: "Latest 20 correlated requests within 2000 timing/usage events. Times are milliseconds. Stages overlap: do not add them. Playback is a device-level estimate. Null means not measured/unknown; model cost excludes voice services and is not an invoice.",
        turns,
      },
      null,
      2,
    ),
  );
} finally {
  database.close();
}
