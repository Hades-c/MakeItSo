import { describe, expect, it } from "vitest";
import { SOURCES } from "@/lib/sources";
import { ALUMNI } from "@/server/content/alumni";
import {
  ALUMNI_CHANNELS,
  ALUMNI_CHANNELS_CHECKED_AT,
  AlumniChannelSchema,
} from "@/server/content/alumni-channels";
import * as content from "@/server/content";
import { getLink, HANDSHAKE_DOCUMENTED_PATHS } from "@/server/content/links";
import { expectCheckedDay } from "../helpers/checked-day";

/**
 * Davidson's own alumni channels (server/content/alumni-channels.ts): the links a career page shows while
 * MakeItSo's alumni directory is off. Checked here: every record is strict and sourced to a Davidson page read on
 * a stated day, the links are exactly the ones those pages publish, the Matthews Center appointment link is the one
 * links.ts already holds, and nothing names a person or claims a connection to MakeItSo.
 */

const channel = (slug: string) => {
  const found = ALUMNI_CHANNELS.find((c) => c.slug === slug);
  if (!found) throw new Error(`no channel ${slug}`);
  return found;
};

describe("alumni channels", () => {
  it("are four strict, frozen records in the order the card lists them", () => {
    expect(ALUMNI_CHANNELS.map((c) => c.slug)).toEqual([
      "davidson-connect",
      "davidson-college-network-linkedin",
      "alumni-careers-networking",
      "career-advising-appointment",
    ]);
    for (const record of ALUMNI_CHANNELS) {
      expect(AlumniChannelSchema.parse(record)).toEqual(record);
      expect(Object.isFrozen(record)).toBe(true);
    }
    expect(AlumniChannelSchema.safeParse({ ...ALUMNI_CHANNELS[0], note: "x" }).success).toBe(false);
    expect("ALUMNI_CHANNELS" in content).toBe(true);
  });

  it("each cites the Davidson pages that publish it, checked on a stated day", () => {
    for (const record of ALUMNI_CHANNELS) {
      expect(record.sources.length).toBeGreaterThan(0);
      expect(new Set(record.sources).size).toBe(record.sources.length);
      for (const url of record.sources) expect(new URL(url).hostname).toBe("www.davidson.edu");
      expectCheckedDay(record.verifiedAt, record.slug);
    }
    expectCheckedDay(ALUMNI_CHANNELS_CHECKED_AT, "ALUMNI_CHANNELS_CHECKED_AT");
    // The same page the alumni directory concept already cites for what Davidson Connect is.
    expect(channel("davidson-connect").sources).toContain(
      "https://www.davidson.edu/alumni-and-families/alumni-careers-networking",
    );
  });

  it("links exactly what those pages link", () => {
    expect(channel("davidson-connect").url).toBe("https://davidsonconnect.com/");
    expect(channel("davidson-college-network-linkedin").url).toBe(
      "https://www.linkedin.com/groups/61711/",
    );
    expect(channel("alumni-careers-networking").url).toBe(
      "https://www.davidson.edu/alumni-and-families/alumni-careers-networking",
    );
    // A group, never a person's profile; no tracking query on any link.
    for (const record of ALUMNI_CHANNELS) {
      const url = new URL(record.url);
      expect(url.pathname).not.toMatch(/^\/in\//);
      expect(url.search).toBe("");
      expect(url.hash).toBe("");
    }
  });

  it("takes the Matthews Center appointment link from links.ts, a path Davidson publishes", () => {
    const appointment = channel("career-advising-appointment");
    expect(appointment.url).toBe(getLink("handshake-appointments")?.url);
    expect(new URL(appointment.url).pathname in HANDSHAKE_DOCUMENTED_PATHS).toBe(true);
    expect(appointment.source).toBe("matthews-center");
    expect(appointment.publishedBy).toBe("Matthews Center");
  });

  it("names the pages' owner truthfully: the curated source and the words after 'via'", () => {
    for (const record of ALUMNI_CHANNELS) {
      expect(SOURCES[record.source].kind).toBe("curated");
      expect(record.source === "matthews-center").toBe(record.publishedBy === "Matthews Center");
    }
  });

  it("names no person and claims no connection, endorsement or partnership", () => {
    const text = ALUMNI_CHANNELS.map((c) => `${c.name} ${c.description}`).join(" ");
    for (const alumnus of ALUMNI) expect(text).not.toContain(alumnus.name);
    expect(text).not.toMatch(/MakeItSo|partner|endors|official|\bwe\b|\bour\b/i);
    // Davidson's own words are in quotation marks, and every quotation closes.
    expect((text.match(/“/g) ?? []).length).toBe((text.match(/”/g) ?? []).length);
    expect((text.match(/“/g) ?? []).length).toBeGreaterThanOrEqual(4);
  });
});
