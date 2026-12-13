import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { randomUUID } from "node:crypto";
import type { LearningSession } from "../src/lib/types";
import type {
  TeachingStep,
  TutorMoveChoice,
} from "../src/lib/teaching/teaching-step";
import type { ConversationSpeaker } from "../src/server/understanding";
process.env.DATABASE_PATH = path.join(
  mkdtempSync(path.join(tmpdir(), "davinci-moves-")),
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
const { getQuestion } = await import("../src/lib/curriculum");
const { chooseDecision } = await import("../src/lib/learning");
const { responsePlan, responseQuality } =
  await import("../src/lib/conversation/grounding");
const { closedTeachingSteps, streamedMove } =
  await import("../src/lib/conversation/teaching-step-stream");

const parent = register("QA", `${randomUUID()}@test.local`, "testing-password");
/** Grade 4: "Which fraction is equal to 1/2?" (answer 2/4). */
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
  source: "text" as const,
});
const plan = (id: string) => sessionById(id).teaching!.dialogue!.plan!;
/** A fake tutor model that answers every render with these replies in turn. */
function speaker(
  replies: { move: TutorMoveChoice; steps: TeachingStep[] }[],
  seen: Parameters<ConversationSpeaker["render"]>[0][] = [],
): ConversationSpeaker {
  let i = 0;
  return {
    async render(request) {
      seen.push(request);
      const reply = replies[Math.min(i++, replies.length - 1)];
      return {
        speech: reply.steps.map((s) => s.speech).join(" "),
        visualDirection: null,
        steps: reply.steps,
        move: reply.move,
      };
    },
  };
}
const say = (...lines: string[]): TeachingStep[] =>
  lines.map((speech) => ({ speech, board: null }));
const checkReply = {
  move: "check_understanding" as const,
  steps: say(
    "A half can be cut into smaller equal pieces without changing its size.",
    "If you cut one half into two equal pieces, what are those pieces called?",
  ),
};

test("after a wrong answer the tutor may choose its move; a teaching move counts as help", async () => {
  const f = setup();
  const before = sessionById(f.id);
  const next = await conversationTurn(
    f.child,
    f.id,
    input(f.id, "1/4"),
    undefined,
    speaker([
      {
        move: "direct_explanation",
        steps: say(
          "A quarter is smaller than a half, because the whole is cut into more pieces.",
        ),
      },
    ]),
  );
  assert.equal(next.conversation!.assessment?.correct, false);
  const p = plan(f.id);
  assert.equal(p.mode, "direct_explanation");
  assert.equal(p.ledByModel, true);
  assert.equal(responsePlan(next).dialogue?.questionPolicy, "none");
  assert.ok(next.assistance >= 1, "chosen help is recorded as assistance");
  const ledger = next.teaching!.assistanceLedger;
  assert.ok(ledger.length > before.teaching!.assistanceLedger.length);
});

test("a move outside the allowed list is repaired once, then the plan stands", async () => {
  const f = setup();
  const seen: Parameters<ConversationSpeaker["render"]>[0][] = [];
  // A plain correct answer: code acknowledges and moves on; no tutor choice.
  const s = sessionById(f.id);
  s.teaching!.dialogue = {
    preference: "explain",
    gaps: [],
    explanations: [],
  };
  saveSession(s);
  await conversationTurn(
    f.child,
    f.id,
    input(f.id, "I don't get why the amount stays the same, just explain it"),
    undefined,
    speaker(
      [
        checkReply,
        {
          move: "follow_plan",
          steps: say(
            "Cutting every piece in two makes more pieces, but the shaded amount stays the same.",
          ),
        },
      ],
      seen,
    ),
  );
  const allowed = seen[0].responsePlan!.dialogue!.allowedMoves!;
  assert.ok(!allowed.includes("check_understanding"), "explain preference");
  assert.ok(!allowed.includes("hint"));
  assert.equal(seen.length, 2);
  assert.ok(seen[1].correction!.checks.includes("move_not_allowed"));
  assert.match(seen[1].correction!.instruction, /allowedMoves/);
  assert.notEqual(plan(f.id).mode, "check_understanding");
  assert.equal(sessionById(f.id).teaching!.dialogue!.probe, undefined);
});

test("the tutor's own check question is remembered, and the reply is never graded", async () => {
  const f = setup();
  const s1 = await conversationTurn(
    f.child,
    f.id,
    input(f.id, "1/4"),
    undefined,
    speaker([checkReply]),
  );
  const probe = s1.teaching!.dialogue!.probe!;
  assert.equal(probe.question, checkReply.steps[1].speech);
  assert.equal(s1.teaching!.dialogue!.probeStreak, 1);
  const attempts = s1.attempts;
  const seen: Parameters<ConversationSpeaker["render"]>[0][] = [];
  // "2/4" is the task's answer, but here it answers the tutor's question.
  const s2 = await conversationTurn(
    f.child,
    f.id,
    input(f.id, "quarters, so 2/4"),
    undefined,
    speaker(
      [
        {
          move: "practice",
          steps: say(
            "Yes, two quarters fill exactly one half.",
            responsePlan(s1).task.focus.prompt,
          ),
        },
      ],
      seen,
    ),
  );
  assert.equal(s2.attempts, attempts, "no attempt was used");
  assert.equal(s2.conversation!.assessment, undefined, "nothing was graded");
  assert.equal(s2.question.id, s1.question.id, "the task did not advance");
  assert.deepEqual(seen[0].responsePlan!.dialogue!.probe, {
    question: probe.question,
    reply: "quarters, so 2/4",
  });
  assert.equal(s2.teaching!.dialogue!.probe, undefined);
  assert.equal(s2.conversation!.teachingMove, "return_to_task");
  const focus = responsePlan(s1).task.focus.prompt;
  assert.notEqual(focus, probe.question, "the check question is not the task");
  assert.ok(
    (s2.conversation!.spokenText ?? "").endsWith(focus),
    "practice asks the task again",
  );
  // Now an answer to the task is graded as usual.
  const s3 = converse(f.child, f.id, input(f.id, "2/4"));
  assert.equal(s3.conversation!.assessment?.correct, true);
});

