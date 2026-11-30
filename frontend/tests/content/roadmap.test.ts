import { describe, expect, it } from "vitest";
import { prepHref } from "@/lib/prep";
import { routes } from "@/lib/routes";
import * as barrel from "@/server/content";
import { ROADMAP, ROADMAP_VERIFIED_AT, RoadmapRowSchema } from "@/server/content/roadmap";
import { expectCheckedDay } from "../helpers/checked-day";

/**
 * The rules of "With Davidson's support" (server/content/roadmap.ts): six sourced rows, words only, each proposed
 * line unbuilt and unagreed, an office named only as the one to ask, and no route described that no page shows.
 */

const texts = (row: (typeof ROADMAP)[number]) => [
  row.topic,
  row.live.text,
  row.live.offText ?? "",
  row.live.alumniOffText ?? "",
  row.live.prepSheet?.text ?? "",
  row.proposed,
  row.ask,
  row.office,
];

describe("the six rows", () => {
  it("are the six asked for, in the order the page tells them, the long-term one last", () => {
    expect(ROADMAP.map((row) => row.slug)).toEqual([
      "handshake-feeds",
      "davidson-connect",
      "wildcatsync-organizations",
      "davidson-sign-in",
      "moodle-deadlines",
      "degree-works",
    ]);
    expect(ROADMAP.filter((row) => row.horizon === "long-term").map((row) => row.slug)).toEqual([
      "degree-works",
    ]);
  });

  it("each carry a source on the vendor's or the college's own site, checked on a stated day", () => {
    const hosts = new Set([
      "www.davidson.edu",
      "support.ti.davidson.edu",
      "support.joinhandshake.com",
      "help.anthology.com",
      "docs.moodle.org",
    ]);
    for (const row of ROADMAP) {
      expect(row.sources.length, row.slug).toBeGreaterThan(0);
      for (const source of row.sources) {
        expect(hosts.has(new URL(source.url).hostname), `${row.slug}: ${source.url}`).toBe(true);
      }
      expectCheckedDay(row.verifiedAt, row.slug);
    }
    expectCheckedDay(ROADMAP_VERIFIED_AT, "ROADMAP_VERIFIED_AT");
    // The Moodle rule of the content gate holds here too: Moodle is named, never linked.
    expect(JSON.stringify(ROADMAP)).not.toMatch(/moodle\.davidson\.edu/);
  });

  it("link “Live today” to a real page of the app", () => {
    const pages = new Set([
      routes.events(),
      routes.careers(),
      routes.syllabi(),
      routes.plan("four-year"),
      `${routes.profile()}#account`,
    ]);
    for (const row of ROADMAP) expect(pages.has(row.live.href), row.slug).toBe(true);
  });

  it("add the appointment prep sheet, in the office's own version, to the two rows an appointment is part of", () => {
    expect(
      ROADMAP.filter((row) => row.live.prepSheet !== null).map((row) => [
        row.slug,
        row.live.prepSheet!.audience,
        prepHref(row.live.prepSheet!.audience),
      ]),
    ).toEqual([
      ["handshake-feeds", "career", "/plan/prep?for=career"],
      ["degree-works", "adviser", "/plan/prep"],
    ]);
    // What the sheet is called everywhere, and nothing about a degree audit.
    for (const row of ROADMAP) {
      if (row.live.prepSheet === null) continue;
      expect(row.live.prepSheet.text, row.slug).toMatch(/^The appointment prep sheet /);
      expect(row.live.prepSheet.text, row.slug).not.toMatch(/\b(met|on track|cleared|audit)\b/i);
    }
  });

  it("say what career pages show for alumni in both states of the alumni directory", () => {
    const withAlumniText = ROADMAP.filter((row) => row.live.alumniOffText !== null);
    expect(withAlumniText.map((row) => row.slug)).toEqual(["davidson-connect"]);
    const live = withAlumniText[0]!.live;
    // On: MakeItSo's own directory, from public sources. Off: the card of Davidson's own channels, by its name.
    expect(live.text).toMatch(/confirmed from public sources/);
    expect(live.alumniOffText).toMatch(/^MakeItSo lists no alumni\./);
    expect(live.alumniOffText).toContain("“Find Davidson alumni”");
    // Every state says it: none of Davidson Connect's data.
    for (const text of [live.text, live.offText, live.alumniOffText]) {
      expect(text).toMatch(/none of Davidson Connect’s data/);
    }
  });

  it("say what the live column says while the feature is off, exactly when a flag can switch it off", () => {
    for (const row of ROADMAP) {
      expect(row.live.offText === null, row.slug).toBe(row.live.needs === null);
    }
    expect(ROADMAP.find((row) => row.slug === "moodle-deadlines")?.live).toMatchObject({
      needs: "moodle",
      offText: expect.stringContaining("switched off"),
    });
    const broken = {
      ...structuredClone(ROADMAP[0]!),
      live: { ...ROADMAP[0]!.live, offText: null },
    };
    expect(RoadmapRowSchema.safeParse(broken).success).toBe(false);
  });
});

describe("what the rows may not say", () => {
  it("never claim a partnership, an endorsement or an agreement", () => {
    const claim =
      /\bpartner|\bendors|\bagreed\b|\bagreement\b|\bofficially\b|\bsponsored by\b|\bpowered by\b|\bin collaboration\b|\bapproved by\b|\bintegrated with\b/i;
    for (const row of ROADMAP) {
      for (const text of texts(row)) expect(claim.test(text), `${row.slug}: ${text}`).toBe(false);
    }
  });

  it("leave the “Proposed” prefix to the page, so no row can be shown without it", () => {
    for (const row of ROADMAP) expect(row.proposed, row.slug).not.toMatch(/^proposed/i);
  });

  it("name no vendor and no mechanism for Davidson Connect", () => {
    const row = ROADMAP.find((r) => r.slug === "davidson-connect")!;
    const mechanism =
      /graduway|\bapi\b|\bkey\b|\bfeed\b|integrat|\bsync|\bimport|\bexport|single sign-on/i;
    for (const text of texts(row)) expect(mechanism.test(text), text).toBe(false);
    expect(row.proposed).toMatch(/to be confirmed with that office/);
    expect(row.office).toBe("Office of Alumni and Family Engagement");
  });

  it("say “to be confirmed with” wherever no page shows the route", () => {
    const unconfirmed = [
      "davidson-connect",
      "wildcatsync-organizations",
      "davidson-sign-in",
      "moodle-deadlines",
      "degree-works",
    ];
    for (const slug of unconfirmed) {
      const row = ROADMAP.find((r) => r.slug === slug)!;
      expect(`${row.proposed} ${row.ask}`, slug).toMatch(/to be confirmed with /);
    }
  });

  it("show no sample data: no invented person, e-mail address or count", () => {
    for (const row of ROADMAP) {
      for (const text of texts(row)) {
        expect(text, row.slug).not.toMatch(
          /@(?!davidson\.edu email)\S+\.\w+|\bsample\b|\bfor example\b|\be\.g\./i,
        );
      }
    }
  });
});

describe("where it lives", () => {
  it("stays out of the content barrel: only the page imports it", () => {
    expect(Object.keys(barrel)).not.toContain("ROADMAP");
  });
});
