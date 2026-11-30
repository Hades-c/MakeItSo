import { writeFile } from "node:fs/promises";
import { expect, test, type Page, type TestInfo } from "@playwright/test";
import {
  collectErrors,
  expectAllAttributed,
  horizontalOverflow,
  isMobile,
  newSignedInAccount,
  primaryFills,
  SAME_ORIGIN,
  seriousViolations,
  smallTapTargets,
} from "./helpers";

/**
 * The appointment prep sheet (/plan/prep) against the production build in fixtures mode (server "now" Wed
 * 2026-09-30 12:00 ET: current Fall 2026, next Spring 2027). Desktop 1440 and phone 390 (playwright.config
 * projects): a brand-new account's sheet from the link on My plan, both versions for a student with a plan, the
 * link on a career page, and the paper: only the sheet is printed, on one Letter page, black on white in either
 * theme. Each PDF and a screenshot of each version are attached to the test.
 */

const PASSWORD = "prep sheet e2e password 42";

/** [term, course, status, CRN]: two completed years, four Fall 2026 classes and a Spring 2027 plan. */
const PLAN: [string, string, string, string?][] = [
  ["202501", "CSC 121", "completed"],
  ["202501", "MAT 140", "completed"],
  ["202501", "WRI 101", "completed"],
  ["202501", "ECO 101", "completed"],
  ["202502", "CSC 221", "completed"],
  ["202502", "ECO 232", "completed"],
  ["202502", "POL 111", "completed"],
  ["202502", "MAT 150", "completed"],
  ["202601", "CSC 321", "in-progress", "10147"],
  ["202601", "ECO 232", "in-progress", "10181"],
  ["202601", "ENG 260", "in-progress", "10208"],
  ["202601", "ENV 237", "in-progress", "10230"],
  ["202602", "CSC 221", "planned", "20135"],
  ["202602", "ENV 237", "planned", "20226"],
  ["202602", "MAT 140", "planned", "20300"],
  ["202602", "HIS 357", "planned"],
];

/** A junior with a major, a minor, a plan, three career paths, three goals and two summers. */
async function seedStudent(page: Page): Promise<void> {
  const api = page.request;
  const profile = await api.patch("/api/profile", {
    data: {
      majors: ["Computer Science"],
      minors: ["Economics"],
      graduationYear: 2028,
      interests: ["software-engineering", "data-science", "management-consulting"],
      goals: ["internship", "research", "build-network"],
    },
    headers: SAME_ORIGIN,
  });
  expect(profile.status(), await profile.text()).toBe(200);
  for (const [termCode, courseCode, status, crn] of PLAN) {
    const res = await api.post("/api/plan/items", {
      data: { termCode, courseCode, status, ...(crn ? { crn } : {}) },
      headers: SAME_ORIGIN,
    });
    expect(res.status(), `${termCode} ${courseCode}: ${await res.text()}`).toBe(201);
  }
  for (const summer of [
    {
      termCode: "202603",
      title: "Software engineering internship",
      kind: "internship",
      organization: "A regional bank in Charlotte",
    },
    { termCode: "202703", title: "Summer research with the CS department", kind: "research" },
  ]) {
    const res = await api.post("/api/plan/summer", { data: summer, headers: SAME_ORIGIN });
    expect(res.status(), await res.text()).toBe(201);
  }
}

function sheet(page: Page) {
  return page.getByRole("article", { name: /^Appointment prep sheet/ });
}

async function checkPage(page: Page, what: string) {
  await expect(page).toHaveTitle(/Prepare for an appointment/);
  expect(await horizontalOverflow(page), `${what}: horizontal overflow`).toBeLessThanOrEqual(0);
  expect(await seriousViolations(page), `${what}: axe`).toEqual([]);
  if (isMobile(page)) expect(await smallTapTargets(page), `${what}: tap targets`).toEqual([]);
  const fills = await primaryFills(page);
  expect(fills, `${what}: red fills`).toEqual(["Print"]);
  return expectAllAttributed(page);
}

/** What is still shown on paper besides the sheet (and the elements that contain it). */
async function printedStrays(page: Page): Promise<string[]> {
  return page.evaluate(() =>
    [...document.querySelectorAll("body *")]
      .filter(
        (el) =>
          !el.closest("[data-prep-sheet]") &&
          !el.querySelector("[data-prep-sheet]") &&
          !["SCRIPT", "STYLE", "NEXT-ROUTE-ANNOUNCER"].includes(el.tagName) &&
          el.checkVisibility() &&
          // A visually hidden element (the skip link) is clipped to nothing, whatever size its padding gives it.
          !getComputedStyle(el).clipPath.startsWith("inset(50%") &&
          el.getBoundingClientRect().height > 0,
      )
      .map((el) => `${el.tagName}: ${(el.textContent ?? "").slice(0, 40)}`),
  );
}

