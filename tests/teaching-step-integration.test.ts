import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { randomUUID } from "node:crypto";
import type { LearningSession } from "../src/lib/types";
import type { TeachingStep } from "../src/lib/teaching/teaching-step";
import { tutorSpeechProfile } from "../src/lib/teaching/speech";
import { fractionTransformation } from "../src/lib/teaching/visual-transformations";
process.env.DATABASE_PATH = path.join(
  mkdtempSync(path.join(tmpdir(), "davinci-beats-")),
  "test.sqlite",
);
process.env.OPENAI_API_KEY = "";
const { register } = await import("../src/server/auth");
const { createChild, saveSession, sessionById, learnerFor } =
  await import("../src/server/repository");
const { startSession } = await import("../src/server/orchestrator");
const { greeting, converse, deliveredSpeech } =
  await import("../src/server/conversation");
const { conversationTurn } = await import("../src/server/understanding");
const { streamTutorSpeech } =
  await import("../src/server/voice/streaming-speech");
const { speakerContext } = await import("../src/server/model-context");
const { getQuestion } = await import("../src/lib/curriculum");
const { chooseDecision } = await import("../src/lib/learning");
const { buildTeachingState } = await import("../src/server/provider");
const { resolveVisualFocus } = await import("../src/server/visual-focus");
const parent = register("QA", `${randomUUID()}@test.local`, "testing-password");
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
  const input = (transcript: string) => ({
    requestId: randomUUID(),
    version: sessionById(s.id).version,
    transcript,
    source: "voice" as const,
  });
  s = converse(child, s.id, input("Why does the amount stay the same?"));
  return {
    child,
    id: s.id,
    input,
    get session() {
      return sessionById(s.id);
    },
  };
}
const steps: TeachingStep[] = [
  {
    speech: "Dividing the pieces does not add or remove any of the amount.",
    board: null,
  },
  {
    speech: "Only the number of pieces changes.",
    board: {
      purpose: "remember_principle",
      actionIds: [],
      note: "Only the number of pieces changes.",
    },
  },
];
function delivery(signal = new AbortController().signal) {
  const packets: { session: LearningSession; delta: string }[] = [];
  return {
    signal,
    packets,
    async onState() {},
    async onSpeech(session: LearningSession, delta: string) {
      packets.push({ session: structuredClone(session), delta });
    },
  };
}
test("each checked step persists speech and drawing together; finalization does not retime earlier actions", async () => {
  const f = setup(),
    d = delivery();
  const next = await streamTutorSpeech(f.child, f.session, d, async (emit) => {
    await emit(steps[0]);
    assert.ok(
      !d.packets[0].session.conversation!.canvasActions!.some(
        (a) => a.type === "writeText",
      ),
    );
    await emit(steps[1]);
    return steps.map((s) => s.speech).join(" ");
  });
  assert.equal(d.packets.length, 3);
  const drawing = d.packets[1].session.conversation!.canvasActions!;
  assert.deepEqual(next.conversation!.canvasActions, drawing);
  assert.equal(
    drawing.find((a) => a.type === "writeText")!.atWord,
    steps[0].speech.split(" ").length + 1,
  );
  assert.equal(next.conversation!.speechStatus, "complete");
  assert.equal(next.attempts, f.session.attempts);
});
test("a receipt caught up to a prefix never marks the next generated sentence as heard", async () => {
  const f = setup(),
    d = delivery();
  await streamTutorSpeech(f.child, f.session, d, async (emit) => {
    await emit(steps[0]);
    deliveredSpeech(f.child, f.id, {
      turnId: f.session.conversation!.turnId,
      spokenText: steps[0].speech,
      interrupted: false,
    });
    await emit(steps[1]);
    return steps.map((s) => s.speech).join(" ");
  });
  assert.equal(
    f.session.teaching!.dialogue!.explanations.at(-1)!.deliveredText,
    steps[0].speech,
  );
  const follow = converse(f.child, f.id, f.input("I still don't understand"));
  assert.ok(
    !follow.conversation!.boardBase?.some((a) => a.type === "writeText"),
  );
});
test("interruption retains only committed prefix, does not append fallback or permit a stale writer", async () => {
  const f = setup(),
    cancelled = new AbortController(),
    d = delivery(cancelled.signal);
  await assert.rejects(
    streamTutorSpeech(f.child, f.session, d, async (emit) => {
      await emit(steps[0]);
      cancelled.abort();
      await emit(steps[1]);
      return "";
    }),
  );
  assert.equal(f.session.conversation!.spokenText, steps[0].speech);
  assert.equal(f.session.conversation!.speechStatus, "interrupted");
  assert.equal(d.packets.length, 1);
  const old = f.session;
  converse(f.child, f.id, f.input("Thanks"));
  await assert.rejects(
    streamTutorSpeech(f.child, old, delivery(), async (emit) => {
      await emit(steps[0]);
      return steps[0].speech;
    }),
    { status: 409 },
  );
});
test("invalid later drawing cannot reach the board or replay the approved prefix", async () => {
  const f = setup(),
    d = delivery();
  const next = await streamTutorSpeech(f.child, f.session, d, async (emit) => {
    await emit(steps[0]);
    await emit({
      ...steps[1],
      board: {
        purpose: "show_relationship",
        actionIds: ["nonexistent"],
        note: null,
      },
    });
    return "";
  });
  assert.equal(next.conversation!.spokenText, steps[0].speech);
  assert.equal(d.packets.filter((p) => p.delta).length, 1);
  assert.ok(
    !next.conversation!.canvasActions!.some((a) =>
      a.id.includes("nonexistent"),
    ),
  );
});
test("an invalid first drawing keeps the authored response and reports fallback honestly", async () => {
  const f = setup(),
    d = delivery();
  const draft = f.session.conversation!.spokenText;
  const next = await streamTutorSpeech(f.child, f.session, d, async (emit) => {
    await emit({
      ...steps[0],
      board: {
        purpose: "show_relationship",
        actionIds: ["invented"],
        note: null,
      },
    });
    return "";
  });
  assert.equal(d.packets.length, 0);
  assert.equal(next.conversation!.spokenText, draft);
  assert.equal(next.teaching!.lastTurnTrace!.quality!.usedFallback, true);
  assert.equal(next.teaching!.dialogue!.explanations.at(-1)!.deliveredText, "");
});
test("text and voice use the same steps; conversation context preserves only delivered earlier explanation", async () => {
  const f = setup();
  await streamTutorSpeech(f.child, f.session, delivery(), async (emit) => {
    for (const step of steps) await emit(step);
    return steps.map((s) => s.speech).join(" ");
  });
  deliveredSpeech(f.child, f.id, {
    turnId: f.session.conversation!.turnId,
    spokenText: steps[0].speech,
    interrupted: true,
  });
  let checked = false;
  const next = await conversationTurn(
    f.child,
    f.id,
    { ...f.input("What do you mean by the amount?"), source: "text" },
    undefined,
    {
      async render(input) {
        const context = speakerContext(input);
        const prior =
          context.state.academicContext.dialogueMemory!.deliveredExplanations.at(
            -1,
          )!;
        assert.equal(prior.heard, steps[0].speech);
        assert.equal(prior.interrupted, true);
        assert.equal(prior.mappings, undefined);
        assert.ok(
          input.responsePlan!.teachingBrief.responseOrder.includes("stop"),
        );
        checked = true;
        return {
          speech: "The amount means how much of the whole is selected.",
          visualDirection: null,
          steps: [
            {
              speech: "The amount means how much of the whole is selected.",
              board: null,
            },
          ],
        };
      },
    },
  );
  assert.equal(checked, true);
  assert.equal(next.conversation!.teachingSteps!.length, 1);
  assert.ok(
    !next.conversation!.canvasActions?.some((a) => a.type === "writeText"),
  );
});

