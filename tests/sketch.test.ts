import test from "node:test";
import assert from "node:assert/strict";
import {
  checkRelation,
  checkSketches,
  sketchBlockSchema,
  sketchNumbers,
  type SketchBlock,
} from "../src/lib/teaching/sketch";
import type { Question } from "../src/lib/types";

const question = (prompt: string, answer: string) =>
  ({ id: "q", prompt, answer, subject: "Math" }) as unknown as Question;
const pending = {
  question: question("Solve x + 5 = 9.", "4"),
  answerRevealed: false,
};
const other = {
  question: question("Which is larger: 1/2 or 1/4?", "1/2"),
  answerRevealed: false,
};
const check = (
  blocks: SketchBlock[],
  ctx = other,
  existing: SketchBlock[] = [],
) =>
  checkSketches(
    blocks.map((b) => sketchBlockSchema.parse(b)),
    ctx,
    existing,
  );

test("relations: true arithmetic passes, false arithmetic and chains are rejected", () => {
  assert.deepEqual(checkRelation("3 × 4 = 12"), {});
  assert.deepEqual(checkRelation("2/4 = 1/2"), {});
  assert.deepEqual(checkRelation("3 − 2 ≠ 3"), {});
  assert.deepEqual(checkRelation("−3 × −2 = 6"), {});
  assert.deepEqual(checkRelation("3² + 4² = 5²"), {});
  assert.deepEqual(checkRelation("1/3 < 1/2"), {});
  assert.match(checkRelation("3 × 4 = 13").error!, /false/);
  assert.match(checkRelation("3 − 2 = 3").error!, /false/);
  assert.match(checkRelation("2 + 2").error!, /relation/);
  assert.match(checkRelation("x + y = 3").error!, /more than one unknown/);
});

test("relations: linear unknowns are solved, implicit products supported", () => {
  assert.equal(checkRelation("x + 5 = 9").root, 4);
  assert.equal(checkRelation("3x + 2 = 11").root, 3);
  assert.equal(checkRelation("2(n + 1) = 10").root, 4);
  assert.match(checkRelation("x² = 9").error!, /not linear|not supported/);
  assert.match(checkRelation("x + 1 = x + 2").error!, /no solution/);
});

test("a derivation must keep one solution throughout", () => {
  const good: SketchBlock = {
    kind: "equations",
    id: "eq",
    title: null,
    lines: [
      { math: "x + 3 = 10", note: null },
      { math: "x + 3 − 3 = 10 − 3", note: "− 3 from both sides" },
      { math: "x = 7", note: null },
    ],
  };
  assert.deepEqual(check([good]), []);
  const broken = structuredClone(good) as Extract<
    SketchBlock,
    { kind: "equations" }
  >;
  broken.lines[2].math = "x = 13";
  assert.match(check([broken]).join(), /changes the solution/);
});

test("balance, fraction bars, number line and shapes are checked", () => {
  assert.deepEqual(
    check([
      { kind: "balance", id: "b", left: "x + 5", right: "12", removeBoth: "5" },
    ]),
    [],
  );
  assert.match(
    check([
      {
        kind: "fractionBars",
        id: "f",
        bars: [
          { numerator: 1, denominator: 2, label: null },
          { numerator: 2, denominator: 5, label: null },
        ],
        equal: true,
      },
    ]).join(),
    /not equal/,
  );
  assert.deepEqual(
    check([
      {
        kind: "fractionBars",
        id: "f",
        bars: [
          { numerator: 1, denominator: 3, label: null },
          { numerator: 2, denominator: 6, label: "1/3 = 2/6" },
        ],
        equal: true,
      },
    ]),
    [],
  );
  assert.deepEqual(
    check([
      {
        kind: "numberLine",
        id: "n",
        min: 0,
        max: 10,
        step: 1,
        points: [],
        jumps: [
          { from: 2, to: 5, label: "+3" },
          { from: 5, to: 10, label: "×2" },
        ],
      },
    ]),
    [],
  );
  assert.match(
    check([
      {
        kind: "numberLine",
        id: "n",
        min: 0,
        max: 10,
        step: 1,
        points: [],
        jumps: [{ from: 2, to: 6, label: "+3" }],
      },
    ]).join(),
    /does not reach/,
  );
  assert.deepEqual(
    check([{ kind: "rightTriangle", id: "t", a: "6", b: "8", c: "10" }]),
    [],
  );
  assert.match(
    check([{ kind: "rightTriangle", id: "t", a: "6", b: "8", c: "11" }]).join(),
    /a² \+ b²/,
  );
  assert.match(
    check([
      {
        kind: "rectangle",
        id: "r",
        width: "3",
        height: "4",
        inside: "Area = 14",
      },
    ]).join(),
    /area/,
  );
  assert.match(
    check([
      {
        kind: "table",
        id: "p",
        headers: ["Product", "Result"],
        rows: [
          ["3 × −1", "−3"],
          ["3 × −2 = −5", "x"],
        ],
      },
    ]).join(),
    /false/,
  );
});

test("marks must point at an existing drawn item", () => {
  const eq: SketchBlock = {
    kind: "equations",
    id: "eq",
    title: null,
    lines: [
      { math: "3 = 3", note: null },
      { math: "3 − 2 ≠ 3", note: "only the left changed" },
    ],
  };
  assert.deepEqual(
    check([eq, { kind: "mark", id: "m1", target: "eq", item: 1 }]),
    [],
  );
  assert.match(
    check([{ kind: "mark", id: "m1", target: "eq", item: 0 }]).join(),
    /not a drawn block/,
  );
  assert.match(
    check([{ kind: "mark", id: "m1", target: "eq", item: 5 }], other, [
      eq,
    ]).join(),
    /no item 5/,
  );
  assert.match(check([eq], other, [eq]).join(), /already drawn/);
});

