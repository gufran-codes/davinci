import { test, expect, Page } from "@playwright/test";
import type { PublicSession } from "../../src/server/provider";

async function latest(page: Page, id: string) {
  const response = await page.request.get(`/api/sessions/${id}`);
  expect(response.ok()).toBeTruthy();
  return (await response.json()).session as PublicSession;
}

// The lesson shows the checked spoken wording when there is one.
const shown = (s: PublicSession) =>
  s.conversation!.spokenText ?? s.conversation!.text;

async function openFallback(page: Page) {
  const answer = page.getByRole("textbox", { name: "Your answer or question" });
  const toggle = page.getByRole("button", { name: "Type an answer" });
  // A failed voice connection reveals the text controls on its own, possibly
  // just after our click toggled them; retry until the textbox stays open.
  await expect(async () => {
    if (!(await answer.isVisible())) await toggle.click({ timeout: 2000 });
    await expect(answer).toBeVisible({ timeout: 1000 });
  }).toPass();
  return answer;
}

async function say(page: Page, session: PublicSession, text: string) {
  const answer = await openFallback(page);
  await answer.fill(text);
  const result = page.waitForResponse(
    (response) =>
      response.url().endsWith(`/api/sessions/${session.id}/conversation`) &&
      response.request().method() === "POST",
  );
  await page.getByRole("button", { name: "Send" }).click();
  const next = (await (await result).json()).session as PublicSession;
  if (next.conversation)
    await expect(page.getByText(shown(next), { exact: true })).toBeVisible();
  return next;
}

async function finish(page: Page, initial: PublicSession) {
  const result = page.waitForResponse(
    (r) =>
      r.url().endsWith(`/api/sessions/${initial.id}/finish`) &&
      r.request().method() === "POST",
  );
  await page
    .getByRole("button", { name: "Finish session", exact: true })
    .click();
  expect((await (await result).json()).session.state).toBe("COMPLETE");
  await expect(page).toHaveURL(/\/complete$/);
}

test("signup → child → conversational diagnostic → lesson → homework → return", async ({
  page,
}) => {
  const email = `family-${Date.now()}@example.test`;
  await page.goto("/signup");
  await page.getByLabel("Your first name").fill("Jamie");
  await page.getByLabel("Email address").fill(email);
  await page
    .getByLabel("Password", { exact: true })
    .fill("practice-password-123");
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Create your account" }).click();
  await expect(
    page.getByRole("heading", { name: "Meet your little learner." }),
  ).toBeVisible();
  await page.getByLabel("What should we call your child?").fill("Robin");
  await page.getByRole("button", { name: "Create child profile" }).click();
  await expect(
    page.getByRole("heading", { name: /Welcome back, Robin/ }),
  ).toBeVisible();
  const childId = page.url().split("/").pop()!;

  let result = page.waitForResponse(
    (response) =>
      response.url().endsWith(`/children/${childId}/sessions`) &&
      response.request().method() === "POST",
  );
  await page
    .getByRole("button", { name: "Let’s find your starting point" })
    .click();
  let session = (await (await result).json()).session as PublicSession;
  await expect(page).toHaveURL(/\/session$/);
  session = await latest(page, session.id);
  const initialStrategy = session.conversation?.strategy;
  session = await say(page, session, "999");
  expect(session.conversation?.strategy).not.toBe(initialStrategy);
  expect(session.feedback).toBeNull();
  await finish(page, session);

  await page.getByRole("link", { name: "See the parent summary" }).click();
  await expect(page.getByText("Nothing needed from you today.")).toBeVisible();
  // Finishing the diagnostic before its review does not count as completing
  // it, so the starting-point check is still offered.
  await page.goto(`/learn/${childId}`);
  await expect(
    page.getByRole("button", { name: "Let’s find your starting point" }),
  ).toBeVisible();
  const created = await page.request.post(`/api/children/${childId}/sessions`, {
    headers: { origin: new URL(page.url()).origin },
    data: { kind: "lesson", conceptId: "equivalent_fractions" },
  });
  expect(created.ok()).toBeTruthy();
  await page.goto(`/learn/${childId}/session`);
  session = await latest(
    page,
    ((await created.json()).session as PublicSession).id,
  );
  session = await say(page, session, "I need a hint");
  expect(session.conversation?.hintLevel).toBe(1);
  const hintedText = session.conversation?.text;
  session = await say(page, session, "Teach me another way");
  expect(session.conversation?.text).not.toBe(hintedText);
  await page.reload();
  await expect(page.getByText(shown(session)).first()).toBeVisible();
  await finish(page, session);

  await page.goto(`/learn/${childId}/homework`);
  await page
    .getByLabel("Choose homework photo")
    .setInputFiles("public/icon-192.png");
  await page.getByRole("button", { name: "Find what to practice" }).click();
  await expect(page.getByText("Your photo is saved privately.")).toBeVisible();
  // Only skills from the child's grade are offered (adding_unlike is Grade 5).
  const skill = page.getByRole("combobox");
  await expect(skill.locator('option[value="adding_unlike"]')).toHaveCount(0);
  await skill.selectOption("equivalent_fractions");
  result = page.waitForResponse(
    (response) =>
      response.url().endsWith(`/children/${childId}/sessions`) &&
      response.request().method() === "POST",
  );
  await page
    .getByRole("button", { name: "Practice a similar problem" })
    .click();
  session = (await (await result).json()).session as PublicSession;
  expect(session.kind).toBe("homework");
  await expect(page).toHaveURL(/\/session$/);
  session = await latest(page, session.id);
  await finish(page, session);
  await expect(
    page.getByText("Now try the original homework problem yourself."),
  ).toBeVisible();

  await page.goto("/app");
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/login$/);
  await page.getByLabel("Email address").fill(email);
  await page
    .getByLabel("Password", { exact: true })
    .fill("practice-password-123");
  await page.getByRole("button", { name: "Welcome back" }).click();
  await expect(
    page.getByRole("heading", { name: "Robin’s learning" }),
  ).toBeVisible();
  // The parent overview shows the practice recorded in earlier sessions.
  await expect(page.getByText(/^Last practiced: /)).toBeVisible();
});

