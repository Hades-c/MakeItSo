import { readFile, writeFile } from "node:fs/promises";
import { expect, request as playwrightRequest, test, type Page } from "@playwright/test";
import {
  collectErrors,
  E2E_ORIGIN,
  expectAllAttributed,
  horizontalOverflow,
  isMobile,
  newSignedInAccount,
  SAME_ORIGIN,
  seriousViolations,
  smallTapTargets,
} from "./helpers";

/**
 * The calendar file ("Download as calendar (.ics)" on Today's "Due for you"; GET /api/plan/calendar) against the
 * production build in fixtures mode (server "now" Wed 2026-09-30 12:00 ET). Desktop 1440 and phone 390: the link
 * in the panel, the file a click downloads (the student's own deadlines and the Registrar's dates, strict
 * iCalendar), a second student whose deadlines never cross over, and a signed-out request. The downloaded file is
 * attached to the test.
 */

const PASSWORD = "calendar file e2e password 42";

async function addDeadline(page: Page, data: Record<string, unknown>): Promise<void> {
  const res = await page.request.post("/api/plan/deadlines", { data, headers: SAME_ORIGIN });
  expect(res.status(), await res.text()).toBe(201);
}

/** The file's content lines, unfolded (RFC 5545 §3.1: a line break and one space continue a line). */
function unfold(text: string): string[] {
  return text.replace(/\r\n /g, "").split("\r\n").filter(Boolean);
}

function calendarBlock(page: Page) {
  return page.getByTestId("calendar-file");
}

