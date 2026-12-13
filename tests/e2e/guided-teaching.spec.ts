import { test, expect } from "@playwright/test";

test("guided teaching keeps the active step on the canvas across reloads", async ({
  page,
}) => {
  await page.goto("/login");
  await page
    .getByRole("button", { name: "Explore with a demo family" })
    .click();
  await expect(page).toHaveURL(/\/app$/);
  const { children } = await (await page.request.get("/api/children")).json();
  const child = children[0];
  const origin = new URL(page.url()).origin;
  const created = await page.request.post(
    `/api/children/${child.id}/sessions`,
    {
      headers: { origin },
      data: { kind: "lesson", conceptId: "equivalent_fractions" },
    },
  );
  expect(created.ok()).toBeTruthy();
  await page.goto(`/learn/${child.id}/session`);
  const input = page.getByLabel("Your answer or question");
  // A failed voice connection may reveal the text controls on its own.
  const openText = () =>
    expect(async () => {
      if (!(await input.isVisible()))
        await page
          .getByRole("button", { name: "Type an answer", exact: true })
          .click({ timeout: 2000 });
      await expect(input).toBeVisible({ timeout: 1000 });
    }).toPass();
  await openText();
  const board = page.getByRole("region", {
    name: "Teaching canvas",
    exact: true,
  });
  async function say(text: string) {
    await input.fill(text);
    const response = page.waitForResponse(
      (r) =>
        r.url().endsWith("/conversation") && r.request().method() === "POST",
    );
    await page.getByRole("button", { name: "Send", exact: true }).click();
    expect((await response).ok()).toBeTruthy();
    await expect(input).toHaveValue("");
  }
  await say("Walk me through this step by step");
  await expect(
    board.getByText("What number multiplies 2 to make 4?", { exact: true }),
  ).toBeVisible();
  // The full-problem choices stay available during a guided step.
  await expect(
    page.getByRole("heading", { name: "Choices for the full problem" }),
  ).toBeVisible();
  await say("three");
  await expect(
    board.getByText("What number multiplies 2 to make 4?", { exact: true }),
  ).toBeVisible();
  await say("two");
  await expect(
    board.getByText(/Multiply the numerator 1 by the same factor 2/),
  ).toBeVisible();
  await page.reload();
  await expect(
    board.getByText(/Multiply the numerator 1 by the same factor 2/),
  ).toBeVisible();
  await openText();
  await say("two");
  await expect(
    page.getByRole("heading", { name: "Choose your answer" }),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: /B 2\/4/ })).toBeVisible();
});
