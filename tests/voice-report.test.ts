import { test } from "node:test";
import assert from "node:assert/strict";
import { voiceReport } from "../src/lib/voice-report";
import { DatabaseSync } from "node:sqlite";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

test("local report reads a supplied database without migrating or editing it", () => {
  const filename = path.join(
    mkdtempSync(path.join(tmpdir(), "davinci-timing-report-")),
    "test.sqlite",
  );
  const database = new DatabaseSync(filename);
  const sessionId = "e5d062ab-70d5-47ba-a5fc-5ed9e090e43b";
  try {
    database.exec(
      "CREATE TABLE session_events(session_id TEXT, type TEXT, metadata TEXT)",
    );
    database.prepare("INSERT INTO session_events VALUES(?,?,?)").run(
      sessionId,
      "voice_latency",
      JSON.stringify({
        type: "orchestration",
        requestId: "req",
        ttfbMs: 1200,
        at: 1,
      }),
    );
    const before = database.prepare("PRAGMA schema_version").get();
    const output = execFileSync(
      process.execPath,
      [
        "--import",
        "tsx",
        fileURLToPath(new URL("../scripts/voice-report.ts", import.meta.url)),
        `--session=${sessionId}`,
      ],
      {
        env: { ...process.env, DATABASE_PATH: filename, OPENAI_API_KEY: "" },
        encoding: "utf8",
      },
    );
    const report = JSON.parse(output);
    assert.equal(report.turns[0].timings[4].value, 1200);
    assert.deepEqual(database.prepare("PRAGMA schema_version").get(), before);
    assert.equal(
      database.prepare("SELECT count(*) AS total FROM session_events").get()!
        .total,
      1,
    );
  } finally {
    database.close();
  }
});

test("voice report correlates late events, separates model calls, and excludes lesson text", () => {
  const report = voiceReport([
    {
      type: "voice_latency",
      metadata: {
        type: "turn",
        speechId: "speech",
        endOfUtteranceDelayMs: 900,
        at: 1,
      },
    },
    {
      type: "voice_latency",
      metadata: { type: "tts", speechId: "other", ttfbMs: 999, at: 2 },
    },
    {
      type: "model_usage",
      metadata: {
        requestId: "req",
        role: "interpreter",
        status: "completed",
        durationMs: 800,
        estimatedUsd: 0.001,
        prompt: "private",
      },
    },
    {
      type: "voice_latency",
      metadata: {
        type: "playback",
        turnId: "turn",
        speechToAudioMs: 3300,
        at: 3,
      },
    },
    {
      type: "model_usage",
      metadata: {
        requestId: "req",
        role: "tutor",
        status: "completed",
        durationMs: 2000,
        estimatedUsd: 0.002,
      },
    },
    {
      type: "voice_latency",
      metadata: {
        type: "orchestration",
        requestId: "req",
        turnId: "turn",
        speechId: "speech",
        ttfbMs: 2400,
        at: 4,
      },
    },
  ]);
  assert.equal(report.length, 1);
  assert.equal(report[0].estimatedModelUsd, 0.003);
  assert.equal(report[0].modelCalls.length, 2);
  assert.deepEqual(
    report[0].timings.map((t) => t.value),
    [3300, null, 900, null, 2400, null],
  );
  assert.doesNotMatch(JSON.stringify(report), /private|prompt/);
});

test("missing, failed or malformed usage never becomes a zero-cost claim", () => {
  const report = voiceReport([
    {
      type: "voice_latency",
      metadata: { type: "orchestration", requestId: "no-usage", at: 1 },
    },
    {
      type: "model_usage",
      metadata: {
        requestId: "failed",
        role: "tutor",
        status: "failed",
        durationMs: 100,
        estimatedUsd: null,
      },
    },
    {
      type: "model_usage",
      metadata: { requestId: "invalid", estimatedUsd: 0 },
    },
  ]);
  assert.deepEqual(
    report.map((r) => r.estimatedModelUsd),
    [null, null],
  );
});