test("returning to an earlier gap preserves its heard explanation across recent tangents", () => {
  const f = setup();
  const state = buildTeachingState(f.session, learnerFor(f.child.id), {
    grade: f.child.grade,
    age: f.child.age,
  });
  const memory = f.session.teaching!.dialogue!;
  const explanation = memory.explanations.at(-1)!;
  state.academicContext!.currentTurnId = "current-draft";
  state.academicContext!.dialogueMemory = {
    ...memory,
    activeGapId: "earlier-gap",
    explanations: [
      {
        ...explanation,
        id: "earlier",
        gapId: "earlier-gap",
        text: "Earlier explanation.",
        deliveredText: "Earlier explanation.",
      },
      ...[1, 2, 3, 4].map((n) => ({
        ...explanation,
        id: `aside-${n}`,
        gapId: `aside-${n}`,
        text: `Tangent ${n}.`,
        deliveredText: `Tangent ${n}.`,
      })),
      {
        ...explanation,
        id: "current-draft",
        text: "Unsent draft.",
        deliveredText: "Unsent draft.",
      },
    ],
  };
  const context = speakerContext({
    draft: "Draft.",
    state,
    intent: "why",
    prohibitedAnswer: f.session.question.answer,
    studentUtterance: "Back to that earlier example.",
    speechProfile: tutorSpeechProfile({
      strategy: f.session.decision.strategyId,
      subject: "Math",
      grade: 4,
      intent: "why",
    }),
  });
  const heard =
    context.state.academicContext.dialogueMemory!.deliveredExplanations;
  assert.equal(heard.length, 3);
  assert.deepEqual(
    heard.map((e) => e.heard),
    ["Earlier explanation.", "Tangent 3.", "Tangent 4."],
  );
});

