import { z } from "zod";
import { parseMath } from "../math";
import type { Question } from "../types";

/**
 * Tutor sketches: small, declarative board blocks the tutor model may author
 * while it explains (a derivation, a balance, fraction bars, a number line…).
 * Layout and drawing are code-owned; the model never supplies coordinates,
 * markup or code. Every block is checked before it can be shown: arithmetic
 * must be true, a derivation must keep one solution, and a sketch may not
 * solve the pending task unless its answer has been unlocked.
 */
const blockId = z
  .string()
  .regex(/^[a-z][a-z0-9-]{0,23}$/)
  .describe("Short id, e.g. 'balance' or 'eq1'. Unique on the board.");
const label = z.string().trim().min(1).max(40);
const short = (max: number) => z.string().trim().min(1).max(max);
const math = z
  .string()
  .trim()
  .min(1)
  .max(48)
  .describe("Plain maths: digits, one letter unknown, + − × ÷ / ( ) ² = ≠ < >");

export const sketchBlockSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("equations"),
    id: blockId,
    title: label.nullable(),
    lines: z
      .array(z.object({ math, note: label.nullable() }))
      .min(1)
      .max(6),
  }),
  z.object({
    kind: z.literal("balance"),
    id: blockId,
    left: math,
    right: math,
    removeBoth: math.nullable(),
  }),
  z.object({
    kind: z.literal("fractionBars"),
    id: blockId,
    bars: z
      .array(
        z.object({
          numerator: z.number().int().min(0).max(24),
          denominator: z.number().int().min(1).max(24),
          label: label.nullable(),
        }),
      )
      .min(1)
      .max(4),
    equal: z.boolean(),
  }),
  z.object({
    kind: z.literal("numberLine"),
    id: blockId,
    min: z.number().min(-100).max(100),
    max: z.number().min(-100).max(100),
    step: z.number().min(0.05).max(50),
    points: z
      .array(z.object({ value: z.number(), label: label.nullable() }))
      .max(6),
    jumps: z
      .array(
        z.object({
          from: z.number(),
          to: z.number(),
          label: label.nullable(),
        }),
      )
      .max(6),
  }),
  z.object({
    kind: z.literal("groups"),
    id: blockId,
    groups: z.number().int().min(1).max(10),
    each: z.number().int().min(0).max(12),
    label: label.nullable(),
  }),
  z.object({
    kind: z.literal("table"),
    id: blockId,
    headers: z.array(label).min(2).max(4),
    rows: z.array(z.array(label).min(2).max(4)).min(1).max(8),
  }),
  z.object({
    kind: z.literal("rightTriangle"),
    id: blockId,
    a: label,
    b: label,
    c: label,
  }),
  z.object({
    kind: z.literal("rectangle"),
    id: blockId,
    width: label,
    height: label,
    inside: label.nullable(),
  }),
  z.object({
    kind: z.literal("note"),
    id: blockId,
    text: z.string().trim().min(1).max(90),
  }),
  z.object({
    kind: z.literal("flow"),
    id: blockId,
    steps: z
      .array(
        z.object({
          text: label,
          arrow: short(20)
            .nullable()
            .describe("Label on the arrow to the next step, e.g. 'eaten by'"),
        }),
      )
      .min(2)
      .max(6),
    cycle: z
      .boolean()
      .describe("true when the last step leads back to the first"),
  }),
  z.object({
    kind: z.literal("timeline"),
    id: blockId,
    events: z
      .array(z.object({ when: short(16), text: label }))
      .min(2)
      .max(6),
  }),
  z.object({
    kind: z.literal("wordParts"),
    id: blockId,
    word: short(24),
    parts: z
      .array(z.object({ text: short(12), meaning: short(24).nullable() }))
      .min(2)
      .max(4),
  }),
  z.object({
    kind: z.literal("sentence"),
    id: blockId,
    text: short(140),
    highlights: z
      .array(
        z.object({
          words: label.describe("Exact words copied from text"),
          label: short(20).nullable(),
        }),
      )
      .min(1)
      .max(4),
  }),
  z.object({
    kind: z.literal("compare"),
    id: blockId,
    left: short(24),
    right: short(24),
    leftOnly: z.array(short(24)).max(4),
    both: z.array(short(24)).max(4),
    rightOnly: z.array(short(24)).max(4),
  }),
  z.object({
    kind: z.literal("web"),
    id: blockId,
    center: label,
    branches: z.array(label).min(2).max(6),
  }),
  z.object({
    kind: z.literal("compass"),
    id: blockId,
    intermediate: z.boolean().describe("also show NE, SE, SW and NW"),
  }),
  z.object({
    kind: z.literal("mark"),
    id: blockId,
    target: blockId.describe("id of a block already drawn"),
    item: z
      .number()
      .int()
      .min(0)
      .max(9)
      .describe(
        "0-based line, bar, row, point, jump, step, event, part, highlight, item, branch or direction to circle",
      ),
  }),
]);
export type SketchBlock = z.infer<typeof sketchBlockSchema>;

