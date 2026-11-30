import "server-only";
import * as z from "zod";
import { SlugSchema, SourcedSchema, HttpsUrlSchema } from "@/lib/types/common";
import { defineContent, latestVerifiedAt } from "@/server/content/define";
import { getLink } from "@/server/content/links";

/**
 * The channels Davidson's own pages point to for finding alumni: what a career page links while MakeItSo's alumni directory is
 * switched off (FEATURE_ALUMNI=false; app/(hub)/careers/_components/career-alumni-channels.tsx, "Find Davidson
 * alumni"). MakeItSo holds no alumni data for this card and is not connected to any of these sites: it only links
 * them, with the Davidson page that publishes each link and the day it was checked.
 *
 * Every record was read on the college's pages on 2026-11-30 (plain GETs; robots.txt of www.davidson.edu allows
 * them):
 * - ALUMNI_CAREERS_PAGE, "Alumni Careers & Networking" (Alumni & Families): its "Career Connections" block links
 *   LinkedIn at https://www.linkedin.com/groups/61711/ ("Connect with fellow Davidsonians on LinkedIn by joining
 *   the Davidson College Network and additional industry-specific Davidson groups. Looking for fellow Wildcats in
 *   your field? Filter by "Education" when using the LinkedIn search function.") and Davidson Connect at
 *   https://davidsonconnect.com/ ("In the Davidson Connect platform, you can find and share job opportunities
 *   within the trusted Davidson College environment. Connect with alums, students, families, and other members of
 *   the Davidson community." and "Join Davidson Connect, your one-stop platform for alumni career connections and
 *   more, where you can participate in our mentorship program, post and apply for jobs, connect with your
 *   classmates and fellow alumni, and more."). The page addresses "Davidson alums, parents and families".
 * - MATTHEWS_ALUMNI_PAGE, "Career Development and Alumni & Families" (Matthews Center): "our team is here to
 *   foster those connections" and "Join Davidson Connect, our alumni portal, where you can participate in our
 *   mentorship program, post and apply for jobs, and connect with your classmates, fellow alumni, and current
 *   students."
 * - ADVISING_PAGE, "Student Career Advising" (Matthews Center; the older student-career-planning-roadmap address
 *   redirects here, and links.ts cites this address too): "Students can request an advising appointment with a Matthews Center adviser
 *   through Handshake (login required)", linking https://davidson.joinhandshake.com/appointments. That URL is not
 *   repeated here: the row takes it from the `handshake-appointments` link in server/content/links.ts.
 * - https://davidsonconnect.com/ answered 200 with the title "Davidson Connect". LinkedIn itself was NOT fetched
 *   (its terms do not allow automated access): the group's address is exactly the one the college's page links.
 *
 * Rules (tests/content/alumni-channels.test.ts):
 * - no person is named and nothing here is a profile, a count or a quote from an alumnus;
 * - descriptions say only what the cited Davidson pages say, in quotation marks where the words are Davidson's;
 *   nothing says or implies that Davidson endorses, runs or is connected to MakeItSo;
 * - `source` is the curated source whose page publishes the link (`matthews-center`, or `davidson-offices` for
 *   the Alumni & Families pages), and `publishedBy` is the name the card's quiet note shows after "via".
 */

const ALUMNI_CAREERS_PAGE =
  "https://www.davidson.edu/alumni-and-families/alumni-careers-networking";
const MATTHEWS_ALUMNI_PAGE =
  "https://www.davidson.edu/offices-and-services/matthews-center-career-development/engaged-alumni-network";
const ADVISING_PAGE =
  "https://www.davidson.edu/offices-and-services/matthews-center-career-development/student-career-advising";

export const AlumniChannelSchema = SourcedSchema.extend({
  slug: SlugSchema,
  name: z.string().min(1),
  url: HttpsUrlSchema,
  description: z.string().min(1),
  /** Whose Davidson pages publish the link: shown as "via <publishedBy>". */
  publishedBy: z.enum(["Alumni & Families", "Matthews Center"]),
  source: z.enum(["davidson-offices", "matthews-center"]),
}).strict();
export type AlumniChannel = z.infer<typeof AlumniChannelSchema>;

/** The Matthews Center's appointment link, as server/content/links.ts already holds it. */
function appointmentsUrl(): string {
  const link = getLink("handshake-appointments");
  if (!link) throw new Error("server/content/alumni-channels: no handshake-appointments link");
  return link.url;
}

export const ALUMNI_CHANNELS: readonly AlumniChannel[] = defineContent(
  "alumni-channels",
  AlumniChannelSchema,
  [
    {
      slug: "davidson-connect",
      name: "Davidson Connect",
      url: "https://davidsonconnect.com/",
      description:
        "The college’s platform for career connections. Davidson describes it as a place to “connect with alums, students, families, and other members of the Davidson community”, with a mentorship program and job postings.",
      publishedBy: "Alumni & Families",
      source: "davidson-offices",
      sources: [ALUMNI_CAREERS_PAGE, MATTHEWS_ALUMNI_PAGE],
      verifiedAt: "2026-11-30",
    },
    {
      slug: "davidson-college-network-linkedin",
      name: "Davidson College Network on LinkedIn",
      url: "https://www.linkedin.com/groups/61711/",
      description:
        "The LinkedIn group Davidson’s alumni careers page links: “Connect with fellow Davidsonians on LinkedIn by joining the Davidson College Network”. The same page suggests filtering LinkedIn’s search by “Education” to find Wildcats in your field.",
      publishedBy: "Alumni & Families",
      source: "davidson-offices",
      sources: [ALUMNI_CAREERS_PAGE],
      verifiedAt: "2026-11-30",
    },
    {
      slug: "alumni-careers-networking",
      name: "Alumni Careers & Networking",
      url: ALUMNI_CAREERS_PAGE,
      description:
        "Davidson’s own page about its career network, written for alumni, parents and families. It is where the college publishes the two links above.",
      publishedBy: "Alumni & Families",
      source: "davidson-offices",
      sources: [ALUMNI_CAREERS_PAGE],
      verifiedAt: "2026-11-30",
    },
    {
      slug: "career-advising-appointment",
      name: "Career advising appointment",
      url: appointmentsUrl(),
      description:
        "Students “can request an advising appointment with a Matthews Center adviser through Handshake (login required)”. The center says its team is “here to foster” connections between alumni and students.",
      publishedBy: "Matthews Center",
      source: "matthews-center",
      sources: [ADVISING_PAGE, MATTHEWS_ALUMNI_PAGE],
      verifiedAt: "2026-11-30",
    },
  ],
  (channel) => channel.slug,
);

/** When the channels were last read on Davidson's pages ("checked <date>" on the card). */
export const ALUMNI_CHANNELS_CHECKED_AT: string = latestVerifiedAt(ALUMNI_CHANNELS);
