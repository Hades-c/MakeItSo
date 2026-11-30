import { describe, expect, it } from "vitest";
import { PORTAL_LINK_CATEGORIES } from "@/lib/types/content";
import {
  getLink,
  HANDSHAKE,
  HANDSHAKE_DOCUMENTED_PATHS,
  handshakeUrl,
  linkForSource,
  LINKS_VERIFIED_AT,
  linksByCategory,
  PORTAL_LINKS,
} from "@/server/content/links";

describe("portal links", () => {
  it("holds the verified links minus the Handshake SSO path and Moodle", () => {
    expect(PORTAL_LINKS).toHaveLength(37);
    expect(getLink("handshake-sso")).toBeUndefined();
    // Moodle is out of scope until T&I approves (PLAN §1).
    expect(getLink("moodle")).toBeUndefined();
    for (const link of PORTAL_LINKS) expect(new URL(link.url).hostname).not.toMatch(/moodle/);
    expect(getLink("handshake")?.url).toBe("https://davidson.joinhandshake.com/");
    expect(getLink("davidsonian")?.url).toBe("https://thedavidsonian.news/");
    // The latest day any link was read: the appointments link, re-read on the page that publishes it today.
    expect(LINKS_VERIFIED_AT).toBe("2026-11-30");
    expect(getLink("handshake-appointments")).toMatchObject({
      verifiedAt: "2026-11-30",
      sources: [
        "https://www.davidson.edu/offices-and-services/matthews-center-career-development/student-career-advising",
      ],
    });
    // Its description says only what that page says: the hours and where drop-ins are held.
    const description = getLink("handshake-appointments")!.description;
    expect(description).toContain("8:30 a.m. to 5 p.m., Monday to Friday");
    expect(description).toContain("drop-ins are held at the Matthews Center");
    expect(description).not.toMatch(/lobby|when classes are in session|prelaw|premed/);
  });

  it("puts platform tags only on the platforms' own curated links", () => {
    const tagged = PORTAL_LINKS.filter((link) => link.source !== null).map((link) => [
      link.slug,
      link.source,
    ]);
    expect(tagged).toEqual([
      ["davidson-one", "davidson-one"],
      ["handshake", "handshake"],
      ["handshake-appointments", "handshake"],
      ["athletics-schedule", "athletics"],
    ]);
    expect(linkForSource("davidson-one")?.url).toBe(
      "https://one.davidson.edu/campusm/home#select-profile",
    );
    expect(linkForSource("athletics")?.url).toBe("https://davidsonwildcats.com/calendar");
    for (const link of PORTAL_LINKS) {
      if (link.source === "handshake")
        expect(link.url).toMatch(/^https:\/\/davidson\.joinhandshake\.com\//);
    }
  });

  it("links Handshake only at its base URL or a path a Davidson page publishes", () => {
    const handshake = PORTAL_LINKS.filter((link) =>
      new URL(link.url).hostname.endsWith("joinhandshake.com"),
    );
    expect(handshake.map((link) => new URL(link.url).pathname)).toEqual(["/", "/appointments"]);
    const appointments = getLink("handshake-appointments");
    expect(appointments?.sources).toContain(HANDSHAKE_DOCUMENTED_PATHS["/appointments"]);
    expect(Object.isFrozen(HANDSHAKE_DOCUMENTED_PATHS)).toBe(true);
  });

  it("never links the spam davidsonian.com domain or plain http", () => {
    for (const link of PORTAL_LINKS) {
      expect(link.url).toMatch(/^https:\/\//);
      expect(new URL(link.url).hostname).not.toMatch(/(^|\.)davidsonian\.com$/);
    }
  });

  it("groups links by category in the contract's order", () => {
    const groups = linksByCategory();
    expect(groups.map((g) => g.category)).toEqual(
      PORTAL_LINK_CATEGORIES.filter((c) => PORTAL_LINKS.some((l) => l.category === c)),
    );
    expect(groups.flatMap((g) => g.links)).toHaveLength(PORTAL_LINKS.length);
  });
});

describe("Handshake", () => {
  it("uses the documented base URL and no invented search template", () => {
    expect(HANDSHAKE).toMatchObject({
      baseUrl: "https://davidson.joinhandshake.com/",
      jobSearchUrlTemplate: null,
    });
    expect(HANDSHAKE.sources.length).toBeGreaterThan(0);
  });

  it("sends every search button to the base URL", () => {
    expect(handshakeUrl()).toBe("https://davidson.joinhandshake.com/");
    expect(handshakeUrl("software engineer")).toBe("https://davidson.joinhandshake.com/");
    expect(handshakeUrl("   ")).toBe("https://davidson.joinhandshake.com/");
  });
});