export const sketchInstructions = `SKETCHING ON THE WHITEBOARD
Like a teacher at a whiteboard, you may draw while you talk when boardContext.canDraw is true. Put drawings in board.sketch (default []). Code lays them out and animates them as the step is spoken; you only describe content. Draw when a picture makes a relationship visible: a minimal counterexample (3 = 3, then subtract from one side only), a balance with the same amount removed from both sides, a separate worked example line by line, a pattern table (3 × 2, 3 × 1, 3 × 0, 3 × −1…), fraction bars of equal width, jumps on a number line, equal groups, a labelled right triangle or rectangle. Do not draw for greetings, praise, tangents or one-line answers.
Build progressively: one new block per step, introduced by the sentence that explains it ("Here is a balance with x plus 5 on the left and 9 on the right."). Later steps add the change, or use mark to circle a line, bar, row, point or jump you are talking about. Never announce a drawing you do not include. Reuse an id only through mark.
Block kinds: equations {title, lines:[{math, note}]}, each math line is one relation and note is a short reason ("− 5 from both sides"); balance {left, right, removeBoth}; fractionBars {bars:[{numerator, denominator, label}], equal}; numberLine {min, max, step, points, jumps:[{from, to, label like "+3"}]}; groups {groups, each, label}; table {headers, rows}; rightTriangle {a, b, c side labels, "?" for unknown}; rectangle {width, height, inside}; note {text: a short principle, no question}; mark {target, item}.
Beyond maths: flow {steps:[{text, arrow}], cycle} for a process, sequence, food chain or cause and effect (arrow labels the link, e.g. "eaten by", "so"; cycle true loops the last step to the first, as in the water cycle or a life cycle); timeline {events:[{when, text}]} in time order, earliest first; wordParts {word, parts:[{text, meaning}]} to split a word into prefix, root and suffix; sentence {text, highlights:[{words, label}]} to underline exact words of a sentence (a context clue, evidence, the subject or verb); compare {left, right, leftOnly, both, rightOnly} as a Venn diagram; web {center, branches} for a main idea and its details or the parts of a topic; compass {intermediate} for map directions. Keep every text short: a few words, not a sentence, except sentence.text. mark circles a step, event, part, highlight, compare item (leftOnly, then both, then rightOnly), branch or direction (N, E, S, W, then NE, SE, SW, NW).
Maths format: digits, a single letter for an unknown, + − × ÷ / ( ) ² and one of = ≠ < >. Use × for multiplication, never the letter x. Every relation must be TRUE; every line of a derivation must keep the same solution. Fractions in a bar must be proper. Code verifies this and rejects false or unsupported drawings.
Do not draw the pending task's solution unless answerRevealed; teach with a separate example using different numbers instead. For a word answer, do not write it beside the question's own terms, circle it, or show it without the other choices; teach the idea with a different example (another prefix, another food chain, another sentence's clue). Numbers you introduce in a checked sketch may be spoken; do not speak other new numbers.`;

const RELATION = /(≠|≤|≥|<|>|=)/;
const VARIABLE = /(?<![a-z])[a-wyz](?![a-z])|(?<![a-z×])x(?![a-z])/gi;

