import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";

/**
 * The files a browser or crawler asks for by fixed name (frontend/public): the icons are MakeItSo's own mark (the
 * "M" of public/icon.svg, never a Davidson mark), and robots.txt keeps crawlers out of the API and of every page
 * that needs an account while leaving the public pages as they were.
 */

// next/font only works under the Next compiler: stand in for the shared definitions.
vi.mock("@/app/fonts", () => ({ fontVariables: "" }));

const { metadata } = await import("@/app/layout");

const PUBLIC_DIR = path.join(process.cwd(), "public");
const publicFile = (name: string) => readFileSync(path.join(PUBLIC_DIR, name));

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

/** Width, height and colour type (2 = RGB, 6 = RGBA) from a PNG's IHDR chunk. */
function pngHeader(png: Buffer) {
  expect(png.subarray(0, 8).equals(PNG_SIGNATURE)).toBe(true);
  expect(png.subarray(12, 16).toString("latin1")).toBe("IHDR");
  return {
    width: png.readUInt32BE(16),
    height: png.readUInt32BE(20),
    colorType: png.readUInt8(25),
  };
}

describe("icons", () => {
  it("every icon the layout links is a file in public/", () => {
    const icons = metadata.icons as { icon: { url: string }[]; apple: { url: string }[] };
    const urls = [...icons.icon, ...icons.apple].map((icon) => icon.url);
    expect(urls).toEqual(["/icon.svg", "/apple-touch-icon.png"]);
    for (const url of urls)
      expect([url, existsSync(path.join(PUBLIC_DIR, url))]).toEqual([url, true]);
  });

  it("favicon.ico holds the mark at 16 and 32 px", () => {
    const ico = publicFile("favicon.ico");
    // ICONDIR: reserved 0, type 1 (icon), then one 16-byte entry per image.
    expect([ico.readUInt16LE(0), ico.readUInt16LE(2), ico.readUInt16LE(4)]).toEqual([0, 1, 2]);
    const sizes = [0, 1].map((index) => {
      const entry = 6 + 16 * index;
      const image = ico.subarray(
        ico.readUInt32LE(entry + 12),
        ico.readUInt32LE(entry + 12) + ico.readUInt32LE(entry + 8),
      );
      const header = pngHeader(image);
      expect([ico.readUInt8(entry), ico.readUInt8(entry + 1)]).toEqual([
        header.width,
        header.height,
      ]);
      return header.width;
    });
    expect(sizes).toEqual([16, 32]);
  });

  it("the apple-touch icon is 180 px square and opaque (iOS draws transparency black)", () => {
    expect(pngHeader(publicFile("apple-touch-icon.png"))).toEqual({
      width: 180,
      height: 180,
      colorType: 2,
    });
  });
});

describe("robots.txt", () => {
  const lines = publicFile("robots.txt")
    .toString("utf8")
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line !== "" && !line.startsWith("#"));
  const disallowed = lines
    .filter((line) => line.startsWith("Disallow: "))
    .map((line) => line.slice("Disallow: ".length));
  const blocked = (pathname: string) => disallowed.some((prefix) => pathname.startsWith(prefix));

  it("is one group for every crawler, made of Disallow lines only", () => {
    expect(lines[0]).toBe("User-agent: *");
    expect(lines.slice(1).every((line) => line.startsWith("Disallow: /"))).toBe(true);
    expect(new Set(disallowed).size).toBe(disallowed.length);
  });

  it("keeps crawlers out of the API and of every page that needs an account", () => {
    const hubPages = readdirSync(path.join(process.cwd(), "app", "(hub)"), { withFileTypes: true })
      .filter((entry) => entry.isDirectory() && !entry.name.startsWith("_"))
      .map((entry) => `/${entry.name}`);
    expect(hubPages).toContain("/today");
    for (const page of [...hubPages, "/onboarding", "/verify"]) {
      expect([page, blocked(page)]).toEqual([page, true]);
    }
    for (const api of ["/api/auth/session", "/api/cron/feeds", "/api/plan"]) {
      expect([api, blocked(api)]).toEqual([api, true]);
    }
  });

  it("leaves the public pages as they were", () => {
    for (const page of [
      "/",
      "/login",
      "/register",
      "/forgot-password",
      "/privacy",
      "/sources",
      "/staff",
    ]) {
      expect([page, blocked(page)]).toEqual([page, false]);
    }
  });
});
