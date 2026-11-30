import { expect, test, type Page } from "@playwright/test";
import {
  E2E_OFF_ORIGIN,
  expectAllAttributed,
  horizontalOverflow,
  isMobile,
  PASSWORD,
  seriousViolations,
  smallTapTargets,
  uniqueEmail,
} from "./helpers";

/**
 * What MakeItSo shows with the switches an owner can turn off turned off, on the third e2e server
 * (playwright.config.ts, started only when E2E_OFF_PORT is set; CI sets it): RMP_ENABLED=false,
 * FEATURE_ALUMNI=false, MOODLE_IMPORT_ENABLED=false, no mail provider (MAIL_PROVIDER=none) and a SUPPORT_EMAIL.
 * Every page must say what is true in that state: no promise of a verification code, a privacy notice that
 * names neither RateMyProfessors nor an alumni directory and reads Moodle as not available, career pages that
 * link the alumni channels Davidson's pages point to instead of an empty space, a Profile whose AI notice names
 * no cold-email drafts and no alumni network, and no trace of ratings on a course page. The
 * public information pages (/sources, an office's listing, /staff) send corrections to the published address and
 * describe the same state, and "What Davidson's support would add" (FEATURE_ROADMAP is on here) says what is live in it.
 */

test.skip(
  E2E_OFF_ORIGIN === null,
  "needs the switched-off server: set E2E_OFF_PORT (see playwright.config.ts)",
);
test.use({ baseURL: E2E_OFF_ORIGIN ?? undefined });

const SUPPORT_EMAIL = "help@makeitso.example";

async function checkPage(page: Page) {
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
  expect(await seriousViolations(page)).toEqual([]);
  if (isMobile(page)) expect(await smallTapTargets(page), "tap targets under 44px").toEqual([]);
}

/** A new @davidson.edu account on this server (nobody can verify here: there is no mail), marked onboarded. */
async function student(page: Page, prefix: string): Promise<void> {
  const origin = { origin: E2E_OFF_ORIGIN! };
  const email = uniqueEmail(prefix);
  const res = await page.request.post("/api/auth/register", {
    data: { name: "Olive Off", email, password: PASSWORD },
    headers: origin,
  });
  expect(res.status()).toBe(202);
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(/\/today$/);
  const onboarded = await page.request.patch("/api/profile", {
    data: { onboarded: true },
    headers: origin,
  });
  expect(onboarded.status()).toBe(200);
}

test("sign-up promises no verification code, and the contact is the published address", async ({
  page,
}) => {
  await page.goto("/register");
  await expect(page.getByLabel("Email")).toHaveAccessibleDescription(
    "Your @davidson.edu address. Email verification is not available yet, so no code is sent.",
  );
  await expect(page.locator("body")).not.toContainText("We send it a code");
  expect(await seriousViolations(page)).toEqual([]);

  await page.goto("/forgot-password");
  await expect(page.getByText("Password reset by email is not available yet.")).toBeVisible();
  const contact = page.getByRole("link", { name: SUPPORT_EMAIL });
  await expect(contact).toHaveAttribute("href", `mailto:${SUPPORT_EMAIL}`);
  await expect(page.locator("body")).not.toContainText(/GitHub|public issue/);
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
  expect(await seriousViolations(page)).toEqual([]);
});

test("the privacy notice describes only what is switched on", async ({ page }) => {
  await page.goto("/privacy");
  await expect(page.getByText(/^Last updated November 30, 2026$/i)).toBeVisible();
  const body = page.locator("main");
  await expect(page.getByTestId("privacy-sources")).toContainText(
    "MakeItSo shows no professor ratings.",
  );
  await expect(body).not.toContainText("RateMyProfessors");
  await expect(page.getByTestId("privacy-alumni-off")).toContainText(
    "MakeItSo shows no alumni directory. It shows no list of alumni and no alumni profiles.",
  );
  // Off on the site, still a file of the public repository: the notice says so, and how to be removed.
  await expect(page.getByTestId("privacy-alumni-off")).toContainText(
    "is still part of MakeItSo's source code, which is public on GitHub.",
  );
  await expect(body).not.toContainText("no information about any graduate");
  // No mail provider here: every sentence about email says that none is sent, none describes it as current
  // or as about to be turned on.
  await expect(page.getByTestId("privacy-email")).toContainText(
    "MakeItSo sends no email right now, so an email address cannot be verified and a password cannot be reset by email.",
  );
  await expect(page.getByTestId("privacy-ai-account")).toContainText(
    "MakeItSo sends no verification email right now, so an account whose address is not already verified cannot use them.",
  );
  await expect(body).toContainText(
    "MakeItSo sends no codes right now, so a sign-up made now is never replaced.",
  );
  await expect(body).not.toContainText(
    /emails are sent through|once email verification|being set up/i,
  );
  await expect(page.getByTestId("privacy-college-data")).toContainText(
    "do not put Internal, Restricted or Confidential college data in it",
  );
  await expect(body).not.toContainText("The alumni directory lists");
  await expect(
    page.getByRole("heading", { name: "Moodle calendar import (not available)" }),
  ).toBeVisible();
  await expect(page.getByTestId("privacy-moodle-off")).toContainText(
    "Moodle calendar import is not available right now.",
  );
  await expect(body).not.toContainText("you can connect your Moodle calendar");
  await expect(
    page.locator("#contact").locator("xpath=..").getByRole("link", { name: SUPPORT_EMAIL }),
  ).toHaveAttribute("href", `mailto:${SUPPORT_EMAIL}`);
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
  expect(await seriousViolations(page)).toEqual([]);
});