test("visual inspection is a grounded question, carries only the selected stage and never grades it", async () => {
  const f = setup();
  const s = f.session;
  s.conversation!.canvasActions = fractionTransformation(
    1,
    3,
    2,
    "checked-example",
  );
  saveSession(s);
  const focus = {
    turnId: s.conversation!.turnId,
    actionId: "checked-example-1",
    atWord: 8,
    part: "pieces" as const,
  };
  let called = false;
  const next = await conversationTurn(
    f.child,
    f.id,
    {
      ...f.input("Why did both counts change?"),
      source: "text",
      boardFocus: focus,
    },
    {
      async understand() {
        throw Error("A known board question needs no interpretation call");
      },
    },
    {
      async render(input) {
        const selected = input.state.academicContext!.visualFocus as {
          description: string;
          source: { stage: string };
        };
        assert.match(selected.description, /1\/3 becomes 2\/6/);
        assert.equal(selected.source.stage, "partition");
        assert.equal(input.responsePlan!.dialogue!.mode, "direct_explanation");
        called = true;
        return {
          speech:
            "Every piece is split, including each colored piece, so both counts double.",
          visualDirection: null,
          steps: [
            {
              speech:
                "Every piece is split, including each colored piece, so both counts double.",
              board: null,
            },
          ],
        };
      },
    },
  );
  assert.equal(called, true);
  assert.equal(next.attempts, s.attempts);
  assert.equal(next.question.id, s.question.id);
  assert.ok(
    !next.conversation!.canvasActions?.some(
      (a) => a.type === "showFractionPartition" && a.stage === "count",
    ),
  );
  assert.throws(() => resolveVisualFocus(next, "Why?", focus), { status: 409 });
});

test("visual references reject hidden or invented actions and automatic references omit unheard steps", () => {
  const f = setup(),
    s = f.session;
  s.conversation!.canvasActions = fractionTransformation(
    1,
    3,
    2,
    "checked-example",
    1,
  );
  saveSession(s);
  const base = { turnId: s.conversation!.turnId, atWord: 1 };
  assert.throws(
    () =>
      resolveVisualFocus(s, "Why?", { ...base, actionId: "checked-example-2" }),
    { status: 400 },
  );
  assert.throws(
    () => resolveVisualFocus(s, "Why?", { ...base, actionId: "invented" }),
    { status: 400 },
  );
  assert.throws(
    () =>
      resolveVisualFocus(s, "Why?", {
        ...base,
        actionId: "checked-example-0",
        part: "electrons",
      }),
    { status: 400 },
  );
  assert.throws(
    () =>
      resolveVisualFocus(s, "Why?", {
        ...base,
        actionId: "checked-example-0",
        atWord: 9,
      }),
    { status: 400 },
  );
  assert.equal(resolveVisualFocus(s, "Why did this change?"), undefined);
  assert.equal(
    resolveVisualFocus(s, "2/4 because both counts change"),
    undefined,
  );
  s.conversation!.canvasActions.push({
    type: "writeText",
    id: "later-note",
    owner: "tutor",
    atWord: 2,
    text: "A brief reminder.",
    style: "note",
  });
  deliveredSpeech(f.child, f.id, {
    turnId: s.conversation!.turnId,
    spokenText: s.conversation!.spokenText ?? s.conversation!.text,
    interrupted: false,
  });
  assert.equal(
    resolveVisualFocus(s, "Why did both counts change?")!.source.type,
    "showFractionPartition",
  );
});

test("another worked example changes its checked content rather than repeating the earlier one", () => {
  const f = setup();
  const first = converse(f.child, f.id, {
    ...f.input("Show me a separate worked example."),
    source: "text",
  });
  const second = converse(f.child, f.id, {
    ...f.input("Show me another worked example."),
    source: "text",
  });
  assert.ok(first.teaching!.dialogue!.plan!.example);
  assert.ok(second.teaching!.dialogue!.plan!.example);
  assert.notEqual(
    first.teaching!.dialogue!.plan!.example!.prompt,
    second.teaching!.dialogue!.plan!.example!.prompt,
  );
  assert.equal(first.question.id, second.question.id);
  assert.equal(first.attempts, second.attempts);
});