/** Make a maths line parseable: powers, implicit products, unicode minus. */
function normalise(expression: string, variable?: string, value?: number) {
  let e = expression
    .replace(/[−–]/g, "-")
    .replace(/[·∙]/g, "×")
    .replace(/\s+/g, "");
  if (variable && value !== undefined) {
    const v = `(${value})`;
    e = e.replace(new RegExp(`(?<![a-z])${variable}(?![a-z])`, "gi"), v);
  }
  // 3(…) or )( → explicit multiplication.
  e = e.replace(/(\d|\))(?=\()/g, "$1×");
  // n² / n^2 / (…)² → repeated multiplication (small integer powers only).
  for (let i = 0; i < 4; i++)
    e = e.replace(
      /(\d+(?:\.\d+)?|\([^()]*\))(?:\^(\d)|([²³]))/g,
      (_, base: string, caret?: string, sup?: string) => {
        const n = Number(caret ?? (sup === "²" ? 2 : 3));
        return n >= 1 && n <= 3 ? Array(n).fill(base).join("×") : "NaN";
      },
    );
  return e;
}

function value(expression: string, variable?: string, x?: number) {
  const n = parseMath(normalise(expression, variable, x));
  return n === null || !Number.isFinite(n) ? null : n;
}

function variablesIn(text: string) {
  return new Set((text.match(VARIABLE) ?? []).map((v) => v.toLowerCase()));
}

const close = (a: number, b: number) =>
  Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a), Math.abs(b));

function holds(relation: string, a: number, b: number) {
  switch (relation) {
    case "=":
      return close(a, b);
    case "≠":
      return !close(a, b);
    case "<":
      return a < b && !close(a, b);
    case ">":
      return a > b && !close(a, b);
    case "≤":
      return a < b || close(a, b);
    default:
      return a > b || close(a, b);
  }
}

/** Solution of a linear equation in one unknown, or why it is not drawable. */
function solveLinear(left: string, right: string, variable: string) {
  const f = (x: number) => {
    const l = value(left, variable, x),
      r = value(right, variable, x);
    return l === null || r === null ? null : l - r;
  };
  const [f0, f1, f2] = [f(0), f(1), f(2)];
  if (f0 === null || f1 === null || f2 === null)
    return { error: `"${left} = ${right}" is not supported maths` };
  if (!close(f2 - f1, f1 - f0))
    return { error: `"${left} = ${right}" is not linear` };
  const slope = f1 - f0;
  if (close(slope, 0))
    return close(f0, 0)
      ? { identity: true as const }
      : { error: `"${left} = ${right}" has no solution` };
  return { root: -f0 / slope };
}

/** Check one maths line. Returns the unknown's solution when it has one. */
export function checkRelation(
  line: string,
  known?: { variable: string; root: number },
): { error?: string; variable?: string; root?: number } {
  const parts = line.split(RELATION).map((p) => p.trim());
  if (parts.length < 3 || parts.some((p) => !p))
    return { error: `"${line}" needs one relation such as =` };
  const relations = parts.filter((_, i) => i % 2 === 1);
  const sides = parts.filter((_, i) => i % 2 === 0);
  if (relations.some((r) => r !== "=") && relations.length > 1)
    return { error: `"${line}" chains different relations` };
  const unknowns = variablesIn(line);
  if (unknowns.size > 1)
    return { error: `"${line}" uses more than one unknown` };
  const variable = [...unknowns][0];
  if (!variable) {
    const values = sides.map((s) => value(s));
    if (values.some((v) => v === null))
      return { error: `"${line}" is not supported maths` };
    for (let i = 0; i < relations.length; i++)
      if (!holds(relations[i], values[i]!, values[i + 1]!))
        return { error: `"${line}" is false` };
    return {};
  }
  if (relations.length !== 1 || relations[0] !== "=")
    return { error: `"${line}": use = with an unknown` };
  const solved = solveLinear(sides[0], sides[1], variable);
  if ("error" in solved) return { error: solved.error };
  if ("identity" in solved) return { variable };
  if (known && known.variable === variable && !close(known.root, solved.root))
    return {
      error: `"${line}" changes the solution of the earlier lines`,
    };
  return { variable, root: solved.root };
}

