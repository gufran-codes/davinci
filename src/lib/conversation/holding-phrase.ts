import type { ConversationIntent } from "../teaching/types";

/** What a person says while they think. The voice tutor speaks one of these
 * only while a slower model step runs, so a student is not left in silence.
 * None of them hints whether an answer is right. */
const phrases = {
  answer: [
    "Let me check that.",
    "Okay, let me look at that.",
    "Hmm, let me see.",
  ],
  help: [
    "Okay, let me think about how to show you.",
    "Sure, give me a second.",
    "Okay, let me think.",
  ],
  question: [
    "Let me think about that.",
    "Hmm, let me think.",
    "Okay, one second.",
  ],
  reasoning: [
    "Okay, let me follow that.",
    "Let me think about what you said.",
    "Hmm, let me look at that.",
  ],
  feeling: ["Okay, I hear you.", "Mm, okay.", "Okay, thanks for telling me."],
  other: ["Okay, one moment.", "Hmm, let me think.", "Mm, one second."],
} as const;

const groups: Partial<Record<ConversationIntent, keyof typeof phrases>> = {
  answer: "answer",
  correction: "answer",
  confused: "help",
  hint: "help",
  show: "help",
  easier: "help",
  why: "question",
  define: "question",
  reasoning: "reasoning",
  reflection: "reasoning",
  confidence: "feeling",
  feedback: "feeling",
};

/** Deterministic for a request, so a retried request says the same thing. */
export function holdingPhrase(intent: ConversationIntent, seed: string) {
  const options = phrases[groups[intent] ?? "other"];
  let hash = 0;
  for (const c of seed) hash = (hash * 31 + c.charCodeAt(0)) >>> 0;
  return options[hash % options.length];
}

/** Every phrase, for the voice worker's receipt matching and for tests. */
export const holdingPhrases: readonly string[] = Object.values(phrases).flat();
