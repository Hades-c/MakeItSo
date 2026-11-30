import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import {
  collectErrors,
  E2E_ALT_ORIGIN,
  expectAllAttributed,
  horizontalOverflow,
  isMobile,
  mediaDrawn,
  newSignedInAccount,
  PASSWORD,
  primaryFills,
  seriousViolations,
  smallTapTargets,
  uniqueEmail,
} from "./helpers";

/**
 * "What Davidson's support would add" (/proposed, FEATURE_ROADMAP, default off). The first e2e server has the default: the
 * page answers 404 and Profile does not link to it. The second server (playwright.config.ts) has the flag on:
 * Profile links to the page, which opens with its "Proposed, not agreed" notice, six rows of three labelled
 * columns, every proposed line prefixed "Proposed", a sourced line per row, no navigation entry, axe in light and
 * dark, no sideways scroll at 390px, and one or two pages on paper without the app shell. Runs at desktop 1440 and
 * phone 390.
 *
 * Screenshots (1440/390 light, 1440 dark) and the printed PDF when ROADMAP_SHOTS_DIR is set.
 */

const TITLE = "What Davidson’s support would add";
/** The middle column's label on every row: the same conditional, short enough for one line of a column. */
const COLUMN = "What support would add";
const ROWS = [
  "Matthews Center events and career fairs",
  "Alumni",
  "Student organizations",
  "Davidson sign-in",
  "Moodle course deadlines",
  "Requirements and Degree Works",
];

function shotsDir(): string | null {
  const dir = process.env.ROADMAP_SHOTS_DIR;
  if (!dir) return null;
  mkdirSync(dir, { recursive: true });
  return dir;
}

async function shot(page: Page, name: string): Promise<void> {
  const dir = shotsDir();
  if (!dir) return;
  const width = page.viewportSize()?.width ?? 1440;
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: path.join(dir, `${name}-${width}.png`), fullPage: true });
}

test.describe("with the flag off (the default)", () => {
  test("the page answers 404 and Profile does not link to it", async ({ page, request }) => {
    await newSignedInAccount(page, request, "e2e-roadmap-off");
    const response = await page.goto("/proposed");
    expect(response?.status()).toBe(404);
    await expect(
      page.getByRole("heading", { level: 1, name: "We couldn't find that page" }),
    ).toBeVisible();
    // The tab never names the hidden page.
    await expect(page).toHaveTitle(/Page not found/);
    await expect(page.getByText(TITLE)).toHaveCount(0);

    await page.goto("/profile");
    await expect(page.getByRole("heading", { level: 1, name: "Profile" })).toBeVisible();
    await expect(page.getByTestId("roadmap-link")).toHaveCount(0);
    await expect(page.locator('a[href="/proposed"]')).toHaveCount(0);
  });
});

