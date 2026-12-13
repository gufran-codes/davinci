import type { LearningSession } from "../lib/types";
import type { ConversationPresentation } from "../lib/teaching/types";
import { visibleWhiteboardActions } from "../lib/teaching/whiteboard-playback";
import { speechWords } from "../lib/teaching/response-budget";
import {
  boardCandidates,
  compileTeachingSteps,
  type TeachingStep,
} from "../lib/teaching/teaching-step";
import type { CanvasAction } from "../lib/teaching/whiteboard";
import { one } from "./db";
import { requestedBoardStep } from "../lib/teaching/board-lesson";

export function canDrawForTurn(s: LearningSession) {
  const mode = s.teaching?.dialogue?.plan?.mode;
  return (
    s.state !== "COMPLETE" &&
    ([
      "hint",
      "direct_explanation",
      "worked_example",
      "analogy_repair",
      "check_understanding",
    ].includes(mode ?? "") ||
      // The tutor may still choose a move that draws.
      (mode === "feedback" &&
        s.teaching?.dialogue?.plan?.allowedMoves?.some((m) =>
          [
            "hint",
            "direct_explanation",
            "worked_example",
            "check_understanding",
          ].includes(m),
        )) ||
      Boolean(
        s.conversation?.boardLesson &&
        s.teaching?.revealedAnswer?.questionId === s.question.id,
      )) &&
    !s.teaching?.lastTurnTrace?.interpretation.needsClarification
  );
}

/** Carry only the already-delivered part of a board into a follow-up, never the
 * unspoken tail of an interrupted explanation or a different assessment. */
export function retainTeachingBoard(
  s: LearningSession,
  p: ConversationPresentation,
) {
  const focus = s.teaching?.dialogue?.plan?.focusQuestion ?? s.question;
  p.boardQuestionId = focus.id;
  const previous = s.conversation;
  if (!previous) return;
  const row = one<{ data: string; spoken_tutor_text: string }>(
    "SELECT data,spoken_tutor_text FROM conversation_turns WHERE id=? AND session_id=?",
    previous.turnId,
    s.id,
  );
  if (!row) return;
  const data = JSON.parse(row.data) as { source?: string; questionId?: string };
  if ((previous.boardQuestionId ?? data.questionId) !== focus.id) return;
  let heard =
    data.source === "voice"
      ? row.spoken_tutor_text.trim()
        ? speechWords(row.spoken_tutor_text)
        : -1
      : Number.MAX_SAFE_INTEGER;
  // Manual inspection is evidence of seeing a visual, not of hearing speech.
  const inspected = s.teaching?.visualFocus?.reference;
  if (inspected?.turnId === previous.turnId)
    heard = Math.max(heard, inspected.atWord);
  const visible =
    heard < 0
      ? (previous.boardBase ?? [])
      : visibleWhiteboardActions(previous.canvasActions ?? [], heard);
  p.boardBase = visible.slice(-48).map((a) => ({ ...a, atWord: 0 }));
}

export function teachingBoardContext(s: LearningSession) {
  return {
    canDraw: canDrawForTurn(s),
    requested: Boolean(s.conversation?.boardLesson),
    existing: s.conversation?.boardBase ?? [],
    candidates: canDrawForTurn(s)
      ? boardCandidates(s.conversation?.canvasActions ?? [])
      : [],
  };
}

export function prepareTeachingSteps(
  s: LearningSession,
  steps: TeachingStep[],
) {
  return s.conversation?.boardLesson && canDrawForTurn(s)
    ? steps.map((step) =>
        requestedBoardStep(
          step,
          s.teaching?.dialogue?.plan?.focusQuestion ?? s.question,
        ),
      )
    : steps;
}

export function checkedTeachingActions(
  s: LearningSession,
  steps: TeachingStep[],
  candidates: CanvasAction[],
) {
  return compileTeachingSteps({
    steps,
    candidates,
    base: s.conversation?.boardBase ?? [],
    question: s.teaching?.dialogue?.plan?.focusQuestion ?? s.question,
    turnId: s.conversation!.turnId,
    canDraw: canDrawForTurn(s),
    preserveExisting: Boolean(s.teaching?.visualFocus),
    answerRevealed: Boolean(s.teaching?.revealedAnswer),
  });
}
