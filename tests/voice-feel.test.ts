import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { isFlushSentinel } from "@livekit/agents";
import type { LearningSession } from "../src/lib/types";
import type { ConversationSpeaker } from "../src/server/understanding";
import type { VoiceTurnPacket } from "../src/lib/voice-stream";
process.env.DATABASE_PATH = path.join(
  mkdtempSync(path.join(tmpdir(), "davinci-voice-feel-")),
  "test.sqlite",
);
process.env.OPENAI_API_KEY = "";
const { register } = await import("../src/server/auth");
const { createChild, saveSession, sessionById, learnerFor } =
  await import("../src/server/repository");
const { startSession } = await import("../src/server/orchestrator");
const { greeting } = await import("../src/server/conversation");
const { conversationTurn } = await import("../src/server/understanding");
const { voiceTurnResponse } = await import("../src/server/voice/turn-stream");
const { readVoiceTurn } = await import("../src/lib/voice-stream");
const { getQuestion } = await import("../src/lib/curriculum");
const { chooseDecision } = await import("../src/lib/learning");
const { holdingPhrase, holdingPhrases } =
  await import("../src/lib/conversation/holding-phrase");
const { heardTurn, voiceInterruption, voiceSpeed, voiceTurnHandling } =
  await import("../agents/protocol");
const { VoiceTurnStreams } = await import("../agents/turn-stream");

test("holding phrases are short, varied and never judge an answer", () => {
  for (const phrase of holdingPhrases) {
    assert.ok(phrase.length <= 80 && phrase.split(" ").length <= 9, phrase);
    assert.doesNotMatch(
      phrase,
      /\b(right|correct|wrong|good|great|nice|yes|no|almost|close)\b/i,
      phrase,
    );
  }
  assert.equal(holdingPhrase("answer", "a"), holdingPhrase("answer", "a"));
  const seen = new Set(
    Array.from({ length: 30 }, (_, i) => holdingPhrase("answer", `r${i}`)),
  );
  assert.ok(seen.size > 1, "a student does not hear the same phrase each time");
  assert.match(holdingPhrase("correction", "x"), /check|look|see/i);
});

test("a played message is matched to its turn without the holding phrase", () => {
  const turns = [
    { id: "new", text: "A quarter is smaller than a half. Try again?" },
    { id: "old", text: "Which fraction is equal to one half?" },
  ];
  const speech = (t: (typeof turns)[number]) => t.text;
  const holds = ["Let me check that."];
  const full = heardTurn(
    "Let me check that.A quarter is smaller",
    holds,
    turns,
    speech,
  );
  assert.equal(full?.presentation.id, "new");
  assert.equal(full?.text, "A quarter is smaller");
  // Cut off during the holding phrase: nothing of the reply was heard, and
  // no receipt may land on an older turn.
  assert.equal(heardTurn("Let me", holds, turns, speech), undefined);
  assert.equal(
    heardTurn("Let me check that.", holds, turns, speech),
    undefined,
  );
  // Without holds the old behaviour is unchanged.
  assert.equal(
    heardTurn("Which fraction", [], turns, speech)?.presentation.id,
    "old",
  );
  // A reply that itself starts like a holding phrase still matches whole.
  const okay = [{ id: "ok", text: "Okay, one moment is all it takes." }];
  assert.equal(
    heardTurn(
      "Okay, one moment is all",
      ["Okay, one moment."],
      okay,
      (t) => t.text,
    )?.text,
    "Okay, one moment is all",
  );
});

test("interruptions ignore noise and backchannels; speed stays bounded", () => {
  assert.deepEqual(
    [voiceInterruption().mode, voiceInterruption().minWords],
    ["adaptive", 0],
  );
  assert.deepEqual(
    [voiceInterruption("vad").mode, voiceInterruption(" VAD ").minWords],
    ["vad", 1],
  );
  assert.equal(
    voiceTurnHandling(undefined, true, "vad").interruption.minWords,
    1,
  );
  assert.equal(
    voiceTurnHandling(undefined, true).interruption.resumeFalseInterruption,
    true,
  );
  for (const raw of [undefined, "", "fast", "0.2", "3", "Infinity"])
    assert.equal(voiceSpeed(raw), undefined);
  assert.equal(voiceSpeed("0.9"), 0.9);
});