test("demo evidence changes teaching; all target widths avoid overflow", async ({
  page,
}) => {
  await page.goto("/login");
  await page
    .getByRole("button", { name: "Explore with a demo family" })
    .click();
  await expect(
    page.getByRole("heading", { name: "Maya’s learning" }),
  ).toBeVisible();
  for (const width of [375, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 1000 });
    await page.screenshot({
      path: `test-results/dashboard-${width}.png`,
      fullPage: true,
    });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBeTruthy();
  }
  const response = await page.request.get("/api/children");
  const { children } = await response.json();
  for (const child of children) {
    await page.goto(`/learn/${child.id}`);
    const started = page.waitForResponse((entry) =>
      entry.url().endsWith(`/children/${child.id}/sessions`),
    );
    await page.getByRole("button", { name: "Start today’s lesson" }).click();
    let session = (await (await started).json()).session as PublicSession;
    await expect(page).toHaveURL(/\/session$/);
    session = await latest(page, session.id);
    if (child.nickname === "Maya")
      expect(session.personalization).toContain("visual approach helped");
    if (child.nickname === "Adam")
      expect(session.personalization).toContain("Multiplying by 4");
    if (child.nickname === "Sofia") {
      expect(session.personalization).toContain("size of the pieces");
      expect(
        session.question.id.startsWith("compare_same_numerator"),
      ).toBeTruthy();
    }
  }
  for (const width of [375, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 1000 });
    await page.screenshot({
      path: `test-results/lesson-${width}.png`,
      fullPage: true,
    });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBeTruthy();
  }
});

test("API refuses cross-account data, invalid inputs, and cross-origin mutations", async ({
  page,
  browser,
}) => {
  await page.goto("/login");
  await page
    .getByRole("button", { name: "Explore with a demo family" })
    .click();
  await expect(page).toHaveURL(/\/app$/);
  const { children } = await (await page.request.get("/api/children")).json();
  const context = await browser.newContext();
  const other = await context.newPage();
  await other.goto("/login");
  await other
    .getByRole("button", { name: "Explore with a demo family" })
    .click();
  await expect(other).toHaveURL(/\/app$/);
  const origin = new URL(page.url()).origin;
  let response = await other.request.post(
    `/api/children/${children[0].id}/sessions`,
    { headers: { origin }, data: { kind: "lesson" } },
  );
  expect(response.status()).toBe(404);
  response = await page.request.post("/api/children", {
    headers: { origin: "https://unrelated.example" },
    data: { nickname: "No", age: 9, grade: 4, goal: "Build confidence" },
  });
  expect(response.status()).toBe(403);
  response = await page.request.post("/api/children", {
    headers: { origin },
    data: { nickname: "No", age: 2, grade: 4, goal: "Build confidence" },
  });
  expect(response.status()).toBe(400);
  await context.close();
});