test("a career page links the alumni channels Davidson's pages point to, sourced, and the directory is gone", async ({
  page,
}) => {
  test.setTimeout(90_000);
  await student(page, "e2e-off-careers");

  await page.goto("/careers");
  await expect(page.getByRole("heading", { level: 1, name: "Careers" })).toBeVisible();
  await expect(page.locator('main a[href="/alumni"]')).toHaveCount(0);
  await expect(page.locator('a[href="/alumni"]:visible')).toHaveCount(0);

  await page.goto("/careers/software-engineering");
  const card = page.getByRole("region", { name: "Find Davidson alumni" });
  await expect(card).toBeVisible();
  await expect(page.getByRole("region", { name: /Alumni on this path/ })).toHaveCount(0);
  await expect(card.getByTestId("alumni-channels-intro")).toContainText(
    "MakeItSo lists no alumni. These are the channels Davidson’s own pages point to; each link leaves MakeItSo for the site named.",
  );
  const links = card.getByTestId("alumni-channels").getByRole("link");
  await expect(links).toHaveCount(4);
  expect(await links.evaluateAll((all) => all.map((a) => a.getAttribute("href")))).toEqual([
    "https://davidsonconnect.com/",
    "https://www.linkedin.com/groups/61711/",
    "https://www.davidson.edu/alumni-and-families/alumni-careers-networking",
    "https://davidson.joinhandshake.com/appointments",
  ]);
  for (const link of await links.all()) {
    await expect(link).toHaveAttribute("rel", "noopener noreferrer");
  }
  await expect(card).toContainText("via Alumni & Families");
  await expect(card).toContainText("via Matthews Center");
  await expect(card.getByTestId("alumni-channels-provenance")).toContainText(
    "Links as Davidson publishes them · checked Nov 30, 2026. MakeItSo is not connected to these sites",
  );
  // No profile, no button into a directory, no AI on the card.
  await expect(card.locator('a[href*="linkedin.com/in/"]')).toHaveCount(0);
  await expect(card.getByRole("button")).toHaveCount(0);
  await expect(page.getByRole("region", { name: "Email an alumnus" })).toHaveCount(0);
  // Every aggregated item on the page still says its source in words, the new rows included.
  const attribution = await expectAllAttributed(page);
  expect(attribution.items).toBeGreaterThan(4);
  await checkPage(page);

  // The directory itself is not there to be opened.
  const directory = await page.goto("/alumni");
  expect(directory?.status()).toBe(404);
});

test("Profile names no alumni network and no cold-email drafts in what AI and a verified address are for", async ({
  page,
}) => {
  await student(page, "e2e-off-profile");
  await page.goto("/profile");
  await expect(page.getByRole("heading", { level: 1, name: "Profile" })).toBeVisible();
  // The AI notice lists the features these switches leave, as /privacy#ai does on this server.
  const notice = page.locator("#ai-notice");
  await expect(notice).toContainText(
    "course summaries, plan suggestions, career plans, summer picks and finding the deadlines in a pasted syllabus",
  );
  await expect(notice).toContainText(
    "and for career plans and summer picks, the goals at Davidson you chose",
  );
  await expect(notice).not.toContainText(/cold-email|alumni/i);
  const interests = page.locator("#interests");
  await expect(interests).toContainText(
    "plan suggestions, career plans and summer picks start from these",
  );
  await expect(interests).toContainText(
    "With AI features on, career plans and summer picks use these too.",
  );
  await expect(interests).not.toContainText(/cold-email|alumni/i);
  // Nobody can verify here (no mail), and verifying would open AI, not a directory that is off.
  await expect(page.locator("#account")).toContainText(
    "A verified @davidson.edu address opens AI features. Email verification is not available yet.",
  );
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
  expect(await seriousViolations(page)).toEqual([]);
});

test("a course page shows no trace of ratings", async ({ page }) => {
  test.setTimeout(90_000);
  await student(page, "e2e-off-ratings");
  await page.goto("/courses/202602/CSC-221");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByRole("region", { name: /Sections/ })).toBeVisible();
  const main = page.locator("main");
  await expect(main).not.toContainText(/RateMyProfessors|would take again/i);
  await expect(main.locator('[data-source="ratemyprofessors"]')).toHaveCount(0);
  await expect(main.locator('[data-aggregated="ratemyprofessors"]')).toHaveCount(0);
  await expect(main).toContainText("Seats and notes as the Registrar publishes them.");
  const ratings = await page.request.get("/api/ratings?term=202602&code=CSC%20221");
  expect(ratings.status()).toBe(200);
  const answer = (await ratings.json()) as { enabled: boolean; ratings: { status: string }[] };
  expect(answer.enabled).toBe(false);
  expect(answer.ratings.every((rating) => rating.status === "disabled")).toBe(true);
  expect(JSON.stringify(answer)).not.toMatch(/ratemyprofessors/i);
});

