import { CALENDAR_FILE_CONTENT_TYPE, calendarFileApi } from "@/lib/api/calendar-file";
import { CALENDAR_FILE_DAYS, loadCalendarFile } from "@/server/calendar-file";
import { ApiError, defineRoute } from "@/server/http";

/**
 * GET /api/plan/calendar (calendarFileApi.download): the signed-in student's calendar file, as a download
 * (server/calendar-file: their own deadlines and the Registrar's calendar rows for the next 60 days; no class
 * meeting times, no recurrence rules). Signed-in students only (401 otherwise), their own plan only: the handler
 * takes no id from the request, so there is nothing to point at someone else's. A one-off file: it is made per
 * request, never cached (`private, no-store`) and there is no address to subscribe to. 30 downloads per 10
 * minutes per student. When the 60 days hold no deadline of the student's and no Registrar row there is no file
 * (a calendar with no event is not valid iCalendar): the route answers 404, and Today does not offer the link.
 */
export const GET = defineRoute(
  {
    ...calendarFileApi.download,
    rateLimit: { name: "calendar-file", limit: 30, windowSec: 600, by: "user" },
  },
  async ({ user }) => {
    const file = await loadCalendarFile(user.id);
    if (!file) {
      throw new ApiError(
        404,
        "not_found",
        `Nothing to download: no deadlines of yours and no Registrar dates in the next ${CALENDAR_FILE_DAYS} days.`,
      );
    }
    return new Response(file.text, {
      headers: {
        "Content-Type": CALENDAR_FILE_CONTENT_TYPE,
        "Content-Disposition": `attachment; filename="${file.filename}"`,
      },
    });
  },
);