/** Pages and paper size of a PDF Chromium wrote. */
function pdfFacts(pdf: Buffer): { pages: number; mediaBoxes: string[] } {
  const text = pdf.toString("latin1");
  return {
    pages: (text.match(/\/Type\s*\/Page\b(?!s)/g) ?? []).length,
    mediaBoxes: [
      ...new Set([...text.matchAll(/\/MediaBox\s*\[([^\]]+)\]/g)].map((m) => m[1]!.trim())),
    ],
  };
}

/** Keeps a file with the test's results (test-results/<test>/<name>) and attaches it to the report. */
async function keep(testInfo: TestInfo, name: string, body: Buffer, contentType: string) {
  const path = testInfo.outputPath(name);
  await writeFile(path, body);
  await testInfo.attach(name, { path, contentType });
}

async function printToPdf(page: Page, testInfo: TestInfo, name: string) {
  // No emulated media type: the PDF is made with the print rules, as the browser's own Print does.
  await page.emulateMedia({ media: null });
  const pdf = await page.pdf({ preferCSSPageSize: true, printBackground: false });
  await keep(testInfo, `${name}.pdf`, pdf, "application/pdf");
  return pdfFacts(pdf);
}

async function attachScreenshot(page: Page, testInfo: TestInfo, name: string) {
  const body = await page.screenshot({ fullPage: true });
  await keep(testInfo, `${name}-${testInfo.project.name}.png`, body, "image/png");
}