test("the information pages send corrections to the published address and describe the same state", async ({
  page,
}) => {
  test.setTimeout(90_000);
  for (const path of ["/sources", "/sources/matthews-center", "/staff"]) {
    await page.goto(path);
    const report = page.getByTestId("report-correction");
    await expect(report).toContainText(`Report a correction to ${SUPPORT_EMAIL}: say which entry`);
    await expect(report.getByRole("link", { name: SUPPORT_EMAIL })).toHaveAttribute(
      "href",
      `mailto:${SUPPORT_EMAIL}`,
    );
    await expect(page.locator("main")).not.toContainText(/GitHub|public issue/);
    await checkPage(page);
  }

  // /staff: the barrier report goes to the same address; what is switched off is said the privacy notice's way.
  await expect(page.getByTestId("report-barrier")).toContainText(
    `report the barrier to ${SUPPORT_EMAIL}: say which page`,
  );
  await expect(page.getByTestId("staff-ratings")).toHaveCount(0);
  await expect(page.getByTestId("staff-alumni-off")).toContainText(
    "MakeItSo shows no alumni directory, no list of alumni and no alumni profiles.",
  );
  await expect(page.getByTestId("staff-alumni-off")).toContainText(
    "The list an earlier version showed is still part of MakeItSo’s public source code",
  );
  await expect(page.getByTestId("staff-moodle-off")).toContainText(
    "the import is switched off, so nobody can connect a Moodle calendar and MakeItSo reads none.",
  );
  await expect(page.locator("main")).not.toContainText("RateMyProfessors");

  // /sources lists no source whose switch is off.
  await page.goto("/sources");
  const rows = page.getByTestId("source-rows");
  await expect(rows.locator('> [data-source="course-schedule"]')).toHaveCount(1);
  await expect(rows.locator('> [data-source="ratemyprofessors"]')).toHaveCount(0);
  await expect(rows.locator('> [data-source="course-site"]')).toHaveCount(0);
  await expect(page.locator("main")).not.toContainText("RateMyProfessors");
});

test("“What Davidson’s support would add” says what is live with the switches off", async ({
  page,
}) => {
  test.setTimeout(90_000);
  await student(page, "e2e-off-roadmap");
  await page.goto("/proposed");
  await expect(
    page.getByRole("heading", { level: 1, name: "What Davidson’s support would add" }),
  ).toBeVisible();
  await expect(page.getByRole("note", { name: "Proposed, not agreed" })).toBeVisible();

  // Alumni: no directory, so the row names the card career pages show instead, and that card is there.
  const alumni = page.locator('[data-roadmap-row="davidson-connect"]').getByTestId("roadmap-live");
  await expect(alumni).toContainText(
    "MakeItSo lists no alumni. Each career page has “Find Davidson alumni”",
  );
  await expect(alumni).not.toContainText("confirmed from public sources");
  await expect(alumni.getByRole("link", { name: "Open Careers" })).toHaveAttribute(
    "href",
    "/careers",
  );

  // The Moodle import: built and switched off, with no link into it, and never "Not built" beside that.
  const moodleRow = page.locator('[data-roadmap-row="moodle-deadlines"]');
  const moodle = moodleRow.getByTestId("roadmap-live");
  await expect(moodle).toContainText("The Moodle calendar import is built and switched off.");
  await expect(moodle.getByRole("link")).toHaveCount(0);
  await expect(moodleRow.getByTestId("roadmap-built")).toHaveText(
    "Built. T&I has not reviewed or approved it.",
  );
  await expect(moodleRow).not.toContainText(/Not connected|Not built/);

  // Student organizations: a Careers line, with nothing about what Events reads.
  await expect(
    page.locator('[data-roadmap-row="wildcatsync-organizations"]').getByTestId("roadmap-live"),
  ).not.toContainText(/Events|calendar/);

  // The appointment prep sheet is behind no switch: both versions are linked and open.
  const prep = page.getByTestId("roadmap-prep").getByRole("link");
  await expect(prep).toHaveText(["Prepare for an appointment", "Prepare for an appointment"]);
  await checkPage(page);
  await expectAllAttributed(page);

  await prep.first().click();
  await expect(page).toHaveURL(/\/plan\/prep\?for=career$/);
  await expect(
    page.getByRole("heading", { level: 1, name: "Prepare for an appointment" }),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: "For the Matthews Center" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  await page.goto("/careers/law");
  await expect(page.getByRole("region", { name: "Find Davidson alumni" })).toBeVisible();
});
