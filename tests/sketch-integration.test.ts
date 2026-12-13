import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { randomUUID } from "node:crypto";
import type { LearningSession } from "../src/lib/types";
import type { TeachingStep } from "../src/lib/teaching/teaching-step";
process.env.DATABASE_PATH = path.join(
  mkdtempSync(path.join(tmpdir(), "davinci-sketch-")),
  "test.sqlite",
);
process.env.OPENAI_API_KEY = "";
const { register } = await import("../src/server/auth");
const { createChild, saveSession, sessionById, learnerFor } =
  await import("../src/server/repository");
const { startSession } = await import("../src/server/orchestrator");
const { greeting, converse } = await import("../src/server/conversation");
const { conversationTurn } = await import("../src/server/understanding");
const { streamTutorSpeech } =
  await import("../src/server/voice/streaming-speech");
const { checkedTeachingActions, teachingBoardContext } =
  await import("../src/server/teaching-board");
const { getQuestion } = await import("../src/lib/curriculum");
const { chooseDecision } = await import("../src/lib/learning");
const { responseQuality } = await import("../src/lib/conversation/grounding");

const parent = register("QA", `${randomUUID()}@test.local`, "testing-password");
/** A Grade 4 lesson on "Which fraction is equal to 1/2?" (answer 2/4). */
function setup() {
  const child = createChild(parent.id, {
    nickname: "Test",
    age: 9,
    grade: 4,
    goal: "Learn",
    subjects: ["Math"],
  });
  let s = startSession(child, "lesson", "equivalent_fractions");
  s.question = getQuestion("equivalent_fractions", 0);
  s.state = "TEACH";
  s.assistance = 0;
  s.decision = chooseDecision(learnerFor(child.id), s.question.conceptId);
  saveSession(s);
  greeting(child, s.id);
  s = converse(child, s.id, {
    requestId: randomUUID(),
    version: sessionById(s.id).version,
    transcript: "Why does the amount stay the same?",
    source: "voice",
  });
  return { child, id: s.id, session: sessionById(s.id) };
}
function delivery() {
  const packets: { session: LearningSession; delta: string }[] = [];
  return {
    signal: new AbortController().signal,
    packets,
    async onState() {},
    async onSpeech(session: LearningSession, delta: string) {
      packets.push({ session: structuredClone(session), delta });
    },
  };
}
const board = (sketch: NonNullable<TeachingStep["board"]>["sketch"]) => ({
  purpose: "show_relationship" as const,
  actionIds: [],
  note: null,
  sketch,
});
// A separate example (thirds and sixths), not the pending 1/2 task.
const lesson: TeachingStep[] = [
  {
    speech:
      "Here are two bars of the same length, one split into 3 parts and one into 6 parts.",
    board: board([
      {
        kind: "fractionBars",
        id: "bars",
        equal: true,
        bars: [
          { numerator: 1, denominator: 3, label: null },
          { numerator: 2, denominator: 6, label: null },
        ],
      },
    ]),
  },
  {
    speech:
      "The shaded part ends at the same place, so splitting changed the count of pieces, not the amount.",
    board: board([{ kind: "mark", id: "m1", target: "bars", item: 1 }]),
  },
];

test("a checked sketch is drawn at the start of the sentence that introduces it", async () => {
  const f = setup();
  assert.equal(teachingBoardContext(f.session).canDraw, true);
  const d = delivery();
  const next = await streamTutorSpeech(f.child, f.session, d, async (emit) => {
    for (const step of lesson) await emit(step);
    return lesson.map((s) => s.speech).join(" ");
  });
  const actions = next.conversation!.canvasActions!;
  const drawn = actions.find((a) => a.type === "drawSketch");
  const mark = actions.find((a) => a.type === "markSketch");
  assert.ok(drawn && mark, "sketch and mark are persisted");
  assert.equal(drawn.atWord, 1);
  assert.equal(mark.atWord, lesson[0].speech.split(" ").length + 1);
  assert.equal(mark.type === "markSketch" && mark.targetId, drawn.id);
  assert.equal(next.conversation!.speechStatus, "complete");
});