test("a new account: from My plan to a sheet that reads well, in both versions", async ({
  page,
  request,
}, testInfo) => {
  const errors = collectErrors(page);
  await newSignedInAccount(page, request, "e2e-prep-new", {
    name: "Wren Newcomer",
    password: PASSWORD,
  });

  await page.goto("/plan");
  await page.getByRole("link", { name: "Prepare for an appointment" }).click();
  await expect(page).toHaveURL(/\/plan\/prep$/);
  await expect(
    page.getByRole("heading", { level: 1, name: "Prepare for an appointment" }),
  ).toBeVisible();
  // My plan stays the current section in the navigation.
  if (!isMobile(page)) {
    await expect(
      page.getByRole("navigation", { name: "Main" }).locator('[aria-current="page"]'),
    ).toHaveText(/My plan/);
  }

  const article = sheet(page);
  await expect(article).toHaveAccessibleName("Appointment prep sheet · For your advisor");
  // The scope line, first and in body-size type (15px), not small print.
  const scope = article.getByTestId("prep-scope");
  await expect(scope).toContainText("Unofficial. The student typed everything on this sheet");
  await expect(scope).toContainText("general graduation requirements only");
  await expect(scope).toContainText("Degree Works is the official audit.");
  expect(
    await scope.evaluate((el) => parseFloat(getComputedStyle(el).fontSize)),
  ).toBeGreaterThanOrEqual(15);

  await expect(article.getByTestId("prep-student")).toContainText("Wren Newcomer");
  await expect(article.getByTestId("prep-student")).toContainText("None chosen yet");
  await expect(article.getByTestId("prep-this-term")).toContainText(
    "No courses typed for Fall 2026 yet.",
  );
  await expect(article.getByTestId("prep-next-term")).toContainText(
    "No courses typed for Spring 2027 yet.",
  );
  await expect(article.getByTestId("prep-requirements")).toContainText(
    "Nothing in the plan yet (12)",
  );
  await expect(article.getByTestId("prep-careers")).toHaveText("Career paths: none chosen yet");
  await expect(article.getByTestId("prep-goals")).toHaveText("Goals: none chosen yet");
  await expect(article.getByRole("heading", { name: "Questions I want to ask" })).toBeVisible();
  await expect(article.locator("[data-prep-lines] > div")).toHaveCount(5);
  // Nothing to fill in or send: the sheet has no form control at all.
  await expect(article.locator("input, textarea, select, button, form")).toHaveCount(0);

  // The Registrar's dates carry their source once; every row is attributed.
  const dates = article.getByTestId("prep-dates");
  await expect(dates.getByRole("listitem")).toHaveCount(4);
  await expect(article.getByTestId("prep-requirements")).toContainText(
    "Unofficial. Not checked: major, minor, GPA, waivers, substitutions.",
  );
  await expect(dates).toContainText("From the Registrar’s academic calendar");
  await expect(dates).toContainText("checked by MakeItSo on Sep 30, 2026");
  const report = await checkPage(page, "new account, adviser");
  expect(report.items).toBeGreaterThanOrEqual(4);
  expect(report.L0).toBeGreaterThanOrEqual(4);
  await attachScreenshot(page, testInfo, "new-account-adviser");

  // The other version, from the switch.
  await page.getByRole("link", { name: "For the Matthews Center" }).click();
  await expect(page).toHaveURL(/\/plan\/prep\?for=career$/);
  await expect(sheet(page)).toHaveAccessibleName(
    "Appointment prep sheet · For the Matthews Center",
  );
  await expect(page.getByRole("link", { name: "For the Matthews Center" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  await expect(sheet(page).getByTestId("prep-summers")).toHaveText("Summer plans: none typed yet");
  const appointment = sheet(page).getByTestId("prep-appointment");
  await expect(appointment.getByRole("link", { name: /^Source: Handshake/ })).toHaveAttribute(
    "href",
    "https://davidson.joinhandshake.com/appointments",
  );
  await expect(appointment).toContainText("davidson.joinhandshake.com/appointments");
  await expect(appointment).toContainText("The Matthews Center publishes this link");
  const careerReport = await checkPage(page, "new account, Matthews Center");
  expect(careerReport.NOTE).toBeGreaterThanOrEqual(1);
  await attachScreenshot(page, testInfo, "new-account-career");

  // An empty section's way forward goes where that thing is typed.
  await sheet(page).getByRole("link", { name: "Add summer plans in My plan" }).click();
  await expect(page).toHaveURL(/\/plan\?tab=summer$/);
  expect(errors).toEqual([]);
});

test("a student with a plan: both versions, light and dark, and one Letter page each on paper", async ({
  page,
  request,
}, testInfo) => {
  test.setTimeout(120_000);
  const errors = collectErrors(page);
  await newSignedInAccount(page, request, "e2e-prep-typical", {
    name: "Avery Lakeside",
    password: PASSWORD,
  });
  await seedStudent(page);

  for (const [audience, path, title] of [
    ["adviser", "/plan/prep", "Appointment prep sheet · For your advisor"],
    ["career", "/plan/prep?for=career", "Appointment prep sheet · For the Matthews Center"],
  ] as const) {
    await page.emulateMedia({ media: "screen", colorScheme: "light" });
    const response = await page.goto(path);
    expect(response?.status(), path).toBe(200);
    const article = sheet(page);
    await expect(article).toHaveAccessibleName(title);

    await expect(article.getByTestId("prep-student")).toContainText("Avery Lakeside");
    await expect(article.getByTestId("prep-student")).toContainText(
      "Class of 2028 · Junior (from the graduation year)",
    );
    await expect(article.getByTestId("prep-student")).toContainText("Computer Science");
    await expect(article.getByTestId("prep-student")).toContainText("Economics");
    const thisTerm = article.getByTestId("prep-this-term");
    await expect(thisTerm.getByRole("heading")).toHaveText("This term · Fall 2026 · 4 credits");
    await expect(thisTerm.getByRole("listitem")).toHaveCount(4);
    await expect(thisTerm.getByRole("listitem").first()).toContainText("CSC 321");
    await expect(thisTerm.getByRole("listitem").first()).toContainText("In progress");
    const nextTerm = article.getByTestId("prep-next-term");
    await expect(nextTerm.getByRole("heading")).toContainText("Next term · Spring 2027");
    await expect(nextTerm.getByRole("listitem")).toHaveCount(4);
    await expect(nextTerm.getByRole("listitem").last()).toContainText("Planned");
    const requirements = article.getByTestId("prep-requirements");
    await expect(requirements).toContainText("Unofficial count: 8 of 32 credits done");
    await expect(requirements).toContainText("that a course typed as completed is tagged for");
    await expect(article.getByTestId("prep-careers").getByRole("listitem")).toHaveCount(3);
    await expect(article.getByTestId("prep-goals")).toHaveText(
      "Goals: Land an internship · Do research with a professor · Build a professional network",
    );
    if (audience === "career") {
      await expect(article.getByTestId("prep-summer")).toHaveText([
        "Summer 2027: Internship, Software engineering internship (A regional bank in Charlotte)",
        "Summer 2028: Research, Summer research with the CS department",
      ]);
      await expect(article.getByTestId("prep-appointment")).toBeVisible();
    } else {
      await expect(article.getByTestId("prep-summer")).toHaveCount(0);
      await expect(article.getByTestId("prep-appointment")).toHaveCount(0);
    }
    // Not a degree audit, in so many words.
    const text = (await article.textContent()) ?? "";
    expect(text).not.toMatch(/\b(?:met|on track|cleared|satisfied|fulfilled)\b/i);
    expect(text).not.toMatch(/\bgrades?\b/i);

    for (const colorScheme of ["light", "dark"] as const) {
      // Reduced motion: the version switch fades between themes, and axe must read the colours it ends on.
      await page.emulateMedia({ media: "screen", colorScheme, reducedMotion: "reduce" });
      await checkPage(page, `${audience}, ${colorScheme}`);
      await attachScreenshot(page, testInfo, `${audience}-${colorScheme}`);
    }

    // On paper: only the sheet, without its screen-only parts.
    await page.emulateMedia({ media: "print", colorScheme: "light" });
    await expect(page.getByRole("button", { name: "Print" })).toBeHidden();
    await expect(page.getByRole("link", { name: "Back to My plan" })).toBeHidden();
    await expect(page.getByRole("heading", { level: 1 })).toBeHidden();
    await expect(article).toBeVisible();
    await expect(article.locator("[data-print-hide]").first()).toBeHidden();
    expect(await printedStrays(page)).toEqual([]);
    // The card is the paper: no border, padding or shadow, and two columns whatever the screen was.
    expect(
      await article.evaluate((el) => {
        const style = getComputedStyle(el);
        const columns = [...el.querySelectorAll("[data-prep-cols]")].map(
          (grid) => getComputedStyle(grid).gridTemplateColumns.split(" ").length,
        );
        return {
          border: style.borderTopWidth,
          padding: style.paddingTop,
          shadow: style.boxShadow,
          columns,
        };
      }),
    ).toEqual({ border: "0px", padding: "0px", shadow: "none", columns: [2] });

    // One Letter page (8.5 x 11 in = 612 x 792 pt).
    const facts = await printToPdf(
      page,
      testInfo,
      `prep-sheet-${audience}-${testInfo.project.name}`,
    );
    expect(facts, `${audience}: PDF`).toEqual({ pages: 1, mediaBoxes: ["0 0 612 792"] });
  }
  expect(errors).toEqual([]);
});

test("paper is black on white for a student who uses the dark theme", async ({
  page,
  request,
}, testInfo) => {
  await newSignedInAccount(page, request, "e2e-prep-dark", {
    name: "Noor Nightowl",
    password: PASSWORD,
  });
  // The explicit choice the theme toggle stores (lib/theme.ts), applied before first paint.
  await page.addInitScript(() => window.localStorage.setItem("mis-theme", "dark"));
  await page.goto("/plan/prep?for=career");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  const article = sheet(page);
  const inks = () =>
    article.evaluate((el) => {
      const rgb = (value: string) => (value.match(/\d+/g) ?? []).slice(0, 3).map(Number);
      const luminance = (value: string) => {
        const [r = 0, g = 0, b = 0] = rgb(value);
        return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
      };
      const texts = [...el.querySelectorAll("h2, h3, p, li, dt, dd, a, span")].map((node) =>
        luminance(getComputedStyle(node).color),
      );
      const line = el.querySelector("[data-prep-lines] > div");
      return {
        darkestText: Math.min(...texts),
        lightestText: Math.max(...texts),
        paper: luminance(getComputedStyle(el).backgroundColor),
        ruledLine: line ? luminance(getComputedStyle(line).borderBottomColor) : -1,
      };
    });

  // On screen it is the dark theme: light text on a dark card.
  const screen = await inks();
  expect(screen.paper).toBeLessThan(0.2);
  expect(screen.darkestText).toBeGreaterThan(0.4);
  expect(await seriousViolations(page), "dark theme: axe").toEqual([]);

  // On paper: dark ink on white, ruled lines included.
  await page.emulateMedia({ media: "print" });
  const paper = await inks();
  expect(paper.paper).toBeGreaterThan(0.95);
  expect(paper.lightestText).toBeLessThan(0.1);
  expect(paper.ruledLine).toBeLessThan(0.1);
  const facts = await printToPdf(page, testInfo, `prep-sheet-dark-theme-${testInfo.project.name}`);
  expect(facts.pages).toBe(1);
});

test("a career page links the Matthews Center version", async ({ page, request }) => {
  await newSignedInAccount(page, request, "e2e-prep-career", {
    name: "Cam Careers",
    password: PASSWORD,
  });
  await page.goto("/careers/software-engineering");
  const link = page.getByRole("link", { name: "Prepare for an appointment" });
  await expect(link).toHaveAttribute("href", "/plan/prep?for=career");
  if (isMobile(page)) {
    expect((await link.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(43.5);
  }
  await link.click();
  await expect(page).toHaveURL(/\/plan\/prep\?for=career$/);
  await expect(sheet(page)).toHaveAccessibleName(
    "Appointment prep sheet · For the Matthews Center",
  );
});

test("a signed-out visitor is sent to sign in and comes back to the sheet", async ({ page }) => {
  await page.goto("/plan/prep?for=career");
  await expect(page).toHaveURL(/\/login\?callbackUrl=%2Fplan%2Fprep%3Ffor%3Dcareer$/);
  await expect(page.getByText("Appointment prep sheet")).toHaveCount(0);
});
