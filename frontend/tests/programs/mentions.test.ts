import { describe, expect, it } from "vitest";
import { programsForCodes } from "@/app/(hub)/courses/_lib/programs";
import { parseProgramDetail, requirementsTextOf } from "@/server/programs/parse";
import { PUBLIC_NAMES, recordedPages } from "./recorded";

/**
 * Why a course page says "Mentioned in the catalog's requirements for" and never "counts for": an offering's
 * `courseCodes` are every course its requirement text names (server/programs/codes.ts), and that text also names
 * the courses a program EXCEPTS. These are the cases in the recorded 2026-2027 catalog (all 51 program pages,
 * tests/programs/recorded): each quoted sentence excludes a course, and the extractor still lists it. Telling
 * "except", "does not count" and "these courses do not count toward the major" (a heading over a list) apart from a
 * requirement needs a reader, so the page states the mention and links the program's own catalog page.
 */

const offerings = [...recordedPages().values()].flatMap((page) =>
  parseProgramDetail(page, { otherProgramNames: [...PUBLIC_NAMES] }).offerings.map((offering) => ({
    legacyId: page["legacy-id"] ?? null,
    name: offering.name,
    text: requirementsTextOf(offering.sections),
    courseCodes: offering.courseCodes,
  })),
);

function offering(name: string) {
  const found = offerings.find((o) => o.name === name);
  if (!found) throw new Error(`no recorded offering named ${name}`);
  return found;
}

describe("an offering's course codes are mentions, not what counts", () => {
  it("lists the courses the Philosophy, Politics, and Economics major excepts", () => {
    const ppe = offering("Major in Philosophy, Politics, and Economics");
    expect(ppe.text).toContain(
      "POL courses numbered 200, 300, or 400 (Except POL 385 and POL 389.)",
    );
    expect(ppe.text).toMatch(/\(Except ECO 211, ECO 212, ECO 213, ECO 214, ECO 494, and ECO 495\./);
    expect(ppe.courseCodes).toEqual(
      expect.arrayContaining([
        "POL 385",
        "POL 389",
        "ECO 211",
        "ECO 212",
        "ECO 213",
        "ECO 214",
        "ECO 494",
        "ECO 495",
      ]),
    );
  });

  it("lists the course the Economics minor excepts", () => {
    const minor = offering("Minor in Economics");
    expect(minor.text).toMatch(/numbered above 205, except Economics 494/);
    expect(minor.courseCodes).toContain("ECO 494");
  });

  it("lists prerequisites a major says do not count toward it", () => {
    const chinese = offerings.find(
      (o) => /These courses do not count toward the major\./.test(o.text) && /CHI 101/.test(o.text),
    );
    expect(chinese).toBeDefined();
    expect(chinese!.courseCodes).toEqual(expect.arrayContaining(["CHI 101", "CHI 102"]));
  });

  it("so an excepted course's page would name the major: the page calls it a mention", () => {
    const rows = [...recordedPages().values()].map((page) => {
      const parsed = parseProgramDetail(page, { otherProgramNames: [...PUBLIC_NAMES] });
      return {
        legacyId: page["legacy-id"] ?? null,
        doc: {
          detailFetchedAt: new Date("2026-09-30T12:00:00Z"),
          offerings: parsed.offerings.map((o) => ({
            name: o.name,
            kind: o.kind,
            courseCodes: o.courseCodes,
          })),
        },
      };
    });
    const mentions = programsForCodes(rows as unknown as Parameters<typeof programsForCodes>[0], [
      "POL 385",
    ]);
    expect(mentions.matches.map((match) => match.name)).toContain(
      "Major in Philosophy, Politics, and Economics",
    );
  });
});
