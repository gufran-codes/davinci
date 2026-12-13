import { test, expect, type Page } from "@playwright/test";
import type { CanvasAction } from "../../src/lib/teaching/whiteboard";

// Rendering/playback of tutor-authored sketches uses a prepared turn, so the
// test does not call paid voice/LLM services. Server checks are covered by
// tests/sketch.test.ts and tests/sketch-integration.test.ts.
const speech =
  "Here is a balance with x plus 3 on one side and 10 on the other. Take 3 away from both sides and it stays level. Writing it out, each line keeps the same answer, so x is 7.";
const words = (s: string) => s.split(/\s+/).length;
const [first, second] = speech.split(/(?<=\.)\s+/);
const actions: CanvasAction[] = [
  {
    type: "drawSketch",
    id: "sketch-turn:sketch:balance",
    owner: "tutor",
    atWord: 1,
    block: {
      kind: "balance",
      id: "balance",
      left: "x + 3",
      right: "10",
      removeBoth: "3",
    },
  },
  {
    type: "drawSketch",
    id: "sketch-turn:sketch:lines",
    owner: "tutor",
    atWord: words(first) + words(second) + 1,
    block: {
      kind: "equations",
      id: "lines",
      title: null,
      lines: [
        { math: "x + 3 = 10", note: null },
        { math: "x + 3 − 3 = 10 − 3", note: "− 3 from both sides" },
        { math: "x = 7", note: null },
      ],
    },
  },
  {
    type: "markSketch",
    id: "sketch-turn:sketch:ring",
    owner: "tutor",
    atWord: words(speech) - 2,
    targetId: "sketch-turn:sketch:lines",
    item: 2,
  },
];

async function lessonWithSketches(
  page: Page,
  turn: { speech: string; actions: CanvasAction[] } = { speech, actions },
) {
  await page.route("**/api/sessions/*/voice", (route) =>
    route.fulfill({ status: 503, json: { error: "Voice disabled for test" } }),
  );
  await page.goto("/login");
  await page
    .getByRole("button", { name: "Explore with a demo family" })
    .click();
  await expect(page).toHaveURL(/\/app$/);
  const { children } = await (await page.request.get("/api/children")).json();
  const response = await page.request.post(
    `/api/children/${children[0].id}/sessions`,
    {
      headers: { origin: new URL(page.url()).origin },
      data: { kind: "lesson", conceptId: "equivalent_fractions" },
    },
  );
  expect(response.ok()).toBeTruthy();
  const { session } = await response.json();
  await page.route("**/api/sessions/*/conversation", (route) =>
    route.fulfill({
      json: {
        session: {
          ...session,
          version: session.version + 1,
          conversation: {
            ...session.conversation,
            turnId: "sketch-turn",
            text: turn.speech,
            spokenText: turn.speech,
            cues: [],
            paused: false,
            canAnswer: true,
            canvasActions: turn.actions,
          },
        },
      },
    }),
  );
  await page.goto(`/learn/${children[0].id}/session`);
  await page
    .getByRole("button", { name: "Can you show me?", exact: true })
    .click();
  return page.getByRole("region", { name: "Teaching canvas", exact: true });
}

test("tutor sketches draw in sentence order, can be stepped, asked about and replayed", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1024, height: 900 });
  const canvas = await lessonWithSketches(page);
  const balance = canvas.getByRole("img", { name: /^Balance: x \+ 3/ });
  const lines = canvas.getByRole("img", { name: /^Worked lines:/ });
  await expect(balance).toBeVisible();
  await expect(balance).toHaveAccessibleName(/x = 7/);

  await canvas.getByRole("button", { name: "Pause visuals" }).click();
  await canvas.getByRole("button", { name: "Replay visuals" }).click();
  await canvas.getByRole("button", { name: "Pause visuals" }).click();
  // Each drawing waits for the sentence that introduces it.
  await expect(balance).toHaveCount(0);
  await canvas.getByRole("button", { name: "Next visual step" }).click();
  await expect(balance).toBeVisible();
  await expect(lines).toHaveCount(0);
  await canvas.getByRole("button", { name: "Next visual step" }).click();
  await expect(lines).toBeVisible();
  // Paused drawings are shown complete, never half-drawn.
  const opacity = await balance
    .locator("path")
    .first()
    .evaluate((el) => getComputedStyle(el).opacity);
  expect(opacity).toBe("1");
  await canvas.getByRole("button", { name: "Next visual step" }).click();
  await expect(lines.locator("path[class*='ring']")).toHaveCount(1);
  await expect(
    canvas.getByRole("button", { name: "Ask about this drawing" }),
  ).toHaveCount(2);
  await canvas.screenshot({ path: "/tmp/davinci-tutor-sketches.png" });
});

test("tutor sketches fit a phone screen and render fully with reduced motion", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  const canvas = await lessonWithSketches(page);
  const balance = canvas.getByRole("img", { name: /^Balance: x \+ 3/ });
  await expect(balance).toBeVisible();
  const opacity = await balance
    .locator("path")
    .first()
    .evaluate((el) => getComputedStyle(el).opacity);
  expect(opacity).toBe("1");
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBeTruthy();
});

// Science, English and Social Studies drawings use the same checked pipeline.
const subjectSpeech =
  "Water goes round and round in a loop. Frogs and lizards share some features but not others.";
const subjectActions: CanvasAction[] = [
  {
    type: "drawSketch",
    id: "subject-turn:sketch:cycle",
    owner: "tutor",
    atWord: 1,
    block: {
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
  },
  {
    type: "drawSketch",
    id: "subject-turn:sketch:venn",
    owner: "tutor",
    atWord: words("Water goes round and round in a loop.") + 1,
    block: {
      kind: "compare",
      id: "venn",
      left: "Frogs",
      right: "Lizards",
      leftOnly: ["Moist skin"],
      both: ["Backbone"],
      rightOnly: ["Dry scales"],
    },
  },
  {
    type: "markSketch",
    id: "subject-turn:sketch:ring",
    owner: "tutor",
    atWord: words(subjectSpeech) - 1,
    targetId: "subject-turn:sketch:venn",
    item: 1,
  },
];

test("non-maths diagrams draw, step, ring an item and fit a phone", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 });
  const canvas = await lessonWithSketches(page, {
    speech: subjectSpeech,
    actions: subjectActions,
  });
  const cycle = canvas.getByRole("img", { name: /^Cycle: Water in a lake/ });
  const venn = canvas.getByRole("img", {
    name: /^Comparing Frogs and Lizards/,
  });
  await expect(cycle).toBeVisible();
  await expect(cycle).toHaveAccessibleName(/back to Water in a lake/);
  await canvas.getByRole("button", { name: "Pause visuals" }).click();
  await canvas.getByRole("button", { name: "Replay visuals" }).click();
  await canvas.getByRole("button", { name: "Pause visuals" }).click();
  await expect(cycle).toHaveCount(0);
  await canvas.getByRole("button", { name: "Next visual step" }).click();
  await expect(cycle).toBeVisible();
  await expect(venn).toHaveCount(0);
  await canvas.getByRole("button", { name: "Next visual step" }).click();
  await expect(venn).toBeVisible();
  await canvas.getByRole("button", { name: "Next visual step" }).click();
  await expect(venn.locator("path[class*='ring']")).toHaveCount(1);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBeTruthy();
  await canvas.screenshot({ path: "/tmp/davinci-subject-sketches.png" });
});
