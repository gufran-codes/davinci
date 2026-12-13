import { alignWhiteboard } from "../lib/teaching/whiteboard-playback";
import { prepareBoardLesson } from "../lib/teaching/board-lesson";
import { checkedTeachingActions, retainTeachingBoard } from "./teaching-board";
import {
  stepSketches,
  type TeachingStep,
  type TutorMoveChoice,
} from "../lib/teaching/teaching-step";
import { sketchNumbers } from "../lib/teaching/sketch";
import type { CanvasAction } from "../lib/teaching/whiteboard";
import type { BoardFocus } from "../lib/teaching/visual-reference";
import { resolveVisualFocus, visualQuestion } from "./visual-focus";
import {
  sessionIntelligence,
  finishDiagnosticProbe,
} from "../lib/teaching/session-intelligence";
import { randomUUID } from "node:crypto";
import { conceptById, getQuestion, gradeQuestion } from "../lib/curriculum";
import {
  spokenMath,
  requestsSessionEnd,
  UnderstoodTurn,
} from "../lib/conversation/intent";
import {
  applySupport,
  memoryFor,
  spokenTeaching,
} from "../lib/teaching/adaptive";
import {
  assessReasoning,
  materialFor,
  rubricFor,
} from "../lib/teaching/content";
import { answerAccess, questionKey } from "./learning-controls";
import { chooseDecision, initialState } from "../lib/learning";
import type { Child, LearningSession } from "../lib/types";
import type {
  ConversationIntent,
  ConversationPresentation,
} from "../lib/teaching/types";
import { advanceSession, finalizeSession } from "./orchestrator";
import {
  event,
  HttpError,
  learnerFor,
  now,
  saveLearner,
  saveSession,
  sessionById,
} from "./repository";
import { all, one, run, transaction } from "./db";
import {
  applyVisualDirection,
  applyTeachingNote,
  buildTeachingScene,
  workedExampleActions,
  type VisualDirection,
} from "../lib/teaching/scene-plan";
import {
  guidedSteps,
  guidedActions,
  requestsGuidedSteps,
} from "../lib/teaching/guided-steps";
import { beginGuidedPractice, respondToGuidedStep } from "./guided-teaching";
import { answerLessonQuestion } from "../lib/teaching/grounded-support";
import { dialogueFocus } from "../lib/conversation/dialogue";
import { boundedFallback } from "../lib/teaching/response-budget";
import { routineReply } from "../lib/conversation/routine-turn";
import { successBridge } from "../lib/teaching/progression";
import { interpretStudentTurn } from "../lib/conversation/student-dialogue";
import {
  applyTutorMove,
  dialogueMemory,
  explanationDraft,
  planDialogue,
  recordDialogueExplanation,
  recordModelAssistance,
  tutorProbeReply,
} from "./dialogue";
import {
  taskSnapshot,
  responsePlan,
  responseQuality,
  type TurnTrace,
} from "../lib/conversation/grounding";
export interface ConversationInput {
  requestId: string;
  version: number;
  transcript: string;
  source: "voice" | "text" | "canvas";
  boardFocus?: BoardFocus;
  heard?: { turnId: string; spokenText: string; interrupted: boolean };
}
const wordCount = (text: string) =>
  text.trim().split(/\s+/).filter(Boolean).length;
