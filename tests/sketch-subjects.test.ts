import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { randomUUID } from "node:crypto";
import type { Question } from "../src/lib/types";
import type { SketchBlock } from "../src/lib/teaching/sketch";
import type { TeachingStep } from "../src/lib/teaching/teaching-step";
import type { ConversationSpeaker } from "../src/server/understanding";
process.env.DATABASE_PATH = path.join(
  mkdtempSync(path.join(tmpdir(), "davinci-subjects-")),
  "test.sqlite",
);
process.env.OPENAI_API_KEY = "";
const { checkSketches, sketchBlockSchema, markableCount } =
  await import("../src/lib/teaching/sketch");
const { layoutSketch } = await import("../src/lib/teaching/sketch-layout");
const { register } = await import("../src/server/auth");
const { createChild, saveSession, sessionById, learnerFor } =
  await import("../src/server/repository");
const { startSession } = await import("../src/server/orchestrator");
const { greeting } = await import("../src/server/conversation");
const { conversationTurn } = await import("../src/server/understanding");
const { getQuestion } = await import("../src/lib/curriculum");
const { chooseDecision } = await import("../src/lib/learning");

const q = (prompt: string, answer: string, choices?: string[]) =>
  ({
    id: "q",
    prompt,
    answer,
    choices,
    subject: "English",
  }) as unknown as Question;
const unrelated = {
  question: q("Which word rhymes with cat?", "hat", ["hat", "dog"]),
  answerRevealed: false,
};
const check = (
  blocks: unknown[],
  ctx: Parameters<typeof checkSketches>[1] = unrelated,
  existing: SketchBlock[] = [],
) =>
  checkSketches(
    blocks.map((b) => sketchBlockSchema.parse(b)),
    ctx,
    existing,
  );

const samples: SketchBlock[] = [
  {
    kind: "flow",
    id: "chain",
    cycle: false,
    steps: [
      { text: "Seeds", arrow: "eaten by" },
      { text: "Mouse", arrow: "eaten by" },
      { text: "Owl", arrow: null },
    ],
  },
  {
    kind: "flow",
    id: "cycle",
    cycle: true,
    steps: [
      { text: "Water in a lake", arrow: "heat" },
      { text: "Vapor in the air", arrow: "cools" },
      { text: "Clouds form", arrow: "falls" },
      { text: "Rain and snow", arrow: "collects" },
    ],
  },
  {
    kind: "flow",
    id: "steps",
    cycle: false,
    steps: [
      { text: "Seed", arrow: null },
      { text: "Sprout", arrow: null },
      { text: "Seedling", arrow: null },
      { text: "Young plant", arrow: null },
      { text: "Flowering plant", arrow: null },
    ],
  },
  {
    kind: "timeline",
    id: "time",
    events: [
      { when: "1903", text: "First powered flight" },
      { when: "1927", text: "Flight across the Atlantic" },
      { when: "1969", text: "People walk on the Moon" },
    ],
  },
  {
    kind: "wordParts",
    id: "parts",
    word: "unhappiness",
    parts: [
      { text: "un-", meaning: "not" },
      { text: "happy", meaning: "glad" },
      { text: "-ness", meaning: "state of" },
    ],
  },
  {
    kind: "sentence",
    id: "clue",
    text: "The frigid wind made our fingers ache, so we pulled on thick gloves.",
    highlights: [
      { words: "frigid", label: "new word" },
      { words: "fingers ache", label: "clue" },
      { words: "thick gloves", label: "clue" },
    ],
  },
  {
    kind: "compare",
    id: "venn",
    left: "Frogs",
    right: "Lizards",
    leftOnly: ["Moist skin", "Lay eggs in water"],
    both: ["Cold-blooded", "Have a backbone"],
    rightOnly: ["Dry scales"],
  },
  {
    kind: "web",
    id: "idea",
    center: "Why bees matter",
    branches: ["Carry pollen", "Help fruit grow", "Make honey", "Feed birds"],
  },
  { kind: "compass", id: "rose", intermediate: true },
];