test("numbers from a checked sketch may be spoken; unbacked numbers may not", () => {
  const f = setup();
  const speech = "Here 7/9 and 14/18 shade the same length.";
  assert.ok(responseQuality(f.session, speech).includes("unplanned_quantity"));
  assert.ok(
    !responseQuality(f.session, speech, {
      sketchNumbers: ["7", "9", "14", "18"],
    }).includes("unplanned_quantity"),
  );
});

test("false or answer-revealing sketches are rejected before anything is shown", () => {
  const f = setup();
  const candidates = teachingBoardContext(f.session).candidates;
  const wrong: TeachingStep[] = [
    {
      speech: "These two bars are equal.",
      board: board([
        {
          kind: "fractionBars",
          id: "bars",
          equal: true,
          bars: [
            { numerator: 1, denominator: 3, label: null },
            { numerator: 2, denominator: 5, label: null },
          ],
        },
      ]),
    },
  ];
  assert.throws(
    () => checkedTeachingActions(f.session, wrong, candidates),
    /not equal/,
  );
  const leak: TeachingStep[] = [
    {
      speech: "Halves and quarters can match.",
      board: board([
        {
          kind: "note",
          id: "n",
          text: "1/2 = 2/4 because each half is two quarters",
        },
      ]),
    },
  ];
  assert.throws(
    () => checkedTeachingActions(f.session, leak, candidates),
    /pending task/,
  );
});

test("a stream that draws a false sketch never shows it and keeps the safe draft", async () => {
  const f = setup();
  const d = delivery();
  const draft =
    f.session.conversation!.spokenText ?? f.session.conversation!.text;
  const next = await streamTutorSpeech(f.child, f.session, d, async (emit) => {
    await emit({
      speech: "These two bars show equal amounts.",
      board: board([
        {
          kind: "equations",
          id: "eq",
          title: null,
          lines: [{ math: "1/3 = 2/5", note: null }],
        },
      ]),
    });
    return "These two bars show equal amounts.";
  });
  assert.equal(d.packets.length, 0, "nothing was published");
  assert.ok(
    !next.conversation!.canvasActions?.some((a) => a.type === "drawSketch"),
  );
  assert.equal(next.conversation!.spokenText ?? next.conversation!.text, draft);
});

test("a rejected sketch gets one repair with the exact problem, then the repaired drawing is shown", async () => {
  const f = setup();
  const corrections: string[] = [];
  const bad: TeachingStep = {
    speech: "Here are 3 groups of 4 dots.",
    board: board([
      { kind: "groups", id: "g", groups: 3, each: 4, label: "3 × 4 = 13" },
    ]),
  };
  const good: TeachingStep = {
    speech: "Here are 3 groups of 4 dots.",
    board: board([
      { kind: "groups", id: "g", groups: 3, each: 4, label: "3 × 4 = 12" },
    ]),
  };
  const next = await conversationTurn(
    f.child,
    f.id,
    {
      requestId: randomUUID(),
      version: f.session.version,
      transcript: "What do you mean by the amount?",
      source: "text",
    },
    undefined,
    {
      async render(input) {
        if (input.correction) corrections.push(input.correction.instruction);
        const step = input.correction ? good : bad;
        return { speech: step.speech, visualDirection: null, steps: [step] };
      },
    },
  );
  assert.equal(corrections.length, 1);
  assert.match(corrections[0], /3 × 4 = 13.*is false/);
  const drawn = next.conversation!.canvasActions?.find(
    (a) => a.type === "drawSketch",
  );
  assert.ok(drawn, "repaired sketch is drawn");
  assert.equal(
    drawn.type === "drawSketch" &&
      drawn.block.kind === "groups" &&
      drawn.block.label,
    "3 × 4 = 12",
  );
});
