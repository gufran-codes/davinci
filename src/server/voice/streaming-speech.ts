import type { Child, LearningSession } from "../../lib/types";
import { completeSpeechChunk } from "../../lib/conversation/speech-chunks";
import {
  responsePlan,
  responseQuality,
} from "../../lib/conversation/grounding";
import { replaceTutorSpeech } from "../conversation";
import { applyTutorMove } from "../dialogue";
import { HttpError, sessionById } from "../repository";
import {
  stepSketches,
  type TeachingStep,
  type TutorMoveChoice,
} from "../../lib/teaching/teaching-step";
import { sketchNumbers } from "../../lib/teaching/sketch";
import {
  teachingBoardContext,
  checkedTeachingActions,
  prepareTeachingSteps,
} from "../teaching-board";

export interface SpeechDelivery {
  signal: AbortSignal;
  /** A committed state update, without permission to speak the draft. */
  onState(session: LearningSession): Promise<void>;
  /** Only persisted, checked text; delta extends the last approved prefix. */
  onSpeech(session: LearningSession, delta: string): Promise<void>;
  /** A slower model step is starting: voice may say a short holding phrase.
   * It carries no lesson content and is never stored as tutor speech. */
  onHold?(text: string): Promise<void>;
}

export async function streamTutorSpeech(
  child: Child,
  next: LearningSession,
  delivery: SpeechDelivery,
  generate: (
    onChunk: (chunk: TeachingStep, move?: TutorMoveChoice) => Promise<void>,
  ) => Promise<string>,
) {
  const presentation = next.conversation!;
  const draft = presentation.spokenText ?? presentation.text;
  // The tutor declares its move before the first sentence; every check then
  // judges the reply against the plan that move produces.
  let move: TutorMoveChoice | undefined;
  let target = next;
  let requiredQuestion = responsePlan(next).requiredQuestion;
  let prefix = "";
  let current = next;
  const candidates = teachingBoardContext(next).candidates;
  const steps: TeachingStep[] = [];
  const failures: string[] = [];
  const commit = async (
    text: string,
    status: "streaming" | "complete" | "interrupted",
    publish = true,
  ) => {
    if (publish) delivery.signal.throwIfAborted();
    const delta = text.slice(prefix.length);
    current = replaceTutorSpeech(child, next.id, {
      turnId: presentation.turnId,
      version: next.version,
      spokenText: text,
      quality: {
        attempts: 1,
        checks: [...failures],
        usedFallback: failures.length > 0,
      },
      teaching: { steps, candidates },
      move,
      stream: { expectedText: prefix || draft, first: !prefix, status, draft },
    });
    prefix = text;
    if (publish) await delivery.onSpeech(current, delta);
  };
  try {
    const final = await generate(async (chunk, chosen) => {
      delivery.signal.throwIfAborted();
      if (!steps.length && chosen && chosen !== "follow_plan") {
        target = structuredClone(next);
        try {
          applyTutorMove(target, chosen);
        } catch {
          failures.push("move_not_allowed");
          throw Error("stream_move_not_allowed");
        }
        move = chosen;
        requiredQuestion = responsePlan(target).requiredQuestion;
      }
      chunk = prepareTeachingSteps(target, [chunk])[0];
      if (!completeSpeechChunk(chunk.speech, requiredQuestion))
        throw Error("incomplete_speech_chunk");
      const candidate = prefix ? `${prefix} ${chunk.speech}` : chunk.speech;
      const checks = responseQuality(target, candidate, {
        partial: true,
        sketchNumbers: sketchNumbers(stepSketches([...steps, chunk])),
      });
      if (checks.length) {
        failures.push(...checks);
        throw Error("stream_quality_failed");
      }
      checkedTeachingActions(target, [...steps, chunk], candidates);
      steps.push(chunk);
      await commit(candidate, "streaming");
    });
    if (!prefix || final !== prefix) throw Error("stream_final_mismatch");
    if (presentation.boardLesson && !steps.some((step) => step.board))
      throw Error("requested_whiteboard_missing");
    const checks = responseQuality(target, prefix, {
      sketchNumbers: sketchNumbers(stepSketches(steps)),
    });
    if (checks.length) {
      failures.push(...checks);
      throw Error("stream_final_quality_failed");
    }
    await commit(prefix, "complete");
    return current;
  } catch (error) {
    // Cancellation and concurrent turns must never append a fallback, replay
    // earlier text, or mutate whichever task is active now.
    if (
      delivery.signal.aborted ||
      (error instanceof HttpError && error.status === 409)
    ) {
      if (prefix) {
        try {
          await commit(prefix, "interrupted", false);
        } catch {
          /* Superseded. */
        }
      }
      throw error;
    }
    failures.push("stream_incomplete");
    if (!prefix) {
      delivery.signal.throwIfAborted();
      // Nothing was emitted. Keep the already verified authored draft.
      current = sessionById(next.id);
      if (
        current.version !== next.version ||
        current.conversation?.turnId !== presentation.turnId
      )
        throw new HttpError(409, "Speech turn is no longer active.");
      return replaceTutorSpeech(child, next.id, {
        turnId: presentation.turnId,
        version: next.version,
        spokenText: draft,
        quality: { attempts: 1, checks: failures, usedFallback: true },
      });
    }
    // A prefix cannot be repaired in place. Retain it and, if needed, append
    // only the exact approved task prompt. No second model call after speech.
    const finished =
      requiredQuestion && !prefix.includes(requiredQuestion)
        ? `${prefix} ${requiredQuestion}`
        : prefix;
    if (
      !responseQuality(target, finished, {
        sketchNumbers: sketchNumbers(stepSketches(steps)),
      }).length &&
      (!presentation.boardLesson || steps.some((step) => step.board))
    ) {
      if (finished !== prefix)
        steps.push({ speech: requiredQuestion!, board: null });
      await commit(finished, "complete");
    } else await commit(prefix, "interrupted");
    return current;
  }
}