test("a sketch may not solve the pending task unless its answer is unlocked", () => {
  const solved: SketchBlock = {
    kind: "equations",
    id: "eq",
    title: null,
    lines: [
      { math: "x + 5 = 9", note: null },
      { math: "x = 4", note: null },
    ],
  };
  assert.match(check([solved], pending).join(), /pending task/);
  assert.deepEqual(check([solved], { ...pending, answerRevealed: true }), []);
  // Writing the task itself, or a separate example, is fine.
  assert.deepEqual(
    check(
      [
        {
          kind: "equations",
          id: "eq",
          title: null,
          lines: [{ math: "x + 5 = 9", note: null }],
        },
      ],
      pending,
    ),
    [],
  );
  assert.deepEqual(
    check(
      [
        {
          kind: "balance",
          id: "b",
          left: "x + 3",
          right: "10",
          removeBoth: "3",
        },
      ],
      pending,
    ),
    [],
  );
  assert.match(
    check(
      [
        {
          kind: "balance",
          id: "b",
          left: "x + 5",
          right: "9",
          removeBoth: "5",
        },
      ],
      pending,
    ).join(),
    /pending task/,
  );
  // Showing both options of a choice question is a hint; asserting one is not.
  const bars: SketchBlock = {
    kind: "fractionBars",
    id: "f",
    equal: false,
    bars: [
      { numerator: 1, denominator: 2, label: null },
      { numerator: 1, denominator: 4, label: null },
    ],
  };
  assert.deepEqual(check([bars]), []);
  assert.match(
    check([
      bars,
      { kind: "note", id: "n", text: "1/2 > 1/4 because halves are bigger" },
    ]).join(),
    /pending task/,
  );
});

test("numbers written in a checked sketch are collected for speech grounding", () => {
  const numbers = sketchNumbers([
    { kind: "balance", id: "b", left: "x + 3", right: "10", removeBoth: "3" },
  ]);
  assert.deepEqual(numbers.sort(), ["10", "3"]);
});

import { layoutSketch } from "../src/lib/teaching/sketch-layout";
import { linearAfterRemoval } from "../src/lib/teaching/sketch";

const samples: SketchBlock[] = [
  {
    kind: "equations",
    id: "a",
    title: "Same change on both sides",
    lines: [
      { math: "3 = 3", note: null },
      {
        math: "3 − 2 ≠ 3",
        note: "only one side changed, so it is no longer equal",
      },
    ],
  },
  { kind: "balance", id: "b", left: "x + 3", right: "10", removeBoth: "3" },
  {
    kind: "fractionBars",
    id: "c",
    equal: true,
    bars: [
      { numerator: 1, denominator: 2, label: null },
      { numerator: 2, denominator: 4, label: "same amount, more pieces" },
    ],
  },
  {
    kind: "numberLine",
    id: "d",
    min: -5,
    max: 15,
    step: 1,
    points: [{ value: 2, label: "start" }],
    jumps: [
      { from: 2, to: 9, label: "+7" },
      { from: 9, to: -3, label: "−12" },
    ],
  },
  { kind: "groups", id: "e", groups: 7, each: 12, label: "7 × 12 = 84" },
  {
    kind: "table",
    id: "f",
    headers: ["Product", "Result"],
    rows: [
      ["3 × 2", "6"],
      ["3 × 1", "3"],
      ["3 × 0", "0"],
      ["3 × −1", "−3"],
    ],
  },
  { kind: "rightTriangle", id: "g", a: "3", b: "4", c: "?" },
  {
    kind: "rectangle",
    id: "h",
    width: "6 cm",
    height: "4 cm",
    inside: "Area = 24 square cm",
  },
  {
    kind: "note",
    id: "i",
    text: "Whatever you do to one side, do to the other side too, so the scale stays level.",
  },
];

test("every sketch kind lays out finite geometry inside its frame", () => {
  for (const block of samples) {
    const layout = layoutSketch(block);
    assert.ok(layout.primitives.length > 0, block.kind);
    assert.ok(
      layout.height > 20 && layout.height < 700,
      `${block.kind} height ${layout.height}`,
    );
    assert.ok(layout.label.length > 3);
    const numbers = layout.primitives.flatMap((p) =>
      p.kind === "text"
        ? [p.x, p.y, p.delay]
        : [
            ...(
              p.d +
              " " +
              ("transform" in p ? (p.transform ?? "") : "")
            ).matchAll(/-?\d+(?:\.\d+)?|NaN|Infinity/g),
          ].map((m) => Number(m[0])),
    );
    assert.ok(
      numbers.every(Number.isFinite),
      `${block.kind} has non-finite geometry`,
    );
    for (const p of layout.primitives)
      if (p.kind === "stroke" && p.transform) {
        const [, x, y] = p.transform
          .match(/translate\(([-\d.]+) ([-\d.]+)\)/)!
          .map(Number);
        assert.ok(
          x >= -40 && x <= layout.width + 10 && y >= -10 && y <= layout.height,
          `${block.kind} glyph at ${x},${y}`,
        );
      }
  }
});

test("marks have an item box for every markable item", () => {
  assert.equal(layoutSketch(samples[0]).items.length, 2);
  assert.equal(layoutSketch(samples[3]).items.length, 3);
  assert.equal(layoutSketch(samples[5]).items.length, 4);
});

test("a balance shows the simplified sides after removing the same amount", () => {
  assert.equal(linearAfterRemoval("x + 5", "5"), "x");
  assert.equal(linearAfterRemoval("12", "5"), "7");
  assert.equal(linearAfterRemoval("2x + 1", "4"), "2x − 3");
  assert.match(layoutSketch(samples[1]).label, /x = 7/);
});
