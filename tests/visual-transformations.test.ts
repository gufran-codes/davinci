import { test } from "node:test";
import assert from "node:assert/strict";
import {
  animateSourceActions,
  balanceExample,
  fractionTransformation,
} from "../src/lib/teaching/visual-transformations";
import {
  boardCandidates,
  compileTeachingSteps,
  type TeachingStep,
} from "../src/lib/teaching/teaching-step";
import {
  canvasActionSchema,
  fractionSequence,
  type CanvasAction,
} from "../src/lib/teaching/whiteboard";
import { describeVisual } from "../src/lib/teaching/visual-reference";
import { getQuestion } from "../src/lib/curriculum";
import { visibleWhiteboardActions } from "../src/lib/teaching/whiteboard-playback";

test("fraction transformations preserve amount and reject improper or unreadable source pairs", () => {
  for (let d = 2; d <= 12; d++)
    for (let n = 1; n < d; n++) {
      const frames = fractionTransformation(n, d, 2, "fraction");
      assert.equal(frames.length, 3);
      for (const f of frames) {
        assert.ok(canvasActionSchema.safeParse(f).success);
        assert.ok(f.type === "showFractionPartition");
        assert.equal(
          n / d,
          (f.numerator * f.factor) / (f.denominator * f.factor),
        );
      }
    }
  assert.deepEqual(fractionTransformation(3, 2, 2, "bad"), []);
  assert.deepEqual(fractionTransformation(1, 12, 4, "crowded"), []);
  const scene = animateSourceActions(fractionSequence(1, 2));
  assert.equal(
    scene.filter((a) => a.type === "showFractionPartition").length,
    3,
  );
  assert.ok(!scene.some((a) => a.type === "showFractionBar"));
  const wrongPair: CanvasAction[] = [
    {
      type: "showFractionBar",
      id: "a",
      owner: "tutor",
      atWord: 0,
      numerator: 1,
      denominator: 2,
    },
    {
      type: "showFractionBar",
      id: "b",
      owner: "tutor",
      atWord: 8,
      numerator: 3,
      denominator: 4,
    },
  ];
  assert.deepEqual(animateSourceActions(wrongPair), wrongPair);
  const unrelated: CanvasAction = {
    type: "compareFractions",
    id: "comparison",
    owner: "tutor",
    atWord: 20,
    left: { numerator: 1, denominator: 4 },
    right: { numerator: 3, denominator: 4 },
  };
  assert.ok(
    animateSourceActions([...fractionSequence(1, 2), unrelated]).some(
      (a) => a.id === unrelated.id,
    ),
  );
});

test("transformations require distinct ordered spoken steps; neither future counts nor solution can appear early", () => {
  const candidates = fractionTransformation(1, 2, 2, "fraction");
  const steps: TeachingStep[] = [
    {
      speech: "One half of this whole is colored.",
      board: {
        purpose: "show_relationship",
        actionIds: [candidates[0].id],
        note: null,
      },
    },
    {
      speech: "We split every piece into two.",
      board: {
        purpose: "work_step",
        actionIds: [candidates[1].id],
        note: null,
      },
    },
    {
      speech: "Two of four pieces cover the same area.",
      board: {
        purpose: "remember_principle",
        actionIds: [candidates[2].id],
        note: null,
      },
    },
  ];
  const input = {
    steps,
    candidates,
    base: [],
    question: getQuestion("equivalent_fractions", 0),
    turnId: "turn",
    canDraw: true,
  };
  const actions = compileTeachingSteps(input);
  assert.equal(visibleWhiteboardActions(actions, 1).length, 1);
  assert.match(
    describeVisual(visibleWhiteboardActions(actions, 1)[0])!,
    /1\/2/,
  );
  assert.doesNotMatch(
    describeVisual(visibleWhiteboardActions(actions, 1)[0])!,
    /2\/4/,
  );
  assert.throws(() => compileTeachingSteps({ ...input, steps: [steps[2]] }));
  assert.throws(() =>
    compileTeachingSteps({
      ...input,
      steps: [
        {
          ...steps[0],
          board: { ...steps[0].board!, actionIds: candidates.map((a) => a.id) },
        },
      ],
    }),
  );
});

test("balance transformations are checked against the separate authored example", () => {
  const q = getQuestion("g7_math_two_step_equations", 1);
  const actions = balanceExample(q);
  assert.equal(actions.length, 3);
  const final = actions.at(-1)!;
  assert.ok(final.type === "showBalanceEquation");
  assert.equal(
    (final.total - final.constant) / final.coefficient,
    Number(q.answer),
  );
  assert.match(describeVisual(final)!, /both sides/i);
  assert.deepEqual(balanceExample({ ...q, answer: "999" }), []);
  assert.deepEqual(
    balanceExample({ ...q, prompt: "Solve 5x + 2 = 2x + 11." }),
    [],
  );
});

test("particle focus uses known counts and source highlighting cannot invent a quote", () => {
  const atom: CanvasAction = {
    type: "showAtomModel",
    id: "atom",
    owner: "tutor",
    atWord: 0,
    protons: 8,
    electrons: null,
    neutrons: null,
  };
  const candidates = boardCandidates([atom]);
  assert.equal(candidates.length, 4);
  const step: TeachingStep = {
    speech: "Electrons are outside the nucleus.",
    board: {
      purpose: "show_relationship",
      actionIds: ["atom-electrons"],
      note: null,
    },
  };
  const input = {
    steps: [step],
    candidates,
    base: [],
    question: getQuestion("g10_science_atoms", 0),
    turnId: "turn",
    canDraw: true,
  };
  const actions = compileTeachingSteps(input);
  assert.match(
    describeVisual(actions.at(-1)!, undefined, actions)!,
    /count is not given/,
  );
  const card: CanvasAction = {
    type: "showEvidenceCard",
    id: "e",
    groupId: "e",
    owner: "tutor",
    atWord: 0,
    heading: "Source",
    text: "The narrator kept the letter.",
    highlights: ["kept the letter"],
    layout: "evidence",
  };
  const source = animateSourceActions([card]);
  assert.deepEqual((source[0] as typeof card).highlights, []);
  assert.ok(source[1].atWord > source[0].atWord);
  assert.throws(() =>
    compileTeachingSteps({
      ...input,
      candidates: [
        card,
        {
          type: "highlightEvidence",
          id: "fake",
          targetId: "e",
          owner: "tutor",
          atWord: 2,
          quote: "invented",
        },
      ],
      steps: [{ ...step, board: { ...step.board!, actionIds: ["fake"] } }],
    }),
  );
});
