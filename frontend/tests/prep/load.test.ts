import mongoose from "mongoose";
import { describe, expect, it } from "vitest";
import { insertStudent, planDoc, setNow, withPlanDb } from "../plan/helpers";
import { APPOINTMENT_LINK_SLUG, loadPrepSheet } from "@/app/(hub)/plan/prep/_lib/load";
import { PREP_DATES_SHOWN, type PrepSheet } from "@/app/(hub)/plan/prep/_lib/sheet";
import User from "@/models/User";
import { CAREER_SLUGS, getCareer } from "@/server/content/careers";
import { getLink, HANDSHAKE_DOCUMENTED_PATHS } from "@/server/content/links";
import { addDeadline, addItem, addSummerActivity } from "@/server/plan";

/**
 * The prep sheet's loader (app/(hub)/plan/prep/_lib/load.ts) against the real services, the fixture catalog and
 * an in-memory database: a brand-new account, a student with a plan, the Matthews Center version's extras, and
 * the two promises the page makes: only the signed-in student's own data, and nothing stored or sent.
 */

withPlanDb();

const add = (userId: string, body: Record<string, unknown>) =>
  addItem(userId, { status: "planned", passFail: false, source: "catalog", ...body } as never);

async function load(userId: string, audience: PrepSheet["audience"] = "adviser") {
  const loaded = await loadPrepSheet(userId, audience);
  if (!loaded.ok) throw new Error(loaded.message);
  return loaded.data;
}

async function setProfile(userId: string, fields: Record<string, unknown>): Promise<void> {
  await User.collection.updateOne({ _id: new mongoose.Types.ObjectId(userId) }, { $set: fields });
}

describe("loadPrepSheet: a new account", () => {
  it("is a readable sheet of empty sections, the tracker fully open and the Registrar's dates", async () => {
    const user = await insertStudent({ graduationYear: 2030 });
    const sheet = await load(user);
    expect(sheet.audience).toBe("adviser");
    expect(sheet.student).toEqual({
      name: "Sam Student",
      classYear: "Class of 2030",
      standing: "First-year (from the graduation year)",
      majors: [],
      minors: [],
    });
    expect(sheet.current).toEqual({
      termCode: "202601",
      label: "Fall 2026",
      credits: "0 credits",
      courses: [],
    });
    expect(sheet.next).toMatchObject({ termCode: "202602", label: "Spring 2027", courses: [] });
    expect(sheet.requirements.open).toHaveLength(12);
    expect(sheet.requirements.completedCount).toBe(0);
    expect(sheet.requirements.creditsLine).toBe(
      "Unofficial count: 0 of 32 credits done, 0 with courses in progress and planned.",
    );
    expect(sheet.careers).toEqual([]);
    expect(sheet.goals).toEqual([]);
    // The adviser's version has neither the summer plans nor the appointment link.
    expect(sheet.summers).toBeNull();
    expect(sheet.appointment).toBeNull();
    expect(sheet.madeOn).toBe("Sep 30, 2026");
  });

  it("stores nothing: no plan document is created by reading the sheet", async () => {
    const user = await insertStudent();
    await load(user);
    await load(user, "career");
    expect(await planDoc(user)).toBeNull();
    const db = mongoose.connection.db!;
    for (const name of ["aiusages", "aicache_v2", "syllabi", "moodleconnections"]) {
      expect([name, await db.collection(name).countDocuments({})]).toEqual([name, 0]);
    }
  });
});

