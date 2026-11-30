import "server-only";
import * as z from "zod";
import { PREP_AUDIENCES } from "@/lib/prep";
import { AppPathSchema, HttpsUrlSchema, IsoDateSchema, SlugSchema } from "@/lib/types/common";
import { defineContent, latestVerifiedAt } from "@/server/content/define";

/**
 * "With Davidson's support" (/proposed, behind FEATURE_ROADMAP, default off): the six places where the college's
 * help would change what MakeItSo can do. One row each, three columns:
 *
 *   live      what a student can use now, in one line, with the page of the app where it is
 *   proposed  what could exist with the college's support, in one line. NOT built, NOT connected, NOT agreed:
 *             the page prefixes every one with "Proposed" and says "Not connected. Not built." under it
 *   ask       the smallest concrete request, and the office it would go to
 *
 * Rules for every row (tests/content/roadmap.test.ts keeps them):
 * - Words only. No sample data, no invented people, no screens of something that does not exist, no logos.
 * - Nothing here says or implies that Davidson College or any of its offices runs, reviewed, approved or endorsed
 *   MakeItSo, or agreed to anything. An office is named as the one to ASK, never as a partner.
 * - `sources` are the vendor's or the college's own pages that show the route exists (the platform publishes the
 *   feed, the key or the request form), each read on `verifiedAt`. Where no page shows a route, the row says "to
 *   be confirmed with <office>" and describes none. Davidson Connect is the case in point: no vendor and no
 *   mechanism is named for it.
 * - `live.offText` is what the live column says while the feature's flag is off (the owners may switch the Moodle
 *   import off before T&I answers): the line stays true in both states, and the link is shown only while it works.
 * - `live.alumniOffText` is what the live column says while MakeItSo's own alumni directory is switched off
 *   (FEATURE_ALUMNI=false) and the line's feature is on: career pages then show "Find Davidson alumni", links to
 *   the college's own channels (server/content/alumni-channels.ts), and the Alumni row has to say so. `text` is
 *   the line while the directory is on.
 * - `live.prepSheet` is a second live line for the rows an appointment is part of: the appointment prep sheet
 *   (/plan/prep, lib/prep.ts) in the version for that row's office, linked by the name every entry point uses.
 *   The page shows it under the columns as "Also live today: …". It is behind no flag, so the line and its link
 *   stay whatever is switched off.
 * - One name per thing, as the app already says it: Degree Works (the Registrar's page writes "DegreeWorks"),
 *   WildcatSync, Davidson Connect, Technology & Innovation (T&I), Matthews Center.
 *
 * How the pages were read on 2026-11-30: the davidson.edu, Anthology and MoodleDocs pages as web pages; the three
 * help-center articles (Handshake's "School Settings: External Feeds", T&I's "Requesting Single Sign-On (SSO) for
 * Applications" and "Moodle Overview") through each help center's public article API, because the article pages
 * answer 403 to anything but a browser. Their `url` is the article page a person opens.
 *
 * Not in the content barrel (server/content/index.ts): only the page imports it.
 */

/** What a live line's link needs to be on: a hub section's flag or the Moodle import's. null: always there. */
export const ROADMAP_LIVE_NEEDS = ["events", "careers", "moodle"] as const;
export type RoadmapLiveNeed = (typeof ROADMAP_LIVE_NEEDS)[number];

/** A page that shows a route exists: its publisher and title as the page gives them, and its address. */
export const RoadmapSourceSchema = z
  .object({ title: z.string().min(1).max(120), url: HttpsUrlSchema })
  .strict();
export type RoadmapSource = z.infer<typeof RoadmapSourceSchema>;

export const RoadmapRowSchema = z
  .object({
    slug: SlugSchema,
    /** The row's heading: the thing a student would recognise, not a system's name. */
    topic: z.string().min(1).max(60),
    live: z
      .object({
        text: z.string().min(1).max(240),
        /** The real feature in the app. */
        href: AppPathSchema,
        linkLabel: z.string().min(1).max(40),
        needs: z.enum(ROADMAP_LIVE_NEEDS).nullable(),
        /** Said instead of `text` (and without the link) while `needs` is off. Required with `needs`. */
        offText: z.string().min(1).max(240).nullable(),
        /** Said instead of `text` while the alumni directory is off and `needs` is on. null: `text` in both. */
        alumniOffText: z.string().min(1).max(240).nullable(),
        /** A second line, about the appointment prep sheet in this version, with its link. null: none. */
        prepSheet: z
          .object({ text: z.string().min(1).max(160), audience: z.enum(PREP_AUDIENCES) })
          .strict()
          .nullable(),
      })
      .strict()
      .refine((live) => (live.needs === null) === (live.offText === null), {
        path: ["offText"],
        message: "is set exactly when the line needs a flag",
      }),
    /** Without the "Proposed" prefix: the page adds it, so no row can be shown without it. */
    proposed: z.string().min(1).max(260),
    /** "ask": part of what the owners are asking for now. "long-term": named for honesty, not asked for. */
    horizon: z.enum(["ask", "long-term"]),
    ask: z.string().min(1).max(260),
    /** The office the ask would go to, as the college names it. */
    office: z.string().min(1).max(80),
    sources: z.array(RoadmapSourceSchema).min(1).max(2),
    verifiedAt: IsoDateSchema,
  })
  .strict();
