import type { ConversationPresentation } from "./types";
import type { Question } from "../types";
import type { TeachingStep } from "./teaching-step";
import { compileTeachingSteps } from "./teaching-step";
import { speechWords } from "./response-budget";
import { workedExampleActions } from "./scene-plan";
import { visualActionSequence } from "./whiteboard";
import { atomicModel } from "./atomic-model";

function transformationLesson(
  actions: NonNullable<ConversationPresentation["canvasActions"]>,
): TeachingStep[] | undefined {
  const frames = actions.filter(
    (a) =>
      a.type === "showFractionPartition" || a.type === "showBalanceEquation",
  );
  if (frames.length !== 3 || new Set(frames.map((a) => a.sceneId)).size !== 1)
    return;
  return frames.map((a) => {
    let speech: string;
    if (a.type === "showFractionPartition") {
      const { numerator: n, denominator: d, factor: f } = a;
      speech =
        a.stage === "whole"
          ? `The whole has ${d} equal pieces, with ${n} colored.`
          : a.stage === "partition"
            ? `Split every piece into ${f} smaller pieces without adding or removing any colored area.`
            : `There are now ${n * f} colored pieces out of ${d * f}, so ${n}/${d} and ${n * f}/${d * f} name the same amount.`;
    } else {
      const { coefficient: c, constant: b, total: t } = a;
      speech =
        a.stage === "given"
          ? `The equation ${c}x + ${b} = ${t} says both sides have equal value.`
          : a.stage === "subtract"
            ? `Subtract ${b} from both sides to keep them equal, leaving ${c}x = ${t - b}.`
            : `Divide both sides by ${c} to find one group: x = ${(t - b) / c}.`;
    }
    return {
      speech,
      board: { purpose: "work_step", actionIds: [a.id], note: null },
    };
  });
}

/** The board is another delivery channel for checked speech, never a second
 * ungrounded answer generator. Keep a complete clause, not a clipped paragraph. */
export function boardNote(
  speech: string,
  question: Question,
): string | undefined {
  const clauses = speech.split(/(?<=[.!;:])\s+/);
  return clauses.find(
    (text) =>
      text.length <= 160 &&
      speechWords(text) >= 4 &&
      !/[?]/.test(text) &&
      !question.prompt.includes(text) &&
      !/\b(?:let['’]s|look (?:at|here)|see what|try again|well done|great question|i (?:will|can)|next question|attempts? left|before (?:i|we) reveal)\b/i.test(
        text,
      ),
  );
}

/** Deterministic, identical behavior for typed and streamed model steps. A useful
 * spoken statement can be written even if the model omits its optional note. */
export function requestedBoardStep(
  step: TeachingStep,
  question: Question,
): TeachingStep {
  if (step.board) return step;
  const note = boardNote(step.speech, question);
  return note
    ? { ...step, board: { purpose: "remember_principle", actionIds: [], note } }
    : step;
}

/** Offline/provider-failure path. Only already-checked speech and curriculum
 * representations are eligible. Solving the current task needs explicit access. */
export function prepareBoardLesson(
  p: ConversationPresentation,
  question: Question,
  options: {
    example?: Question;
    solutionAllowed: boolean;
  },
) {
  p.boardLesson = {
    title: options.example
      ? "A separate worked example"
      : p.assessment?.correct
        ? "Why your answer works"
        : "Let’s work through the idea",
    scope: options.example ? "example" : "current",
    requested: true,
  };
  if (options.solutionAllowed && !options.example)
    p.canvasActions = workedExampleActions(question);
  // The assessment's given diagram is safe; its computed solution is not.
  if (!p.canvasActions?.length && !p.boardBase?.length) {
    const atom = atomicModel(question);
    p.canvasActions = atom
      ? [atom]
      : visualActionSequence(
          question.visuals.filter((v) => v.type !== "passage"),
        );
  }
  const candidates = (p.canvasActions ?? []).filter(
    (a) =>
      !["clearCanvas", "clearTutorLayer", "writeText", "addText"].includes(
        a.type,
      ),
  );
  const modelLesson =
    (options.solutionAllowed || options.example) &&
    transformationLesson(candidates);
  if (modelLesson) {
    if (p.assessment?.correct)
      modelLesson.unshift({ speech: "That’s correct.", board: null });
    if (options.example)
      modelLesson.unshift({
        speech: "Here is a separate example.",
        board: null,
      });
    p.spokenText = modelLesson.map((step) => step.speech).join(" ");
    p.teachingSteps = modelLesson;
    p.canvasActions = compileTeachingSteps({
      steps: modelLesson,
      candidates,
      base: p.boardBase ?? [],
      question,
      turnId: p.turnId,
      canDraw: true,
    });
    p.cues = [];
    return;
  }
  const steps = (p.spokenText ?? p.text)
    .split(/(?<=[.!?])\s+/)
    .filter(Boolean)
    .slice(0, 16)
    .map((speech): TeachingStep =>
      requestedBoardStep({ speech, board: null }, question),
    );
  // The draft's approved representations retain their source timing. New notes
  // follow the sentence that explains them; no prompt is pasted onto the board.
  const notes = compileTeachingSteps({
    steps,
    candidates: [],
    base: [],
    question,
    turnId: p.turnId,
    canDraw: true,
  }).filter((a) => a.type === "writeText");
  p.teachingSteps = steps;
  p.cues = [];
  p.canvasActions = [
    ...new Map(
      [...(p.boardBase ?? []), ...candidates, ...notes].map((a) => [a.id, a]),
    ).values(),
  ];
}
