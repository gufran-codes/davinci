import { z } from "zod";
import type { CanvasAction } from "./whiteboard";
import type { Question } from "../types";

const action = {
  id: z.string().max(80),
  owner: z.literal("tutor"),
  atWord: z.number().int().nonnegative(),
};
export const transformationSchemas = [
  z
    .object({
      ...action,
      type: z.literal("showFractionPartition"),
      sceneId: z.string().max(80),
      numerator: z.number().int().min(1).max(12),
      denominator: z.number().int().min(2).max(12),
      factor: z.number().int().min(2).max(4),
      stage: z.enum(["whole", "partition", "count"]),
    })
    .refine(
      (a) => a.numerator < a.denominator && a.denominator * a.factor <= 36,
      "Use a proper, readable fraction",
    ),
  z
    .object({
      ...action,
      type: z.literal("showBalanceEquation"),
      sceneId: z.string().max(80),
      coefficient: z.number().int().min(2).max(12),
      constant: z.number().int().min(1).max(30),
      total: z.number().int().min(1).max(144),
      stage: z.enum(["given", "subtract", "divide"]),
    })
    .refine(
      (a) =>
        a.total > a.constant && (a.total - a.constant) % a.coefficient === 0,
      "Use a checked positive integer solution",
    ),
  z.object({
    ...action,
    type: z.literal("focusAtomParticle"),
    targetId: z.string().max(80),
    particle: z.enum(["protons", "neutrons", "electrons"]),
  }),
  z.object({
    ...action,
    type: z.literal("highlightEvidence"),
    targetId: z.string().max(80),
    quote: z.string().min(1).max(160),
  }),
] as const;

/** Only transform a pair of existing, equivalent source fractions. Never derive
 * an answer from the assessment or choose a distractor as an example. */
export function fractionTransformation(
  n: number,
  d: number,
  factor: number,
  id: string,
  atWord = 0,
): CanvasAction[] {
  const draft = {
    type: "showFractionPartition" as const,
    id,
    sceneId: id,
    owner: "tutor" as const,
    numerator: n,
    denominator: d,
    factor,
    stage: "whole" as const,
    atWord,
  };
  if (!transformationSchemas[0].safeParse(draft).success) return [];
  return (["whole", "partition", "count"] as const).map((stage, i) => ({
    ...draft,
    stage,
    id: `${id}-${i}`,
    atWord: atWord + i * 8,
  }));
}

/** A separate authored example must agree with the arithmetic before we offer
 * a balance transformation. Unsupported algebra stays in the ordinary renderer. */
export function balanceExample(example: Question): CanvasAction[] {
  if (example.subject !== "Math") return [];
  const match = example.prompt.match(/\b(\d+)\s*x\s*\+\s*(\d+)\s*=\s*(\d+)\b/i);
  if (!match) return [];
  const coefficient = Number(match[1]),
    constant = Number(match[2]),
    total = Number(match[3]);
  const solution = (total - constant) / coefficient;
  if (example.answer.replace(/^x\s*=\s*/i, "").trim() !== String(solution))
    return [];
  const base = {
    type: "showBalanceEquation" as const,
    id: "balance",
    sceneId: "balance",
    owner: "tutor" as const,
    atWord: 0,
    coefficient,
    constant,
    total,
    stage: "given" as const,
  };
  if (!transformationSchemas[1].safeParse(base).success) return [];
  return (["given", "subtract", "divide"] as const).map((stage, i) => ({
    ...base,
    id: `balance-${i}`,
    stage,
    atWord: i * 9,
  }));
}

export function animateSourceActions(actions: CanvasAction[]): CanvasAction[] {
  const bars = actions.filter((a) => a.type === "showFractionBar");
  let pair: { numerator: number; denominator: number }[] | undefined =
    bars.length === 2 ? bars : undefined;
  let replaced = new Set(pair ? bars.map((a) => a.id) : []);
  const comparison = actions.find((a) => a.type === "compareFractions");
  const grouped = actions.find(
    (a) => a.type === "showFractionBars" && a.bars.length === 2,
  );
  if (!pair && comparison?.type === "compareFractions") {
    pair = [comparison.left, comparison.right];
    replaced = new Set([comparison.id]);
  }
  if (!pair && grouped?.type === "showFractionBars") {
    pair = grouped.bars;
    replaced = new Set([grouped.id]);
  }
  let result = actions;
  if (pair) {
    const [first, second] = pair;
    const factor = second.denominator / first.denominator;
    const frames =
      second.numerator === first.numerator * factor
        ? fractionTransformation(
            first.numerator,
            first.denominator,
            factor,
            "fraction-change",
            bars[0]?.atWord ?? comparison?.atWord ?? grouped?.atWord ?? 0,
          )
        : [];
    if (frames.length)
      result = [...actions.filter((a) => !replaced.has(a.id)), ...frames];
  }
  return result.flatMap((a) =>
    a.type === "showEvidenceCard" && a.highlights.length
      ? [
          { ...a, highlights: [] },
          ...a.highlights
            .filter((q) => a.text.includes(q))
            .map((quote, i): CanvasAction => ({
              type: "highlightEvidence",
              id: `${a.id}-focus-${i}`,
              owner: "tutor",
              atWord: a.atWord + 4 + i * 4,
              targetId: a.id,
              quote,
            })),
        ]
      : [a],
  );
}

/** Additional focus candidates are available to the teacher, not auto-played. */
export function focusCandidates(actions: CanvasAction[]): CanvasAction[] {
  return actions.flatMap((a) =>
    a.type === "showAtomModel"
      ? (["protons", "neutrons", "electrons"] as const).map(
          (particle): CanvasAction => ({
            type: "focusAtomParticle",
            id: `${a.id}-${particle}`,
            owner: "tutor",
            atWord: 0,
            targetId: a.id,
            particle,
          }),
        )
      : [],
  );
}
