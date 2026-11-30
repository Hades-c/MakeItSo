import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { NOT_TESTED, TESTED, TESTED_WIDTHS } from "@/app/(marketing)/staff/_lib/accessibility";

/**
 * The accessibility statement on /staff says only what is tested: every claim names files of this repository and
 * words they must contain. When a test it relies on changes, this fails, and the statement is changed with it.
 */
const root = process.cwd();

describe("accessibility statement", () => {
  it("has claims, each with evidence", () => {
    expect(TESTED.map((check) => check.id)).toEqual(["axe", "contrast", "keyboard", "phone"]);
    for (const check of TESTED) expect(check.evidence.length, check.id).toBeGreaterThan(0);
  });

  it.each(
    TESTED.flatMap((check) =>
      check.evidence.map((evidence) => [check.id, evidence.file, evidence.contains] as const),
    ),
  )("%s: %s contains what the claim relies on", (_id, file, contains) => {
    const full = path.join(root, file);
    expect(existsSync(full), `${file} exists`).toBe(true);
    expect(readFileSync(full, "utf8")).toContain(contains);
  });

  it("states the window sizes the browser tests really use", () => {
    const config = readFileSync(path.join(root, "playwright.config.ts"), "utf8");
    const widths = [...config.matchAll(/viewport: \{ width: (\d+), height: \d+ \}/g)].map((m) =>
      Number(m[1]),
    );
    expect(widths.sort((a, b) => a - b)).toEqual([TESTED_WIDTHS.phone, TESTED_WIDTHS.desktop]);
    const axe = TESTED.find((check) => check.id === "axe")!;
    expect(axe.text).toContain("1440-pixel desktop window");
    expect(axe.text).toContain("390-pixel phone window");
  });

  it("names only pages an axe check really opens", () => {
    // The e-mail verification and password-reset pages are said to be unchecked: that must stay true as well.
    const specs = ["shell", "auth", "onboarding", "public-pages"].map((name) =>
      readFileSync(path.join(root, "tests/e2e", `${name}.spec.ts`), "utf8"),
    );
    const axeOn = (route: string) =>
      specs.some(
        (text) =>
          text.includes("seriousViolations(") &&
          new RegExp(`const \\w*(ROUTES|PAGES) = \\[[^\\]]*"${route}"`).test(text),
      );
    expect(axeOn("/login")).toBe(true);
    expect(axeOn("/staff")).toBe(true);
    expect(axeOn("/verify")).toBe(false);
    expect(axeOn("/forgot-password")).toBe(false);
    expect(NOT_TESTED.join(" ")).toMatch(/verification and password-reset pages are not/);
  });

  it("never claims conformance, and says what has not been done", () => {
    const tested = TESTED.map((check) => `${check.title} ${check.text}`).join(" ");
    expect(tested).not.toMatch(/complian|conforms|conformant|accessible to all|fully accessible/i);
    const not = NOT_TESTED.join(" ");
    expect(not).toMatch(/Nobody has tested MakeItSo by hand with a screen reader/);
    expect(not).toMatch(/no claim of conformance with WCAG/);
    expect(not).toMatch(/not on the live site/);
  });
});
