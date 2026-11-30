import * as z from "zod";
import { apiRoute } from "@/lib/api/spec";

/**
 * The calendar file (server/calendar-file; "Download as calendar (.ics)" on Today's "Due for you"): the signed-in
 * student's own deadlines and the Registrar's calendar rows for the next 60 days, as one iCalendar download. A
 * family of its own, not a planApi route: no client island calls it (the panel links to it with a plain
 * `<a download>`), so it has no entry in lib/api/endpoints.ts and adds nothing to any page's JavaScript.
 *
 * The body is text/calendar, not JSON: the handler returns the Response itself (with Content-Disposition:
 * attachment), and `response` only documents that the body is text.
 */

/** The media type the route answers with. */
export const CALENDAR_FILE_CONTENT_TYPE = "text/calendar; charset=utf-8; method=PUBLISH";

export const calendarFileApi = {
  /** GET /api/plan/calendar → text/calendar attachment "makeitso-deadlines-<today>.ics". */
  download: apiRoute({
    method: "GET",
    path: "/api/plan/calendar",
    auth: "user",
    response: z.string(),
  }),
} as const;
