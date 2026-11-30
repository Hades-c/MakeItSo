import { mkdirSync } from "node:fs";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import {
  collectErrors,
  horizontalOverflow,
  isMobile,
  newSignedInAccount,
  SAME_ORIGIN,
  seriousViolations,
  smallTapTargets,
} from "./helpers";

/**
 * "Your paths" on /careers: nothing while the student has chosen no career interests; once chosen (here through
 * the profile API, as onboarding's last step saves them) those paths come first under "Your paths", with an "Edit"
 * link to Profile's Interests, and still sit in their clusters below. Runs at desktop 1440 and phone 390.
 *
 * Screenshots when ROADMAP_SHOTS_DIR is set.
 */

async function shot(page: Page, name: string): Promise<void> {
  const dir = process.env.ROADMAP_SHOTS_DIR;
  if (!dir) return;
  mkdirSync(dir, { recursive: true });
  const width = page.viewportSize()?.width ?? 1440;
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: path.join(dir, `${name}-${width}.png`) });
}

test("the paths a student chose come first, with a way to edit them", async ({ page, request }) => {
  test.setTimeout(90_000);
  const errors = collectErrors(page);
  await newSignedInAccount(page, request, "e2e-your-paths");

  // None chosen: the page is as it was.
  await page.goto("/careers");
  await expect(page.getByRole("heading", { level: 1, name: "Careers" })).toBeVisible();
  await expect(page.getByTestId("your-paths")).toHaveCount(0);
  await expect(page.getByRole("main").getByRole("article")).toHaveCount(24);

  const saved = await page.request.patch("/api/profile", {
    data: { interests: ["law", "software-engineering"] },
    headers: SAME_ORIGIN,
  });
  expect(saved.status()).toBe(200);

  await page.goto("/careers");
  const yours = page.getByRole("region", { name: /^Your paths/ });
  await expect(yours.getByRole("heading", { level: 2 })).toHaveText("Your paths 2");
  // First of the groups, above every cluster.
  await expect(
    page
      .locator(
        'main section[aria-labelledby="your-paths"], main section[aria-labelledby^="cluster-"]',
      )
      .first(),
  ).toHaveAttribute("aria-labelledby", "your-paths");
  // In the page's own order (Technology before Law & Government), not the order picked.
  await expect(yours.getByRole("article")).toHaveCount(2);
  await expect(yours.getByRole("article").getByRole("heading", { level: 3 })).toHaveText([
    "Software Engineering",
    "Law",
  ]);
  await expect(yours).toContainText("Each one is also in its cluster below.");
  // The clusters stay complete.
  await expect(page.locator("[data-career]")).toHaveCount(24);
  await expect(page.locator("[data-your-path]")).toHaveCount(2);

  await shot(page, "careers-your-paths");
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
    expect(await seriousViolations(page), `axe ${colorScheme}`).toEqual([]);
  }
  await page.emulateMedia({ colorScheme: "light" });
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
  if (isMobile(page)) expect(await smallTapTargets(page), "tap targets").toEqual([]);

  // The filters apply to them like to every card.
  await page.goto("/careers?cluster=health");
  await expect(page.getByTestId("your-paths")).toHaveCount(0);
  await page.goto("/careers?q=software");
  await expect(page.getByTestId("your-paths").getByRole("article")).toHaveCount(1);

  // A card opens its path; Edit opens Profile at Interests.
  await page.goto("/careers");
  const edit = yours.getByRole("link", { name: "Edit your paths in your profile" });
  await expect(edit).toHaveText("Edit");
  if (isMobile(page)) await edit.tap();
  else await edit.click();
  await expect(page).toHaveURL(/\/profile#interests$/);
  await expect(page.locator("#interests")).toBeInViewport();
  expect(errors).toEqual([]);
});
