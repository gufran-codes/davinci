import { test } from "node:test";
import assert from "node:assert/strict";
import {
  PlaybackLatency,
  latencyRows,
  voiceLatencySchema,
} from "../src/lib/voice-latency";

test("device timing starts at the last user speech sample, ignores greetings and emits once", () => {
  const clock = new PlaybackLatency();
  clock.text("greeting", 50);
  assert.equal(clock.audio(100, 1, "browser_audio_level_estimate"), undefined);
  clock.userAudio(200);
  clock.userAudio(280);
  clock.text("turn", 1000);
  clock.text("turn", 1200);
  const metric = clock.audio(1500, 10, "browser_audio_level_estimate")!;
  assert.equal(metric.speechToAudioMs, 1220);
  assert.equal(metric.textToAudioMs, 500);
  assert.ok(voiceLatencySchema.safeParse(metric).success);
  assert.equal(
    clock.audio(1600, 10, "browser_audio_level_estimate"),
    undefined,
  );
  clock.userAudio(1700);
  clock.text("turn", 1800);
  assert.equal(
    clock.audio(1900, 11, "browser_audio_level_estimate"),
    undefined,
  );
  clock.text("new", 2000);
  assert.equal(
    clock.audio(2200, 12, "browser_audio_level_estimate")!.turnId,
    "new",
  );
  clock.cancel();
  assert.equal(
    clock.audio(2300, 12, "browser_audio_level_estimate"),
    undefined,
  );
  clock.userAudio(2400);
  clock.text("new", 2500);
  assert.equal(
    clock.audio(2600, 13, "browser_audio_level_estimate"),
    undefined,
  );
});
test("timing summary joins only the matching request and speech handle, and rejects invalid measurements", () => {
  const rows = latencyRows([
    { type: "tts", ttfbMs: 999, speechId: "old", at: 1 },
    { type: "turn", endOfUtteranceDelayMs: 600, speechId: "speech", at: 2 },
    {
      type: "orchestration",
      turnId: "turn",
      requestId: "req",
      speechId: "speech",
      ttfbMs: 2200,
      at: 3,
    },
    { type: "tts", ttfbMs: 230, speechId: "speech", at: 4 },
    {
      type: "playback",
      turnId: "turn",
      speechToAudioMs: 3100,
      textToAudioMs: 300,
      at: 5,
    },
  ]);
  assert.deepEqual(
    rows.map((r) => r.value),
    [3100, 300, 600, undefined, 2200, 230],
  );
  assert.equal(
    voiceLatencySchema.safeParse({
      type: "playback",
      speechToAudioMs: -10,
      at: 1,
    }).success,
    false,
  );
  assert.equal(
    voiceLatencySchema.safeParse({ type: "stt", durationMs: Infinity, at: 1 })
      .success,
    false,
  );
});