function focusingQuestion(s: LearningSession) {
  const m = memoryFor(s);
  if (m.guidedPractice?.questionId === s.question.id) {
    const step = guidedSteps(s.question)[m.guidedPractice.stepIndex];
    if (step) return step.prompt;
  }
  if (m.checkpoint) {
    if (
      /what part of (?:that|the|this) story matches|which fact, label, or event|tell me how it felt/i.test(
        m.checkpoint.prompt,
      )
    ) {
      m.checkpoint = undefined;
    } else return m.checkpoint.prompt;
  }
  return dialogueFocus(s).prompt;
}
function freshFocusingQuestion(s: LearningSession) {
  // Return to the actual unresolved task. Subject-wide question rotations lose
  // the evidence/quantities the child was answering and create generic loops.
  return focusingQuestion(s);
}
function questionsIn(text: string) {
  return (text.match(/[^.!?]*\?/g) ?? [])
    .map((question) => question.trim())
    .filter(Boolean);
}
function similarity(a: string, b: string) {
  const tokens = (value: string) =>
      new Set(
        value
          .toLowerCase()
          .replace(/[^a-z0-9 ]/g, "")
          .split(/\s+/)
          .filter((word) => word.length > 2),
      ),
    left = tokens(a),
    right = tokens(b);
  if (!left.size || !right.size) return 0;
  const overlap = [...left].filter((word) => right.has(word)).length;
  return overlap / new Set([...left, ...right]).size;
}
function teachingMode(s: LearningSession) {
  const m = memoryFor(s);
  if (m.activeIndependentCheck)
    return {
      move: "independent_retest",
      load: "independent" as const,
    };
  if (s.state === "REMEDIATION")
    return { move: "prerequisite_rebuild", load: "explicit" as const };
  if (m.checkpoint)
    return { move: "representation_check", load: "focusing" as const };
  if (m.hintLevel >= 4)
    return { move: "worked_scaffold", load: "explicit" as const };
  if (m.hintLevel >= 2)
    return { move: "progressive_hint", load: "guided" as const };
  if (s.assistance > 0)
    return { move: "focusing_question", load: "focusing" as const };
  return { move: "independent_attempt", load: "independent" as const };
}
function verifyTutorTurn(s: LearningSession, p: ConversationPresentation) {
  let speech = (p.spokenText ?? p.text).replace(/\s+/g, " ").trim();
  // Review and completion are lifecycle messages, not teaching questions.
  if (["SESSION_REVIEW", "COMPLETE"].includes(s.state)) {
    if (
      s.state === "SESSION_REVIEW" &&
      p.assessment?.correct &&
      !memoryFor(s).dialogue?.plan?.request
    )
      speech = `That’s correct. ${memoryFor(s).questionPoolExhausted ? "You’ve completed the available questions for this lesson. We can choose another lesson next." : speech}`;
    p.spokenText = speech;
    p.verification = {
      passed: true,
      revised: false,
      checks: ["session_lifecycle"],
    };
    return;
  }
  const checks: string[] = [];
  if (
    /tell me how it felt|a little clearer, ready for more, or still tricky/i.test(
      speech,
    )
  )
    checks.push("reflection_outside_review");
  let revised = false;
  const plan = responsePlan(s, p);
  // A repeat replays what was actually said, including a requested deep answer.
  const limit =
    p.intent === "repeat"
      ? Math.max(plan.speechBudget.maxWords, wordCount(speech))
      : plan.speechBudget.maxWords;
  if (wordCount(speech) > limit) {
    speech =
      boundedFallback(speech, plan.speechBudget, plan.requiredQuestion) ||
      boundedFallback(s.question.hint, plan.speechBudget) ||
      "Tell me the word or step you want explained.";
    revised = true;
  }
  if (wordCount(speech) > limit) checks.push("too_many_tutor_words");
  if ((speech.match(/\?/g) ?? []).length > 2) checks.push("too_many_questions");
  if (
    /\b(?:right\?|isn['’]t it\?|just tell me|all you need to do)\b/i.test(
      speech,
    )
  )
    checks.push("funneling_language");
  const answer = s.question.answer.trim();
  if (
    p.intent !== "reveal" &&
    answer.length > 0 &&
    new RegExp(
      `\\b(?:the answer|the result) (?:is|would be) ${answer.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`,
      "i",
    ).test(speech)
  )
    checks.push("answer_leak");
  const previous =
    s.conversation?.spokenText ??
    s.conversation?.text ??
    memoryFor(s)
      .recentTutorTurns?.filter((t) => t.turnId !== p.turnId)
      .at(-1)?.text ??
    "";
  const returningFromSteps =
    p.teachingMove === "return_to_task" ||
    (s.conversation?.teachingMove === "guided_step" &&
      !memoryFor(s).guidedPractice);
  const routineSocial =
    p.intent === "rapport" && !!routineReply(memoryFor(s).lastUtterance ?? "");
  if (
    p.intent !== "repeat" &&
    !routineSocial &&
    !memoryFor(s).guidedPractice &&
    !returningFromSteps &&
    !["SESSION_REVIEW", "COMPLETE"].includes(s.state) &&
    similarity(previous, speech) > 0.82
  )
    checks.push("repeated_tutor_turn");
  const questions = questionsIn(speech);
  if (
    questions.some((question) =>
      /what part of (?:that|the|this) story matches/i.test(question),
    )
  )
    checks.push("subject_irrelevant_question");
  if (
    p.intent !== "repeat" &&
    !memoryFor(s).guidedPractice &&
    !returningFromSteps &&
    questions.some((question) =>
      memoryFor(s).recentTutorQuestions.some(
        (recent) => similarity(recent, question) > 0.78,
      ),
    )
  )
    checks.push("repeated_tutor_question");
  if (
    s.question.subject !== "English" &&
    !s.question.visuals.some((v) => v.type === "passage") &&
    questions.some((question) => /\b(?:story|text|passage)\b/i.test(question))
  )
    checks.push("subject_irrelevant_question");
  if (
    memoryFor(s).guidedPractice &&
    memoryFor(s).dialogue?.plan?.questionPolicy !== "none" &&
    !["wait", "rapport", "reveal", "define", "why", "confidence"].includes(
      p.intent,
    ) &&
    questions.at(-1) !== focusingQuestion(s)
  )
    checks.push("guided_question_changed");
  if (checks.length) {
    // A repeated question should not erase a useful explanation or acknowledgement.
    // Unsafe, overlong, or wholly repeated turns still use the bounded fallback.
    const questionOnly = checks.every((check) =>
      [
        "repeated_tutor_question",
        "subject_irrelevant_question",
        "too_many_questions",
      ].includes(check),
    );
    const explanation = questionOnly
      ? speech
          .replace(/[^.!?]*\?/g, " ")
          .replace(/\s+/g, " ")
          .trim()
      : "";
    const noQuestion =
      memoryFor(s).dialogue?.plan?.questionPolicy === "none" ||
      memoryFor(s).dialogue?.plan?.mode === "social";
    const nextQuestion = noQuestion
      ? ""
      : memoryFor(s).guidedPractice
        ? focusingQuestion(s)
        : freshFocusingQuestion(s);
    speech =
      explanation && wordCount(`${explanation} ${nextQuestion}`) <= limit
        ? `${explanation} ${nextQuestion}`
        : noQuestion
          ? (memoryFor(s).dialogue?.plan?.fallback ??
            "I need a little more detail to explain the part you mean.")
          : nextQuestion;
    revised = true;
  }
  if (
    p.assessment?.correct &&
    p.assessment.questionId !== s.question.id &&
    !memoryFor(s).dialogue?.plan?.request
  ) {
    const prompt = focusingQuestion(s);
    const lead = speech.includes(prompt)
      ? speech.slice(0, speech.indexOf(prompt))
      : "";
    if (
      !/\b(?:correct|right|yes|got (?:it|this)|well done|nice work)\b/i.test(
        lead,
      )
    ) {
      speech = `${successBridge(s, p.assessment.supportLevel)} ${prompt}`;
      revised = true;
    }
  }
  // An invalid draft may have selected another authored fallback above. Apply
  // the same bound again so provider failures cannot restore a long monologue.
  if (wordCount(speech) > limit) {
    speech =
      boundedFallback(speech, plan.speechBudget, plan.requiredQuestion) ||
      "Tell me the word or step you want explained.";
    revised = true;
  }
  const finalQuestions = questionsIn(speech);
  if (finalQuestions.length) {
    const memory = memoryFor(s);
    memory.recentTutorQuestions = [
      ...memory.recentTutorQuestions,
      ...finalQuestions,
    ].slice(-12);
    if (
      memory.checkpoint?.questionId === s.question.id &&
      memory.dialogue?.plan?.questionPolicy !== "none" &&
      // The tutor's own check question is not the authored checkpoint.
      memory.dialogue?.plan?.mode !== "check_understanding"
    ) {
      // The student, interpreter, and canvas must all refer to the question
      // actually emitted after the guard (and optional wording renderer).
      memory.checkpoint.prompt = finalQuestions[finalQuestions.length - 1];
      p.cues = p.cues.map((cue) =>
        cue.action === "question"
          ? { ...cue, label: memory.checkpoint!.prompt }
          : cue,
      );
    }
  }
  if (revised) p.text = speech;
  p.spokenText = speech;
  const spokenWords = wordCount(speech);
  p.cues = p.cues.map((cue) => ({
    ...cue,
    atWord:
      cue.action === "show"
        ? 0
        : Math.max(0, Math.min(cue.atWord, spokenWords - 1)),
  }));
  p.verification = {
    passed: checks.length === 0,
    revised,
    checks: checks.length
      ? checks
      : ["bounded", "non_revealing", "student_turn"],
  };
}
export function replaceTutorSpeech(
  child: Child,
  id: string,
  input: {
    turnId: string;
    version: number;
    spokenText: string;
    quality?: NonNullable<TurnTrace["quality"]>;
    visualDirection?: VisualDirection | null;
    teachingNote?: string | null;
    teaching?: { steps: TeachingStep[]; candidates: CanvasAction[] };
    /** The tutor model's chosen move, already checked against this plan. */
    move?: TutorMoveChoice;
    stream?: {
      expectedText: string;
      first: boolean;
      status: "streaming" | "complete" | "interrupted";
      draft: string;
    };
  },
) {
  return transaction(() => {
    const s = sessionById(id);
    if (s.childId !== child.id) throw new HttpError(404, "Lesson not found.");
    if (
      s.version !== input.version ||
      s.conversation?.turnId !== input.turnId
    ) {
      if (input.stream)
        throw new HttpError(409, "Speech turn is no longer active.");
      return s;
    }
    // Adopt the tutor's move before any check, so every check judges the
    // reply against the plan it actually follows.
    let movedFrom: ReturnType<typeof applyTutorMove>;
    try {
      movedFrom = applyTutorMove(s, input.move);
    } catch {
      throw new HttpError(422, "That teaching move is not allowed now.");
    }
    if (input.stream) {
      const currentText = s.conversation.spokenText ?? s.conversation.text;
      const delivered = one<{ spoken_tutor_text: string }>(
        "SELECT spoken_tutor_text FROM conversation_turns WHERE id=? AND session_id=? AND child_id=?",
        input.turnId,
        id,
        child.id,
      );
      if (
        currentText !== input.stream.expectedText ||
        (!input.stream.first && !input.spokenText.startsWith(currentText)) ||
        (delivered?.spoken_tutor_text &&
          !input.spokenText.startsWith(delivered.spoken_tutor_text))
      )
        throw new HttpError(
          409,
          "Speech already delivered cannot be rewritten.",
        );
      const checks = responseQuality(s, input.spokenText, {
        partial: input.stream.status !== "complete",
        sketchNumbers: sketchNumbers(stepSketches(input.teaching?.steps ?? [])),
      });
      if (checks.length)
        throw new HttpError(422, "Speech did not pass the response checks.");
    }
    const previousWords = wordCount(
      s.conversation.spokenText ?? s.conversation.text,
    );
    const p: ConversationPresentation = {
      ...s.conversation,
      spokenText: input.spokenText,
    };
    const plan = dialogueMemory(s).plan;
    if (plan?.ledByModel && plan.mode === "practice")
      p.teachingMove = "return_to_task";
    // The deterministic policy already checked repetition against the prior
    // turn. Re-check every other invariant after optional language rendering.
    const prior = s.conversation;
    const memory = memoryFor(s);
    // The deterministic draft was verified before the optional LLM renderer.
    // Remove only that draft's newly recorded questions before verifying the
    // final wording, otherwise preserving the required question is falsely
    // classified as repetition and replaced with a generic fallback.
    for (const question of questionsIn(prior.spokenText ?? prior.text)) {
      const index = memory.recentTutorQuestions.findLastIndex(
        (recent) => similarity(recent, question) > 0.98,
      );
      if (index >= 0) memory.recentTutorQuestions.splice(index, 1);
    }
    if (input.stream) {
      // Never run a rewriting verifier after a prefix has reached playback.
      // The cumulative wording was checked above, inside this transaction.
      p.speechStatus = input.stream.status;
      p.verification = { passed: true, revised: true, checks: [] };
      memory.recentTutorQuestions = [
        ...memory.recentTutorQuestions,
        ...questionsIn(input.spokenText),
      ].slice(-12);
    } else {
      s.conversation = undefined;
      verifyTutorTurn(s, p);
    }
    if (input.teaching) {
      if (
        input.teaching.steps.map((step) => step.speech).join(" ") !==
        p.spokenText
      )
        throw new HttpError(422, "Teaching steps must match the spoken text.");
      p.canvasActions = checkedTeachingActions(
        { ...s, conversation: prior },
        input.teaching.steps,
        input.teaching.candidates,
      );
      p.teachingSteps = input.teaching.steps;
      p.cues = [];
    }
    if (!input.teaching && !input.quality?.usedFallback)
      applyTeachingNote(p, s.question, input.teachingNote);
    if (
      input.visualDirection &&
      s.assistance > 0 &&
      !input.quality?.usedFallback
    )
      applyVisualDirection(p, input.visualDirection);
    if (
      !input.teaching &&
      (!input.stream || input.stream.status === "complete")
    )
      alignWhiteboard(p, input.stream?.draft ?? prior.spokenText ?? prior.text);
    if (input.quality?.usedFallback && p.verification) {
      p.verification.passed = false;
      p.verification.revised = true;
      p.verification.checks = [
        ...new Set([...p.verification.checks, ...input.quality.checks]),
      ];
    }
    s.conversation = p;
    if (input.move && input.move !== "follow_plan")
      recordModelAssistance(s, movedFrom, input.move);
    if (
      plan?.mode === "check_understanding" &&
      !input.quality?.usedFallback &&
      (!input.stream || input.stream.status === "complete")
    ) {
      const question = questionsIn(p.spokenText ?? p.text).at(-1);
      const dialogue = dialogueMemory(s);
      if (question && dialogue.probe?.turnId !== p.turnId) {
        dialogue.probe = {
          turnId: p.turnId,
          questionId: s.question.id,
          gapId: plan.gapId,
          question,
        };
        dialogue.probeStreak = (dialogue.probeStreak ?? 0) + 1;
      }
    }
    if (memory.lastTurnTrace) memory.lastTurnTrace.quality = input.quality;
    memory.recentTutorTurns = (memory.recentTutorTurns ?? []).map((t) =>
      t.turnId === p.turnId ? { ...t, text: p.spokenText ?? p.text } : t,
    );
    memory.wordShare.tutor += wordCount(p.spokenText ?? p.text) - previousWords;
    const row = one<{ data: string }>(
      "SELECT data FROM conversation_turns WHERE id=? AND session_id=? AND child_id=?",
      input.turnId,
      id,
      child.id,
    );
    if (!row) {
      s.conversation = prior;
      throw new HttpError(404, "Conversation turn not found.");
    }
    const data = JSON.parse(row.data) as Record<string, unknown>;
    recordDialogueExplanation(s, p, data.source === "voice" ? "voice" : "text");
    saveSession(s);
    data.presentation = p;
    data.trace = memory.lastTurnTrace;
    run(
      "UPDATE conversation_turns SET generated_tutor_text=?,data=? WHERE id=? AND session_id=? AND child_id=?",
      p.spokenText ?? p.text,
      JSON.stringify(data),
      input.turnId,
      id,
      child.id,
    );
    event(s, "tutor_speech_rendered", {
      turnId: input.turnId,
      verification: p.verification,
      quality: input.quality,
    });
    return s;
  });
}
export function deliveredSpeech(
  child: Child,
  sessionId: string,
  receipt: { turnId: string; spokenText: string; interrupted: boolean },
) {
  const row = one<{ generated_tutor_text: string; spoken_tutor_text: string }>(
    "SELECT generated_tutor_text,spoken_tutor_text FROM conversation_turns WHERE id=? AND session_id=? AND child_id=?",
    receipt.turnId,
    sessionId,
    child.id,
  );
  if (!row) throw new HttpError(404, "Speech turn not found.");
  const spoken = receipt.spokenText.trim();
  if (!row.generated_tutor_text.startsWith(spoken))
    throw new HttpError(
      400,
      "Speech receipt must be a prefix of the generated turn.",
    );
  if (spoken.length < row.spoken_tutor_text.length) return;
  run(
    "UPDATE conversation_turns SET spoken_tutor_text=?,interrupted=? WHERE id=?",
    spoken,
    receipt.interrupted ? 1 : 0,
    receipt.turnId,
  );
  const s = sessionById(sessionId);
  const explanation = s.teaching?.dialogue?.explanations.find(
    (entry) => entry.id === receipt.turnId,
  );
  if (explanation && spoken.length >= explanation.deliveredText.length) {
    explanation.deliveredText = spoken;
    saveSession(s);
  }
}
function presentation(
  s: LearningSession,
  intent: ConversationIntent,
  prefix = "",
): ConversationPresentation {
  const m = memoryFor(s);
  if (m.checkpoint && m.checkpoint.questionId !== s.question.id)
    m.checkpoint = undefined;
  const t = spokenTeaching(s);
  let text = prefix ? `${prefix} ${t.message}` : t.message;
  let spokenText = text;
  const offset = prefix ? prefix.split(/\s+/).length : 0;
  let cues = t.cues.map((c) => ({ ...c, atWord: c.atWord + offset }));
  let canvasActions = t.actions.map((action) => ({
    ...action,
    atWord: action.atWord + offset,
  }));
  const introduced = m.introducedPrompts.includes(s.question.prompt);
  if (s.state === "SESSION_REVIEW") {
    text =
      "How did that feel: a little clearer, ready for more, or still tricky?";
    cues = [
      {
        id: "review",
        atWord: 0,
        action: "show",
        visuals: [
          {
            type: "diagram",
            title: "How did today’s learning feel?",
            nodes: ["A little clearer", "Ready for more", "Still tricky"],
            links: [
              [0, 1],
              [1, 2],
            ],
          },
        ],
        label: "Choose what feels true",
      },
      {
        id: "review-question",
        atWord: 0,
        action: "question",
        visuals: [],
        label: "A little clearer, ready for more, or still tricky?",
      },
    ];
    canvasActions = [];
  } else if (s.state === "COMPLETE") {
    text =
      s.kind === "homework"
        ? "You’ve practiced the idea. Now try the original homework problem yourself."
        : "That’s enough for today. Your next lesson will build on what we learned.";
    cues = [];
    canvasActions = [];
  } else if (m.checkpoint) {
    if (!text.trim().endsWith("?")) text += ` ${m.checkpoint.prompt}`;
  } else text += ` ${s.question.prompt}`;
  if (!["SESSION_REVIEW", "COMPLETE"].includes(s.state)) {
    if (m.checkpoint) spokenText = text;
    else if (!introduced) spokenText = text;
    else if (t.message.trim())
      spokenText = prefix ? `${prefix} ${t.message}` : t.message;
    else
      spokenText = `${prefix ? `${prefix} ` : ""}${t.message} ${focusingQuestion(s)}`;
    if (!introduced)
      m.introducedPrompts = [...m.introducedPrompts, s.question.prompt].slice(
        -30,
      );
  } else spokenText = text;
  const mode = teachingMode(s);
  m.goal.nextMove =
    mode.load === "independent"
      ? "Listen without adding help, then assess the learner’s reasoning."
      : mode.load === "focusing"
        ? "Focus attention while leaving the reasoning path to the learner."
        : mode.load === "guided"
          ? "Offer one scaffold, then return the next step to the learner."
          : "Rebuild the missing idea, then schedule an independent check.";
  return {
    turnId: randomUUID(),
    text,
    spokenText,
    cues,
    canvasActions,
    intent,
    canAnswer: !m.paused && s.state !== "COMPLETE",
    listeningPrompt: m.paused
      ? "Say “continue” when you’re ready."
      : s.state === "SESSION_REVIEW"
        ? "Say “a little clearer,” “ready for more,” or “still tricky.”"
        : "Answer naturally, ask why, request a hint, or ask for another way.",
    paused: m.paused,
    currentSkill: conceptById[s.question.conceptId].name,
    returningTo: m.returnStack.length
      ? conceptById[m.returnStack[0].skillId].name
      : undefined,
    strategy: s.decision.strategy,
    hintLevel: m.hintLevel,
    teachingMove: mode.move,
    cognitiveLoad: mode.load,
  };
}
function saveTurn(
  child: Child,
  s: LearningSession,
  requestId: string,
  transcript: string,
  p: ConversationPresentation,
  source: string,
) {
  // A spoken explanation is not automatically a reason to write on the board.
  retainTeachingBoard(s, p);
  if (!["COMPLETE", "SESSION_REVIEW"].includes(s.state)) {
    const dialogue = s.teaching?.dialogue?.plan;
    buildTeachingScene(
      p,
      dialogue?.questionPolicy === "none" ? dialogue.focusQuestion : s.question,
    );
  }
  alignWhiteboard(p);
  if (
    s.teaching?.visualFocus &&
    s.teaching.dialogue?.plan?.mode !== "worked_example" &&
    p.boardBase?.length
  ) {
    p.canvasActions = p.boardBase;
    p.cues = [];
  }
  if (
    s.conversation?.teachingSteps &&
    p.boardBase?.length &&
    ["social", "tangent"].includes(s.teaching?.dialogue?.plan?.mode ?? "")
  ) {
    // A brief aside is not a request to erase the explanation already shown.
    p.canvasActions = p.boardBase;
    p.cues = [];
  }
  const plan = s.teaching?.dialogue?.plan;
  if (
    plan?.boardRequested &&
    !p.paused &&
    !["COMPLETE", "SESSION_REVIEW"].includes(s.state) &&
    !["social", "tangent", "clarification"].includes(plan.mode) &&
    (p.intent !== "reveal" ||
      s.teaching?.revealedAnswer?.questionId === s.question.id)
  ) {
    prepareBoardLesson(p, plan.focusQuestion, {
      example: plan.example,
      solutionAllowed:
        s.teaching?.revealedAnswer?.questionId === plan.focusQuestion.id ||
        Boolean(
          p.assessment?.correct &&
          p.assessment.questionId === plan.focusQuestion.id,
        ),
    });
  }
  s.conversation = p;
  const memory = memoryFor(s);
  recordDialogueExplanation(s, p, source);
  memory.recentTutorTurns = [
    ...(memory.recentTutorTurns ?? []),
    {
      turnId: p.turnId,
      questionId: s.question.id,
      text: p.spokenText ?? p.text,
    },
  ].slice(-8);
  if (memory.lastTurnTrace) memory.lastTurnTrace.responsePlan = responsePlan(s);
  const brain = sessionIntelligence(s)!;
  const explanation = (p.spokenText ?? p.text).slice(0, 600);
  if (
    !brain.explanations.some(
      (e) => e.questionId === s.question.id && e.text === explanation,
    )
  )
    brain.explanations = [
      ...brain.explanations,
      { questionId: s.question.id, strategy: p.strategy, text: explanation },
    ].slice(-12);
  brain.canvas = {
    labels: p.cues.map((c) => c.label).slice(-8),
    actions: (p.canvasActions ?? []).map((a) => a.type).slice(-12),
  };
  memory.lastTurnId = p.turnId;
  memory.wordShare.tutor += wordCount(p.spokenText ?? p.text);
  saveSession(s);
  run(
    "INSERT INTO conversation_turns(id,session_id,child_id,request_id,student_transcript,intent,generated_tutor_text,data,created_at) VALUES(?,?,?,?,?,?,?,?,?)",
    p.turnId,
    s.id,
    child.id,
    requestId,
    transcript,
    p.intent,
    p.spokenText ?? p.text,
    JSON.stringify({
      presentation: p,
      version: s.version,
      source,
      questionId: s.question.id,
      decision: s.decision,
      trace: memory.lastTurnTrace,
    }),
    now(),
  );
  event(s, "conversation_turn", {
    turnId: p.turnId,
    intent: p.intent,
    strategy: p.strategy,
    source,
    teachingMove: p.teachingMove,
    cognitiveLoad: p.cognitiveLoad,
    verification: p.verification,
    studentWords: wordCount(transcript),
    tutorWords: wordCount(p.spokenText ?? p.text),
  });
}
export function greeting(child: Child, id: string) {
  return transaction(() => {
    const s = sessionById(id);
    if (s.childId !== child.id) throw new HttpError(404, "Lesson not found.");
    if (s.conversation) return s;
    const m = memoryFor(s);
    if (
      s.decision.misconceptionToTest === "denominator_magnitude" &&
      s.plan.targetConcept === "equivalent_fractions"
    ) {
      m.returnStack.push({
        skillId: s.plan.targetConcept,
        question: getQuestion(s.plan.targetConcept, 0),
        state: "TEACH",
        step: 3,
        strategy: s.decision.strategy,
      });
      s.question = getQuestion("compare_same_numerator", 0);
      s.state = "PROBE";
      s.assistance = 1;
      s.decision.targetConceptId = s.question.conceptId;
      s.decision.strategy = "visual_fraction_model";
      s.decision.strategyId = "visual_fraction_model";
      s.decision.pedagogicalMove = "show_visual";
      s.decision.scaffoldingLevel = 1;
    }
    m.lastTurnTrace = {
      inputTask: taskSnapshot(s),
      interpretation: { intent: "resume" },
      interpretationSource: "local",
    };
    const p = presentation(
      s,
      "resume",
      "Hi, I’m Da Vinci. Let’s work through this together.",
    );
    // Open with a human greeting and one invitation, leaving detailed support
    // on the canvas. A long explanation here can hit the bounded-speech guard
    // and inadvertently erase the greeting before the child says anything.
    p.spokenText = `Hi, I’m Da Vinci. We’ll work on ${conceptById[s.question.conceptId].name.toLowerCase()} together. ${m.checkpoint?.prompt ?? s.question.prompt}`;
    verifyTutorTurn(s, p);
    saveTurn(child, s, `greeting-${s.version}`, "", p, "system");
    return s;
  });
}
export function converse(
  child: Child,
  id: string,
  input: ConversationInput,
  understood?: UnderstoodTurn,
  trace?: TurnTrace,
): LearningSession {
  return transaction(() => {
    let s = sessionById(id);
    if (s.childId !== child.id) throw new HttpError(404, "Lesson not found.");
    const prior = one<{ id: string }>(
      "SELECT id FROM conversation_turns WHERE session_id=? AND request_id=?",
      id,
      input.requestId,
    );
    if (prior) return s;
    if (s.state === "COMPLETE") return s;
    const requestedEnd =
      requestsSessionEnd(input.transcript) ||
      understood?.intent === "end_session" ||
      understood?.intent === "finish";
    if (requestedEnd) {
      if (input.heard) {
        deliveredSpeech(child, id, input.heard);
        s = sessionById(id);
      }
      const memory = memoryFor(s);
      memory.lastTurnTrace = {
        inputTask: taskSnapshot(s),
        interpretation: { intent: "end_session" },
        interpretationSource: trace?.interpretationSource ?? "local",
      };
      memory.lastUtterance = input.transcript;
      saveSession(s);
      s = finalizeSession(child, id);
      const p = presentation(s, "end_session");
      verifyTutorTurn(s, p);
      saveTurn(child, s, input.requestId, input.transcript, p, input.source);
      return s;
    }
    if (s.version !== input.version)
      throw new HttpError(
        409,
        "Your lesson changed. Reconnect to your saved place.",
      );
    if (input.heard) {
      deliveredSpeech(child, id, input.heard);
      s = sessionById(id);
    }
    const visualFocus = resolveVisualFocus(
      s,
      input.transcript,
      input.boardFocus,
    );
    const turn =
        understood ??
        (visualFocus
          ? visualQuestion(input.transcript, visualFocus)
          : interpretStudentTurn(input.transcript, s, input.source)),
      l = learnerFor(child.id),
      m = memoryFor(s);
    m.visualFocus = visualFocus;
    if (
      m.guidedPractice &&
      (m.guidedPractice.questionId !== s.question.id ||
        !guidedSteps(s.question)[m.guidedPractice.stepIndex])
    )
      m.guidedPractice = undefined;
    m.lastTurnTrace = trace ?? {
      inputTask: taskSnapshot(s),
      interpretation: turn,
      interpretationSource: "local",
    };
    m.lastUtterance = input.transcript;
    // A reply to the tutor's own check question is talked through, never
    // graded as the task, never an attempt, never mastery evidence.
    const probe = tutorProbeReply(s, turn, input.transcript, input.source);
    const dialogue = dialogueMemory(s);
    dialogue.probe = undefined;
    if (probe) {
      turn.intent = "reasoning";
      turn.reasoning = input.transcript.slice(0, 500);
      turn.answer = undefined;
      turn.answerTarget = undefined;
      turn.selectedChoice = undefined;
      turn.needsClarification = false;
      turn.ambiguity = "clear";
    } else dialogue.probeStreak = 0;
    const dialoguePlan = planDialogue(s, turn, input.transcript);
    if (probe)
      dialoguePlan.probe = {
        question: probe.question,
        reply: input.transcript.slice(0, 500),
      };
    if (turn.reasoning || turn.intent === "reasoning")
      m.recentReasoning = [
        ...m.recentReasoning,
        (turn.reasoning ?? input.transcript).slice(0, 500),
      ].slice(-5);
    const studentWords = wordCount(input.transcript);
    m.wordShare.student += studentWords;
    m.reasoningPath.push({
      questionId: s.question.id,
      intent: turn.intent,
      studentWords,
      signal: ["hint", "confused", "easier", "show", "feedback"].includes(
        turn.intent,
      )
        ? "support"
        : turn.intent === "reasoning"
          ? "reasoning"
          : turn.intent === "rapport"
            ? "social"
            : ["why", "define", "off_topic"].includes(turn.intent)
              ? "question"
              : "attempt",
    });
    m.reasoningPath = m.reasoningPath.slice(-30);
    if (m.signals.lastResponseAt)
      m.signals.paceMs = Math.max(
        0,
        Date.now() - Date.parse(m.signals.lastResponseAt),
      );
    m.signals.lastResponseAt = now();
    if (turn.confidence) m.signals.confidence = turn.confidence;
    if (turn.intent !== "wait") m.paused = false;
    let assessment: ConversationPresentation["assessment"];
    let direct: string | undefined,
      prefix = "";
    let returnedFromGuidedSteps = false;
    const asksForSupport = [
      "hint",
      "confused",
      "easier",
      "show",
      "feedback",
      "resume",
    ].includes(turn.intent);
    if (
      s.state === "SESSION_REVIEW" &&
      (asksForSupport ||
        (!turn.needsClarification &&
          ["answer", "correction"].includes(turn.intent) &&
          !s.feedback))
    ) {
      s.state = "TEACH";
      s.step = Math.max(3, s.step);
      s.feedback = null;
      m.paused = false;
      prefix =
        turn.intent === "resume"
          ? "Absolutely—we can keep going."
          : "You’re right; let’s keep working and change the approach.";
    }
    const checkpointAnswer =
      m.checkpoint &&
      ["answer", "correction"].includes(turn.intent) &&
      gradeQuestion(s.question, turn.answer ?? spokenMath(input.transcript));
    const checkpointObservation =
      m.checkpoint &&
      !checkpointAnswer &&
      !(turn.intent === "off_topic" && dialoguePlan.mode === "social") &&
      turn.answerTarget !== "task" &&
      input.source !== "canvas" &&
      !s.question.choices?.includes(turn.answer ?? "") &&
      !/^(?:my answer is|the answer is|i choose|i pick)\b/i.test(
        input.transcript.trim(),
      ) &&
      // A fraction offered for a fraction task is a recognizable final attempt;
      // a lone count can instead be a response about pieces in the model.
      !(
        s.question.subject === "Math" &&
        s.question.answer.includes("/") &&
        /^\s*[-+]?\d+\s*\/\s*\d+\s*$/.test(turn.answer ?? "")
      ) &&
      ["answer", "correction", "reasoning", "off_topic"].includes(
        turn.intent,
      ) &&
      input.transcript.trim().length > 0 &&
      !/\?\s*$/.test(input.transcript);
    if (probe) {
      event(s, "tutor_check_answered", {
        questionId: s.question.id,
        checkQuestion: probe.question,
        masteryCredit: 0,
      });
      // Offline there is no reliable judge of a free reply: stay neutral and
      // return to the task the tutor's question was preparing for.
      direct = `Thanks for explaining your thinking. Let’s use it on the question. ${focusingQuestion(s)}`;
    } else if (turn.needsClarification || turn.ambiguity === "ambiguous") {
      const focus = taskSnapshot(s).focus;
      direct =
        focus.kind === "guided_step" || focus.kind === "observation"
          ? `I couldn’t tell which answer you meant for this step. ${focus.prompt}`
          : s.question.choices?.length
            ? "I couldn’t tell which choice you meant. Which option would you like to try? You can say its letter or tap it."
            : `I couldn’t tell which answer you meant. ${s.question.prompt}`;
    } else if (turn.intent === "reveal") {
      const access = answerAccess(s);
      if (!access.allowed)
        direct = access.masteryCheck
          ? "This is a check of what you can do yourself. You can ask for a hint, and we’ll count it as practice with help."
          : access.policy === "disabled"
            ? "Let’s work it out together. I can give a hint or show a different example. Which would help?"
            : `Let’s try ${access.remaining} more ${access.remaining === 1 ? "time" : "times"} before we look at the solution. Would you like a hint?`;
      else {
        const key = questionKey(s);
        if (!m.revealedQuestions.includes(key)) m.revealedQuestions.push(key);
        m.revealedAnswer = {
          questionId: s.question.id,
          answer: s.question.answer,
          explanation: s.question.explanation,
        };
        m.checkpoint = undefined;
        m.guidedPractice = undefined;
        s.assistance = 7;
        s.decision.pedagogicalMove = "worked_example";
        s.decision.scaffoldingLevel = 5;
        m.assistanceLedger.push({
          questionId: s.question.id,
          conceptId: s.question.conceptId,
          strategy: s.decision.strategy,
          kind: "worked_example",
          level: 7,
          turn: m.reasoningPath.length,
          supportedSuccess: false,
          independentlyVerified: false,
        });
        direct = `The answer is ${s.question.answer}. ${s.question.explanation} Say “continue” to try a fresh question yourself.`;
        event(s, "answer_revealed", {
          questionId: s.question.id,
          attempts: access.attempts,
          policy: access.policy,
          masteryCredit: 0,
        });
      }
    } else if (
      m.revealedAnswer &&
      ["resume", "answer", "correction"].includes(turn.intent)
    ) {
      const previous = s.question;
      let seed = ++m.responseOrdinal + 103;
      let fresh = getQuestion(previous.conceptId, seed, true);
      for (let i = 0; i < 20 && fresh.prompt === previous.prompt; i++)
        fresh = getQuestion(previous.conceptId, ++seed, true);
      if (fresh.prompt === previous.prompt)
        direct =
          "We’ve explored this example. Tell me why the solution works, or choose another lesson.";
      else {
        s.question = fresh;
        s.feedback = null;
        s.assistance = 0;
        s.state = "INDEPENDENT_PRACTICE";
        s.decision = chooseDecision(l, fresh.conceptId);
        s.decision.scaffoldingLevel = 0;
        s.decision.pedagogicalMove = "check_understanding";
        m.activeIndependentCheck = {
          conceptId: previous.conceptId,
          sourceQuestionId: previous.id,
          strategy: s.decision.strategy,
          supportLevel: 7,
          dueAfterStep: s.step,
          questionId: fresh.id,
        };
        m.revealedAnswer = undefined;
        m.hintLevel = 0;
        prefix = "Now try a different example without help.";
      }
    } else if (
      [
        "direct_explanation",
        "worked_example",
        "analogy_repair",
        "tangent",
      ].includes(dialoguePlan.mode) &&
      !["answer", "correction"].includes(turn.intent)
    ) {
      direct = explanationDraft(s, dialoguePlan);
      if (dialoguePlan.mode !== "tangent") {
        s.assistance = Math.max(1, s.assistance);
        s.decision.pedagogicalMove = "explain";
        m.assistanceLedger.push({
          questionId: s.question.id,
          conceptId: s.question.conceptId,
          strategy: s.decision.strategy,
          kind: dialoguePlan.example ? "worked_example" : "hint",
          level: s.assistance,
          turn: m.reasoningPath.length,
          supportedSuccess: false,
          independentlyVerified: false,
        });
        m.assistanceLedger = m.assistanceLedger.slice(-40);
      }
      if (dialoguePlan.mode !== "tangent") m.checkpoint = undefined;
    } else if (
      requestsGuidedSteps(input.transcript) &&
      guidedSteps(s.question).length &&
      !s.feedback &&
      !["SESSION_REVIEW", "COMPLETE"].includes(s.state)
    ) {
      if (m.guidedPractice) {
        direct = guidedSteps(s.question)[m.guidedPractice.stepIndex]?.prompt;
      } else direct = beginGuidedPractice(s) ?? undefined;
    } else if (
      m.guidedPractice &&
      turn.answerTarget !== "task" &&
      ["answer", "correction", "reasoning", "off_topic"].includes(turn.intent)
    ) {
      const result = respondToGuidedStep(s, turn.answer ?? input.transcript);
      returnedFromGuidedSteps =
        !!result && !result.changeStrategy && !m.guidedPractice;
      if (result?.changeStrategy) {
        applySupport(s, l, child, "another");
        saveLearner(child.id, l);
        prefix = result.text;
      } else direct = result?.text;
    } else if (
      m.guidedPractice &&
      ["hint", "resume", "repeat"].includes(turn.intent)
    ) {
      const step = guidedSteps(s.question)[m.guidedPractice.stepIndex];
      direct = `${turn.intent === "hint" ? `${step.explanation} ` : ""}${step.prompt}`;
    } else if (checkpointObservation) {
      const checkpoint = m.checkpoint!;
      const observation = assessReasoning(
        input.transcript,
        rubricFor(s.question),
      );
      event(s, "teaching_checkpoint", {
        strategy: checkpoint.strategy,
        questionId: checkpoint.questionId,
        observation: input.transcript,
        criteria: observation.matches,
        contradicted: observation.contradicted,
        sufficient: observation.sufficient,
        masteryCredit: 0,
      });
      // An observation is not an assessed solution. Even relevant vocabulary
      // does not demonstrate independent success or strategy effectiveness.
      if (observation.contradicted) {
        applySupport(s, l, child, "another");
        saveLearner(child.id, l);
        prefix = "Let’s test that idea with another example.";
      } else if (observation.matches.length) {
        m.checkpoint = undefined;
        direct = `Let’s test that connection on the original question: ${s.question.prompt}`;
      } else {
        const material = materialFor(
          s.question,
          getQuestion(s.question.conceptId, 91),
        );
        direct = `Let’s connect your idea to what we can check. ${material.attention} ${checkpoint.prompt}`;
      }
    } else if (turn.intent === "reflection" && s.state === "SESSION_REVIEW") {
      saveSession(s);
      s = finalizeSession(
        child,
        id,
        /tricky/i.test(input.transcript)
          ? "Still tricky"
          : /more/i.test(input.transcript)
            ? "Ready for more"
            : "A little clearer",
      );
    } else if (turn.intent === "reflection") {
      if (turn.confidence === "low") {
        applySupport(s, l, child, "another");
        saveLearner(child.id, l);
      } else {
        direct = `Let’s try the current question with less help. ${s.question.prompt}`;
      }
    } else if (turn.intent === "wait") {
      m.paused = true;
      direct = "Take your time. Say continue when you’re ready.";
    } else if (turn.intent === "resume") {
      m.paused = false;
      if (s.feedback) {
        s = advanceSession(child, id, {
          action: "continue",
          version: s.version,
        });
      }
      prefix ||= "Okay.";
    } else if (turn.intent === "repeat") {
      direct = s.conversation?.text ?? s.question.prompt;
    } else if (["hint", "confused", "easier", "show"].includes(turn.intent)) {
      m.guidedPractice = undefined;
      if (s.feedback) s.feedback = null;
      const change = applySupport(
        s,
        l,
        child,
        turn.intent === "confused"
          ? "another"
          : (turn.intent as "hint" | "easier" | "show"),
      );
      event(s, turn.intent === "hint" ? "hint_requested" : "strategy_changed", {
        ...change,
        hintLevel: memoryFor(s).hintLevel,
        reason: s.decision.reason,
      });
      saveLearner(child.id, l);
      // The selected support already explains the idea. No recurring preamble.
    } else if (turn.intent === "feedback") {
      m.guidedPractice = undefined;
      if (s.feedback) s.feedback = null;
      const change = applySupport(s, l, child, "another");
      event(s, "strategy_changed", {
        ...change,
        reason: "Learner said the current interaction was not helping.",
      });
      saveLearner(child.id, l);
      prefix = "";
    } else if (turn.intent === "define" || turn.intent === "why") {
      const material = materialFor(
        s.question,
        getQuestion(s.question.conceptId, 91),
      );
      const activeStep = m.guidedPractice
        ? guidedSteps(s.question)[m.guidedPractice.stepIndex]
        : undefined;
      direct =
        answerLessonQuestion(s.question, input.transcript, material.glossary) ??
        activeStep?.explanation ??
        `I want to answer the part you mean. Are you asking about “${s.question.hint.split(/[.!?]/)[0]}”, or a different step?`;
      s.assistance = Math.max(1, s.assistance);
    } else if (turn.intent === "confidence") {
      direct =
        turn.confidence === "high"
          ? "Let’s check your idea without extra help. What do you think?"
          : "It’s okay to be unsure. What is one part you do know?";
    } else if (turn.intent === "rapport") {
      const review = s.state === "SESSION_REVIEW";
      direct =
        routineReply(input.transcript) ??
        (/hear me|do you hear|are you there/i.test(input.transcript)
          ? review
            ? "Yes, I can hear you. Before we stop, did today feel a little clearer, ready for more, or still tricky?"
            : "Yes, I can hear you."
          : /thank/i.test(input.transcript)
            ? review
              ? "You’re welcome. Before we finish, did this feel clearer, ready for more, or still tricky?"
              : "You’re welcome. Take your time—I’m here if you need me."
            : /sorry/i.test(input.transcript)
              ? "No need to apologize. What would you like to go over?"
              : /how are you/i.test(input.transcript)
                ? "I’m here and ready to help. How’s your day going?"
                : /(?:your name|who are you)/i.test(input.transcript)
                  ? "I’m Da Vinci, an AI tutor. I can explain ideas, work through examples, or help with a question you’re stuck on."
                  : /\b(?:i like|i love|my favorite)\b/i.test(input.transcript)
                    ? "We can talk about that, too. What do you enjoy about it?"
                    : /\b(?:tired|sad|upset|frustrated)\b/i.test(
                          input.transcript,
                        )
                      ? "Thanks for telling me. We can slow down, take a break, or try one small step. What would feel best?"
                      : `Hi! I’m here and listening. What would help you get started?`);
    } else if (turn.intent === "reasoning") {
      const result = assessReasoning(
        turn.reasoning ?? input.transcript,
        rubricFor(s.question),
      );
      event(s, "reasoning_assessed", {
        questionId: s.question.id,
        criteria: result.matches,
        score: result.score,
        contradicted: result.contradicted,
      });
      if (result.sufficient) {
        const state =
          l.states[s.question.conceptId] ??
          initialState(child.id, s.question.conceptId);
        if (!m.reasoningAssessed?.includes(s.question.id)) {
          state.masteryConfidence = Math.min(
            0.95,
            state.masteryConfidence + 0.06,
          );
          l.states[s.question.conceptId] = state;
          m.reasoningAssessed = [...(m.reasoningAssessed ?? []), s.question.id];
          saveLearner(child.id, l);
        }
        direct =
          "You connected the idea to a reason. Let’s test it on the question.";
        m.awaitingReasoning = false;
        if (s.feedback) {
          saveSession(s);
          s = advanceSession(child, id, {
            action: "continue",
            version: s.version,
          });
          direct = undefined;
          prefix = "Your explanation connects the idea to a reason.";
        }
      } else if (result.contradicted) {
        applySupport(s, l, child, "another");
        saveLearner(child.id, l);
        prefix = "Let’s test that explanation with a different view.";
      } else
        direct =
          "What detail or example supports your idea? You can also say “give me a hint.”";
    } else if (
      s.question.choiceMode === "writing_support" &&
      ["answer", "correction"].includes(turn.intent) &&
      s.question.choices?.includes(turn.answer ?? "")
    ) {
      s.assistance = Math.max(s.assistance, 2);
      event(s, "writing_starter_selected", {
        questionId: s.question.id,
        starter: turn.answer,
        masteryCredit: 0,
      });
      direct = `Use that as a starting idea, then explain it in your own words with a reason or example. ${s.question.prompt}`;
    } else if (turn.intent === "answer" || turn.intent === "correction") {
      if (s.state === "SESSION_REVIEW") {
        s.state = "TEACH";
        m.paused = false;
        direct = s.feedback
          ? "That question is already checked. We can keep practising, or you can finish the session."
          : `We can keep working on this question. ${s.question.prompt}`;
      } else if (s.feedback) {
        // Recover saved sessions that were waiting at the old reasoning gate.
        // The answer has already been assessed; advance without grading twice.
        if (
          m.awaitingReasoning &&
          gradeQuestion(s.question, turn.answer ?? "")
        ) {
          m.awaitingReasoning = false;
          saveSession(s);
          s = advanceSession(child, id, {
            action: "continue",
            version: s.version,
          });
          prefix = "That answer is already checked. Here’s the next question.";
        } else
          direct =
            "That question has already been checked. Say next when you’re ready for a new one.";
      } else {
        const answer = turn.answer ?? spokenMath(input.transcript);
        const valid = answer.trim().length > 0;
        if (!valid)
          direct =
            "I didn’t catch your answer clearly. Could you say it another way?";
        else {
          saveSession(s);
          const answerClaim = turn.dialogue?.answerEvidence ?? input.transcript;
          const selected =
            turn.selectedChoice ||
            input.source === "canvas" ||
            /^(?:(?:the|my) )?(?:correct )?(?:option|choice)\b/i.test(
              answerClaim.trim(),
            ) ||
            /^(?:(?:i think |i choose |i pick |option |answer |the answer is )*)(?:[a-f]|(?:the )?(?:first|second|third|fourth|fifth|sixth)(?: (?:one|choice|option))?)[.!?]*$/i.test(
              answerClaim.trim(),
            ) ||
            Object.values(s.question.choiceLabels ?? {}).some(
              (label) =>
                !/^[-+\d./ ]+$/.test(label) &&
                label.toLowerCase().replace(/[.!?]+$/, "") ===
                  answerClaim
                    .trim()
                    .toLowerCase()
                    .replace(/[.!?]+$/, ""),
            );
          const correct = gradeQuestion(s.question, answer);
          assessment = {
            optionLabel:
              selected && s.question.choices?.includes(answer)
                ? String.fromCharCode(65 + s.question.choices.indexOf(answer))
                : undefined,
            questionId: s.question.id,
            prompt: s.question.prompt,
            answer,
            correct,
            explanation: correct ? s.question.explanation : undefined,
            responseMode: selected ? "selected" : "constructed",
            supportLevel: s.assistance,
          };
          m.checkpoint = undefined;
          s = advanceSession(child, id, {
            action: "answer",
            version: s.version,
            answer,
            reasoning: turn.reasoning,
            responseMode: selected ? "selected" : "constructed",
          });
          const state = memoryFor(s);
          const probed = finishDiagnosticProbe(s, correct);
          if (probed) saveSession(s);
          if (correct) {
            state.awaitingReasoning = false;
            if (state.returnStack.length) {
              const frame = state.returnStack[state.returnStack.length - 1];
              s = advanceSession(child, id, {
                action: "continue",
                version: s.version,
              });
              prefix = `That building block works. Back to ${conceptById[frame.skillId].name.toLowerCase()}.`;
            } else {
              s = advanceSession(child, id, {
                action: "continue",
                version: s.version,
              });
              prefix = "That’s correct.";
            }
          } else {
            const updated = learnerFor(child.id);
            s.feedback = null;
            s.question = {
              ...s.question,
              assessmentKey: questionKey(s),
              id: `${s.question.id.split(":retry")[0]}:retry${++state.responseOrdinal}`,
            };
            const change = probed
              ? { next: s.decision.strategy, reason: s.decision.reason }
              : applySupport(s, updated, child, "another", false);
            saveLearner(child.id, updated);
            event(s, "strategy_changed", change);
            prefix = state.intelligence?.diagnostic
              ? "Let’s check one building block before choosing how to help."
              : "Not quite.";
          }
        }
      }
    } else if (
      /\b(?:what should i do|where do i start|first step)\b/i.test(
        input.transcript,
      )
    )
      direct = `Let’s choose a starting point together. ${focusingQuestion(s)}`;
    else if (
      /\b(?:tell me about|can we talk about|what do you think about)\b/i.test(
        input.transcript,
      )
    )
      direct =
        "That’s an interesting direction. Tell me how you think it connects to what we’re learning, and I’ll follow your idea.";
    else
      direct = `I’m listening, but I’m not sure which part you want to explore. Tell me your idea, ask about a word, or ask me to show it visually.`;
    if (
      !assessment &&
      turn.dialogue?.request &&
      ["answer", "correction"].includes(turn.intent) &&
      dialoguePlan.focusStep
    ) {
      direct = explanationDraft(s, dialoguePlan);
    }
    s.version++;
    const p = presentation(s, turn.intent, prefix);
    p.assessment = assessment;
    // A graded answer that moves the lesson on keeps code's acknowledgement
    // and next task; the tutor model does not choose that move.
    if (
      assessment &&
      (assessment.correct || assessment.questionId !== s.question.id)
    )
      dialoguePlan.allowedMoves = [];
    // Process the answer once through the existing assessor, then address the
    // remaining request against its original task, not the newly selected key.
    if (assessment && turn.dialogue?.request && s.state !== "COMPLETE") {
      direct = `${assessment.correct ? "That’s correct." : "Not quite."} ${explanationDraft(s, dialoguePlan, assessment.correct)}`;
      dialogueMemory(s).plan = dialoguePlan;
      // The explanation replaces the support probe; do not keep a hidden
      // observation checkpoint that could consume the next submitted answer.
      memoryFor(s).checkpoint = undefined;
    }
    if (
      assessment?.correct &&
      assessment.questionId !== s.question.id &&
      !["SESSION_REVIEW", "COMPLETE"].includes(s.state)
    ) {
      // A completed answer is not an invitation to add another generic probe.
      // The next checkpoint/task still comes from the deterministic policy.
      p.text = p.spokenText =
        `${successBridge(s, assessment.supportLevel, assessment.optionLabel)} ${focusingQuestion(s)}`.trim();
      p.teachingMove = "acknowledge_and_advance";
    }
    if (memoryFor(s).awaitingReasoning && s.feedback)
      p.teachingMove = "ask_reasoning";
    if (returnedFromGuidedSteps || probe) p.teachingMove = "return_to_task";
    if (direct) {
      p.text = direct;
      p.spokenText = direct;
      if (
        s.conversation &&
        [
          "why",
          "define",
          "rapport",
          "off_topic",
          "confidence",
          "wait",
          "repeat",
        ].includes(turn.intent)
      ) {
        p.cues = structuredClone(s.conversation.cues);
        p.canvasActions = structuredClone(s.conversation.canvasActions ?? []);
      }
      p.cues = p.cues.map((cue) => ({
        ...cue,
        atWord: cue.action === "show" ? 0 : Math.min(cue.atWord, 8),
      }));
      p.paused = memoryFor(s).paused;
      p.canAnswer = !p.paused && s.state !== "COMPLETE";
    }
    const guided = memoryFor(s).guidedPractice;
    const guidedStep =
      guided?.questionId === s.question.id
        ? guidedSteps(s.question)[guided.stepIndex]
        : undefined;
    if (guidedStep && dialoguePlan.questionPolicy !== "none") {
      memoryFor(s).goal.nextMove =
        `Check the learner’s response to “${guidedStep.prompt}” as a supported substep, without awarding mastery.`;
      p.teachingMove = "guided_step";
      p.cognitiveLoad = "guided";
      p.canvasActions = guidedActions(guidedStep, s.question);
      // Show only source quantities, not comparison visuals containing the key.
      const sourceVisuals = s.question.visuals.filter(
        (v) => v.type === "array" || v.type === "fraction_bar",
      );
      p.cues = [
        {
          id: "guided-model",
          atWord: 0,
          action: "show",
          visuals: sourceVisuals,
          label: "One step at a time",
        },
        {
          id: "guided-question",
          atWord: 0,
          action: "question",
          visuals: [],
          label: guidedStep.prompt,
        },
      ];
    }
    if (
      dialoguePlan.questionPolicy === "none" &&
      !["wait", "repeat", "reveal"].includes(turn.intent)
    ) {
      p.teachingMove = dialoguePlan.mode;
      p.cognitiveLoad = "explicit";
      if (dialoguePlan.mode !== "tangent")
        p.cues = p.cues.filter((cue) => cue.action !== "question");
      if (dialoguePlan.example) {
        // Separate example speech must not point at the original task's model.
        const text = `${dialoguePlan.example.prompt} ${dialoguePlan.example.explanation}`;
        p.cues = [
          {
            id: "dialogue-example",
            atWord: 0,
            action: "show",
            visuals: [{ type: "passage", text, highlights: [] }],
            label: "Separate worked example",
          },
        ];
        p.canvasActions = workedExampleActions(dialoguePlan.example);
      }
    }
    if (
      turn.intent === "reveal" &&
      memoryFor(s).revealedAnswer &&
      answerAccess(s).allowed
    ) {
      p.cues = [
        {
          id: "solution",
          atWord: 0,
          action: "show",
          visuals: [
            {
              type: "passage",
              text: `${s.question.answer} — ${s.question.explanation}`,
              highlights: [],
            },
          ],
          label: "Answer and why",
        },
      ];
      p.canvasActions = [];
      p.canAnswer = false;
      p.verification = {
        passed: true,
        revised: false,
        checks: [
          "parent_authorized_reveal",
          "no_mastery_credit",
          "fresh_check_next",
        ],
      };
    } else verifyTutorTurn(s, p);
    saveTurn(child, s, input.requestId, input.transcript, p, input.source);
    return s;
  });
}
export function conversationHistory(childId: string, sessionId: string) {
  return all<{
    student_transcript: string;
    spoken_tutor_text: string;
    interrupted: number;
    created_at: string;
  }>(
    "SELECT student_transcript,spoken_tutor_text,interrupted,created_at FROM conversation_turns WHERE child_id=? AND session_id=? ORDER BY created_at DESC LIMIT 20",
    childId,
    sessionId,
  ).reverse();
}