test("each checked sentence is flushed to speech instead of waiting", async () => {
  const streams = new VoiceTurnStreams();
  const stream = streams.create(
    async (_signal, emit, flush) => {
      emit("Let me check that.");
      flush();
      emit("A quarter is smaller.");
      flush();
    },
    () => assert.fail("no error"),
  );
  const chunks: unknown[] = [];
  for await (const chunk of stream) chunks.push(chunk);
  assert.equal(chunks.length, 4);
  assert.equal(chunks[0], "Let me check that.");
  assert.ok(isFlushSentinel(chunks[1]) && isFlushSentinel(chunks[3]));
});

async function packets(response: Response, requestId: string) {
  const out: VoiceTurnPacket[] = [];
  await readVoiceTurn(
    response.body!,
    requestId,
    new AbortController().signal,
    async (p) => {
      out.push(p);
    },
  );
  return out;
}

test("the voice stream sends at most one hold, and only before speech", async () => {
  const requestId = randomUUID();
  const fake = { version: 1 } as unknown as LearningSession;
  const response = voiceTurnResponse(
    new AbortController().signal,
    { id: "c", grade: 4, age: 9 } as never,
    "s",
    { requestId, version: 1, transcript: "x", source: "voice" } as never,
    async (delivery) => {
      await delivery.onHold?.("Let me check that.");
      await delivery.onHold?.("Hmm, let me see.");
      void fake;
      return fake;
    },
  );
  const out = await packets(response, requestId);
  assert.deepEqual(
    out.map((p) => p.type),
    ["hold", "done"],
  );
  assert.equal((out[0] as { text: string }).text, "Let me check that.");
});

const parent = register("QA", `${randomUUID()}@test.local`, "testing-password");
function setup() {
  const child = createChild(parent.id, {
    nickname: "Test",
    age: 9,
    grade: 4,
    goal: "Learn",
    subjects: ["Math"],
  });
  const s = startSession(child, "lesson", "equivalent_fractions");
  s.question = getQuestion("equivalent_fractions", 0);
  s.state = "TEACH";
  s.assistance = 0;
  s.decision = chooseDecision(learnerFor(child.id), s.question.conceptId);
  saveSession(s);
  greeting(child, s.id);
  return { child, id: s.id };
}
const input = (id: string, transcript: string) => ({
  requestId: randomUUID(),
  version: sessionById(id).version,
  transcript,
  source: "voice" as const,
});

test("a turn holds once before the model, and never when no model runs", async () => {
  const order: string[] = [];
  const delivery = () => ({
    signal: new AbortController().signal,
    async onState() {
      order.push("state");
    },
    async onSpeech() {
      order.push("speech");
    },
    async onHold(text: string) {
      order.push(`hold:${text}`);
    },
  });
  const speaker: ConversationSpeaker = {
    async render() {
      order.push("model");
      return {
        speech:
          "A quarter is smaller than a half, because the whole is cut into more pieces.",
        visualDirection: null,
        steps: [
          {
            speech:
              "A quarter is smaller than a half, because the whole is cut into more pieces.",
            board: null,
          },
        ],
        move: "direct_explanation",
      };
    },
  };
  const f = setup();
  await conversationTurn(
    f.child,
    f.id,
    input(f.id, "1/4"),
    undefined,
    speaker,
    delivery(),
  );
  const holds = order.filter((o) => o.startsWith("hold:"));
  assert.equal(holds.length, 1);
  assert.ok(order.indexOf(holds[0]) < order.indexOf("model"));
  assert.ok(holdingPhrases.includes(holds[0].slice(5)));

  // Offline and deterministic: nothing slow runs, so nothing is said to fill it.
  order.length = 0;
  const g = setup();
  await conversationTurn(
    g.child,
    g.id,
    input(g.id, "2/4"),
    undefined,
    undefined,
    delivery(),
  );
  assert.ok(!order.some((o) => o.startsWith("hold:")));
  assert.ok(order.includes("speech"));
});