test.describe("with the flag on (the second server)", () => {
  test.use({ baseURL: E2E_ALT_ORIGIN });

  /** State-changing calls carry the second server's Origin (its APP_ORIGIN). */
  const SAME_ORIGIN = { origin: E2E_ALT_ORIGIN } as const;

  /** A new @davidson.edu account, signed in on the second server and marked onboarded. */
  async function student(page: Page, prefix: string): Promise<void> {
    const email = uniqueEmail(prefix);
    const res = await page.request.post("/api/auth/register", {
      data: { name: "Rory Roadmap", email, password: PASSWORD },
      headers: SAME_ORIGIN,
    });
    expect(res.status()).toBe(202);
    await page.goto("/login");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill(PASSWORD);
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await expect(page).toHaveURL(/\/today$/);
    const onboarded = await page.request.patch("/api/profile", {
      data: { onboarded: true },
      headers: SAME_ORIGIN,
    });
    expect(onboarded.status()).toBe(200);
  }

  test("Profile opens it: the notice first, six rows, live links that work, nothing but words", async ({
    page,
  }) => {
    test.setTimeout(120_000);
    const errors = collectErrors(page);
    await student(page, "e2e-roadmap");

    // Profile is the only way in, and says what the page is in the same line.
    await page.goto("/profile");
    const way = page.getByTestId("roadmap-link");
    await expect(way).toContainText(
      `${TITLE}: what MakeItSo could do with the college’s help. Proposed, not agreed.`,
    );
    await shot(page, "profile-link");
    const link = way.getByRole("link", { name: TITLE });
    await link.scrollIntoViewIfNeeded();
    if (isMobile(page)) await link.tap();
    else await link.click();
    await expect(page).toHaveURL(/\/proposed$/);
    await expect(page.getByRole("heading", { level: 1, name: TITLE })).toBeVisible();
    await expect(page).toHaveTitle(new RegExp(TITLE));

    // Not a section: no navigation entry anywhere, and no section is marked current.
    await expect(page.locator('nav a[href="/proposed"], aside a[href="/proposed"]')).toHaveCount(0);
    await expect(page.locator('a[aria-current="page"]')).toHaveCount(0);

    const notice = page.getByRole("note", { name: "Proposed, not agreed" });
    await expect(notice).toBeVisible();
    await expect(notice).toContainText(
      `Nothing in the “${COLUMN}” column is agreed. None of it is built or connected, except the Moodle calendar import, which is built and which T&I has not reviewed or approved.`,
    );
    await expect(notice).toContainText(
      "No Davidson College office has reviewed, approved or endorsed anything on this page.",
    );
    await expect(notice.getByRole("button")).toHaveCount(0);

    const rows = page.locator("[data-roadmap-row]");
    await expect(rows).toHaveCount(6);
    await expect(rows.getByRole("heading", { level: 2 })).toHaveText(
      ROWS.map((name) => new RegExp(`^${name}`)),
    );
    const noticeBox = (await notice.boundingBox())!;
    expect(noticeBox.y).toBeLessThan((await rows.first().boundingBox())!.y);

    for (const row of await rows.all()) {
      await expect(row.getByRole("term")).toHaveText(["Live today", COLUMN, "The ask"]);
      // Under every proposal: not built. Under the Moodle row, whose import exists: built, and not reviewed.
      const moodle = (await row.getAttribute("data-roadmap-row")) === "moodle-deadlines";
      await expect(row.getByTestId("roadmap-proposed").locator("dd")).toHaveText(
        moodle
          ? /^Proposed: T&I reviews the Moodle calendar import .+Built\. T&I has not reviewed or approved it\.$/
          : /^Proposed(:|, long term, not today’s ask:) .+Not connected\. Not built\.$/,
      );
      await expect(row.getByTestId("roadmap-ask")).toContainText(/Office to ask: \S/);
      await expect(row.getByTestId("roadmap-source")).toContainText(/· checked Nov 30, 2026$/);
    }
    await expect(rows.last().getByRole("heading", { level: 2 })).toContainText(
      "Long term, not today’s ask",
    );

    // Every "Live today" link leads to a page that exists.
    const live = rows.getByTestId("roadmap-live").getByRole("link");
    await expect(live).toHaveCount(6);
    const hrefs = await live.evaluateAll((links) => links.map((a) => a.getAttribute("href") ?? ""));
    expect(hrefs).toEqual([
      "/events",
      "/careers",
      "/careers",
      "/profile#account",
      "/syllabi",
      "/plan?tab=four-year",
    ]);
    // "Also live today": the appointment prep sheet, on the two rows an appointment is part of.
    const prep = rows.getByTestId("roadmap-prep");
    await expect(prep).toHaveText([
      /^Also live today: The appointment prep sheet for the Matthews Center /,
      /^Also live today: The appointment prep sheet lists /,
    ]);
    const prepHrefs = await prep
      .getByRole("link", { name: "Prepare for an appointment" })
      .evaluateAll((links) => links.map((a) => a.getAttribute("href") ?? ""));
    expect(prepHrefs).toEqual(["/plan/prep?for=career", "/plan/prep"]);
    hrefs.push(...prepHrefs);
    for (const href of new Set(hrefs)) {
      expect((await page.request.get(href)).status(), href).toBe(200);
    }

    // Words only.
    await expect(
      page.locator("main").locator("img, picture, video, canvas, iframe, form, input"),
    ).toHaveCount(0);
    await expect(page.getByRole("main").getByRole("button")).toHaveText(["Print"]);
    expect(await primaryFills(page)).toEqual(["Print"]);

    await shot(page, "roadmap");
    for (const colorScheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
      expect(await seriousViolations(page), `axe ${colorScheme}`).toEqual([]);
    }
    if (!isMobile(page)) await shot(page, "roadmap-dark");
    await page.emulateMedia({ colorScheme: "light" });
    expect(await horizontalOverflow(page), "sideways scroll").toBeLessThanOrEqual(0);
    if (isMobile(page)) expect(await smallTapTargets(page), "tap targets").toEqual([]);
    // Outside links name where they go; nothing here opens a new tab unannounced.
    await expectAllAttributed(page);
    expect(errors).toEqual([]);
  });

  test("on paper: the shell is left out, the notice and all six rows stay, on one or two pages", async ({
    page,
  }) => {
    test.setTimeout(90_000);
    await student(page, "e2e-roadmap-print");
    // The reader's dark theme must not reach the paper.
    await page.emulateMedia({ colorScheme: "dark" });
    await page.goto("/proposed");
    await expect(page.getByRole("heading", { level: 1, name: TITLE })).toBeVisible();

    await page.emulateMedia({ media: "print", colorScheme: "dark" });
    await mediaDrawn(page);
    await expect(page.getByRole("heading", { level: 1, name: TITLE })).toBeVisible();
    await expect(page.getByRole("note", { name: "Proposed, not agreed" })).toBeVisible();
    await expect(page.locator("[data-roadmap-row]:visible")).toHaveCount(6);
    await expect(page.getByRole("button", { name: "Print" })).toBeHidden();
    // No sidebar, top bar or tab bar: every link left on the page is one of the page's own.
    expect(
      await page.evaluate(() =>
        [...document.querySelectorAll("a[href], button")]
          .filter((el) => el.checkVisibility() && !el.closest("[data-roadmap]"))
          .map((el) => (el.textContent ?? "").trim()),
      ),
    ).toEqual([]);
    // Dark ink on white paper, and each source's address written out.
    const ink = await page.evaluate(() => {
      const row = document.querySelector("[data-roadmap-row] dd p")!;
      const [r, g, b] = (getComputedStyle(row).color.match(/\d+/g) ?? []).map(Number);
      return (r ?? 255) + (g ?? 255) + (b ?? 255);
    });
    expect(ink, "text colour on paper").toBeLessThan(150);
    await expect(page.getByTestId("roadmap-source").first()).toContainText(
      "(https://support.joinhandshake.com/hc/en-us/articles/222083748-School-Settings-External-Feeds)",
    );

    // Chromium only prints headless; both projects are.
    const pdf = await page.pdf({
      format: "Letter",
      margin: { top: "14mm", bottom: "14mm", left: "14mm", right: "14mm" },
    });
    // Saved before it is judged, so a failing run leaves the paper to look at.
    const dir = shotsDir();
    if (dir && !isMobile(page)) writeFileSync(path.join(dir, "roadmap-print.pdf"), pdf);
    const pages = (pdf.toString("latin1").match(/\/Type\s*\/Page(?!s)/g) ?? []).length;
    expect(pages, "printed pages").toBeGreaterThanOrEqual(1);
    expect(pages, "printed pages").toBeLessThanOrEqual(2);
    // The column label stays on one line of its column on paper (wrapped, it cost a line in each of six rows).
    // Measured in a window as wide as the paper between its margins: 8.5in less 28mm.
    await page.setViewportSize({ width: 710, height: 950 });
    await page.emulateMedia({ media: "print" });
    const labels = await page.evaluate(() =>
      [...document.querySelectorAll("[data-roadmap-row] dt")].map((dt) => {
        const style = getComputedStyle(dt);
        return Math.round(dt.getBoundingClientRect().height / parseFloat(style.lineHeight));
      }),
    );
    expect(new Set(labels), "lines per column label").toEqual(new Set([1]));
  });

  test("signed out, the page asks for sign-in first", async ({ browser }) => {
    const context = await browser.newContext({ baseURL: E2E_ALT_ORIGIN });
    try {
      const page = await context.newPage();
      await page.goto("/proposed");
      await expect(page).toHaveURL(/\/login\?callbackUrl=%2Fproposed$/);
      await expect(page.getByText(TITLE)).toHaveCount(0);
    } finally {
      await context.close();
    }
  });
});