test("a displayed choice or 'my answer is' after a check question is still a task answer", async () => {
  const f = setup();
  await conversationTurn(
    f.child,
    f.id,
    input(f.id, "1/4"),
    undefined,
    speaker([checkReply]),
  );
  const s = converse(f.child, f.id, input(f.id, "my answer is 2/4"));
  assert.equal(s.conversation!.assessment?.correct, true);
});

test("offline, a reply to a check question returns neutrally to the task", async () => {
  const f = setup();
  const s1 = await conversationTurn(
    f.child,
    f.id,
    input(f.id, "1/4"),
    undefined,
    speaker([checkReply]),
  );
  const s2 = converse(f.child, f.id, input(f.id, "they are quarters"));
  assert.equal(s2.attempts, s1.attempts);
  assert.match(
    s2.conversation!.spokenText ?? "",
    /^Thanks for explaining your thinking\./,
  );
  assert.ok(
    (s2.conversation!.spokenText ?? "").includes(
      responsePlan(s1).task.focus.prompt,
    ),
  );
});

test("check questions must be one real question at the end, never the task", async () => {
  const f = setup();
  const s = converse(f.child, f.id, input(f.id, "1/4"));
  const asCheck = structuredClone(s) as LearningSession;
  asCheck.teaching!.dialogue!.plan!.mode = "check_understanding";
  const q = (text: string) => responseQuality(asCheck, text);
  assert.deepEqual(
    q(
      "A half can be cut into equal pieces. What are those pieces called?",
    ).filter((c) => c.includes("check_question")),
    [],
  );
  assert.ok(
    q("Halves can be cut. Does that make sense?").includes(
      "weak_check_question",
    ),
  );
  assert.ok(
    q(`Halves can be cut. ${s.question.prompt}`).includes(
      "weak_check_question",
    ),
  );
  assert.ok(
    q("What is a half? What is a quarter?").includes("check_question_shape"),
  );
  assert.ok(
    q("A half can be cut into equal pieces.").includes("check_question_shape"),
  );
});

test("at most two check questions in a row; independent checks stay unassisted", async () => {
  const f = setup();
  let s = await conversationTurn(
    f.child,
    f.id,
    input(f.id, "1/4"),
    undefined,
    speaker([checkReply]),
  );
  s = await conversationTurn(
    f.child,
    f.id,
    input(f.id, "halves"),
    undefined,
    speaker([
      {
        ...checkReply,
        steps: say(
          "Look again at how many pieces fill one half.",
          "How many quarters fit inside one half?",
        ),
      },
    ]),
  );
  assert.equal(s.teaching!.dialogue!.probeStreak, 2);
  converse(f.child, f.id, input(f.id, "two"));
  assert.ok(!plan(f.id).allowedMoves!.includes("check_understanding"));

  const g = setup();
  const independent = sessionById(g.id);
  independent.teaching!.activeIndependentCheck = {
    conceptId: independent.question.conceptId,
    sourceQuestionId: "earlier",
    strategy: independent.decision.strategy,
    supportLevel: 7,
    dueAfterStep: independent.step,
    questionId: independent.question.id,
  };
  saveSession(independent);
  converse(g.child, g.id, input(g.id, "1/4"));
  assert.deepEqual(plan(g.id).allowedMoves, []);
});

test("a streamed reply declares its move first and is checked against it", async () => {
  const snapshot =
    '{"questionId":"q","strategyId":"s","move":"check_understanding","steps":[{"speech":"One.","board":null},';
  assert.equal(streamedMove(snapshot), "check_understanding");
  assert.equal(
    closedTeachingSteps(snapshot, { questionId: "q", strategyId: "s" }).length,
    1,
  );

  const f = setup();
  const s = converse(f.child, f.id, input(f.id, "1/4"));
  const packets: string[] = [];
  const next = await streamTutorSpeech(
    f.child,
    s,
    {
      signal: new AbortController().signal,
      async onState() {},
      async onSpeech(_: LearningSession, delta: string) {
        packets.push(delta);
      },
    },
    async (emit) => {
      for (const step of checkReply.steps) await emit(step, checkReply.move);
      return checkReply.steps.map((x) => x.speech).join(" ");
    },
  );
  assert.equal(next.conversation!.speechStatus, "complete");
  assert.equal(plan(f.id).mode, "check_understanding");
  assert.equal(
    next.teaching!.dialogue!.probe?.question,
    checkReply.steps[1].speech,
  );
});