test("Due for you ends with the calendar file, and the download is the student's own", async ({
  page,
  request,
}, testInfo) => {
  const errors = collectErrors(page);
  await newSignedInAccount(page, request, "e2e-ics", {
    name: "Dana Deadlines",
    password: PASSWORD,
  });
  await addDeadline(page, {
    title: "Problem set 4; parts a, b",
    courseCode: "CSC 221",
    dueAt: "2026-10-02T21:00:00.000Z",
  });
  await addDeadline(page, { title: "Meet advisor", dueAt: "2026-10-08T18:00:00.000Z" });
  // Past the 60 days: stays in the plan, not in the file.
  await addDeadline(page, { title: "Far-off recital", dueAt: "2026-12-20T18:00:00.000Z" });

  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
    await page.goto("/today");
    const block = calendarBlock(page);
    await expect(block).toBeVisible();
    await expect(block).toContainText(
      "Your deadlines and the Registrar’s dates for the next 60 days, to add to your own calendar. No class times.",
    );
    // Inside the Due for you card, after its list.
    await expect(
      page.getByRole("region", { name: /^Due for you/ }).getByTestId("calendar-file"),
    ).toBeVisible();
    expect(await horizontalOverflow(page), `${colorScheme}: overflow`).toBeLessThanOrEqual(0);
    expect(await seriousViolations(page), `${colorScheme}: axe`).toEqual([]);
    if (isMobile(page)) expect(await smallTapTargets(page), "tap targets").toEqual([]);
    await expectAllAttributed(page);
  }

  const link = calendarBlock(page).getByRole("link", { name: "Download as calendar (.ics)" });
  await expect(link).toHaveAttribute("href", "/api/plan/calendar");
  if (isMobile(page)) {
    expect((await link.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(43.5);
  }

  // A click saves the file: the page does not navigate away.
  const [download] = await Promise.all([page.waitForEvent("download"), link.click()]);
  expect(download.suggestedFilename()).toBe("makeitso-deadlines-2026-09-30.ics");
  await expect(page).toHaveURL(/\/today$/);
  const saved = await download.path();
  const text = await readFile(saved, "utf8");
  // Kept with the test's results (test-results/<test>/) and attached to the report.
  const kept = testInfo.outputPath(`makeitso-deadlines-${testInfo.project.name}.ics`);
  await writeFile(kept, text);
  await testInfo.attach("makeitso-deadlines.ics", { path: kept, contentType: "text/calendar" });

  // Strict iCalendar: CRLF line ends, no line over 75 octets, one calendar.
  expect(text.startsWith("BEGIN:VCALENDAR\r\nVERSION:2.0\r\n")).toBe(true);
  expect(text.endsWith("END:VCALENDAR\r\n")).toBe(true);
  expect(text.replace(/\r\n/g, "")).not.toMatch(/[\r\n]/);
  for (const line of text.split("\r\n")) {
    expect(Buffer.byteLength(line, "utf8"), line).toBeLessThanOrEqual(75);
  }
  const lines = unfold(text);
  expect(lines).toContain("X-WR-CALNAME:MakeItSo deadlines (unofficial copy)");
  expect(lines.filter((line) => line === "BEGIN:VEVENT").length).toBe(
    lines.filter((line) => line.startsWith("UID:")).length,
  );

  // The student's own deadlines: escaped text, a UTC instant, no end.
  expect(lines).toContain("SUMMARY:CSC 221: Problem set 4\\; parts a\\, b");
  expect(lines).toContain("DTSTART:20261002T210000Z");
  expect(lines).toContain("SUMMARY:Meet advisor");
  expect(lines.join("\n")).not.toContain("Far-off recital");

  // The Registrar's dates: all-day rows as DATE values, each with its source link and the unofficial note.
  expect(lines).toContain("SUMMARY:WebTree Open: Submit Spring 2027 Course Preferences");
  expect(lines).toContain("DTSTART;VALUE=DATE:20261012");
  expect(lines).toContain("DTEND;VALUE=DATE:20261104");
  const registrar = lines.filter((line) => line.startsWith("UID:registrar-"));
  expect(registrar.length).toBeGreaterThan(5);
  const descriptions = lines.filter(
    (line) => line.startsWith("DESCRIPTION:") && line.includes("Source: https://www.davidson.edu/"),
  );
  expect(descriptions).toHaveLength(registrar.length);
  for (const description of descriptions) {
    expect(description).toContain("(Registrar\\; checked by MakeItSo on Sep 30\\, 2026)");
    expect(description).toContain("not a Davidson College service");
  }
  expect(lines.filter((line) => line.startsWith("URL:https://www.davidson.edu/"))).toHaveLength(
    registrar.length,
  );

  // No recurrence, no class meetings, nothing a calendar has to resolve a zone for.
  expect(text).not.toMatch(/RRULE|RDATE|EXDATE|TZID|VTIMEZONE|VALARM/);

  // The same route answers the headers a download needs, and is never cached.
  const res = await page.request.get("/api/plan/calendar");
  expect(res.status()).toBe(200);
  expect(res.headers()["content-type"]).toBe("text/calendar; charset=utf-8; method=PUBLISH");
  expect(res.headers()["content-disposition"]).toBe(
    'attachment; filename="makeitso-deadlines-2026-09-30.ics"',
  );
  expect(res.headers()["cache-control"]).toBe("private, no-store");
  expect(errors).toEqual([]);
});

test("another student's deadlines never appear in the file", async ({ page, request, browser }) => {
  await newSignedInAccount(page, request, "e2e-ics-mine", { name: "Mia Mine", password: PASSWORD });
  await addDeadline(page, { title: "Mia's lab report", dueAt: "2026-10-06T21:00:00.000Z" });

  const context = await browser.newContext();
  const other = await context.newPage();
  await newSignedInAccount(other, other.request, "e2e-ics-theirs", {
    name: "Theo Theirs",
    password: PASSWORD,
  });
  await addDeadline(other, { title: "Theo's private essay", dueAt: "2026-10-06T21:00:00.000Z" });

  const mine = await (await page.request.get("/api/plan/calendar")).text();
  expect(mine).toContain("SUMMARY:Mia's lab report");
  expect(mine).not.toContain("Theo");
  const theirs = await (await other.request.get("/api/plan/calendar")).text();
  expect(theirs).toContain("SUMMARY:Theo's private essay");
  expect(theirs).not.toContain("Mia");
  await context.close();
});

test("a signed-out request gets no calendar", async () => {
  const api = await playwrightRequest.newContext({ baseURL: E2E_ORIGIN });
  const res = await api.get("/api/plan/calendar");
  expect(res.status()).toBe(401);
  expect(res.headers()["cache-control"]).toBe("private, no-store");
  expect(await res.text()).not.toContain("VCALENDAR");
  await api.dispose();
});