test("every new diagram is valid, laid out inside its frame and markable", () => {
  for (const block of samples) {
    assert.deepEqual(check([block]), [], block.id);
    const layout = layoutSketch(sketchBlockSchema.parse(block));
    assert.ok(layout.primitives.length > 0, block.id);
    assert.ok(layout.height > 40 && layout.height < 700, block.id);
    assert.equal(layout.items.length, markableCount(block), block.id);
    for (const b of layout.items)
      assert.ok(
        b.x >= -12 && b.x + b.w <= layout.width + 12 && b.y >= -12,
        `${block.id} item outside frame`,
      );
    for (const p of layout.primitives) {
      const numbers =
        p.kind === "text"
          ? [p.x, p.y]
          : [
              ...(
                p.d + (p.kind === "stroke" ? (p.transform ?? "") : "")
              ).matchAll(/-?\d+(?:\.\d+)?/g),
            ].map((m) => Number(m[0]));
      assert.ok(numbers.every(Number.isFinite), `${block.id} geometry`);
      if (p.kind === "stroke" && p.transform) {
        const [, x, y] = p.transform
          .match(/translate\(([-\d.]+) ([-\d.]+)\)/)!
          .map(Number);
        assert.ok(
          x >= -4 && x <= layout.width && y >= -4 && y <= layout.height,
          `${block.id} glyph at ${x},${y}`,
        );
      }
    }
    assert.ok(layout.label.length > 10);
  }
});

test("diagrams that say something false or malformed are rejected", () => {
  const errors = (block: unknown) => check([block]).join(" | ");
  assert.match(
    errors({
      ...samples[0],
      steps: [
        { text: "A", arrow: null },
        { text: "B", arrow: "then" },
      ],
    }),
    /last step/,
  );
  assert.match(
    errors({
      ...samples[1],
      steps: samples[1].kind === "flow" ? samples[1].steps.slice(0, 2) : [],
    }),
    /at least 3/,
  );
  assert.match(
    errors({
      kind: "timeline",
      id: "t",
      events: [
        { when: "1969", text: "Moon landing" },
        { when: "1903", text: "First flight" },
      ],
    }),
    /time order/,
  );
  // Labels that are not plain years are not ordered by code.
  assert.equal(
    errors({
      kind: "timeline",
      id: "t",
      events: [
        { when: "Morning", text: "Wake up" },
        { when: "Night", text: "Sleep" },
      ],
    }),
    "",
  );
  assert.match(
    errors({
      kind: "wordParts",
      id: "w",
      word: "unhappy",
      parts: [
        { text: "un", meaning: "not" },
        { text: "sad", meaning: null },
      ],
    }),
    /not the next part/,
  );
  assert.match(
    errors({
      kind: "sentence",
      id: "s",
      text: "The cat slept.",
      highlights: [{ words: "dog", label: null }],
    }),
    /not in the sentence/,
  );
  assert.match(
    errors({
      kind: "sentence",
      id: "s",
      text: "The big cat slept.",
      highlights: [
        { words: "big cat", label: null },
        { words: "cat slept", label: null },
      ],
    }),
    /overlaps/,
  );
  assert.match(
    errors({
      kind: "compare",
      id: "c",
      left: "A",
      right: "B",
      leftOnly: ["Fur"],
      both: ["fur"],
      rightOnly: [],
    }),
    /only one part/,
  );
  assert.match(
    errors({
      kind: "web",
      id: "w",
      center: "Bees",
      branches: ["Honey", "honey"],
    }),
    /different/,
  );
  assert.match(
    errors({
      kind: "flow",
      id: "f",
      cycle: false,
      steps: [
        { text: "2 + 2 = 5", arrow: null },
        { text: "Done", arrow: null },
      ],
    }),
    /false|not true|=/i,
  );
  // A mark may circle any item of a drawn diagram, and nothing past it.
  assert.deepEqual(
    check([{ kind: "mark", id: "m", target: "rose", item: 7 }], unrelated, [
      samples[8],
    ]),
    [],
  );
  assert.match(
    check([{ kind: "mark", id: "m", target: "venn", item: 5 }], unrelated, [
      samples[6],
    ]).join(),
    /no item 5/,
  );
});

