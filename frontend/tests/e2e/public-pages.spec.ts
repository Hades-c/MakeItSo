import { expect, test } from "@playwright/test";
import {
  collectErrors,
  expectAllAttributed,
  horizontalOverflow,
  isMobile,
  newSignedInAccount,
  seriousViolations,
  smallTapTargets,
} from "./helpers";

/**
 * The public information pages (app/(marketing)): /sources (where MakeItSo's information comes from), one
 * office's listing under it, /staff (for Davidson faculty and staff) and the privacy notice that links them.
 * Signed out throughout: they are for people without an account.
 */
const PAGES = ["/sources", "/sources/matthews-center", "/staff", "/privacy"] as const;

const SOURCES_TITLE = "Where MakeItSo’s information comes from";
const STAFF_TITLE = "For Davidson faculty and staff";

test("the information pages are public and accessible in both themes at this width", async ({
  page,
}) => {
  test.setTimeout(90_000);
  const errors = collectErrors(page);
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme });
    for (const route of PAGES) {
      const response = await page.goto(route);
      expect(response?.status(), route).toBe(200);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      // The page says what it is not, and never borrows the College's name for itself.
      await expect(page.getByRole("main")).toContainText("independent student project");
      expect(await horizontalOverflow(page), `${route} scrolls sideways`).toBeLessThanOrEqual(0);
      expect(await seriousViolations(page), `${route} ${colorScheme} axe`).toEqual([]);
    }
  }
  for (const route of PAGES.filter((path) => path !== "/privacy")) {
    await page.goto(route);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    if (isMobile(page)) {
      expect(await smallTapTargets(page), `${route} tap targets under 44px`).toEqual([]);
    }
  }
  expect(errors).toEqual([]);
});

