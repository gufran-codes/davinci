import { z } from "zod";
import type { Question } from "../types";
import { canvasActionSchema, type CanvasAction } from "./whiteboard";
import { speechWords } from "./response-budget";
import { tutorMoves } from "../conversation/tutor-moves";
import { focusCandidates } from "./visual-transformations";
import {
  checkSketches,
  sketchBlockSchema,
  sketchInstructions,
  type SketchBlock,
} from "./sketch";

const boardFields = {
  purpose: z.enum([
    "show_relationship",
    "work_step",
    "focus_evidence",
    "remember_principle",
  ]),
  actionIds: z.array(z.string().min(1).max(80)).max(4),
  note: z.string().min(1).max(160).nullable(),
};
const sketches = z.array(sketchBlockSchema).max(3);

/** One complete pedagogical beat, not a token or an executable drawing script.
 * `sketch` is optional here; steps from authored lessons have none. */
export const teachingStepSchema = z.object({
  speech: z.string().trim().min(1).max(1500),
  board: z.object({ ...boardFields, sketch: sketches.optional() }).nullable(),
});
export type TeachingStep = z.infer<typeof teachingStepSchema>;
/** The model's contract: strict structured output needs every field. */
const modelTeachingStepSchema = z.object({
  speech: teachingStepSchema.shape.speech,
  board: z.object({ ...boardFields, sketch: sketches }).nullable(),
});
export const tutorMoveSchema = z
  .enum([...tutorMoves, "follow_plan"])
  .describe(
    "Your teaching move: one of responsePlan.dialogue.allowedMoves, or follow_plan",
  );
export type TutorMoveChoice = z.infer<typeof tutorMoveSchema>;
export const teachingResponseSchema = z.object({
  questionId: z.string(),
  strategyId: z.string(),
  move: tutorMoveSchema,
  steps: z.array(modelTeachingStepSchema).min(1).max(16),
});

export const stepSketches = (steps: TeachingStep[]): SketchBlock[] =>
  steps.flatMap((step) => step.board?.sketch ?? []);

export const moveInstructions = `CHOOSING YOUR MOVE
You lead this conversation like a good human tutor; code still owns marking, attempts, mastery and answer access. When responsePlan.dialogue.allowedMoves is non-empty, choose the move that fits what THIS student needs now, judged from their words and dialogueMemory, not a fixed ladder. Otherwise use follow_plan. The plan's mode is a suggestion, not an order.
- hint: one useful step or connection; they keep doing the thinking. Good when they are close or asked to work it out themselves.
- direct_explanation: explain the missing connection plainly, no quiz. Good after repeated confusion, a "just explain", or a why-question.
- worked_example: work a SEPARATE example step by step (sketch it), then stop. Good when explanations have not landed.
- analogy_repair: fix an earlier analogy by mapping each part explicitly.
- check_understanding: teach briefly if needed, then end with ONE short question of your own that tests the exact connection (not the task itself, not yes/no, not "does that make sense"). Use it to find out what they think before explaining more, or to confirm an explanation landed. Never twice in a row on the same point.
- practice: they are ready; give at most one bridging sentence and then ask requiredQuestion, which code supplies.
When responsePlan.dialogue.probe is present, the student is answering YOUR earlier check question: say plainly whether their reasoning holds and why, correct any slip kindly, then choose what comes next. Their reply is never marked.
Vary moves like a real teacher would; do not default to the same one every turn. Ask at most one question per reply.`;