/** "x + 5" minus 5 → "x"; "12" minus 5 → "7". Null if not linear. */
export function linearAfterRemoval(expression: string, removed: string) {
  const n = value(removed);
  if (n === null) return null;
  const variable = [...variablesIn(expression)][0];
  const f0 = value(expression, variable, 0),
    f1 = value(expression, variable, 1),
    f2 = value(expression, variable, 2);
  if (f0 === null || f1 === null || f2 === null || !close(f2 - f1, f1 - f0))
    return null;
  const show = (k: number) =>
    String(Number.isInteger(k) ? k : Number(k.toFixed(3))).replace("-", "−");
  const a = variable ? f1 - f0 : 0,
    b = f0 - n;
  if (close(a, 0)) return show(b);
  const term =
    a === 1 ? variable! : a === -1 ? `−${variable}` : `${show(a)}${variable}`;
  if (close(b, 0)) return term;
  return b > 0 ? `${term} + ${show(b)}` : `${term} − ${show(-b)}`;
}

/** Relations written inside free text (labels, notes, table cells). */
function embeddedRelations(text: string) {
  return (
    text.match(
      /(?:[-−]\s*)?[\d(][\d\s.+\-−×÷*/()²]*(?:≠|=|<|>)[\s\d(+\-−.][\d\s.+\-−×÷*/()²]*/g,
    ) ?? []
  ).map((m) => m.trim());
}

function numeric(label: string) {
  return /^\s*[-−]?\d/.test(label) ? value(label) : null;
}

export interface SketchContext {
  question: Question;
  answerRevealed: boolean;
}

/** Every number written in the sketches, for speech grounding. */
export function sketchNumbers(blocks: SketchBlock[]) {
  return [
    ...new Set(
      blocks.flatMap(
        (b) =>
          JSON.stringify({ ...b, id: "", kind: "" }).match(/\d+(?:\.\d+)?/g) ??
          [],
      ),
    ),
  ];
}

function sketchText(block: SketchBlock): string {
  switch (block.kind) {
    case "equations":
      return block.lines.map((l) => l.math).join(" ; ");
    case "balance":
      return `${block.left} = ${block.right}`;
    case "fractionBars":
      return block.bars.map((b) => `${b.numerator}/${b.denominator}`).join(" ");
    case "numberLine":
      return [
        ...block.points.map((p) => String(p.value)),
        ...block.jumps.map((j) => `${j.from} ${j.to}`),
      ].join(" ");
    case "groups":
      return `${block.groups} ${block.each} ${block.label ?? ""}`;
    case "table":
      return [...block.headers, ...block.rows.flat()].join(" ");
    case "rightTriangle":
      return `${block.a} ${block.b} ${block.c}`;
    case "rectangle":
      return `${block.width} ${block.height} ${block.inside ?? ""}`;
    case "note":
      return block.text;
    case "mark":
      return "";
    default:
      return wordUnits(block).join(" ; ");
  }
}

const compassPoints = ["north", "east", "south", "west"];
const intermediatePoints = ["northeast", "southeast", "southwest", "northwest"];

/** The separate statements of a word diagram, in mark order first. A mark's
 * item n is unit n. Titles (a word, a centre idea, sides) follow. */
export function wordUnits(block: SketchBlock): string[] {
  switch (block.kind) {
    case "flow":
      return block.steps.map((s) => [s.text, s.arrow ?? ""].join(" ").trim());
    case "timeline":
      return block.events.map((e) => `${e.when} ${e.text}`);
    case "wordParts":
      return [
        ...block.parts.map((p) => `${p.text} ${p.meaning ?? ""}`.trim()),
        block.word,
      ];
    case "sentence":
      return [
        ...block.highlights.map((h) => `${h.words} ${h.label ?? ""}`.trim()),
        block.text,
      ];
    case "compare":
      return [
        ...block.leftOnly,
        ...block.both,
        ...block.rightOnly,
        block.left,
        block.right,
      ];
    case "web":
      return [...block.branches, block.center];
    case "compass":
      return block.intermediate
        ? [...compassPoints, ...intermediatePoints]
        : compassPoints;
    case "table":
      return [...block.rows.map((row) => row.join(" ")), ...block.headers];
    case "equations":
      return block.lines.map((l) => `${l.math} ${l.note ?? ""}`.trim());
    default:
      return [sketchText(block)];
  }
}

const normalWords = (text: string) =>
  text
    .toLowerCase()
    .replace(/[’']/g, "'")
    .replace(/[^a-z0-9'\s-]+/g, " ")
    .split(/[\s-]+/)
    .filter(Boolean);
const containsPhrase = (text: string, phrase: string) => {
  const words = normalWords(text),
    target = normalWords(phrase);
  if (!target.length) return false;
  for (let i = 0; i + target.length <= words.length; i++)
    if (target.every((w, j) => words[i + j] === w)) return true;
  return false;
};
const questionWords = new Set(
  "which what does most likely mean means word words sentence about before after kind type would could should there their these those from with that this have been into your they them then than when where while each many much some more less best both other called answer true false choose pick following below above".split(
    " ",
  ),
);
const stem = (w: string) => w.replace(/(ing|ed|es|s)$/, "").slice(0, 6);

/** A diagram may teach around a word answer, but may not single it out:
 * pairing it with the question's own terms, circling it, or naming it
 * while leaving out every other choice. */
function pointsAtWordAnswer(
  blocks: SketchBlock[],
  ctx: SketchContext,
  drawn: Map<string, SketchBlock>,
) {
  const answer = ctx.question.answer.trim();
  if (
    answer.length < 2 ||
    /^(yes|no|true|false)$/i.test(answer) ||
    !normalWords(answer).length
  )
    return false;
  const answerStems = new Set(normalWords(answer).map(stem));
  const promptTerms = new Set(
    normalWords(ctx.question.prompt)
      .filter((w) => w.length >= 4 && !questionWords.has(w))
      .map(stem)
      .filter((w) => !answerStems.has(w)),
  );
  const units = blocks.flatMap((b) =>
    b.kind === "mark" ? [] : wordUnits(b).slice(0, markableCount(b) || 1),
  );
  const named = units.filter((u) => containsPhrase(u, answer));
  if (
    named.some((u) =>
      normalWords(u)
        .map(stem)
        .some((w) => promptTerms.has(w)),
    )
  )
    return true;
  for (const b of blocks) {
    if (b.kind !== "mark") continue;
    const target = drawn.get(b.target);
    const unit = target ? wordUnits(target)[b.item] : undefined;
    if (unit && containsPhrase(unit, answer)) return true;
  }
  const others = (ctx.question.choices ?? []).filter(
    (c) => c.trim().toLowerCase() !== answer.toLowerCase(),
  );
  const all = blocks.flatMap((b) => (b.kind === "mark" ? [] : wordUnits(b)));
  return (
    others.length > 0 &&
    all.some((u) => containsPhrase(u, answer)) &&
    !others.some((c) => all.some((u) => containsPhrase(u, c)))
  );
}

/** A sketch must not work the pending task through to its answer. */
function solvesPendingTask(
  blocks: SketchBlock[],
  ctx: SketchContext,
  drawn: Map<string, SketchBlock> = new Map(),
) {
  if (ctx.answerRevealed) return false;
  const answer = ctx.question.answer.trim();
  if (!answer) return false;
  const text = blocks.map(sketchText).join(" ; ");
  const answerValue = value(answer);
  if (answerValue === null) return pointsAtWordAnswer(blocks, ctx, drawn);
  const taskNumbers = new Set(
    ctx.question.prompt.match(/\d+(?:\.\d+)?/g) ?? [],
  );
  const written = new Set(text.match(/\d+(?:\.\d+)?/g) ?? []);
  const usesTask =
    taskNumbers.size > 0 && [...taskNumbers].every((n) => written.has(n));
  if (!usesTask) return false;
  // The task's own numbers are on the board, so the board may not state its
  // answer. Showing the quantities of a choice question is a fair hint;
  // asserting which one is the answer (or computing it) is not.
  const compact = answer.replace(/\s/g, "");
  const statements = blocks.flatMap((b) => {
    switch (b.kind) {
      case "equations":
        return b.lines.flatMap((l) => [l.math, l.note ?? ""]);
      case "note":
        return [b.text];
      case "table":
        return b.rows.flat();
      case "groups":
        return [b.label ?? ""];
      case "rectangle":
        return [b.inside ?? ""];
      case "numberLine":
        return [
          ...b.points.map((p) => `${p.value} ${p.label ?? ""}`),
          ...b.jumps.map((j) => `${j.to}`),
        ];
      case "fractionBars":
        return b.equal
          ? b.bars.map((bar) => `= ${bar.numerator}/${bar.denominator}`)
          : b.bars.map((bar) => bar.label ?? "");
      default:
        return [];
    }
  });
  const statesAnswer = (s: string) => {
    const c = s.replace(/\s/g, "").replace(/−/g, "-");
    if (compact.includes("/")) return c.includes(compact) && /[=<>≠]/.test(c);
    return new RegExp(
      `(^|[^\\d./])${compact.replace(/[-−]/, "-").replace(/\./g, "\\.")}($|[^\\d./])`,
    ).test(c);
  };
  const isolates = (line: string) => {
    const m = line
      .replace(/\s/g, "")
      .match(/^(?:[a-z]=([-−]?[\d./]+)|([-−]?[\d./]+)=[a-z])$/i);
    const n = m ? value(m[1] ?? m[2]) : null;
    return n !== null && close(n, answerValue);
  };
  return (
    statements.some(statesAnswer) ||
    blocks.some(
      (b) =>
        (b.kind === "equations" && b.lines.some((l) => isolates(l.math))) ||
        // A balance with a removal shows its result underneath.
        (b.kind === "balance" &&
          b.removeBoth !== null &&
          (() => {
            const r = checkRelation(`${b.left} = ${b.right}`);
            return r.root !== undefined && close(r.root, answerValue);
          })()),
    )
  );
}

/** Check one block. `drawn` holds the ids already on the board. */
export function checkSketchBlock(
  block: SketchBlock,
  drawn: Map<string, SketchBlock>,
): string[] {
  const errors: string[] = [];
  const relation = (text: string) => {
    for (const r of embeddedRelations(text)) {
      const check = checkRelation(r);
      if (check.error) errors.push(check.error);
    }
  };
  switch (block.kind) {
    case "equations": {
      let known: { variable: string; root: number } | undefined;
      for (const line of block.lines) {
        const check = checkRelation(line.math, known);
        if (check.error) errors.push(check.error);
        else if (check.variable && check.root !== undefined)
          known ??= { variable: check.variable, root: check.root };
        if (line.note) relation(line.note);
      }
      break;
    }
    case "balance": {
      const check = checkRelation(`${block.left} = ${block.right}`);
      if (check.error) errors.push(`balance: ${check.error}`);
      if (block.removeBoth !== null && value(block.removeBoth) === null)
        errors.push("balance: removeBoth must be a number");
      if (variablesIn(block.right).size && variablesIn(block.left).size)
        errors.push("balance: keep the unknown on one side");
      break;
    }
    case "fractionBars": {
      if (block.bars.some((b) => b.numerator > b.denominator))
        errors.push("fractionBars: use proper fractions");
      const values = block.bars.map((b) => b.numerator / b.denominator);
      if (block.equal && values.some((v) => !close(v, values[0])))
        errors.push("fractionBars: bars marked equal are not equal");
      for (const b of block.bars) if (b.label) relation(b.label);
      break;
    }
    case "numberLine": {
      const span = (block.max - block.min) / block.step;
      if (block.max <= block.min)
        errors.push("numberLine: max must exceed min");
      else if (span > 24 || !close(span, Math.round(span)))
        errors.push("numberLine: use at most 24 even steps");
      const inside = (n: number) =>
        n >= block.min - 1e-9 && n <= block.max + 1e-9;
      if (block.points.some((p) => !inside(p.value)))
        errors.push("numberLine: point outside the line");
      for (const j of block.jumps) {
        if (!inside(j.from) || !inside(j.to))
          errors.push("numberLine: jump outside the line");
        const l = j.label?.replace(/\s/g, "") ?? "";
        const add = l.match(/^([+\-−])(.+)$/);
        const times = l.match(/^[×x*](.+)$/);
        if (add) {
          const n = value(add[2]);
          const delta = (add[1] === "+" ? 1 : -1) * (n ?? NaN);
          if (n === null || !close(j.to - j.from, delta))
            errors.push(
              `numberLine: jump "${j.label}" from ${j.from} does not reach ${j.to}`,
            );
        } else if (times) {
          const n = value(times[1]);
          if (n === null || !close(j.from * n, j.to))
            errors.push(
              `numberLine: jump "${j.label}" from ${j.from} does not reach ${j.to}`,
            );
        } else if (j.label) relation(j.label);
      }
      break;
    }
    case "groups":
      if (block.label) relation(block.label);
      break;
    case "table":
      if (block.rows.some((r) => r.length !== block.headers.length))
        errors.push("table: every row needs one cell per header");
      for (const cell of [...block.headers, ...block.rows.flat()])
        relation(cell);
      break;
    case "rightTriangle": {
      const [a, b, c] = [block.a, block.b, block.c].map(numeric);
      if (
        a !== null &&
        b !== null &&
        c !== null &&
        !close(a * a + b * b, c * c)
      )
        errors.push("rightTriangle: a² + b² must equal c²");
      if (a !== null && c !== null && c <= a)
        errors.push("rightTriangle: the hypotenuse c must be the longest side");
      if (b !== null && c !== null && c <= b)
        errors.push("rightTriangle: the hypotenuse c must be the longest side");
      break;
    }
    case "rectangle": {
      const [w, h] = [numeric(block.width), numeric(block.height)];
      const inside = block.inside ?? "";
      const area = inside.match(/area\s*=\s*([\d.]+)/i);
      const perimeter = inside.match(/perimeter\s*=\s*([\d.]+)/i);
      if (area && w !== null && h !== null && !close(Number(area[1]), w * h))
        errors.push("rectangle: area does not equal width × height");
      if (
        perimeter &&
        w !== null &&
        h !== null &&
        !close(Number(perimeter[1]), 2 * (w + h))
      )
        errors.push("rectangle: perimeter does not equal 2 × (width + height)");
      relation(inside.replace(/(area|perimeter)\s*=\s*[\d.]+/gi, ""));
      break;
    }
    case "note":
      if (/\?/.test(block.text))
        errors.push("note: write a statement, not a question");
      relation(block.text);
      break;
    case "flow": {
      const last = block.steps[block.steps.length - 1];
      if (!block.cycle && last.arrow)
        errors.push("flow: the last step has no arrow unless cycle is true");
      if (block.cycle && block.steps.length < 3)
        errors.push("flow: a cycle needs at least 3 steps");
      if (duplicates(block.steps.map((s) => s.text)))
        errors.push("flow: each step must be different");
      for (const s of block.steps) relation(`${s.text} ${s.arrow ?? ""}`);
      break;
    }
    case "timeline": {
      const years = block.events.map((e) =>
        /^\s*(\d{1,4})\s*(ce|ad|a\.d\.)?\s*$/i.test(e.when)
          ? Number(e.when.match(/\d+/)![0])
          : null,
      );
      if (
        years.every((y) => y !== null) &&
        years.some((y, i) => i > 0 && y! <= years[i - 1]!)
      )
        errors.push("timeline: put events in time order, earliest first");
      if (duplicates(block.events.map((e) => e.text)))
        errors.push("timeline: each event must be different");
      for (const e of block.events) relation(e.text);
      break;
    }
    case "wordParts": {
      const word = block.word.toLowerCase().replace(/[^a-z]/g, "");
      let at = 0;
      for (const part of block.parts) {
        const p = part.text.toLowerCase().replace(/[^a-z]/g, "");
        // Allow the usual spelling changes at a join: happy + ness → happiness.
        const found = [p, p.length >= 4 ? p.slice(0, -1) : ""]
          .filter(Boolean)
          .map((x) => word.indexOf(x, at))
          .find((i) => i >= 0);
        if (!p || found === undefined) {
          errors.push(
            `wordParts: "${part.text}" is not the next part of "${block.word}"`,
          );
          break;
        }
        at = found + Math.max(1, p.length - 1);
      }
      break;
    }
    case "sentence": {
      const ranges: [number, number][] = [];
      for (const h of block.highlights) {
        const range = phraseRange(block.text, h.words);
        if (!range)
          errors.push(`sentence: "${h.words}" is not in the sentence`);
        else if (ranges.some(([a, b]) => range[0] < b && a < range[1]))
          errors.push(`sentence: "${h.words}" overlaps another highlight`);
        else ranges.push(range);
      }
      break;
    }
    case "compare": {
      const items = [...block.leftOnly, ...block.both, ...block.rightOnly];
      if (items.length < 2) errors.push("compare: add at least two items");
      if (duplicates(items))
        errors.push("compare: an item can be in only one part");
      if (duplicates([block.left, block.right]))
        errors.push("compare: compare two different things");
      for (const item of items) relation(item);
      break;
    }
    case "web":
      if (duplicates([block.center, ...block.branches]))
        errors.push(
          "web: each branch must be different from the others and the centre",
        );
      for (const b of block.branches) relation(b);
      break;
    case "compass":
      break;
    case "mark": {
      const target = drawn.get(block.target);
      if (!target || target.kind === "mark" || target.kind === "note")
        errors.push(`mark: "${block.target}" is not a drawn block`);
      else if (block.item >= markableCount(target))
        errors.push(`mark: "${block.target}" has no item ${block.item}`);
      break;
    }
  }
  return errors;
}

const duplicates = (texts: string[]) => {
  const seen = texts.map((t) => normalWords(t).join(" "));
  return new Set(seen).size !== seen.length;
};

/** Token range [start, end) of a whole-word phrase within text. */
export function phraseRange(text: string, phrase: string) {
  const words = text
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => normalWords(w).join(" "));
  const target = normalWords(phrase);
  if (!target.length) return null;
  for (let i = 0; i + target.length <= words.length; i++)
    if (target.every((w, j) => words[i + j] === w))
      return [i, i + target.length] as [number, number];
  return null;
}

export function markableCount(block: SketchBlock) {
  switch (block.kind) {
    case "flow":
      return block.steps.length;
    case "timeline":
      return block.events.length;
    case "wordParts":
      return block.parts.length;
    case "sentence":
      return block.highlights.length;
    case "compare":
      return block.leftOnly.length + block.both.length + block.rightOnly.length;
    case "web":
      return block.branches.length;
    case "compass":
      return block.intermediate ? 8 : 4;
    case "equations":
      return block.lines.length;
    case "fractionBars":
      return block.bars.length;
    case "numberLine":
      return block.points.length + block.jumps.length;
    case "table":
      return block.rows.length;
    case "balance":
      return 2;
    case "groups":
      return block.groups;
    case "rightTriangle":
      return 3;
    case "rectangle":
      return 2;
    default:
      return 0;
  }
}

/** Check all sketches of one response. Errors are phrased for a repair call. */
export function checkSketches(
  blocks: SketchBlock[],
  ctx: SketchContext,
  existing: SketchBlock[] = [],
) {
  const drawn = new Map(existing.map((b) => [b.id, b]));
  const errors: string[] = [];
  for (const block of blocks) {
    if (block.kind !== "mark" && drawn.has(block.id))
      errors.push(`"${block.id}" is already drawn; use a new id or mark`);
    errors.push(...checkSketchBlock(block, drawn));
    drawn.set(block.id, block);
  }
  if (solvesPendingTask(blocks, ctx, drawn))
    errors.push(
      "a sketch works out the pending task's answer; use a separate example",
    );
  return errors;
}
