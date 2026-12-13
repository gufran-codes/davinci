import type {
  ConversationInterpreter,
  ConversationSpeaker,
} from "./understanding";
import type { TeachingState } from "../lib/types";
import type { DialogueMemory } from "../lib/conversation/student-dialogue";

function dialogueContext(state: TeachingState, excludeCurrent = false) {
  const academic = state.academicContext ?? {};
  const memory = academic.dialogueMemory as
    | {
        preference?: string;
        responseDepth?: string;
        activeGapId?: string;
        gaps?: {
          id: string;
          description: string;
          understood?: string;
          status: string;
          question: { id: string; prompt: string };
        }[];
      }
    | undefined;
  const explanations =
    (academic.dialogueMemory as DialogueMemory | undefined)?.explanations ?? [];
  const eligible = explanations.filter(
    (e) =>
      e.deliveredText && (!excludeCurrent || e.id !== academic.currentTurnId),
  );
  const delivered = eligible.slice(-3);
  const focused = eligible.findLast((e) => e.gapId === memory?.activeGapId);
  if (focused && !delivered.includes(focused)) delivered[0] = focused;
  const probe = (academic.dialogueMemory as DialogueMemory | undefined)?.probe;
  return (
    memory && {
      // A question the tutor asked to check understanding; the next reply
      // answers it, not the assessment task.
      pendingTutorQuestion:
        probe && probe.turnId !== academic.currentTurnId
          ? probe.question
          : undefined,
      preference: memory.preference,
      responseDepth: memory.responseDepth,
      activeGapId: memory.activeGapId,
      gaps: memory.gaps?.map((g) => ({
        id: g.id,
        description: g.description,
        understood: g.understood,
        status: g.status,
        question: { id: g.question.id, prompt: g.question.prompt },
      })),
      // Preserve semantic continuity across tangents without sending unheard text
      // or the full question/answer bank back to the interpreter and teacher.
      deliveredExplanations: delivered.map((e) => ({
        gapId: e.gapId,
        questionId: e.questionId,
        approach: e.approach,
        heard: e.deliveredText.slice(0, 1000),
        interrupted: e.deliveredText !== e.text,
        outcome: e.outcome,
        mappings:
          e.deliveredText === e.text ? e.structure?.mappings : undefined,
      })),
    }
  );
}

/** Extraction needs the student's referents, not the answer key, mastery ledger,
 * diagram payloads, full lesson or repeated response plans. */
export function interpreterContext(
  input: Parameters<ConversationInterpreter["understand"]>[0],
) {
  const academic = input.state.academicContext ?? {};
  return {
    transcript: input.transcript,
    question: input.question,
    choices: input.choices,
    state: {
      student: input.state.student,
      subject: input.state.subject,
      targetSkill: input.state.targetSkill,
      academicContext: {
        dialogueFocus: academic.dialogueFocus,
        visualFocus: academic.visualFocus,
        choiceLabels: academic.choiceLabels,
        dialogueMemory: dialogueContext(input.state),
      },
    },
    history: input.history.slice(-4).map((t) => ({
      student: t.student_transcript,
      tutorDelivered: t.spoken_tutor_text,
      interrupted: Boolean(t.interrupted),
    })),
  };
}

/** Keep authoritative lesson content and guardrails once, not nested again in
 * state.responsePlan, dialogueMemory.plan and approvedDraft. */
export function speakerContext(
  input: Parameters<ConversationSpeaker["render"]>[0],
) {
  const academic = { ...input.state.academicContext };
  for (const key of [
    "responsePlan",
    "activeTask",
    "studentInputTask",
    "interpretedUtterance",
    "dialogueFocus",
    "question",
    "choices",
    "choiceLabels",
    "choiceMode",
    "expectedAnswer",
    "acceptableAnswers",
    "recentTutorTurns",
    "whiteboard",
    "workingMemory",
    "teachingAttempts",
    "hintHistory",
  ])
    delete academic[key];
  const plan = input.responsePlan && { ...input.responsePlan };
  if (plan) plan.approvedDraft = ""; // The draft is already a top-level field.
  const academicContext: Record<string, unknown> & {
    dialogueMemory: ReturnType<typeof dialogueContext>;
  } = {
    ...academic,
    dialogueMemory: dialogueContext(input.state, true),
  };
  return {
    ...input,
    responsePlan: plan,
    state: {
      student: input.state.student,
      subject: input.state.subject,
      selectedStrategy: input.state.selectedStrategy,
      interactionRule: input.state.interactionRule,
      independentCheckPending: input.state.independentCheckPending,
      academicContext,
    },
    recentDialogue: input.recentDialogue?.slice(-4).map((t) => ({
      student: t.student_transcript,
      tutorDelivered: t.spoken_tutor_text,
      interrupted: Boolean(t.interrupted),
    })),
  };
}