export const teachingStepInstructions = `TEACHING STEPS
Return questionId, strategyId, move, then steps in that order.
${moveInstructions} Each step contains EXACTLY ONE complete spoken sentence, ending in punctuation, and board, which defaults to null. Start a NEW step for every next sentence; never put a multi-sentence paragraph in one step. The sole exception is the exact requiredQuestion, which must remain intact. The combined speech must obey the same total speechBudget. Use a single step only for an answer that needs one sentence.
When boardContext.requested is true, this is a board-led explanation, not a verbal answer with an optional decoration. Use the supplied relevant model in the sentence explaining it, then show one change or evidence focus per step and explain WHY it follows. Include short notes that connect the representation to the principle. If no prepared model fits, sketch the relationship yourself (see SKETCHING) rather than show an unrelated diagram. Do not claim a picture exists unless that step selects it. Keep the current problem; use a separate example only if the dialogue plan explicitly selects one. Address a follow-up's specific doubt, not the whole lesson again.
Example shape: steps:[{speech:"Dividing adds lines, not more area.",board:null},{speech:"The colored region still covers the same amount.",board:null}]. These are format examples, not sentences to reuse.
Do not add a drawing for greetings, praise, a tangent, or a simple answer. Draw only if it clarifies a relationship, works a checked step, focuses source evidence, or records a useful principle. Use boardContext.candidates IDs for prepared models, or board.sketch blocks; never supply coordinates, markup or code. Describe the selected model accurately using its supplied data. An existing board may remain untouched. Transformation candidates have ordered stages: select the initial state in its explanatory sentence, then each change in a later sentence. Do not select all stages in one step. For fractions the colored area stays fixed as partition lines are added; for balance equations apply the same operation on both sides. Focus only the particle or source quote relevant to the student's doubt.
A note must be a short useful VERBATIM excerpt of this step's speech, not the question, a slogan, or the entire explanation. Use note:null otherwise. A board action belongs to the step that explains it, not to an earlier acknowledgement. Do not announce a future drawing or promise information in a later step. If a needed representation is unavailable, explain verbally without pretending it is visible.
Respond to the missing connection first. A compound answer and doubt needs both acknowledgement and explanation, not a new quiz. End when the student's request is answered; no obligatory recap or transition.
${sketchInstructions}`;

export function boardCandidates(actions: CanvasAction[]) {
  return [...actions, ...focusCandidates(actions)]
    .filter(
      (a) =>
        ![
          "clearCanvas",
          "clearTutorLayer",
          "writeText",
          "addText",
          "drawSketch",
          "markSketch",
        ].includes(a.type),
    )
    .slice(0, 48);
}

/** Only approved source actions can be selected. No numeric props are model-authored.
 * A speech-only plan keeps the already-heard board, not the unused candidate board. */