test("a word diagram may teach around the answer but not point at it", () => {
  const arid = {
    question: q(
      "In the sentence “The arid desert had not seen rain in months,” what does “arid” most likely mean?",
      "dry",
      ["dry", "wet", "icy"],
    ),
    answerRevealed: false,
  };
  // Underlining the clue is the hint a teacher gives.
  assert.deepEqual(
    check(
      [
        {
          kind: "sentence",
          id: "s",
          text: "The arid desert had not seen rain in months.",
          highlights: [{ words: "had not seen rain in months", label: "clue" }],
        },
      ],
      arid,
    ),
    [],
  );
  const leak = /pending task/;
  // Naming the answer beside the question's word, or alone among choices.
  assert.match(
    check(
      [
        {
          kind: "web",
          id: "w",
          center: "Desert words",
          branches: ["arid means dry", "sandy"],
        },
      ],
      arid,
    ).join(),
    leak,
  );
  assert.match(
    check(
      [
        {
          kind: "web",
          id: "w",
          center: "Weather words",
          branches: ["dry", "sunny"],
        },
      ],
      arid,
    ).join(),
    leak,
  );
  // All choices shown evenly is fine; circling the answer is not.
  const table = {
    kind: "table",
    id: "t",
    headers: ["Word", "Picture"],
    rows: [
      ["wet", "puddle"],
      ["dry", "cracked mud"],
      ["icy", "frozen pond"],
    ],
  };
  assert.deepEqual(check([table], arid), []);
  assert.match(
    check(
      [table, { kind: "mark", id: "m", target: "t", item: 1 }],
      arid,
    ).join(),
    leak,
  );
  assert.deepEqual(
    check([table, { kind: "mark", id: "m", target: "t", item: 1 }], {
      ...arid,
      answerRevealed: true,
    }),
    [],
  );

  const prefix = {
    question: q("What prefix in replay means again?", "re", [
      "re",
      "un",
      "pre",
    ]),
    answerRevealed: false,
  };
  assert.match(
    check(
      [
        {
          kind: "wordParts",
          id: "w",
          word: "replay",
          parts: [
            { text: "re", meaning: "again" },
            { text: "play", meaning: null },
          ],
        },
      ],
      prefix,
    ).join(),
    leak,
  );
  assert.deepEqual(
    check([samples[4]], prefix),
    [],
    "a different prefix teaches the idea",
  );

  const compass = {
    question: q("On a usual compass rose, what is opposite north?", "south", [
      "south",
      "east",
      "west",
    ]),
    answerRevealed: false,
  };
  assert.deepEqual(
    check([{ kind: "compass", id: "c", intermediate: false }], compass),
    [],
  );
  assert.match(
    check(
      [
        { kind: "compass", id: "c", intermediate: false },
        { kind: "mark", id: "m", target: "c", item: 2 },
      ],
      compass,
    ).join(),
    leak,
  );
});

const parent = register("QA", `${randomUUID()}@test.local`, "testing-password");
const say = (speech: string, sketch: unknown[] = []): TeachingStep => ({
  speech,
  board: sketch.length
    ? ({
        purpose: "show_relationship",
        actionIds: [],
        note: null,
        sketch,
      } as TeachingStep["board"])
    : null,
});

test("a science lesson draws a checked cycle, after repairing one that gave the answer away", async () => {
  const child = createChild(parent.id, {
    nickname: "Test",
    age: 11,
    grade: 6,
    goal: "Learn",
    subjects: ["Science"],
  });
  const s = startSession(child, "lesson", "g6_science_water_cycle");
  s.question = getQuestion("g6_science_water_cycle", 0);
  s.state = "TEACH";
  s.assistance = 0;
  s.decision = chooseDecision(learnerFor(child.id), s.question.conceptId);
  saveSession(s);
  greeting(child, s.id);
  const cycle = (firstArrow: string | null) => ({
    kind: "flow",
    id: "cycle",
    cycle: true,
    steps: [
      { text: "Water in a puddle", arrow: firstArrow },
      { text: "Vapor in the air", arrow: "cools" },
      { text: "Clouds", arrow: "falls" },
      { text: "Rain", arrow: "collects" },
    ],
  });
  const replies = [
    [
      say("Here is the water cycle as a loop.", [
        cycle("evaporation when sun warms it"),
      ]),
      say("Each arrow is a change of state."),
    ],
    [
      say("Here is the water cycle as a loop.", [cycle(null)]),
      say(
        "Each arrow is a change of state, and the first arrow is the one you are naming.",
      ),
    ],
  ];
  const seen: string[][] = [];
  let i = 0;
  const speaker: ConversationSpeaker = {
    async render(request) {
      seen.push(request.correction ? request.correction.checks : []);
      const asked = request.responsePlan?.requiredQuestion;
      const steps = [
        ...replies[Math.min(i++, replies.length - 1)],
        ...(asked ? [say(asked)] : []),
      ];
      return {
        speech: steps.map((x) => x.speech).join(" "),
        visualDirection: null,
        steps,
        move: "follow_plan",
      };
    },
  };
  const next = await conversationTurn(
    child,
    s.id,
    {
      requestId: randomUUID(),
      version: sessionById(s.id).version,
      transcript: "I don't get it. Can you explain how water moves?",
      source: "text",
    },
    undefined,
    speaker,
  );
  assert.equal(i, 2, "the leaking drawing was sent back once");
  assert.deepEqual(seen[1], ["invalid_teaching_step"]);
  const drawn = next.conversation!.canvasActions!.find(
    (a) => a.type === "drawSketch",
  );
  assert.ok(drawn && drawn.type === "drawSketch");
  assert.equal(drawn.block.kind, "flow");
  assert.ok(
    drawn.block.kind === "flow" && drawn.block.steps[0].arrow === null,
    "the shown cycle does not name the answer",
  );
});
