/**
 * The accessibility statement on /staff: what is tested, said only as far as the tests go, and what is not.
 *
 * Every claim in TESTED names its evidence: a file of this repository and words that file must contain.
 * tests/marketing/accessibility-statement.test.ts reads each file and fails when the words are gone, so a claim
 * cannot outlive the test behind it. Change the claim with the test, never the test to fit the claim.
 *
 * The statement says "tested with", never "conforms" or "compliant": automated checks find only some barriers,
 * nobody has tested MakeItSo by hand with a screen reader, and no conformance with WCAG or any other standard is
 * claimed (NOT_TESTED). Passing checks are facts about the test server on the day the tests ran, not a promise
 * about every page a student can reach.
 */

export interface Evidence {
  /** Path from the app's root (frontend/). */
  file: string;
  /** Words the file must contain for the claim to hold. */
  contains: string;
}

export interface AccessibilityCheck {
  id: string;
  title: string;
  /** What is checked, in plain words. */
  text: string;
  evidence: readonly Evidence[];
}

/** The two window sizes every browser test runs at (playwright.config.ts projects). */
export const TESTED_WIDTHS = { desktop: 1440, phone: 390 } as const;

export const TESTED: readonly AccessibilityCheck[] = [
  {
    id: "axe",
    title: "Automated checks in a browser",
    text:
      `The browser tests run axe-core, an open-source accessibility checker, with its rules for WCAG 2.0, 2.1 and ` +
      `2.2 at levels A and AA. They run it on the landing, sign-in and sign-up pages, the set-up steps, Today, ` +
      `Courses and a course page, My plan, Syllabi, Careers and a career page, Alumni, Events, Profile, the privacy ` +
      `notice and these information pages, each in the light and the dark theme, in a ${TESTED_WIDTHS.desktop}-pixel ` +
      `desktop window and a ${TESTED_WIDTHS.phone}-pixel phone window. A test fails on any finding axe rates ` +
      `serious or critical; findings it rates lower do not fail a test.`,
    evidence: [
      { file: "tests/e2e/helpers.ts", contains: '"wcag22aa"' },
      {
        file: "tests/e2e/helpers.ts",
        contains: '.filter((v) => v.impact === "serious" || v.impact === "critical")',
      },
      { file: "playwright.config.ts", contains: "viewport: { width: 1440, height: 900 }" },
      { file: "playwright.config.ts", contains: "viewport: { width: 390, height: 844 }" },
      {
        file: "tests/e2e/shell.spec.ts",
        contains: 'const PUBLIC_ROUTES = ["/", "/login", "/register"] as const;',
      },
      { file: "tests/e2e/shell.spec.ts", contains: 'for (const colorScheme of ["light", "dark"]' },
      { file: "tests/e2e/shell.spec.ts", contains: '"/courses/202602/CSC-221",' },
      { file: "tests/e2e/shell.spec.ts", contains: '"/careers/software-engineering",' },
      { file: "tests/e2e/shell.spec.ts", contains: '"/syllabi",' },
      { file: "tests/e2e/shell.spec.ts", contains: '"/alumni",' },
      { file: "tests/e2e/shell.spec.ts", contains: '"/events",' },
      { file: "tests/e2e/shell.spec.ts", contains: '"/profile",' },
      { file: "tests/e2e/onboarding.spec.ts", contains: "await seriousViolations(page)" },
      {
        file: "tests/e2e/public-pages.spec.ts",
        contains: 'const PAGES = ["/sources", "/sources/matthews-center", "/staff", "/privacy"]',
      },
    ],
  },
  {
    id: "contrast",
    title: "Colour contrast",
    text:
      "A test computes the contrast of the colour pairs the design uses, in both themes: at least 4.5 to 1 for " +
      "text on every background it is placed on, and at least 3 to 1 for the borders of form controls, link " +
      "underlines and the keyboard focus ring.",
    evidence: [
      { file: "tests/design/tokens.test.ts", contains: "%s theme contrast (WCAG AA)" },
      { file: "tests/design/tokens.test.ts", contains: "%s text ≥ 4.5:1 on every surface" },
      {
        file: "tests/design/tokens.test.ts",
        contains: "form-control borders, link underlines and decor ≥ 3:1 (non-text)",
      },
      { file: "tests/design/tokens.test.ts", contains: "keeps the focus ring off red" },
    ],
  },
  {
    id: "keyboard",
    title: "Keyboard",
    text:
      "Browser tests open and use the search dialog from the keyboard. In a desktop window, one test checks that " +
      "the first controls reached with the Tab key on a signed-in page (the top bar and the first sidebar links) " +
      "show the focus ring; it does not tab through every control on every page. Another checks that on Today, " +
      "Courses, My plan and Careers the focused control is never hidden behind the top bar or the phone’s tab " +
      "bar. On the signed-in pages a “Skip to content” link is the first stop.",
    evidence: [
      // The focus-ring test: desktop only, the skip link and then six Tab presses on the page sign-in lands on.
      {
        file: "tests/e2e/shell.spec.ts",
        contains: 'test.skip(isMobile(page), "keyboard navigation is checked on desktop");',
      },
      {
        file: "tests/e2e/shell.spec.ts",
        contains:
          "// Skip link first, then the wordmark, search, theme toggle, account menu and the sidebar links.",
      },
      { file: "tests/e2e/shell.spec.ts", contains: "for (let i = 0; i < 6; i++) {" },
      {
        file: "tests/e2e/shell.spec.ts",
        contains: 'await page.keyboard.press("ControlOrMeta+k");',
      },
      {
        file: "tests/e2e/shell.spec.ts",
        contains: 'expect(ring).toEqual({ style: "solid", width: "2px", color: focusToken });',
      },
      {
        file: "tests/e2e/shell.spec.ts",
        contains:
          "keyboard focus is never hidden under the bottom tabs or the sticky top bar (WCAG 2.4.11)",
      },
      {
        file: "tests/e2e/shell.spec.ts",
        contains: 'for (const route of ["/today", "/courses", "/plan?tab=four-year", "/careers"])',
      },
      {
        file: "tests/e2e/shell.spec.ts",
        contains: 'page.getByRole("link", { name: "Skip to content" })).toBeFocused()',
      },
    ],
  },
  {
    id: "phone",
    title: "Phones and small text",
    text:
      `At ${TESTED_WIDTHS.phone} pixels wide the tested pages do not scroll sideways. Where a page has the check ` +
      `(Today, Courses, My plan, Syllabi, Careers, Alumni, the set-up steps and these information pages), the ` +
      `links and buttons in its main content are at least 44 pixels tall, except a link inside a sentence. No ` +
      `text in the built stylesheets is smaller than 12 pixels.`,
    evidence: [
      { file: "tests/e2e/helpers.ts", contains: "export async function smallTapTargets(" },
      { file: "tests/e2e/helpers.ts", contains: "export async function horizontalOverflow(" },
      ...[
        "today",
        "courses",
        "plan",
        "syllabi",
        "careers",
        "alumni",
        "onboarding",
        "public-pages",
      ].map((spec) => ({
        file: `tests/e2e/${spec}.spec.ts`,
        contains: "await smallTapTargets(page)",
      })),
      { file: "scripts/check-built-css.mjs", contains: "export const MIN_FONT_PX = 12;" },
    ],
  },
];

/** What has not been done. Said as plainly as what has. */
export const NOT_TESTED: readonly string[] = [
  "Nobody has tested MakeItSo by hand with a screen reader such as VoiceOver, NVDA or JAWS. The automated checks do not replace that.",
  "MakeItSo makes no claim of conformance with WCAG or any other accessibility standard. Automated checks find only some of the barriers a person can meet.",
  "The email verification and password-reset pages are not in the automated checks yet.",
  "The checks run on a test copy of the site with recorded copies of the public data, not on the live site.",
];