export function compileTeachingSteps(input: {
  steps: TeachingStep[];
  candidates: CanvasAction[];
  base: CanvasAction[];
  question: Question;
  turnId: string;
  canDraw: boolean;
  preserveExisting?: boolean;
  answerRevealed?: boolean;
}) {
  const steps = teachingStepSchema.array().max(16).parse(input.steps);
  // Sketches are checked as a whole first: true arithmetic, consistent
  // derivations, valid marks, and no worked answer to the pending task.
  // A sketch conversation about the same task keeps writing on one board,
  // until it holds four blocks; then the next drawing starts a clean board.
  const onBoard = input.base.flatMap((a) =>
    a.type === "drawSketch" ? [a.block] : [],
  );
  const continuing = onBoard.length > 0 && onBoard.length < 4;
  const earlier = continuing ? onBoard : [];
  const sketchErrors = checkSketches(
    stepSketches(steps),
    { question: input.question, answerRevealed: Boolean(input.answerRevealed) },
    earlier,
  );
  if (sketchErrors.length) throw new SketchError(sketchErrors.slice(0, 6));
  const sketchIds = new Map(
    continuing
      ? input.base.flatMap((a) =>
          a.type === "drawSketch" ? [[a.block.id, a.id] as const] : [],
        )
      : [],
  );
  const result = input.base.map((a) => ({ ...a, atWord: 0 }));
  const candidates = new Map(input.candidates.map((a) => [a.id, a]));
  const selected = new Set<string>();
  let started = false,
    offset = 0;
  const qualify = (id: string) =>
    `${input.turnId}:action:${input.candidates.findIndex((a) => a.id === id)}`;
  const startBoard = () => {
    if (started) return;
    started = true;
    if (input.preserveExisting || continuing) return;
    // Keep the old board until the first useful drawing is actually spoken.
    result.push({
      type: "clearTutorLayer",
      id: `${input.turnId}:clear`,
      owner: "tutor",
      atWord: offset + 1,
    });
  };
  const add = (id: string, visiting = new Set<string>()) => {
    if (selected.has(id)) return;
    if (visiting.has(id)) throw Error("Cyclic board dependency");
    const action = candidates.get(id);
    if (!action || !boardCandidates([action]).length)
      throw Error("Unknown board action");
    visiting.add(id);
    if (action.type === "connectDiagramNodes") {
      add(action.fromId, visiting);
      add(action.toId, visiting);
    }
    if (action.type === "highlightText") add(action.targetId, visiting);
    if (
      action.type === "focusAtomParticle" ||
      action.type === "highlightEvidence"
    ) {
      const source = candidates.get(action.targetId);
      if (
        action.type === "focusAtomParticle" &&
        source?.type !== "showAtomModel"
      )
        throw Error("Missing atom source");
      if (
        action.type === "highlightEvidence" &&
        (source?.type !== "showEvidenceCard" ||
          !source.text.includes(action.quote))
      )
        throw Error("Invalid source quote");
      add(action.targetId, visiting);
    }
    if (
      action.type === "showFractionPartition" ||
      action.type === "showBalanceEquation"
    ) {
      const order =
        action.type === "showFractionPartition"
          ? ["whole", "partition", "count"]
          : ["given", "subtract", "divide"];
      const rank = order.indexOf(action.stage);
      for (let i = 0; i < rank; i++) {
        const previous = input.candidates.find(
          (a) =>
            a.type === action.type &&
            "sceneId" in a &&
            a.sceneId === action.sceneId &&
            "stage" in a &&
            a.stage === order[i],
        );
        if (!previous || !selected.has(previous.id))
          throw Error("Transformation must follow its previous stage");
        if (
          result.find((a) => a.id === qualify(previous.id))?.atWord ===
          offset + 1
        )
          throw Error("Separate the transformation into spoken steps");
      }
    }
    // Transformations must have their checked starting representation.
    if (action.type === "animateNumberLineJump") {
      const line = input.candidates.find((a) => a.type === "showNumberLine");
      if (!line) throw Error("Missing number line");
      add(line.id, visiting);
    }
    if (action.type === "animateEquationStep") {
      const equation = input.candidates.find(
        (a) => a.type === "showEquation" && a.equation === action.from,
      );
      if (!equation) throw Error("Missing equation source");
      add(equation.id, visiting);
    }
    startBoard();
    result.push(
      canvasActionSchema.parse({
        ...action,
        id: qualify(id),
        atWord: offset + 1,
        ...(action.type === "connectDiagramNodes"
          ? { fromId: qualify(action.fromId), toId: qualify(action.toId) }
          : {}),
        ...([
          "highlightText",
          "focusAtomParticle",
          "highlightEvidence",
        ].includes(action.type) && "targetId" in action
          ? { targetId: qualify(action.targetId) }
          : {}),
      }),
    );
    selected.add(id);
    visiting.delete(id);
  };
  for (const [index, step] of steps.entries()) {
    if (step.board) {
      if (!input.canDraw) throw Error("Visual not permitted for this turn");
      const sketch = step.board.sketch ?? [];
      if (!step.board.actionIds.length && !step.board.note && !sketch.length)
        throw Error("Empty board instruction");
      for (const id of step.board.actionIds) add(id);
      for (const block of sketch) {
        startBoard();
        const id = `${input.turnId}:sketch:${block.id}`;
        if (block.kind === "mark") {
          result.push({
            type: "markSketch",
            id,
            owner: "tutor",
            atWord: offset + 1,
            targetId: sketchIds.get(block.target)!,
            item: block.item,
          });
          continue;
        }
        sketchIds.set(block.id, id);
        result.push({
          type: "drawSketch",
          id,
          owner: "tutor",
          atWord: offset + 1,
          block,
        });
      }
      const note = step.board.note;
      if (note) {
        if (
          !step.speech.includes(note) ||
          speechWords(note) < 4 ||
          /[?]/.test(note) ||
          input.question.prompt.includes(note) ||
          /see what|let['’]s|look (?:at|here)|try again/i.test(note)
        )
          throw Error("Ungrounded teaching note");
        startBoard();
        result.push({
          type: "writeText",
          id: `${input.turnId}:note:${index}`,
          owner: "tutor",
          atWord: offset + 1,
          text: note,
          style: "note",
        });
      }
    }
    offset += speechWords(step.speech);
  }
  if (result.length > 80) throw Error("Board plan too large");
  return result;
}

/** A model sketch failed its checks; messages are safe to send in a repair. */
export class SketchError extends Error {
  constructor(readonly problems: string[]) {
    super(`Sketch rejected: ${problems.join("; ")}`);
  }
}
