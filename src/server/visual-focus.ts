import type { LearningSession } from "../lib/types";
import {
  boardFocusSchema,
  describeVisual,
  supportsVisualPart,
  type BoardFocus,
  type VisualFocus,
} from "../lib/teaching/visual-reference";
import { visibleWhiteboardActions } from "../lib/teaching/whiteboard-playback";
import type { UnderstoodTurn } from "../lib/conversation/intent";
import { one } from "./db";
import { HttpError } from "./repository";

const isTransformation = (a: VisualFocus["source"]) =>
  a.type === "showFractionPartition" || a.type === "showBalanceEquation";

export function resolveVisualFocus(
  s: LearningSession,
  transcript: string,
  requested?: BoardFocus,
): VisualFocus | undefined {
  const p = s.conversation;
  if (!p) {
    if (requested) throw new HttpError(409, "That visual is no longer active.");
    return;
  }
  if (
    !requested &&
    !/^(?:please\s+|wait[, ]+)?(?:why|how|what|explain|show|can you|could you)\b/i.test(
      transcript.trim(),
    )
  )
    return;
  if (
    !requested &&
    !/\b(?:this|that|it|these)\b.*\b(?:change|split|pieces|side|diagram|mean)|\b(?:why|how).*(?:this|that).*(?:change|split)|\b(?:diagram|board|colored amount|both counts|both sides)\b/i.test(
      transcript,
    )
  )
    return;
  let reference = requested && boardFocusSchema.parse(requested);
  const actions = p.canvasActions ?? [];
  if (reference && reference.turnId !== p.turnId)
    throw new HttpError(409, "That visual has changed. Select it again.");
  if (!reference) {
    const row = one<{ data: string; spoken_tutor_text: string }>(
      "SELECT data,spoken_tutor_text FROM conversation_turns WHERE id=? AND session_id=?",
      p.turnId,
      s.id,
    );
    if (!row) return;
    const voice =
      (JSON.parse(row.data) as { source: string }).source === "voice";
    const word = voice
      ? row.spoken_tutor_text.trim()
        ? row.spoken_tutor_text.trim().split(/\s+/).length
        : -1
      : 10000;
    const shown =
      word < 0 ? (p.boardBase ?? []) : visibleWhiteboardActions(actions, word);
    // A newly written note must not steal a question about the changing diagram.
    // A general concept question ("why the same thing on both sides?") only
    // refers to the board when a transformation shows it, or when the student
    // points at it; otherwise a static label would replace the explanation.
    const aboutChange = /change|split|pieces|counts|sides/i.test(transcript);
    const pointsAtBoard =
      /\b(?:this|that|these|diagram|board|picture|drawing)\b/i.test(transcript);
    const a =
      (aboutChange ? shown.findLast(isTransformation) : undefined) ??
      (!aboutChange || pointsAtBoard
        ? shown.findLast((a) => describeVisual(a, undefined, shown))
        : undefined);
    if (!a) return;
    reference = { turnId: p.turnId, actionId: a.id, atWord: Math.max(0, word) };
  }
  const shown = visibleWhiteboardActions(actions, reference.atWord);
  const source = shown.find((a) => a.id === reference.actionId);
  const currentStage =
    !source ||
    !("sceneId" in source) ||
    shown.findLast((a) => "sceneId" in a && a.sceneId === source.sceneId)
      ?.id === source.id;
  const description =
    source &&
    currentStage &&
    supportsVisualPart(source, reference.part) &&
    describeVisual(source, reference.part, shown);
  if (!source || !description)
    throw new HttpError(400, "Select a visible teaching step first.");
  return {
    reference,
    questionId: p.boardQuestionId ?? s.question.id,
    description,
    source,
  };
}

/** Pointing at a teaching visual is a conceptual request, never an assessment
 * answer. A separate example still follows the existing curriculum policy. */
export function visualQuestion(
  transcript: string,
  focus: VisualFocus,
): UnderstoodTurn {
  return {
    intent: "why",
    ambiguity: "clear",
    dialogue: {
      request: {
        kind: /another|separate|different.*example/i.test(transcript)
          ? "worked_example"
          : "question",
        text: transcript,
        evidence: transcript,
        reference: "current",
      },
      gap: {
        description: focus.description.slice(0, 300),
        evidence: transcript,
      },
    },
  };
}