describe("loadPrepSheet: the Registrar's dates", () => {
  it("lists the Registrar's deadline and registration rows that are for this student, first four", async () => {
    const user = await insertStudent({ graduationYear: 2028 });
    const sheet = await load(user);
    expect(sheet.dates).toHaveLength(PREP_DATES_SHOWN.adviser);
    for (const date of sheet.dates) {
      expect(date.source).toBe("registrar");
      expect(date.id).toMatch(/^calendar:/);
      expect(date.url).toMatch(/^https:\/\/www\.davidson\.edu\//);
    }
    // A junior on Sep 30: the WebTree window and what follows it. The seniors' minor deadline (Oct 1) and the
    // rows for particular situations are counted, not listed.
    expect(sheet.dates.map((date) => [date.id, date.when])).toEqual([
      ["calendar:f26-webtree-spring27", "Mon, Oct 12, 7:00a – Tue, Nov 3, 5:00p"],
      ["calendar:f26-webtree-closes", "Tue, Nov 3, 5:00p"],
      ["calendar:f26-schedules-available", "Fri, Nov 6, 5:00p"],
      ["calendar:f26-adddrop-november", "Mon, Nov 9, 7:00a – Fri, Nov 13, 5:00p"],
    ]);
    expect(sheet.moreDates).toBeGreaterThanOrEqual(3);
    expect(sheet.datesChecked).toBe("Sep 30, 2026");
    expect(sheet.datesUrl).toBe(
      "https://www.davidson.edu/offices-and-services/registrar/academic-calendars/2026-2027",
    );
  });

  it("a senior's sheet lists the seniors' own deadline too", async () => {
    const user = await insertStudent({ graduationYear: 2027 });
    const sheet = await load(user);
    expect(sheet.student.standing).toBe("Senior (from the graduation year)");
    expect(sheet.dates[0]).toMatchObject({ when: "Thu, Oct 1" });
    expect(sheet.dates[0]?.title).toMatch(/Seniors/);
  });

  it("in the last week of classes it shows what an advising meeting needs next", async () => {
    setNow("2026-11-30T12:00:00-05:00");
    const user = await insertStudent({ graduationYear: 2028 });
    const sheet = await load(user);
    expect(sheet.madeOn).toBe("Nov 30, 2026");
    expect(sheet.dates.map((date) => [date.id, date.when])).toEqual([
      ["calendar:f26-withdrawal-deadline", "Tue, Dec 8"],
      ["calendar:s27-adddrop-opens", "Tue, Jan 5, 7:00a"],
      ["calendar:s27-adddrop-week1", "Tue, Jan 19, 7:00a – Fri, Jan 22"],
      ["calendar:s27-adddrop-week2", "Fri, Jan 22, 5:01p – Fri, Jan 29"],
    ]);
    // The two rows for particular situations (a spring non-enrollment notice, fall incompletes).
    expect(sheet.moreDates).toBe(2);
    // Between terms the plan's terms follow the catalog: Fall is still "this term" until Spring starts.
    expect([sheet.current.label, sheet.next.label]).toEqual(["Fall 2026", "Spring 2027"]);
  });
});

describe("loadPrepSheet: a student with a plan", () => {
  async function typical(): Promise<string> {
    const user = await insertStudent({ graduationYear: 2029, firstTerm: "202501" });
    await setProfile(user, {
      name: "Avery Lakeside",
      majors: ["Major in Computer Science (B.S. Degree)"],
      minors: ["Minor in Economics"],
      interests: [CAREER_SLUGS[0], "not-a-career", CAREER_SLUGS[3]],
      goals: ["internship", "research"],
    });
    await add(user, { termCode: "202501", courseCode: "WRI 101", status: "completed" });
    await add(user, { termCode: "202601", courseCode: "CSC 221", status: "in-progress" });
    await add(user, { termCode: "202601", courseCode: "ECO 101", status: "in-progress" });
    await add(user, { termCode: "202601", courseCode: "SPA 201", status: "dropped" });
    await add(user, { termCode: "202602", courseCode: "HIS 357" });
    await addSummerActivity(user, {
      termCode: "202603",
      title: "Software internship",
      kind: "internship",
      organization: "A regional bank",
    });
    await addSummerActivity(user, { termCode: "202503", title: "Camp counselor", kind: "job" });
    return user;
  }

  it("carries the student's own entries: who they are, both terms, paths and goals", async () => {
    const user = await typical();
    const sheet = await load(user);
    expect(sheet.student).toMatchObject({
      name: "Avery Lakeside",
      classYear: "Class of 2029",
      standing: "Sophomore (from the graduation year)",
      majors: ["Major in Computer Science (B.S. Degree)"],
      minors: ["Minor in Economics"],
    });
    expect(sheet.current.courses.map((course) => [course.code, course.status])).toEqual([
      ["CSC 221", "In progress"],
      ["ECO 101", "In progress"],
    ]);
    expect(sheet.current.courses[0]?.title).toBe("Data Structures");
    expect(sheet.next.courses.map((course) => [course.code, course.status])).toEqual([
      ["HIS 357", "Planned"],
    ]);
    // Names from the curated careers, an unknown stored slug dropped; goals in the profile's words.
    expect(sheet.careers).toEqual([
      getCareer(CAREER_SLUGS[0]!)!.name,
      getCareer(CAREER_SLUGS[3]!)!.name,
    ]);
    expect(sheet.goals).toEqual(["Land an internship", "Do research with a professor"]);
  });

  it("lists the open tracker items from the real requirements engine, the completed ones only counted", async () => {
    const user = await typical();
    const { requirements } = await load(user);
    const listed = [...requirements.open, ...requirements.thisTerm, ...requirements.planned];
    expect(listed.length + requirements.completedCount).toBe(requirements.total);
    expect(requirements.completedCount).toBeGreaterThanOrEqual(1);
    expect(listed.map((row) => row.name)).not.toContain("Writing (Composition)");
    expect(requirements.thisTerm.every((row) => /, Fall 2026$/.test(row.course ?? ""))).toBe(true);
    expect(requirements.rulesNote).toBe("Rules of the 2025-2026 Academic Regulations.");
    expect(requirements.creditsLine).toMatch(/^Unofficial count: 1 of 32 credits done, 4 with/);
  });

  it("the Matthews Center version adds the coming summers and the link the center publishes", async () => {
    const user = await typical();
    const sheet = await load(user, "career");
    expect(sheet.summers).toEqual([
      {
        id: expect.stringMatching(/^[a-f0-9]{24}$/),
        term: "Summer 2027",
        kind: "Internship",
        title: "Software internship",
        organization: "A regional bank",
      },
    ]);
    const link = getLink(APPOINTMENT_LINK_SLUG);
    expect(link?.url).toBe("https://davidson.joinhandshake.com/appointments");
    // The one Handshake deep link a Davidson page publishes (server/content/links.ts), not a constructed URL.
    expect(Object.values(HANDSHAKE_DOCUMENTED_PATHS)).toContain(link?.sources[0]);
    expect(sheet.appointment).toEqual({
      name: link?.name,
      url: link?.url,
      printedUrl: "davidson.joinhandshake.com/appointments",
      publishedAt: link?.sources[0],
      checked: "Nov 30, 2026",
    });
    // The page that publishes the link today: the address it had in September now redirects there.
    expect(link?.sources[0]).toBe(
      "https://www.davidson.edu/offices-and-services/matthews-center-career-development/student-career-advising",
    );
    // Everything else is the same sheet (with one fewer Registrar date, to leave room).
    const adviser = await load(user);
    expect(sheet.dates).toEqual(adviser.dates.slice(0, PREP_DATES_SHOWN.career));
    expect(sheet.dates.length + sheet.moreDates).toBe(adviser.dates.length + adviser.moreDates);
    expect({
      ...sheet,
      audience: "adviser",
      summers: null,
      appointment: null,
      dates: adviser.dates,
      moreDates: adviser.moreDates,
    }).toEqual(adviser);
  });

  it("never carries another student's entries", async () => {
    const [mine, theirs] = await Promise.all([typical(), insertStudent({ graduationYear: 2027 })]);
    await setProfile(theirs, {
      name: "Someone Else",
      majors: ["Major in Biology (B.S. Degree)"],
      interests: [CAREER_SLUGS[7]],
      goals: ["study-abroad"],
    });
    await add(theirs, { termCode: "202601", courseCode: "BIO 111", status: "in-progress" });
    await addSummerActivity(theirs, {
      termCode: "202603",
      title: "Their lab job",
      kind: "research",
    });
    await addDeadline(theirs, { title: "Their essay", dueAt: "2026-10-06T21:00:00.000Z" });

    const sheet = JSON.stringify(await load(mine, "career"));
    for (const word of ["Someone Else", "Biology", "BIO 111", "Their lab job", "Their essay"]) {
      expect(sheet, word).not.toContain(word);
    }
    expect(sheet).not.toContain(theirs);
    expect(sheet).not.toContain(getCareer(CAREER_SLUGS[7]!)!.name);
    const other = JSON.stringify(await load(theirs, "career"));
    expect(other).toContain("Someone Else");
    expect(other).not.toContain("Avery Lakeside");
    expect(other).not.toContain("Software internship");
  });
});

describe("loadPrepSheet: failures", () => {
  it("answers a typed error for an account that does not exist, never a half-built sheet", async () => {
    const loaded = await loadPrepSheet(new mongoose.Types.ObjectId().toHexString(), "adviser");
    expect(loaded).toEqual({ ok: false, message: "Account not found." });
  });
});