test("/sources: every source with how it is read and when that last worked", async ({ page }) => {
  await page.goto("/sources");
  await expect(page.getByRole("heading", { level: 1, name: SOURCES_TITLE })).toBeVisible();

  const rows = page.getByTestId("source-rows").locator("> li");
  // Every flag is on in the e2e server: all 19 sources of lib/sources.ts.
  await expect(rows).toHaveCount(19);
  const schedule = page.locator('li[data-source="course-schedule"]');
  await expect(schedule.getByTestId("source-method")).toHaveText("Public API");
  await expect(schedule).toContainText("api.davidson.edu");
  // A synced source says a time with its year and zone, or that it has not synced on this server yet.
  await expect(schedule.getByTestId("source-status")).toHaveText(
    /^([A-Z][a-z]{2} \d{1,2}, \d{4}, \d{1,2}:\d{2} [AP]M E[DS]T.*|Not synced yet)$/,
  );
  // Hand-checked content says the day it was checked; what a student types has nothing to sync.
  await expect(
    page.locator('li[data-source="matthews-center"]').getByTestId("source-status"),
  ).toHaveText(/^[A-Z][a-z]{2} \d{1,2}, \d{4}$/);
  await expect(page.locator('li[data-source="my-plan"]').getByTestId("source-status")).toHaveText(
    "Not applicable",
  );
  await expect(page.locator('li[data-source="handshake"]')).toContainText("Link only");
  // The status read worked here: nothing says it is unavailable.
  await expect(page.getByText("Status unavailable")).toHaveCount(0);
  // Everything that is read is said, shown or not: WildcatSync's news feed, the Hurt Hub's fallback route, and
  // how RateMyProfessors is really read (a weekly search and daily requests, never "one search").
  await expect(page.locator('li[data-source="wildcatsync"]')).toContainText(
    "Headlines, short summaries and links from WildcatSync’s news feed are read and stored too, but no page shows them yet.",
  );
  await expect(page.locator('li[data-source="hurt-hub"]')).toContainText(
    "or the site’s public events API when the calendar feed fails",
  );
  const rmp = page.locator('li[data-source="ratemyprofessors"]');
  await expect(rmp).toContainText(
    "A weekly search of ratemyprofessors.com for Davidson’s instructors, and daily requests that read the tags on each rated instructor’s ratings (tags only, no review text).",
  );
  await expect(rmp).not.toContainText(/One search/i);
  // Moodle is named, never linked (content links no Moodle pages).
  await expect(page.locator('li[data-source="course-site"] a')).toHaveCount(0);

  // Part 2: every office, each entry with the page it came from and the day it was checked.
  const offices = page.getByTestId("office-listings").locator("> li");
  await expect(offices).toHaveCount(20);
  const matthews = page.locator('li[data-office="matthews-center"]');
  await expect(matthews.locator(".l0")).toHaveText(
    /^Matthews Center: typed in by hand from this office’s public pages · last checked [A-Z][a-z]{2} \d{1,2}, \d{4}$/,
  );
  const grant = matthews.getByRole("link", {
    name: "Summer Internship Grants (common application) (opens in a new tab)",
  });
  await expect(grant).toHaveAttribute("href", /^https:\/\/www\.davidson\.edu\//);
  await expect(matthews.locator("li").first()).toContainText(
    /Checked [A-Z][a-z]{2} \d{1,2}, \d{4}/,
  );

  // The provenance rules hold for every row and every office entry.
  const report = await expectAllAttributed(page);
  expect(report.items).toBeGreaterThan(100);

  // "Report a correction" goes to the published support contact.
  const correction = page
    .getByTestId("report-correction")
    .getByRole("link", { name: /^Report a correction/ });
  await expect(correction).toHaveAttribute("href", /^(https:\/\/|mailto:)/);

  // An office's name opens its whole listing.
  await matthews
    .getByRole("link", { name: /Matthews Center/ })
    .first()
    .click();
  await expect(page).toHaveURL(/\/sources\/matthews-center$/);
});

test("an office's listing is word for word, on a page of its own that prints alone", async ({
  page,
}) => {
  await page.goto("/sources/matthews-center");
  await expect(page.getByRole("heading", { level: 1 })).toContainText(
    "Center for Career Development",
  );
  await expect(page).toHaveTitle(/^What MakeItSo says about .*Matthews Center.* · MakeItSo$/);
  await expect(page.getByTestId("office-source-line")).toContainText("Matthews Center");
  await expect(page.getByTestId("office-entry")).toContainText("Checked");

  const entries = page.getByTestId("program-entry");
  expect(await entries.count()).toBeGreaterThan(5);
  const first = entries.first();
  await expect(first.getByRole("heading", { level: 3 })).toHaveText(
    "Summer Internship Grants (common application)",
  );
  // The stored words, not a summary: the deadline text and the dates Due soon uses.
  await expect(first).toContainText("March 1 - Application deadline #1");
  await expect(first).toContainText("Application deadline #1: Mar 1, 2027");
  await expect(first).toContainText(/Checked [A-Z][a-z]{2} \d{1,2}, \d{4} against/);
  await expect(first.getByRole("link").first()).toHaveAttribute(
    "href",
    /^https:\/\/www\.davidson\.edu\/offices-and-services\/matthews-center-career-development\//,
  );
  // What career pages add about this office in MakeItSo's own words is on the page too, named as MakeItSo's:
  // without it the page could not say it is the whole listing.
  await expect(page.getByTestId("office-lead")).toContainText(
    /and the \d+ sentences of MakeItSo’s own that career pages add about them/,
  );
  await expect(page.getByTestId("office-lead")).not.toContainText("everything MakeItSo holds");
  const sentences = page.getByTestId("career-sentences");
  await expect(sentences).toContainText("MakeItSo wrote these; they are not the office’s words.");
  const lockeWhite = sentences
    .getByTestId("career-sentence")
    .filter({ hasText: "Locke White Jr. Internship Fund" })
    .first();
  await expect(lockeWhite.getByTestId("career-sentence-text")).toHaveText(
    "A Matthews Center grant for a summer internship, with preference for students headed for science, technology or medicine.",
  );
  await expect(lockeWhite).toContainText(/In “Summers” on the career pages? /);
  const report = await expectAllAttributed(page);
  expect(report.items).toBeGreaterThan(5);

  // On paper: light whatever the theme, without the Sign in button or the footer links, the contact spelled out.
  await page.emulateMedia({ media: "print", colorScheme: "dark" });
  await expect(page.getByRole("link", { name: "Sign in" })).toBeHidden();
  await expect(page.getByRole("navigation", { name: "About MakeItSo" })).toBeHidden();
  await expect(page.getByRole("link", { name: "All offices and sources" })).toBeHidden();
  const paper = await page.evaluate(() => {
    const probe = document.createElement("span");
    probe.style.color = "CanvasText";
    probe.style.backgroundColor = "Canvas";
    document.body.append(probe);
    const system = getComputedStyle(probe);
    const expected = { ink: system.color, sheet: system.backgroundColor };
    probe.remove();
    return {
      expected,
      ink: getComputedStyle(document.querySelector("h1")!).color,
      body: getComputedStyle(document.querySelector("main p")!).color,
      sheet: getComputedStyle(document.body).backgroundColor,
    };
  });
  expect(paper.ink).toBe(paper.expected.ink);
  expect(paper.body).toBe(paper.expected.ink);
  expect(paper.sheet).toBe(paper.expected.sheet);
  expect(paper.expected).toEqual({ ink: "rgb(0, 0, 0)", sheet: "rgb(255, 255, 255)" });
  await expect(page.getByTestId("report-correction")).toContainText(
    /\((https:\/\/|[^)\s]+@)[^)\s]*\)/,
  );
  await page.emulateMedia({ media: "screen" });

  // An office MakeItSo does not list is a 404, not an empty listing.
  const missing = await page.goto("/sources/no-such-office");
  expect(missing?.status()).toBe(404);
});

