import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { startTestDb, type TestDb } from "../helpers/db";
import * as cronRoute from "@/app/api/cron/rmp/route";
import { GET as getRatingsRoute } from "@/app/api/ratings/route";
import { RatingsResponseSchema } from "@/lib/api/ratings";
import RmpTagSync from "@/models/RmpTagSync";
import RmpTeacher from "@/models/RmpTeacher";
import SourceSync from "@/models/SourceSync";
import type { SessionUser } from "@/server/auth/session";
import type * as CatalogModule from "@/server/catalog";
import { getCourse } from "@/server/catalog";
import { getDb } from "@/server/db";
import type * as ExternalModule from "@/server/http/external";
import { fetchExternal } from "@/server/http/external";
import { runRmpCron } from "@/server/rmp/cron";
import { getCourseRatings } from "@/server/rmp/course";
import { instructor, makeCourse, makeSection } from "./helpers";

/**
 * RMP_ENABLED=false with RateMyProfessors data ALREADY STORED (the state of a deployment that had ratings on and
 * switches them off before the data is deleted): the routes and the job do no RateMyProfessors work, read none of
 * the stored data and leave no trace of it in what they answer. The other surfaces are pinned next to their own
 * tests: the course page (tests/w8/pages-data.test.ts, course-components.test.tsx), the shell's source notice
 * (tests/server/hub-layout.test.ts), search (tests/server/search.test.ts), the privacy notice
 * (tests/w3/privacy-page.test.tsx) and the landing (tests/w9b/landing-page.test.tsx).
 */

const session = vi.hoisted(() => ({ user: null as SessionUser | null }));

vi.mock("@/server/auth/session", async () => {
  const { ApiError } = await import("@/server/http/errors");
  return {
    requireApiUser: async () => {
      if (!session.user) throw new ApiError(401, "unauthorized", "Sign in to continue.");
      return session.user;
    },
  };
});

vi.mock("@/server/catalog", async (importOriginal) => {
  const actual = await importOriginal<typeof CatalogModule>();
  return { ...actual, getCourse: vi.fn(actual.getCourse) };
});

// Wrapped, not replaced: the roster is stored through the real fixtures first.
vi.mock("@/server/http/external", async (importOriginal) => {
  const actual = await importOriginal<typeof ExternalModule>();
  return { ...actual, fetchExternal: vi.fn(actual.fetchExternal) };
});

const ORIGIN = "http://localhost";
const CRON_SECRET = "test-cron-secret-0123456789";
const TRACE = /ratemyprofessors|rate my professors|\brmp\b|legacyId|avgRating|numRatings|topTags/i;

// Both instructors have a matching profile in the stored roster (tests/rmp/routes.test.ts: "matched").
const THE_101 = makeCourse("THE 101", [
  makeSection({
    courseCode: "THE 101",
    crn: "20301",
    instructors: [instructor("Sharon", "Green"), instructor("Anita", "Tripathi")],
  }),
]);

let testDb: TestDb;

beforeAll(async () => {
  testDb = await startTestDb();
  await getDb();
});

beforeEach(async () => {
  // Ratings on: the roster, its tag counts and the sync records are stored, as on a deployment that had them.
  vi.stubEnv("CRON_SECRET", CRON_SECRET);
  expect(await runRmpCron()).toMatchObject({ roster: { ok: true, count: 31 }, tags: { ok: true } });
  expect((await getCourseRatings(THE_101)).map((r) => r.status)).toEqual(["matched", "matched"]);
  // …then the owner switches them off.
  vi.stubEnv("RMP_ENABLED", "false");
  vi.mocked(fetchExternal).mockClear();
  session.user = { id: "64b000000000000000000001", email: "sam@davidson.edu", name: "Sam" };
});

afterEach(async () => {
  session.user = null;
  vi.mocked(getCourse).mockReset();
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  await testDb.clear();
});

afterAll(async () => {
  await testDb.stop();
});

describe("RMP_ENABLED=false with ratings data still stored", () => {
  it("GET /api/ratings rates nobody, reads no stored teacher and names nothing from RateMyProfessors", async () => {
    vi.mocked(getCourse).mockResolvedValue(THE_101);
    const find = vi.spyOn(RmpTeacher, "find");
    const findOne = vi.spyOn(RmpTeacher, "findOne");
    const res = await getRatingsRoute(
      new Request(`${ORIGIN}/api/ratings?term=202602&code=THE%20101`),
    );
    expect(res.status).toBe(200);
    const text = await res.text();
    const body = RatingsResponseSchema.parse(JSON.parse(text));
    expect(body.enabled).toBe(false);
    expect(body.ratings.map((r) => [r.instructor.last, r.status])).toEqual([
      ["Green", "disabled"],
      ["Tripathi", "disabled"],
    ]);
    expect(body.ratings.every((r) => r.rmp === undefined)).toBe(true);
    expect(text).not.toMatch(TRACE);
    expect(find).not.toHaveBeenCalled();
    expect(findOne).not.toHaveBeenCalled();
    expect(fetchExternal).not.toHaveBeenCalled();
  });

  it("the course page's ratings lookup answers 'disabled' for everyone without touching the roster", async () => {
    const find = vi.spyOn(RmpTeacher, "find");
    const ratings = await getCourseRatings(THE_101);
    expect(ratings.map((r) => r.status)).toEqual(["disabled", "disabled"]);
    expect(JSON.stringify(ratings)).not.toMatch(TRACE);
    expect(find).not.toHaveBeenCalled();
    expect(fetchExternal).not.toHaveBeenCalled();
  });

  it("the daily cron calls nothing and writes nothing: the stored rows and sync records are untouched", async () => {
    const before = {
      teachers: await RmpTeacher.find().sort({ legacyId: 1 }).lean(),
      sync: await SourceSync.findOne({ sourceId: "ratemyprofessors" }).lean(),
      tags: await RmpTagSync.find().lean(),
    };
    expect(before.teachers).toHaveLength(31);
    const res = await cronRoute.GET(
      new Request(`${ORIGIN}/api/cron/rmp`, {
        headers: { authorization: `Bearer ${CRON_SECRET}` },
      }),
    );
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({
      roster: { ok: false, count: 0, skipped: false },
      tags: { ok: false, requests: 0 },
    });
    expect(fetchExternal).not.toHaveBeenCalled();
    expect({
      teachers: await RmpTeacher.find().sort({ legacyId: 1 }).lean(),
      sync: await SourceSync.findOne({ sourceId: "ratemyprofessors" }).lean(),
      tags: await RmpTagSync.find().lean(),
    }).toEqual(before);
  });
});
