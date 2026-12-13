import { test, expect, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import {
  fractionTransformation,
  balanceExample,
  animateSourceActions,
} from "../../src/lib/teaching/visual-transformations";
import type { CanvasAction } from "../../src/lib/teaching/whiteboard";
import type { Question } from "../../src/lib/types";

async function showScene(page: Page, actions: CanvasAction[]) {
  await page.route("**/api/sessions/*/voice", (route) =>
    route.fulfill({ status: 503, json: { error: "Offline UI check" } }),
  );
  await page.goto("/login");
  await page
    .getByRole("button", { name: "Explore with a demo family" })
    .click();
  await expect(page).toHaveURL(/\/app$/);
  const { children } = await (await page.request.get("/api/children")).json();
  const { session } = await (
    await page.request.post(`/api/children/${children[0].id}/sessions`, {
      headers: { origin: new URL(page.url()).origin },
      data: { kind: "lesson", conceptId: "equivalent_fractions" },
    })
  ).json();
  const turnId = randomUUID();
  const requests: Record<string, unknown>[] = [];
  await page.route("**/api/sessions/*/conversation", (route) => {
    requests.push(route.request().postDataJSON());
    return route.fulfill({
      json: {
        session: {
          ...session,
          version: session.version + requests.length,
          conversation: {
            ...session.conversation,
            turnId,
            cues: [],
            canvasActions: actions,
            text: "We can inspect one change at a time.",
            spokenText: "We can inspect one change at a time.",
          },
        },
      },
    });
  });
  await page.goto(`/learn/${children[0].id}/session`);
  await page
    .getByRole("button", { name: "Can you show me?", exact: true })
    .click();
  const board = page.getByRole("region", {
    name: "Teaching canvas",
    exact: true,
  });
  await board
    .getByRole("button", { name: "Pause visuals", exact: true })
    .click();
  return { board, turnId, requests };
}

test("fraction animation preserves area, sends the selected step, replays and fits mobile", async ({
  page,
}) => {
  const { board, requests, turnId } = await showScene(
    page,
    fractionTransformation(1, 2, 2, "fraction"),
  );
  const area = board.locator("[data-colored-region]");
  await expect(area).toHaveAttribute("width", "200");
  await expect(board.locator("[data-partition-line]")).toHaveCount(0);
  await board.getByRole("button", { name: "Next visual step" }).click();
  await expect(board.locator("[data-partition-line]")).toHaveCount(2);
  await expect(area).toHaveAttribute("width", "200");
  await board
    .getByRole("button", { name: "Why did both counts change?" })
    .click();
  await expect.poll(() => requests.length).toBe(2);
  expect(requests[1].boardFocus).toEqual({
    turnId,
    actionId: "fraction-1",
    atWord: 8,
    part: "pieces",
  });
  await page.setViewportSize({ width: 390, height: 844 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await board.screenshot({
    path: "/tmp/davinci-fraction-transform-mobile.png",
  });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await board.getByRole("button", { name: "Replay visuals" }).click();
  await expect(board.locator("[data-partition-line]")).toHaveCount(0);
  await board.getByRole("button", { name: "Next visual step" }).click();
  await expect(board.locator("[data-partition-line]").first()).toHaveCSS(
    "animation-name",
    "none",
  );
});

test("balance transformation shows the operation on both sides before the solution", async ({
  page,
}) => {
  const actions = balanceExample({
    subject: "Math",
    prompt: "Solve 3x + 4 = 19.",
    answer: "5",
  } as Question);
  const { board } = await showScene(page, actions);
  await expect(
    board.locator('[data-transformation="equation"]'),
  ).toHaveAttribute("data-stage", "given");
  await expect(board.getByText(/Subtract .* from both sides/)).toHaveCount(0);
  await board.getByRole("button", { name: "Next visual step" }).click();
  await expect(board.getByText(/Subtract .* from both sides/)).toBeVisible();
  await expect(board.getByText(/Divide both sides/)).toHaveCount(0);
  await board.getByRole("button", { name: "Next visual step" }).click();
  await expect(board.getByText(/Divide both sides/)).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await board.screenshot({ path: "/tmp/davinci-balanced-equation-mobile.png" });
});

test("source highlighting and timeline questions are progressive and reference exact actions", async ({
  page,
}) => {
  const actions = animateSourceActions([
    {
      type: "showEvidenceCard",
      id: "evidence",
      groupId: "source",
      owner: "tutor",
      atWord: 0,
      heading: "Narrator's action",
      text: "The narrator kept the letter.",
      highlights: ["kept the letter"],
      layout: "evidence",
    },
    {
      type: "drawTimelineEvent",
      id: "event-1",
      timelineId: "events",
      owner: "tutor",
      atWord: 10,
      date: "First",
      label: "The letter arrives.",
    },
    {
      type: "drawTimelineEvent",
      id: "event-2",
      timelineId: "events",
      owner: "tutor",
      atWord: 20,
      date: "Later",
      label: "The narrator opens it.",
    },
  ] as CanvasAction[]);
  const { board, requests } = await showScene(page, actions);
  await expect(board.locator("mark")).toHaveCount(0);
  await board.getByRole("button", { name: "Next visual step" }).click();
  await expect(board.locator("mark")).toHaveText("kept the letter");
  await board.getByRole("button", { name: "Next visual step" }).click();
  await expect(
    board.getByText("The narrator opens it.", { exact: true }),
  ).toHaveCount(0);
  await board.getByRole("button", { name: "Ask about this event" }).click();
  await expect.poll(() => requests.length).toBe(2);
  expect(requests[1].boardFocus).toMatchObject({
    actionId: "event-1",
    atWord: 10,
    part: "event",
  });
});

test("speech-selected particle focus does not invent missing electron counts", async ({
  page,
}) => {
  const { board, requests } = await showScene(page, [
    {
      type: "showAtomModel",
      id: "atom",
      owner: "tutor",
      atWord: 0,
      protons: 8,
      neutrons: null,
      electrons: null,
    },
    {
      type: "focusAtomParticle",
      id: "focus",
      owner: "tutor",
      atWord: 5,
      targetId: "atom",
      particle: "electrons",
    },
  ]);
  await board.getByRole("button", { name: "Next visual step" }).click();
  await expect(
    board.getByRole("button", { name: "electrons Not given" }),
  ).toHaveAttribute("aria-pressed", "true");
  await board.getByRole("button", { name: "Ask about electrons" }).click();
  await expect.poll(() => requests.length).toBe(2);
  expect(requests[1].boardFocus).toMatchObject({
    actionId: "atom",
    part: "electrons",
    atWord: 5,
  });
});
