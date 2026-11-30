import { describe, expect, it } from "vitest";
import { FLAG_ENV_VARS, getFlags } from "@/lib/flags";
import { EnvError } from "@/server/env";

describe("getFlags (PLAN §4.1.14)", () => {
  it("defaults everything on except “What Davidson’s support would add” and RMP summaries", () => {
    expect(getFlags({})).toEqual({
      careers: true,
      events: true,
      alumni: true,
      alumniPreview: true,
      roadmap: false,
      ai: true,
      moodle: true,
      rmp: true,
      rmpSummaries: false,
    });
  });

  it("reads each flag from its variable", () => {
    expect(
      getFlags({
        FEATURE_CAREERS: "false",
        FEATURE_EVENTS: "0",
        FEATURE_ALUMNI: "off",
        FEATURE_ALUMNI_PREVIEW: "false",
        FEATURE_ROADMAP: "true",
        AI_ENABLED: "false",
        MOODLE_IMPORT_ENABLED: "false",
        RMP_ENABLED: "true",
        RMP_SUMMARIES_ENABLED: "true",
      }),
    ).toEqual({
      careers: false,
      events: false,
      alumni: false,
      alumniPreview: false,
      roadmap: true,
      ai: false,
      moodle: false,
      rmp: true,
      rmpSummaries: true,
    });
    expect(Object.keys(FLAG_ENV_VARS).sort()).toEqual(
      [
        "ai",
        "alumni",
        "alumniPreview",
        "careers",
        "events",
        "moodle",
        "rmp",
        "roadmap",
        "rmpSummaries",
      ].sort(),
    );
  });

  it("never enables review summaries without ratings", () => {
    expect(getFlags({ RMP_ENABLED: "false", RMP_SUMMARIES_ENABLED: "true" }).rmpSummaries).toBe(
      false,
    );
  });

  it("does not need the rest of the environment, and names a malformed flag", () => {
    expect(() => getFlags({ FEATURE_EVENTS: "sometimes" })).toThrow(EnvError);
    expect(() => getFlags({ FEATURE_EVENTS: "sometimes" })).toThrow(/FEATURE_EVENTS/);
  });
});
