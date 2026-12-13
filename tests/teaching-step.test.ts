import { test } from "node:test";
import assert from "node:assert/strict";
import { closedTeachingSteps } from "../src/lib/conversation/teaching-step-stream";
import {
  compileTeachingSteps,
  type TeachingStep,
} from "../src/lib/teaching/teaching-step";
import { visibleWhiteboardActions } from "../src/lib/teaching/whiteboard-playback";
import { getQuestion } from "../src/lib/curriculum";
import type { CanvasAction } from "../src/lib/teaching/whiteboard";
import { SpeechProgress } from "../src/components/voice/speech-progress";
import { completeSpeechChunk } from "../src/lib/conversation/speech-chunks";

test("streamed steps are complete sentences, not delayed paragraphs or broken decimals", () => {
  assert.equal(
    completeSpeechChunk("A separate example uses 1.5 liters."),
    true,
  );
  assert.equal(completeSpeechChunk("First sentence. Another sentence."), false);
  assert.equal(completeSpeechChunk("An unfinished thought"), false);
  const question = "Read this example. Which value fits?";
  assert.equal(completeSpeechChunk(question, question), true);
});

const identity = { questionId: "q", strategyId: "s" };
const steps: TeachingStep[] = [
  { speech: 'Keep the "whole" unchanged.', board: null },
  {
    speech: "The amount stays the same.",
    board: {
      purpose: "remember_principle",
      actionIds: [],
      note: "The amount stays the same.",
    },
  },
];
test("stream parser accepts only complete teaching objects, with escaping and task identity", () => {
  const encoded = JSON.stringify({ ...identity, steps });
  for (let i = 0; i <= encoded.length; i++) {
    const parsed = closedTeachingSteps(encoded.slice(0, i), identity);
    assert.deepEqual(parsed, steps.slice(0, parsed.length));
    if (parsed.length === 2)
      assert.ok(encoded.slice(0, i).includes(JSON.stringify(steps[1]) + "]"));
  }
  assert.deepEqual(closedTeachingSteps(encoded, identity), steps);
  assert.throws(() =>
    closedTeachingSteps(encoded, { ...identity, questionId: "other" }),
  );
  assert.throws(() =>
    closedTeachingSteps(
      JSON.stringify({
        ...identity,
        steps: [{ speech: "Okay.", board: { purpose: "execute_code" } }],
      }),
      identity,
    ),
  );
});

const base: CanvasAction[] = [
  {
    type: "writeText",
    id: "old",
    owner: "tutor",
    atWord: 0,
    text: "Earlier checked explanation",
    style: "note",
  },
];
const candidates: CanvasAction[] = [
  {
    type: "drawDiagramNode",
    id: "a",
    owner: "tutor",
    atWord: 0,
    diagramId: "d",
    title: "Checked relation",
    label: "Source",
  },
  {
    type: "drawDiagramNode",
    id: "b",
    owner: "tutor",
    atWord: 2,
    diagramId: "d",
    title: "Checked relation",
    label: "Destination",
  },
  {
    type: "connectDiagramNodes",
    id: "link",
    owner: "tutor",
    atWord: 5,
    diagramId: "d",
    fromId: "a",
    toId: "b",
  },
];
const input = {
  steps,
  candidates,
  base,
  question: getQuestion("equivalent_fractions", 0),
  turnId: "turn",
  canDraw: true,
};
test("no visual is the default and notes start at their spoken step, not on packet arrival", () => {
  assert.deepEqual(compileTeachingSteps({ ...input, steps: [steps[0]] }), base);
  const actions = compileTeachingSteps(input);
  assert.deepEqual(visibleWhiteboardActions(actions, 0), base);
  assert.deepEqual(visibleWhiteboardActions(actions, 4), base);
  assert.equal(visibleWhiteboardActions(actions, 5)[0].id, "turn:note:1");
  assert.ok(!actions.some((a) => a.type === "drawDiagramNode"));
  assert.throws(() => compileTeachingSteps({ ...input, canDraw: false }));
  assert.throws(() =>
    compileTeachingSteps({
      ...input,
      steps: [
        {
          speech: "It stays unchanged.",
          board: {
            purpose: "remember_principle",
            actionIds: [],
            note: "Invented note not in the sentence",
          },
        },
      ],
    }),
  );
});
test("selected source arrows bring their nodes; invented actions and missing dependencies are rejected", () => {
  const step: TeachingStep = {
    speech: "This source connects to the destination.",
    board: { purpose: "show_relationship", actionIds: ["link"], note: null },
  };
  const actions = compileTeachingSteps({ ...input, steps: [step] });
  const visible = visibleWhiteboardActions(actions, 1);
  assert.deepEqual(
    visible.map((a) => a.type),
    ["drawDiagramNode", "drawDiagramNode", "connectDiagramNodes"],
  );
  assert.throws(() =>
    compileTeachingSteps({
      ...input,
      steps: [step],
      candidates: candidates.slice(1),
    }),
  );
  assert.throws(() =>
    compileTeachingSteps({
      ...input,
      steps: [{ ...step, board: { ...step.board!, actionIds: ["invented"] } }],
    }),
  );
});
test("speech progress remains monotonic as steps arrive and ignores cancelled tails", () => {
  const progress = new SpeechProgress();
  progress.reset("turn", steps[0].speech);
  progress.start();
  const first = progress.update([{ id: "first", text: steps[0].speech }]);
  progress.reset("turn", steps.map((s) => s.speech).join(" "));
  assert.equal(progress.update([]), first);
  progress.stop(true);
  assert.equal(progress.update([{ id: "tail", text: steps[1].speech }]), null);
  assert.equal(progress.finish("turn", 999), null);
});
