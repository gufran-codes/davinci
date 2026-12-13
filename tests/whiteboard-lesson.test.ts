import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { whiteboardRequest } from "../src/lib/conversation/whiteboard-request";
import { interpretStudentTurn } from "../src/lib/conversation/student-dialogue";
import {
  boardNote,
  prepareBoardLesson,
  requestedBoardStep,
} from "../src/lib/teaching/board-lesson";
import { getQuestion } from "../src/lib/curriculum";
import { compileTeachingSteps } from "../src/lib/teaching/teaching-step";
import type { ConversationPresentation } from "../src/lib/teaching/types";
process.env.DATABASE_PATH = path.join(
  mkdtempSync(path.join(tmpdir(), "board-lesson-")),
  "test.sqlite",
);
process.env.OPENAI_API_KEY = "";
const { register } = await import("../src/server/auth");
const { createChild, saveSession, sessionById } =
  await import("../src/server/repository");
const { startSession } = await import("../src/server/orchestrator");
const { greeting, converse } = await import("../src/server/conversation");
const { conversationTurn } = await import("../src/server/understanding");
const { streamTutorSpeech } =
  await import("../src/server/voice/streaming-speech");
const parent = register(
  "Board QA",
  `${randomUUID()}@test.local`,
  "testing-password",
);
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
  saveSession(s);
  greeting(child, s.id);
  return {
    child,
    id: s.id,
    get session() {
      return sessionById(s.id);
    },
    input: (transcript: string) => ({
      requestId: randomUUID(),
      version: sessionById(s.id).version,
      transcript,
      source: "text" as const,
    }),
  };
}
test("explicit board requests and negations are distinguished from merely mentioning a board", () => {
  for (const text of [
    "Teach me on the whiteboard",
    "Can you explain this using a diagram?",
    "Write the solution on the white board",
    "Show me on the same diagram",
    "I don't understand, can you explain on the whiteboard?",
  ])
    assert.equal(whiteboardRequest(text), "requested", text);
  for (const text of [
    "Don't draw a diagram",
    "Explain without the whiteboard",
    "No need to use the board",
  ])
    assert.equal(whiteboardRequest(text), "declined", text);
  assert.equal(whiteboardRequest("The whiteboard is nice"), undefined);
});
test("request is direct teaching; compound letters and answer contents still get assessed", () => {
  const f = setup();
  const request = interpretStudentTurn(
    "Teach me on the whiteboard",
    f.session,
    "text",
  );
  assert.equal(request.intent, "why");
  assert.equal(request.dialogue?.request?.kind, "explain");
  for (const claim of ["B", "2/4"]) {
    const compound = interpretStudentTurn(
      `${claim}, but explain it on the whiteboard`,
      f.session,
      "text",
    );
    assert.equal(compound.answer, "2/4");
    assert.equal(compound.intent, "answer");
    assert.ok(compound.dialogue?.request);
  }
});
test("whiteboard teaching creates useful steps without changing task or attempts; request does not persist", () => {
  const f = setup(),
    before = f.session;
  const next = converse(f.child, f.id, f.input("Teach me on the whiteboard"));
  assert.equal(next.question.id, before.question.id);
  assert.equal(next.attempts, before.attempts);
  assert.equal(next.teaching?.dialogue?.plan?.mode, "direct_explanation");
  assert.equal(next.teaching?.dialogue?.plan?.questionPolicy, "none");
  assert.ok(next.conversation?.boardLesson);
  assert.ok(
    next.conversation!.canvasActions!.some((a) => a.type === "writeText"),
  );
  assert.ok(
    next.conversation!.canvasActions!.some(
      (a) => a.type === "showFractionBars",
    ),
  );
  assert.ok(
    !next.conversation!.canvasActions!.some(
      (a) => "text" in a && a.text === before.question.prompt,
    ),
  );
  assert.ok(!next.teaching?.revealedAnswer);
  const after = converse(f.child, f.id, f.input("Thanks"));
  assert.equal(after.teaching?.dialogue?.plan?.boardRequested, false);
  assert.equal(after.conversation?.boardLesson, undefined);
});
test("whiteboard is not a shortcut around reveal access or a new failed attempt", () => {
  const f = setup(),
    before = f.session;
  const next = converse(
    f.child,
    f.id,
    f.input("Show me the answer on the whiteboard"),
  );
  assert.equal(next.attempts, before.attempts);
  assert.equal(next.question.id, before.question.id);
  assert.ok(!next.teaching?.revealedAnswer);
  assert.ok(!next.conversation?.boardLesson);
});
test("authorized solution becomes a checked diagram sequence, not a pasted prompt", () => {
  const q = getQuestion("equivalent_fractions", 0);
  const p = {
    turnId: randomUUID(),
    text: q.explanation,
    spokenText: q.explanation,
    cues: [],
    canvasActions: [],
    intent: "reveal",
    canAnswer: false,
  } as unknown as ConversationPresentation;
  prepareBoardLesson(p, q, { solutionAllowed: true });
  assert.equal(p.teachingSteps?.length, 3);
  assert.equal(
    p.canvasActions?.filter((a) => a.type === "showFractionPartition").length,
    3,
  );
  assert.ok(
    p.teachingSteps?.every((step) => step.board?.actionIds.length === 1),
  );
  assert.match(p.spokenText!, /same amount/);
  assert.ok(!p.spokenText!.includes(q.prompt));
  const transfer = getQuestion("equivalent_fractions", 1, true);
  const triple: ConversationPresentation = {
    ...p,
    canvasActions: [],
    boardBase: [],
    text: transfer.explanation,
    spokenText: transfer.explanation,
  };
  prepareBoardLesson(triple, transfer, { solutionAllowed: true });
  assert.ok(
    triple.canvasActions?.some(
      (a) => a.type === "showFractionPartition" && a.factor === 3,
    ),
  );
  assert.ok(triple.spokenText?.includes(transfer.answer));
});
test("checked correct answer plus board doubt keeps the explanation tied to the answered task", () => {
  const f = setup(),
    before = f.session;
  const next = converse(
    f.child,
    f.id,
    f.input("B, but explain it on the whiteboard"),
  );
  assert.equal(next.conversation?.assessment?.correct, true);
  assert.equal(next.conversation?.boardQuestionId, before.question.id);
  assert.equal(next.conversation?.boardLesson?.scope, "current");
  assert.match(next.conversation!.spokenText!, /correct/);
  assert.ok(
    next.conversation!.canvasActions!.some(
      (a) => a.type === "showFractionPartition",
    ),
  );
  const shown = next.conversation!.canvasActions!.findLast(
    (a) => a.type === "showFractionPartition",
  )!;
  const follow = converse(f.child, f.id, {
    ...f.input("Why did both counts change on this diagram?"),
    boardFocus: {
      turnId: next.conversation!.turnId,
      actionId: shown.id,
      atWord: 1000,
      part: "pieces",
    },
  });
  assert.equal(follow.question.id, next.question.id);
  assert.equal(follow.conversation?.boardQuestionId, before.question.id);
  assert.equal(
    follow.teaching?.dialogue?.plan?.focusQuestion.id,
    before.question.id,
  );
  assert.equal(follow.attempts, next.attempts);
});
test("notes reject filler, copied prompts, questions, and unsupported truncation", () => {
  const q = getQuestion("equivalent_fractions", 0);
  assert.equal(boardNote(q.prompt, q), undefined);
  assert.equal(boardNote("Great question, let's look here.", q), undefined);
  assert.equal(boardNote("What can you see now?", q), undefined);
  assert.equal(boardNote("a ".repeat(100), q), undefined);
  const step = requestedBoardStep(
    { speech: "The amount stays the same.", board: null },
    q,
  );
  assert.equal(step.board?.note, step.speech);
  const actions = compileTeachingSteps({
    steps: [step],
    candidates: [],
    base: [
      {
        type: "showFractionBar",
        id: "old",
        owner: "tutor",
        atWord: 0,
        numerator: 1,
        denominator: 2,
      },
    ],
    question: q,
    turnId: "test",
    canDraw: true,
    preserveExisting: true,
  });
  assert.ok(!actions.some((a) => a.type === "clearTutorLayer"));
});
test("typed and progressive voice both write useful checked sentences when the model omits a board note", async () => {
  const f = setup();
  const speech = "Splitting a piece changes its size, not the total amount.";
  const next = await conversationTurn(
    f.child,
    f.id,
    f.input("Teach me on the whiteboard"),
    undefined,
    {
      async render() {
        return {
          speech,
          visualDirection: null,
          steps: [{ speech, board: null }],
        };
      },
    },
  );
  assert.ok(
    next.conversation!.canvasActions!.some(
      (a) => a.type === "writeText" && a.text === speech,
    ),
  );
  const g = setup();
  const draft = converse(g.child, g.id, g.input("Teach me on the whiteboard"));
  const streamed = await streamTutorSpeech(
    g.child,
    draft,
    {
      signal: new AbortController().signal,
      async onState() {},
      async onSpeech() {},
    },
    async (emit) => {
      await emit({ speech, board: null });
      return speech;
    },
  );
  assert.equal(streamed.conversation?.speechStatus, "complete");
  assert.ok(
    streamed.conversation!.canvasActions!.some(
      (a) => a.type === "writeText" && a.text === speech,
    ),
  );
});