export type RoadmapRow = z.infer<typeof RoadmapRowSchema>;

export const ROADMAP: readonly RoadmapRow[] = defineContent(
  "roadmap",
  RoadmapRowSchema,
  [
    {
      slug: "handshake-feeds",
      topic: "Matthews Center events and career fairs",
      live: {
        text: "Events lists what WildcatSync, the Hurt Hub, the Library and the Events Digest publish. A Matthews Center event appears only when one of those carries it; Handshake is a link out.",
        href: "/events",
        linkLabel: "Events",
        needs: "events",
        offText:
          "The Events page is switched off right now. Handshake is a link out, nothing more.",
        alumniOffText: null,
        // app/(hub)/plan/prep: the Matthews Center version closes on the `handshake-appointments` link
        // (server/content/links.ts), the address the center's own advising page gives.
        prepSheet: {
          text: "The appointment prep sheet for the Matthews Center carries the Handshake appointments link the center publishes.",
          audience: "career",
        },
      },
      proposed:
        "Matthews Center events and career fairs appear on Events, read from External Feeds the office publishes in Handshake.",
      horizon: "ask",
      // Handshake: School settings > External Feeds > Add External Feed; Category "Jobs", "Events" or "Career
      // Fairs"; set to Published; "Provide the Public Link to your IT department or website manager"; "Delete
      // feed" at any step. A Jobs feed is deliberately not asked for.
      ask: "Two published External Feeds, one for Events and one for Career Fairs, and their public links. The office can delete a feed in Handshake at any time.",
      office: "Matthews Center for Career Development",
      sources: [
        {
          title: "Handshake Help Center, School Settings: External Feeds",
          url: "https://support.joinhandshake.com/hc/en-us/articles/222083748-School-Settings-External-Feeds",
        },
      ],
      verifiedAt: "2026-11-30",
    },
    {
      slug: "davidson-connect",
      topic: "Alumni",
      live: {
        // While MakeItSo's own alumni directory is on (FEATURE_ALUMNI): the people on career pages come from
        // public sources (server/content/alumni.ts), shown to verified @davidson.edu accounts only.
        text: "Career pages list alumni MakeItSo confirmed from public sources, for accounts with a verified Davidson email address. MakeItSo has none of Davidson Connect’s data and no connection to it.",
        href: "/careers",
        linkLabel: "Careers",
        needs: "careers",
        offText: "MakeItSo has none of Davidson Connect’s data and no connection to it.",
        // The directory off: career-alumni-channels.tsx, "Find Davidson alumni".
        alumniOffText:
          "MakeItSo lists no alumni. Each career page has “Find Davidson alumni”: links to Davidson Connect and the college’s other alumni channels, as Davidson publishes them. MakeItSo has none of Davidson Connect’s data.",
        prepSheet: null,
      },
      proposed:
        "Each career page sends students to Davidson Connect in the way the Office of Alumni and Family Engagement approves. Whether anything more is possible is to be confirmed with that office.",
      horizon: "ask",
      // The office's own section of davidson.edu: "Join Davidson Connect, our alumni portal, where you can
      // participate in our mentorship program", with the office's contact (alumni@davidson.edu). No page read
      // names who operates the platform or how another site could connect to it, so neither is said here.
      ask: "An introduction to the office, and its own wording for how MakeItSo points students to Davidson Connect.",
      office: "Office of Alumni and Family Engagement",
      sources: [
        {
          title: "Davidson College, Alumni & Families",
          url: "https://www.davidson.edu/alumni-and-families",
        },
      ],
      verifiedAt: "2026-11-30",
    },
    {
      slug: "wildcatsync-organizations",
      topic: "Student organizations",
      live: {
        text: "Career pages list student organizations checked by hand against their public WildcatSync pages, and Events reads WildcatSync’s public calendar.",
        href: "/careers",
        linkLabel: "Careers",
        needs: "careers",
        offText: "The Careers pages, which list student organizations, are switched off right now.",
        alumniOffText: null,
        prepSheet: null,
      },
      proposed:
        "Every student organization listed on WildcatSync, with its events, read with a key that can only read.",
      horizon: "ask",
      // Anthology (WildcatSync runs on Engage: its pages load from campuslabs.com): version 3 keys are created
      // by the site's administrator on the API Keys page; "Each set of keys can be configured with a custom
      // mixture of endpoint and method access"; the page names the /events endpoint and no organizations
      // endpoint, hence "to be confirmed". Student Activities: staff "assist organizations and individuals with
      // ... administrative tasks using WildcatSync, Davidson's student engagement platform".
      ask: "One WildcatSync API key that can only read events and organizations. Which read-only lists the platform offers, and who creates the key, is to be confirmed with Student Activities.",
      office: "Student Activities Office",
      sources: [
        {
          title: "Anthology Help, Using the Engage API",
          url: "https://help.anthology.com/engage/en/using-the-engage-api.html",
        },
        {
          title: "Davidson College, Student Activities: Programs",
          url: "https://www.davidson.edu/offices-and-services/student-activities/programs",
        },
      ],
      verifiedAt: "2026-11-30",
    },
    {
      slug: "davidson-sign-in",
      topic: "Davidson sign-in",
      live: {
        text: "Students sign in with an @davidson.edu email address and a password made for MakeItSo. MakeItSo never asks for a Davidson password.",
        href: "/profile#account",
        linkLabel: "Profile",
        needs: null,
        offText: null,
        alumniOffText: null,
        prepSheet: null,
      },
      proposed:
        "Students sign in on Davidson’s own sign-in page, through the college’s single sign-on. MakeItSo still never sees a Davidson password.",
      horizon: "ask",
      // T&I: "We use Microsoft Entra ... as our primary identity provider"; the SSO Request Form in Kuali Build;
      // "Complete Security Review: Ensure the Security Review has been completed, or at least started"; the form
      // opens a T&I Support ticket for the Infrastructure-Systems team. The article is written for staff bringing
      // a vendor's application: whether a student project qualifies is not said, hence "to be confirmed".
      ask: "A staff sponsor to start T&I’s security review and file its single sign-on request form for MakeItSo. Whether a student project can be sponsored is to be confirmed with T&I.",
      office: "Technology & Innovation (T&I)",
      sources: [
        {
          title: "T&I Support Center, Requesting Single Sign-On (SSO) for Applications",
          url: "https://support.ti.davidson.edu/hc/en-us/articles/38747353022359-Requesting-Single-Sign-On-SSO-for-Applications",
        },
      ],
      verifiedAt: "2026-11-30",
    },
    {
      slug: "moodle-deadlines",
      topic: "Moodle course deadlines",
      live: {
        text: "On Syllabi a student can connect their own Moodle calendar link, and MakeItSo reads their course due dates from it. T&I has not reviewed this.",
        href: "/syllabi",
        linkLabel: "Syllabi",
        needs: "moodle",
        offText: "The Moodle calendar import is built and switched off. T&I has not reviewed it.",
        alumniOffText: null,
        prepSheet: null,
      },
      proposed:
        "The import runs only with T&I’s approval. Any closer connection to Moodle is to be confirmed with T&I.",
      horizon: "ask",
      // T&I: "Moodle is Davidson College's Learning Management System"; technical help: ti@davidson.edu.
      // MoodleDocs: "Export calendar" > "Get URL address" gives an .ics address that carries the student's own
      // token, which is the link a student pastes. No Moodle page is linked (tests/content.test.ts (e)).
      ask: "A yes or no from T&I on a student connecting their own Moodle calendar link.",
      office: "Technology & Innovation (T&I)",
      sources: [
        {
          title: "T&I Support Center, Moodle Overview",
          url: "https://support.ti.davidson.edu/hc/en-us/articles/4588057604247-Moodle-Overview",
        },
        {
          title: "MoodleDocs, Using Calendar",
          url: "https://docs.moodle.org/en/Calendar_export",
        },
      ],
      verifiedAt: "2026-11-30",
    },
    {
      slug: "degree-works",
      topic: "Requirements and Degree Works",
      live: {
        text: "My plan checks a student’s courses against the general graduation requirements as MakeItSo reads them from the catalog. It is unofficial and reads nothing from Degree Works.",
        href: "/plan?tab=four-year",
        linkLabel: "My plan",
        needs: null,
        offText: null,
        alumniOffText: null,
        // app/(hub)/plan/prep/_lib/sheet.ts: the sheet lists only what is not finished and counts the rest.
        prepSheet: {
          text: "The appointment prep sheet lists the requirements not yet finished, for a student to take to their advisor.",
          audience: "adviser",
        },
      },
      proposed:
        "The plan’s requirement checks agree with Degree Works, the official degree audit. How is to be confirmed with the Registrar’s Office.",
      horizon: "long-term",
      // Registrar: "DegreeWorks is a web-based advising tool and electronic degree audit program"; "Check with
      // the Registrar's Office if you have any questions". No route to its data is described on any page read.
      ask: "Nothing now. Later, a conversation with the Registrar’s Office about what would have to be true first.",
      office: "Registrar’s Office",
      sources: [
        {
          title: "Davidson College Registrar, DegreeWorks",
          url: "https://www.davidson.edu/offices-and-services/registrar/student-schedules-grades-adddrop/degreeworks",
        },
      ],
      verifiedAt: "2026-11-30",
    },
  ],
  (row) => row.slug,
);

/** The day the newest row was checked: the page's "checked" date. */
export const ROADMAP_VERIFIED_AT: string = latestVerifiedAt(ROADMAP);