test("/staff: what MakeItSo is and is not, corrections, and an accessibility statement that claims nothing untested", async ({
  page,
}) => {
  await page.goto("/staff");
  await expect(page.getByRole("heading", { level: 1, name: STAFF_TITLE })).toBeVisible();
  const main = page.getByRole("main");
  await expect(main).toContainText("not a Davidson College service");
  await expect(main).toContainText("never asks for a Davidson password");
  await expect(main).toContainText("stores no letter grades, GPA, transcripts or degree audits");
  // What a plan holds, in full, and Davidson's three data classes above Public.
  await expect(page.getByTestId("staff-records")).toContainText(
    "planned, registered, in progress, completed, failed, dropped or withdrawn) and whether they chose pass/fail",
  );
  await expect(page.getByTestId("staff-college-data")).toContainText(
    "do not put Internal, Restricted or Confidential college data in it",
  );
  // The footer in the pages' own words.
  await expect(page.locator("footer")).toContainText(
    "An independent student project, not a Davidson College service.",
  );
  await expect(page.locator("body")).not.toContainText("not an official");
  await expect(main).toContainText(
    "never sends a student’s name, email address, account id or any grades",
  );
  for (const heading of [
    "What MakeItSo is, and is not",
    "What it shows about courses and offices",
    "What it stores about students",
    "What is sent to the AI provider",
    "Ask for a correction or a removal",
    "Accessibility",
  ]) {
    await expect(page.getByRole("heading", { level: 2, name: heading })).toBeVisible();
  }
  await expect(page.getByTestId("accessibility-tested")).toContainText("axe-core");
  await expect(page.getByTestId("accessibility-not-tested")).toContainText(
    "Nobody has tested MakeItSo by hand with a screen reader",
  );
  await expect(page.getByTestId("accessibility-not-tested")).toContainText(
    "no claim of conformance",
  );
  await expect(page.getByTestId("report-barrier").getByRole("link")).toHaveAttribute(
    "href",
    /^(https:\/\/|mailto:)/,
  );
  // Nothing is promised about the project's future: the owners' section is absent until they write it.
  await expect(
    page.getByRole("heading", { name: "From the students who run MakeItSo" }),
  ).toHaveCount(0);
  await expect(page.getByTestId("owner-statement")).toHaveCount(0);

  await main.getByRole("link", { name: SOURCES_TITLE }).first().click();
  await expect(page).toHaveURL(/\/sources$/);
});

test("the public footers and the privacy notice link both pages; the signed-in navigation does not", async ({
  page,
  request,
}) => {
  await page.goto("/");
  const footer = page.getByRole("navigation", { name: "About MakeItSo" });
  await expect(footer.getByRole("link", { name: "Privacy" })).toHaveAttribute("href", "/privacy");
  await footer.getByRole("link", { name: STAFF_TITLE }).click();
  await expect(page).toHaveURL(/\/staff$/);
  await page
    .getByRole("navigation", { name: "About MakeItSo" })
    .getByRole("link", { name: SOURCES_TITLE })
    .click();
  await expect(page).toHaveURL(/\/sources$/);

  await page.goto("/privacy");
  await expect(page.getByRole("main").getByRole("link", { name: SOURCES_TITLE })).toHaveAttribute(
    "href",
    "/sources",
  );
  const about = page.getByRole("navigation", { name: "About MakeItSo" });
  await expect(about.getByRole("link", { name: SOURCES_TITLE })).toBeVisible();
  await expect(about.getByRole("link", { name: STAFF_TITLE })).toBeVisible();
  if (isMobile(page)) {
    for (const link of await about.getByRole("link").all()) {
      expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    }
  }

  // Not hub sections: nothing in the sidebar, the rail or the tabs leads to them.
  await newSignedInAccount(page, request, "e2e-public-pages");
  await page.goto("/today");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.locator('nav a[href^="/sources"], nav a[href="/staff"]')).toHaveCount(0);
});

test("the icons and robots.txt are real files, so no response logs a missing /favicon.ico", async ({
  page,
  request,
}) => {
  for (const [path, type] of [
    ["/icon.svg", /^image\/svg\+xml/],
    ["/favicon.ico", /^image\/(x-icon|vnd\.microsoft\.icon)/],
    ["/apple-touch-icon.png", /^image\/png/],
    ["/robots.txt", /^text\/plain/],
  ] as const) {
    const response = await request.get(path);
    expect(response.status(), path).toBe(200);
    expect(response.headers()["content-type"], path).toMatch(type);
  }
  const robots = await (await request.get("/robots.txt")).text();
  expect(robots).toContain("Disallow: /api/");
  expect(robots).toContain("Disallow: /today");

  await page.goto("/");
  await expect(page.locator('head link[rel="apple-touch-icon"]')).toHaveAttribute(
    "href",
    "/apple-touch-icon.png",
  );
  // On a response that is not a page the browser asks for /favicon.ico by itself: that used to be a 404 and a
  // console error (the "no console errors" checks of other specs could trip on it).
  const errors = collectErrors(page);
  await page.goto("/robots.txt");
  await expect(page.locator("body")).toContainText("User-agent: *");
  expect(errors).toEqual([]);
});
