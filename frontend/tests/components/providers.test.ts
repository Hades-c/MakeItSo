import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/**
 * app/providers.tsx names next/link, Button and ErrorState with side-effect imports, which makes them part of the
 * root client group. Without the three lines the build emits each of them (and what they bring: Slot,
 * class-variance-authority, lucide's icon builder) once per segment that uses them, 4 to 13 KB gzipped more
 * first-load JavaScript on every page, and /plan is back over the 200 KB budget of scripts/check-built-js.mjs.
 * Nothing in the file uses the imports, so they look like dead code: this fails before the build check does.
 */
describe("app/providers.tsx", () => {
  const source = readFileSync(path.join(process.cwd(), "app", "providers.tsx"), "utf8");

  it.each(["next/link", "@/components/ui/button", "@/components/ui/error-state"])(
    'keeps the side-effect import of "%s"',
    (specifier) => {
      expect(source.split("\n")).toContain(`import "${specifier}";`);
    },
  );
});
