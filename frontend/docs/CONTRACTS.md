# Contracts (PLAN §4.1)

The frozen interfaces every workstream codes against. They change only through the orchestrator: file a
`contractRequest` in your report instead of editing them. Paths are relative to `frontend/`.

## Shared library (isomorphic, safe in client bundles)

| Module                 | What it is                                                                                                                                                                                | Use it like                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `lib/term.ts`          | Term codes (`YYYY01` Fall, `YYYY02` Spring, `YYYY03` Summer; academic years 1988–2099 only, so Banner pseudo-terms like `000001` are rejected), arithmetic, resolvers, class standing     | `registrationTermFrom(terms, { now })`, `termsBetween(a, b)`, `classStanding(gradYear, now)`, `termPhaseFrom(terms, code, { now })` (over from the day after a term's own last day, summer too)                                                                                                                                                                                                                                                     |
| `lib/sources.ts`       | Every `SourceId` with `{ tag, label, kind, url }`; synced ids for `fetchExternal`/`recordSync`; curated `davidson-offices` for office programs outside Matthews/Hurt Hub/Registrar        | shown through `components/ui/source-tag.tsx` (see "Look", Provenance): `<SourceNote source="registrar" />` ("via Registrar"), `<SourceLine>` + `provenance(ids)`; `sourceTag("my-plan") === "YOUR PLAN"` for plain-text contexts (print view)                                                                                                                                                                                                       |
| `lib/routes.ts`        | Href builders and URL parsers for every page; `safeCallbackPath` (checks the raw and the normalised path); `RETURN_PATH_HEADER` + `returnPathOf` (frontend/proxy.ts)                      | `routes.course("202602", "CSC 221")` → `/courses/202602/CSC-221`, `routes.alumnus(id)` → `/alumni#<id>`, `routes.alumniPreview({ career })` → `/alumni/preview?career=…`, `routes.today({ day })`, `routes.onboarding(step, { next })`, `routes.plan("next", { term, view: "print" })`, `parsePlanTab(searchParams.tab)`, `parseOnboardingStep`                                                                                                     |
| `lib/types/common.ts`  | zod primitives: `TermCodeSchema`, `CourseCodeSchema` (normalises "csc121"), `CrnSchema`, dates, https URLs, query helpers                                                                 | `queryList(ReqCodeSchema)` for `?req=LTRQ&req=SSRQ`                                                                                                                                                                                                                                                                                                                                                                                                 |
| `lib/types/catalog.ts` | `Section`, `Course`, `CourseSummary`, `CatalogQuery`, `TermInfo`, `Availability`, `AcademicProgram`, `ReqCode`, `CrossListing`; the cron results `CatalogCronResult`, `ProgramSyncResult` | `SectionSchema.parse(x)`; `reqCodes: null` = no data (never `[]`); `crossListings: {crn, courseCode, section}[]` (match siblings by CRN); `canonicalCourseCode()`; see "Catalog" below                                                                                                                                                                                                                                                              |
| `lib/types/plan.ts`    | `PlanItem`, `PlanProgress`, `WebTreeList`, `PlanDraft`, `SummerActivity`, `StudentDeadline`, `DaySchedule`                                                                                | no grades anywhere; `ACTIVE_PLAN_STATUSES` for the duplicate key                                                                                                                                                                                                                                                                                                                                                                                    |
| `lib/types/feeds.ts`   | `FeedItem`, `EventsQuery`, `LibraryHours`                                                                                                                                                 | text-only, https URLs, feed sources only                                                                                                                                                                                                                                                                                                                                                                                                            |
| `lib/types/content.ts` | `Career`, `Alumnus`, `CalendarEvent`, `Office`, `Program`, `PortalLink`, `HandshakeConfig` (all strict, all sourced)                                                                      | alumni: no location/bio; each shown field needs a non-LinkedIn source, else `null` ("see LinkedIn"); `isLinkedInUrl` also covers lnkd.in and archived/cached/proxied copies; `CalendarEvent.source` is the stored tag (`registrar` \| `davidson-offices`); `Program.source` must be `programSourceForOffice(officeSlug)`; see "Content" below                                                                                                       |
| `lib/types/ratings.ts` | `InstructorRating` (`matched`/`unmatched`/`staff`/`disabled`/`review`); `RMP_TAGS` (RMP's fixed tags); the cron result `RmpCronResult` (`{roster, tags}`)                                 | `rmp` present exactly when `matched`; `rmp.avgDifficulty`/`wouldTakeAgainPct` are null without a value; `rmp.topTags` ≤ 5 `{tag ∈ RMP_TAGS, count}` from `tagRatingsCounted` ratings (`[]`/0 until counted)                                                                                                                                                                                                                                         |
| `lib/types/ai.ts`      | `AiResult<T>` (`aiResultSchema(schema)`), failure kinds, `AI_RESULT_STATUS`, `AI_FAILURE_MESSAGES`, `aiGateFailure()`, per-feature output schemas                                         | see "AI wire format" below; render `ok.data` as text with `<AiChip>`, failures in ErrorState                                                                                                                                                                                                                                                                                                                                                        |
| `lib/api/*.ts`         | One `apiRoute({ method, path, auth, query, body, params, response, cache, aiResult? })` per route and family                                                                              | server: `defineRoute(planApi.addItem, handler)`; client islands: `callApi(planEndpoints.addItem, { body })` (`lib/api/endpoints.ts`: method, path, AI flag, no zod; responses re-checked outside production only). Client islands import constants from the zod-free modules (`lib/course-code.ts`, `lib/types/plan-constants.ts`, `lib/types/ai-constants.ts`, `lib/api/error-codes.ts`): a module that builds schemas puts all of zod on the page |
| `lib/api/search.ts`    | **GET /api/search?q=&limit≤20 → `{ results: { kind, id, title, subtitle?, href, source? }[] }`**                                                                                          | the CommandPalette's contract                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `lib/api/errors.ts`    | Error body `{ error: { code, message, issues? } }` and the nine codes                                                                                                                     | `ApiClientError.code` on the client                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `lib/flags.ts`         | Server-only `getFlags()` → `{ careers, events, alumni, alumniPreview, ai, moodle, rmp, rmpSummaries }`                                                                                    | read in a server component, pass as props (`import type { Flags }` on the client); a link or block into a flagged section needs `featureEnabled(loadFlags(), f)`                                                                                                                                                                                                                                                                                    |

## Server (`server-only`)

| Module                           | What it is                                                                                                                                                                                                                                                                          | Rules                                                                                                                                                                                                                                                                                                                                                                     |
| -------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `server/env.ts`                  | Lazy zod env: `getEnv()`, `readEnv(key)`; production checks; test knobs `FIXTURES_NOW`, `RATE_LIMITS=off` (fixtures mode only)                                                                                                                                                      | never read `process.env` at module top level                                                                                                                                                                                                                                                                                                                              |
| `server/clock.ts`                | `now()`: the server's "now"; pinned by `FIXTURES_NOW` in fixtures mode (vitest and e2e: 2026-09-30 12:00 ET)                                                                                                                                                                        | decide terms, Today, Due soon with `now()`, never `new Date()`; move it in a test with `vi.stubEnv`                                                                                                                                                                                                                                                                       |
| `server/db.ts`                   | `await getDb()`; `sanitizeFilter` on; `trusted()`                                                                                                                                                                                                                                   | wrap intentional filter operators: `{ items: trusted({ $not: { $elemMatch: … } }) }`                                                                                                                                                                                                                                                                                      |
| `server/http/route.ts`           | `defineRoute(spec, handler)`, `isDefinedRoute(fn)`                                                                                                                                                                                                                                  | every exported method of every `app/api/**/route.*` must be a defineRoute handler (a test imports each module); handler returns a value (JSON), `null` (204) or a `Response`                                                                                                                                                                                              |
| `server/http/errors.ts`          | `ApiError(status, code, message)`, `notImplemented(name)`, `toErrorResponse`                                                                                                                                                                                                        | throw `ApiError` for client problems; CastError → 400, E11000 → 409, upstream failure → 503; a ZodError you did not convert is a logged 500                                                                                                                                                                                                                               |
| `server/http/external.ts`        | `fetchExternal(id, url, { parse, timeoutMs, headers, method, body, schema })`; `id` is a synced source or an outbound service (`OUTBOUND_SERVICE_IDS`: `resend`, not a data source)                                                                                                 | the only way out (ESLint bans raw `fetch` in server/lib/app/api; the e2e server blocks it); catch `ExternalFetchError`, never `MissingFixtureError`; each id has its own host allow-list (`EXTERNAL_HOSTS`) and fixture directory                                                                                                                                         |
| `server/http/fixtures.ts`        | `EXTERNAL_MODE=fixtures` resolver over `tests/fixtures/external/<sourceId>/manifest.json`                                                                                                                                                                                           | new upstream URL in a test → add a manifest route + file                                                                                                                                                                                                                                                                                                                  |
| `server/http/rate-limit.ts`      | `consumeRateLimit(key, limit, windowSec, now?)`, `defineRoute({ rateLimit })`, `rateLimitsOff()`, `rateLimitPurgeTime`                                                                                                                                                              | atomic fixed window in `ratelimits` (e.g. `verify-resend:user:<id>` 3/h), decided at `now` (pass server `now()`); the TTL purge time is on the real clock, so a pinned FIXTURES_NOW never purges a live counter; skipped when `RATE_LIMITS=off` (e2e)                                                                                                                     |
| `server/features.ts`             | `requireFeature(f)`, `featureMetadata(f, meta)`: 404 while careers/events/alumni/alumniPreview/roadmap is off (Alumni and the preview also need Careers; roadmap is off by default); `featureEnabled`, `alumniPreviewEnabled`, `roadmapEnabled`, `ROADMAP_PATH`, `loadFlags`        | flagged pages: `generateMetadata` → `featureMetadata(f, …)` (no static `metadata`), page starts `await requireFeature(f)`; `loadFlags()`: shell/pages only, never throws                                                                                                                                                                                                  |
| `server/sync.ts`                 | `recordSync(sourceId, { ok, count, error? })`, `getSourceStatuses()`                                                                                                                                                                                                                | one call per source per run; `getSourceStatuses()` covers the synced sources only. The hub layout's one source notice (`components/app/source-status-notice.tsx`) names the shown sources that are `stale` or `error`, and renders nothing while all are current                                                                                                          |
| `server/account/erasers.ts`      | `registerAccountData(name, { export, erase })`, `exportAccountData`, `eraseAccountData`; built-ins `courseplans-legacy`, `careergoals-legacy`, `aicaches-legacy` (the student's own legacy rows)                                                                                    | register per-user collections in your service entry module; ask for it to be listed in `ACCOUNT_DATA_MODULES`                                                                                                                                                                                                                                                             |
| `server/auth` (W3)               | sessions, sign-up, verification, passwords, profile, mail, account data; import from `@/server/auth`                                                                                                                                                                                | pages `requireUser()`, routes `defineRoute` auth modes; see "Auth" below                                                                                                                                                                                                                                                                                                  |
| `server/catalog/index.ts` (W1)   | `resolveTerms`, `browseTerm`, `searchCourses`, `getCourse`, `getSection`, `getCourseHistory`, `validateCourseCodes`, `countCourses`, `getCatalogFilters`                                                                                                                            | `browseTerm()` = registration term once published, else current (the default of searchCourses, /courses, ⌘K); a never-ingested hot term is cold-loaded once (8 s), else 503                                                                                                                                                                                               |
| `server/plan/index.ts` (W5s)     | `getPlan`, `addItem`, `updateItem`, `removeItem`, `getProgress`, `getDaySchedule`, WebTree, `detectConflicts`, `readLegacyPlan`, deadlines, summer, drafts                                                                                                                          | atomic mutations only; completed/failed before the term's last day, or withdrawn before its first, is no result yet (`server/plan/status-rules.ts`): career cards say "marked Completed, check your plan"; other pages still print it                                                                                                                                     |
| `server/feeds/index.ts` (W4a)    | `listEvents`, `listEventsPage` (`{items, hasMore}`), `listNews`, `getLibraryHours`, `syncFeeds({sources?, onlyStale?})`                                                                                                                                                             | reads never block on upstreams (background refresh via `after()`), except `getLibraryHours(today)` with nothing stored (≤1 inline try per 30 min, waits ≤5 s); empty `kinds` = event + deadline; overlap windows; open-ended events count as 2 h; one event listed by several sources is one item, the host office's listing (`merge.ts`; `limit`/`hasMore` count events) |
| `server/rmp/index.ts` (W2)       | `getRatings(instructors, {subject?, relatedSubjects?, homeSubjects?})`, `syncRoster()`; course pages use `server/rmp/course.ts` `getCourseRatings(course)`; the daily cron runs `server/rmp/cron.ts` `runRmpCron()` (roster when 6+ days old, then `server/rmp/tags.ts` tag counts) | never surname-only; non-exact names need department agreement; genuine ambiguity → `review`; weekly roster + stored tag counts only, no per-view calls, no review text (tags requested as `ratingTags` only); ratings route 120/10 min per user                                                                                                                           |
| `server/programs/index.ts` (W1b) | `listPrograms`, `getProgram`, `programNames`, `officialProgramNames`, `findProgramByName`, `syncPrograms`                                                                                                                                                                           | see "Catalog" below                                                                                                                                                                                                                                                                                                                                                       |
| `server/content/*` (W4b)         | academic-calendar, requirements, careers, alumni, offices, links and deadlines, re-exported from `index.ts`; validated and frozen when loaded                                                                                                                                       | `upcomingCalendar` / `deadlinesBetween(now(), …)`, `getCareer`, `alumniForCareer` (verified viewers only), `resolveGraduationRules`, `handshakeUrl`, `curatedSourceVerifiedAt(source)` ("verified <date>"), `officeShortName(office)` (a source note's office name)                                                                                                       |
| `server/search/`                 | `search(q, limit, ctx)` over `providers/*.ts` (`search(q, limit, ctx) → SearchResult[]`); `matchStrength(title, q)`                                                                                                                                                                 | providers respect flags (`featureEnabled`); alumni only when `await ctx.isVerifiedDavidson()`; results merge by title match strength (exact → whole words → prefix → inside → other), then round-robin in provider order                                                                                                                                                  |

## Catalog (`lib/types/catalog.ts`, `server/catalog`, `server/programs`)

- `Section.registrationSections: CrossListing[]`: the class's hidden registration-only listings (upstream
  `reg_fors`, never in the public data: CHE 430 A → BIO 395 A, CRN 20083). Show "Also registrable as BIO 395 A
  (CRN 20083)"; "Copy for WebTree" may offer that CRN. `regFor` is set only on a listing that IS a registration
  section for another course ("Registration section for <title>"). Parsing older data gives `[]`.
- `Course.topics` / `CourseSummary.topics`: true exactly when the course title is the neutral
  "<Department>: topics vary by section" (no title shared by at least half of the non-lab sections: WRI 101,
  ECO 495); list the sections' own titles instead. Parsing older data gives `false`.
- Both defaults make the fields required on the parsed TypeScript types, as do `AcademicProgram`'s below. A
  hand-written `Section`, `Course` or `CourseSummary` literal (tests, fixtures) needs `registrationSections: []` /
  `topics: false`, or is built with `SectionSchema.parse` / `CourseSchema.parse` / `CourseSummarySchema.parse`.
- `openOnly` / `CourseSummary.openSeats`: a max-0 cross-listed listing ("Register as <sibling>") counts its
  CRN-matched siblings' seats (ENV 214 A → PHY 214 A).
- `validateCourseCodes(codes, terms?)`: a code is valid when it has a listing of its own in one of the terms
  (default: every ingested term); hidden registration-only aliases are invalid, so every valid code resolves with
  `getCourse` / `getCourseHistory`.
- `AcademicProgram`: program-level `pageSections` (department sections outside every offering: honors, course
  lists, numbering rationale) and, per offering, `requirementSections` (`{heading, text}`, the text of
  `requirementsText` with its headings) and `missingCourseRefs` (course links Acalog leaves unnamed, shown as
  "[course]": say "Some course names are missing from the catalog's data" and link `url`). They default to `[]`
  / `0` when parsing older data.
- `server/programs`: `listPrograms({kinds?})`, `getProgram(id)` (null when not listed; 503 `unavailable` with
  Retry-After while a never-read page cannot be fetched, no retry for 30 minutes after a failure),
  `programNames()` → `{catalogYear, majors, minors, all}` (sorted official names, for zod enums: profile, AI),
  `officialProgramNames(kind)`, `findProgramByName(name, {kinds?})` (legacy/free text → one official offering;
  a kind named in the text is a constraint; punctuation and degree words are ignored; ambiguous → null),
  `syncPrograms()`. GET /api/programs/[id] serves canonical ids only (anything else 400).
- Majors and minors are official Acalog names everywhere (Profile.majors/minors, AI enums): pickers list
  `programNames().majors` / `.minors` plus, for majors, a UI-only "Undecided" that saves `majors: []`. The profile
  validates against the same names (server/auth `officialNames`, which falls back to the checked-in Acalog
  snapshot, never to free text). There is no other majors list (lib/utils.ts `MAJORS` is gone). The one exception:
  `lib/unlisted-programs.ts` (a CIS major, the Middle East Studies minor: no Acalog offering of their own, each
  sourced to its catalog page). Pickers list them after the official names with a note, and the profile stores
  them (server/auth `profileProgramNames`); AI payloads, requirements and program pages ignore them.
- Cron routes are built from specs: `catalogApi.cronRefresh` (GET /api/cron/catalog, nightly) and
  `programsApi.cron` (GET /api/cron/programs, weekly), like `eventsApi.cronFeeds` and `ratingsApi.cronRoster`.
  `frontend/vercel.json` schedules each exactly once (a contract test checks it).

## Content (`lib/types/content.ts`, `server/content`)

- Tags come from the stored `source` of each item: calendar rows carry `registrar` or `davidson-offices`
  (other offices' pages: HR holidays, Residence Life, CIS; `calendarSourceForUrls` applies the rule at load),
  office programs carry `programSourceForOffice(officeSlug)`, and each program is filed under the office that
  runs it (the law school fair and fee grant: the Matthews Center).
- Links: Handshake is linked only by `HandshakeConfig.baseUrl` plus the deep links a Davidson page publishes
  (`HANDSHAKE_DOCUMENTED_PATHS`: `/appointments`, from the Matthews Center's "Student Career Advising" page, re-read
  2026-11-30: its September address, `.../student-career-planning-roadmap`, now redirects there); no
  constructed search URLs. No `moodle.davidson.edu` URLs anywhere in content (PLAN §1). Both are enforced by
  `tests/content.test.ts` (e).
- `ContentDeadline.category`: the calendar row's category (`deadline` | `registration`), null for a program deadline.
- Every course code content quotes exists in the fixture terms (gate (a), no exemptions).
- The alumni search result links `routes.alumnus(id)`: the directory renders each card with `id={alumnus.id}`.
- Alumni directory concept (owner's request, 2026-11; `server/content/alumni-sample.ts`, `/alumni/preview`; called
  "Davidson Connect preview" until 2026-11-30, when the platform's name came off a page of fictional people):
  FICTIONAL sample profiles that show how an alumni directory could look here, for pitching (conditional wording
  everywhere: nothing promises an integration; `PREVIEW_NAME` is its one name). Every record is `sample: true` with a `sample-` id, has invented ordinary names, no photo and only
  generic organization descriptors ("a regional hospital system"); every career path has one. The module is not in
  the content barrel and only the preview page and the career pages' preview card import it
  (`tests/content/alumni-sample-isolation.test.ts`): never the verified directory, search, AI (cold e-mail answers
  404 for a sample id), the export or an API route. Every view says so: a non-dismissable "Alumni directory
  concept · sample data" notice first, a "Sample" badge on every card, Connect / Message disabled with "Not
  available: MakeItSo is not connected to Davidson Connect". Gated by `alumniPreviewEnabled(flags)` (FEATURE_ALUMNI_PREVIEW + Careers;
  `requireFeature("alumniPreview")`), any signed-in student; not a nav section. Remove it if a real
  integration ever lands.
- "What Davidson's support would add" (`ROADMAP_TITLE`; `server/content/roadmap.ts`, `/proposed`; `FEATURE_ROADMAP`,
  default **off**): one page that sets what is live beside what is proposed, for presenting to college staff and
  leaving behind on paper. The name is a conditional on purpose: read alone (a tab, a screenshot, the Profile link,
  the column label) it must not state that MakeItSo has the college's support, which "With Davidson's support", its
  first name, did. Six rows (Handshake External Feeds, Davidson Connect, WildcatSync, Davidson sign-in, Moodle
  deadlines, Degree Works), three columns each: "Live today" (one line and a link to the real feature; while that
  feature's flag is off the row says "switched off" and shows no link, and a line names only the feature its own
  switch covers; the Alumni row follows `FEATURE_ALUMNI` too and names "Find Davidson alumni" while the directory
  is off, says that nobody can open the directory while it is on and no verification email can be sent
  (`isMailAvailable()`), and adds "Also live today" under its columns, without a link, that a page of fictional
  profiles exists while the alumni directory concept is on; the Matthews Center and Degree Works rows add "Also
  live today" under their columns, the appointment prep sheet with its link, which no flag switches off), "What
  support would add" (`ROADMAP_COLUMN`: the page's name without the college's, so the label stays on one line of
  its column on paper; always prefixed "Proposed", always followed by "Not connected. Not built.", except a row whose proposal is about something that
  exists, which says so with its `builtNote`: the Moodle import, "Built. T&I has not reviewed or approved it.";
  Degree Works is "long term, not today's ask") and "The ask" (the smallest request and the office to ask). Rules:
  words only (no sample data, mock screens, logos or sign-in buttons); nothing says or implies that the college or
  an office runs, reviewed, approved or endorsed MakeItSo or agreed to anything; a proposal is what is asked of an
  office, never a promise about what MakeItSo will do; every row cites the vendor's or college's own page with
  `verifiedAt`; a route no page shows is "to be confirmed with <office>", never described (no vendor or mechanism
  is named for Davidson Connect). A non-dismissable "Proposed, not agreed" notice comes first and names the one
  thing already built. Gated by `requireFeature("roadmap")`, any signed-in
  student; not a nav section, not in ⌘K or search; Profile links to it while it is on. Its path is
  `ROADMAP_PATH` in `server/features.ts`, not `lib/routes.ts` (which ships in every page's client JS); `/roadmap`
  itself is a legacy redirect to `/plan`. Prints on one or two pages (`app/(hub)/proposed/print.css`: shell left
  out, light colours; three rows a sheet, never a row cut in two).
- "Your paths" on `/careers` (`app/(hub)/careers/_lib/your-paths.ts`): the career paths in the student's
  `interests` come first under that heading, with an "Edit" link to `/profile#interests`; they obey the URL filters
  and stay in their clusters below too (the pinned card carries `data-your-path`, the cluster card `data-career`).
  Nothing is rendered when none are chosen or the profile cannot be read. A lookup of stored slugs: no AI.
- "Find Davidson alumni" (`server/content/alumni-channels.ts`, `careers/_components/career-alumni-channels.tsx`):
  what a career page shows in place of "Alumni on this path" while `FEATURE_ALUMNI` is off. Plain links to the
  channels Davidson's own pages point to (three of the four are not on davidson.edu, so the card never calls them
  the college's own sites or says who runs them), each with the Davidson page that publishes it and `verifiedAt`;
  no person, no AI, and the card says MakeItSo lists no alumni and is not connected to those sites.
- Appointment prep sheet (`/plan/prep`, `lib/prep.ts`; "Prepare for an appointment" on My plan and each career
  page): one printable page in two versions, "For your advisor" (the default) and "For the Matthews Center"
  (`?for=career`). Built on the server from what the student typed and the curated content; nothing stored, no AI.
  It is not a degree audit and never says met, on track or cleared: the scope line comes first at body size, and
  the open requirements say "Unofficial. Verify in Degree Works." Degree Works is "the college's degree audit",
  the Registrar's own description, never "the official audit" (the same words in `REQUIREMENTS_SCOPE` and on the
  landing page). On paper it prints at a 14px root so both versions fit one Letter page for an ordinary plan (a
  first-year with 12 open requirements, a double major with two minors: `tests/e2e/prep-sheet.spec.ts`); only a
  sheet with long wrapped course titles on top of everything else runs on, and then it is the blank question lines
  that move to a second page. Student-typed text wraps anywhere, so no title or name widens the page. Its link
  builder is `prepHref()` in `lib/prep.ts`, not `lib/routes.ts` (client JS budget).
- Calendar file (`GET /api/plan/calendar`, `lib/api/calendar-file.ts`, `server/calendar-file`; "Download as
  calendar (.ics)" on Today's "Due for you"): the student's deadlines and the Registrar's rows for the next 60
  days as a one-off download. No recurrence rules, no class times, no address to subscribe to. A window that holds
  nothing gives no file (a calendar with no event is not valid iCalendar): `buildCalendarFile` returns null, the
  route answers 404 and the panel says there is nothing to download instead of offering the link.
- Public information pages (`app/(marketing)`, names and hrefs in `_lib/pages.ts`, linked from the public footers
  and the privacy notice, never from the hub navigation): `/sources` ("Where MakeItSo's information comes from":
  one row per source of `lib/sources.ts` whose flag is on, saying every channel that is read, shown or not, then
  every office and program; `/sources/<office>` is one office's listing word for word: its entry, its programs as
  stored, and "On career pages", every sentence of MakeItSo's own that a career page shows beside the office's
  name, `careerSentences`) and `/staff` ("For Davidson faculty and staff", with the accessibility statement of
  `staff/_lib/accessibility.ts`). They say the privacy notice's facts and follow the same switches, the mail
  provider and `RMP_SUMMARIES_ENABLED` included (`reviewSummariesOn`: "no review text" is said only while it is
  true). College data is named by all three of Davidson's classes above Public (Internal, Restricted,
  Confidential), and a plan's statuses in full (failed, dropped and withdrawn too, and pass/fail): never "no
  grades" alone.
  Promises about the project's future go only in `server/content/owner-statements.ts`, which the owners fill.
- One support contact (`server/support.ts` `loadSupportContact()`, read per request; `app/(auth)/_lib/support.ts`):
  the `SUPPORT_EMAIL` address as a mailto whose text is the address, else the project's public GitHub page with
  the warning to keep private details out of a public issue. Every contact link uses it: forgot password, sign-up,
  the privacy notice, the alumni removal line, and "Report a correction" / "report the barrier" on `/sources`,
  `/sources/<office>` and `/staff` (`app/(marketing)/_components/report-correction.tsx`).

## Syllabi and Moodle (`server/syllabi`, `server/moodle`, /syllabi)

- `StudentDeadline.origin`: `manual` | `syllabus` (reviewed from a pasted syllabus, with `syllabusId`) | `moodle`
  (imported from the student's Moodle calendar; its source is `course-site`, label "Moodle", by
  `server/today studentDeadlineSource`, so Today says "via Moodle" under the provenance rule in "Look").
- `StudentDeadline.allDay`: due on a day at no time the source gave (every syllabus deadline, by origin; a Moodle
  event exported as a date, stored). `dueAt` is 23:59 Davidson time that day, for ordering only: Today and /syllabi
  show the day alone, like the calendar's all-day rows, and the timeline lists it with them, never on the line.
- `server/syllabi`: `listSyllabi` (with `planDeadlineCount`), `countSyllabi`, `addSyllabus(userId, { courseCode,
termCode, text })`, `deleteSyllabus`, `getSyllabus`, `syllabusTerms()` (the current term, the default, and the
  next). Pasted text only, at most `MAX_SYLLABUS_CHARS` (20,000, `lib/syllabus-text.ts`, checked by the form and
  `PasteSyllabusBodySchema`); it goes once to the `syllabus-deadlines` AI feature inside `<untrusted_syllabus>` and is
  never stored or logged. Deadlines reach the plan only through the review (`server/plan addSyllabusDeadlines`,
  deduped by syllabus + title + due time).
- `server/moodle`: `getMoodleStatus`, `isMoodleConnected`, `connectMoodle(userId, url)`, `syncMoodle`,
  `syncMoodleIfDue` (Today and /syllabi, in the background, when the last attempt is 6 hours old; no cron),
  `disconnectMoodle(userId, { removeDeadlines })`, `requireMoodleImport()` (routes: 404 while
  `MOODLE_IMPORT_ENABLED` is off; disconnect always works). The URL must pass `lib/moodle.ts checkMoodleFeedUrl`
  (https://moodle.davidson.edu/calendar/export_execute.php with userid, authtoken, preset_what all|courses and
  preset_time recentupcoming, nothing else). It carries the student's Moodle token: stored encrypted
  (`server/moodle/crypto.ts`, AES-256-GCM, HKDF from `MOODLE_FEED_KEY` or else `NEXTAUTH_SECRET`, the owner's user
  id as associated data ("v2"; a "v1" value is read and stored again as v2 on its next sync); a changed key asks
  the student to reconnect), never logged (log an `ExternalFetchError`'s `kind` only: its message and `url` hold
  the token), never returned (`MoodleStatus` has no URL), left out of the export. Events become plan deadlines by
  UID (`server/plan replaceMoodleDeadlines`: added, updated in place, removed when the feed stops listing them from
  5 days ago on). Connect starts an import (`startMoodleImport`, a random `moodleImportId` on the plan) and
  disconnect ends it (`endMoodleImport`, with or without the deadlines); a sync reads `currentMoodleImport` before
  the feed and its write matches only that id (null otherwise), so a sync still running after a disconnect,
  reconnect or account deletion writes nothing and never creates a plan. 10 syncs an hour per student, one at a
  time, 10 s, 1 MB, 500 events, due times within 400 days of now.
- `course-site` is a synced source fetched per student (`PER_STUDENT_SOURCE_IDS`): `fetchExternal` accepts it
  (host `moodle.davidson.edu`), `recordSync` refuses it and `getSourceStatuses()` never lists it. Content still
  never links Moodle pages (see Content).

## Ratings (`lib/types/ratings.ts`, `server/rmp`)

- What a course page shows from RMP (PLAN §5's "nothing else from RMP is shown" now covers all of it): the rating
  and its count, from one rating; difficulty and "would take again", from three ratings (`MIN_DETAIL_RATINGS`,
  `components/domain/rating-summary.tsx`: with one or two they read 0% or 100% about a named professor); the most
  common tags, from three counted ratings, each used at least twice, at most three, on a line with its own
  freshness, "Most common tags (from 39 ratings, as of Oct 25, 2026): …" (`rmp.tagRatingsCounted` and
  `rmp.tagsAsOf`, the daily count; the date is left out, "Most common tags (from 39 ratings): …", when it is the day
  the provenance line prints, so an entry never shows one date twice); then ONE provenance line, the roster's `asOf`
  and the source named once as the profile link, "as of Oct 22, 2026 · RateMyProfessors ↗" (`SourceLink` in
  `components/ui/source-tag.tsx`: `data-source` and the "Source: RateMyProfessors" name, like a SourceNote; never a
  tag beside a separately worded link). All of it once per instructor, in "Instructors on RateMyProfessors": the
  section rows list instructors by name only. No review text, and no ratings on section rows, /courses rows or
  career cards.
- `rmp.tagsAsOf`: when the tags were counted (`rmpteachers.tagsFetchedAt`), null until counted or with no ratings.
- "Instructors on RateMyProfessors" is its own component, `InstructorRatings`
  (`app/(hub)/courses/_components/instructor-ratings.tsx`), fed by `ratedInstructors(sections, ratings)`: each
  rated instructor once, in section order, Staff left out. It is the only place a course page shows RMP data; a
  layout may move it (today under the sections, above the matching-rule footnote, which appears once) without
  touching it.
- Tag counts (`server/rmp/tags.ts`, the daily cron): a teacher whose own answer is unusable (missing, null,
  malformed, or a cursor that does not move) is skipped and marked, `tagsFailures` + 1 and `tagsRetryAt` (1 day,
  doubling per failure in a row, at most 30), and is not due until then, so a few bad teachers at the front of the
  work order never hold back the rest of the queue; a good count clears both. The run goes on after a request with
  no usable teacher and stops after `TAG_MAX_EMPTY_BATCHES` (3) of them in a row. `TagSyncResult.skipped` counts the
  skipped teachers (they are not in `remaining` while they wait); `rmptagsyncs.lastSkipped` keeps the last run's.

## Auth (`server/auth`, W3)

- **Sessions**: `requireUser({ verifiedDavidson?, returnTo? })` for pages and layouts: signed out →
  `/login?callbackUrl=<path>`; with `verifiedDavidson`, an account without a verified @davidson.edu mailbox →
  `verifiedOnlyRedirect(path)` =
  `/verify?reason=davidson&next=<path>`. `<path>` is `returnTo`, else the `RETURN_PATH_HEADER` (`x-mis-return-path`)
  that `frontend/proxy.ts` overwrites on every page request (every path but `/api`, `/_next` and the files in
  `public/`, so dotted page paths such as `/careers/x.y` too; lib/routes.ts); `/today` is left out (a signed-out
  visit to `/today` goes to plain `/login`, which lands on `/today` anyway). Route handlers
  use `requireApiUser()` or defineRoute's auth modes (401/403, never a redirect). `getSessionUser()` is memoised per
  request; a JWT is revoked by `sessionVersion` (sign out everywhere, password change or reset, deletion).
  `isEmailVerified(account)` (any address) and `isVerifiedDavidsonUser(account)` (verified AND @davidson.edu: the
  alumni gate, and the AI gate while AI_ALLOW_UNVERIFIED is off) take a SessionUser, a lean User or a Profile. Who
  is verified for AI is decided by `server/ai/access.ts isAiVerified` only (see "AI wire format").
- **First run**: `SessionUser.onboardedAt` (ISO or null; `isOnboarded(user)`: a SessionUser without the field
  counts as onboarded). A new account goes straight to set-up ("Set up your account", `SETUP_TITLE`): the register
  form signs it in and opens `routes.onboarding("about", { verifySent: mailAvailable })`
  (`/onboarding?step=about&verify=sent`, or without `verify` when no mail was sent), and a password reset that
  started a pending sign-up fresh (`startedFresh: true`) opens `/onboarding?step=about`. With `verify=sent`, step 1
  says once, in one quiet line, that a verification code went to the address, with a link to
  `/verify?next=<that step>` (where "Send a new code" is), and only while the address is unverified @davidson.edu
  and mail is available. `/verify` without `next` continues into set-up for an account that has not finished it
  (`routes.onboarding()` resumes; "Not now" goes there too), else to Today. Later, the hub layout sends an account
  with `onboardedAt` null to `routes.onboarding(undefined, { next: <requested path> })`, except on `/today` (its
  setup nudge and "not onboarded" summary are for these accounts: one that left set-up, or an older account) and
  `/profile`; `/onboarding` is outside the hub. Onboarding keeps
  `?next=` (`onboardingNext`, same-origin app paths only) on its step links, and Skip setup / Finish go there
  instead of Today. Like `requireUser`, it runs when the hub layout renders (full loads, entering the hub), not on
  soft navigations between hub pages.
- **Return paths**: every untrusted path goes through `safeAppPath(value, fallback?)` / `isSafeAppPath(path)`
  (one leading "/", never "//" or "/\\" after normalising); `lib/routes.ts safeCallbackPath` applies the same rule.
- **Verify banner**: `verifyBannerFor(user, now())` → `{ email, replaceable, hoursLeft }` or null (only unverified
  @davidson.edu accounts, only while mail is available); the hub layout renders
  `<VerifyBanner {...state} aiWithoutVerifying={loadAiAllowsUnverified()} />` (what verifying opens).
- **Profile**: `getProfile(userId)` / `updateProfile(userId, patch)` (strict whitelist, `null` → `$unset` for
  firstTerm/standingOverride; `interests` are the 24 career-path slugs of server/content: 400 `interests.<i>`
  otherwise, unknown stored slugs dropped on read), `grantAiConsent` / `revokeAiConsent`, `defaultFirstTerm(gradYear)`,
  `officialNames(kind)` (see "Catalog": official Acalog names only).
- **Passwords and mail**: `passwordProblem(password, context)` is the new-password policy (10–72 UTF-8 bytes, not
  only spaces, not in the bundled common list, no site word with digits or symbols around it); `getMailer()` →
  ConsoleMailer (dev/test) | ResendMailer (`MAIL_PROVIDER=resend`, through `fetchExternal("resend", …)`) | null
  (`none`: verification and reset say they are unavailable); `isMailAvailable()` for pages and banners.
- **Sign-in refusals**: the server sends a fixed NextAuth error code, `TooManyAttempts[:<sec>]` (10 failed
  sign-ins per 15 min per IP), `AddressBackoff[:<sec>]` (per address and IP after 5 failures) or
  `SignInUnavailable`; the login page shows only `signInErrorMessage(code)`'s fixed sentences (anything else is
  "Sign-in failed. Please try again."), so a crafted `/login?error=` link cannot show arbitrary text.
- **Codes**: 6 digits, stored as a sha256, valid 15 minutes (`VerificationCode.codeExpiresAt`, checked against
  server `now()`), purged 24 h after sending (`expiresAt`, the TTL on the real clock), 5 attempts per code, 3 sends
  per hour, and 10 wrong codes a day per account and channel: the signed-in verification (`code-fail:user:<id>`) and
  the public password-reset confirm (`reset-fail:user:<id>`) are separate, so anonymous reset guesses never lock
  the owner's verification. `User.verificationSentAt`
  starts the 24 h window after which a later sign-up of the same address may replace an unverified one (never a
  legacy account, never before a code was sent), so turning on a mail provider does NOT need
  `scripts/flag-legacy-accounts.ts` first. A password reset e-mails a **link** too
  (`/forgot-password#token=<userId>.<secret>`, 128 random bits stored as an HMAC next to the code, same 15 minutes,
  works once, replaced by the next send; `POST /api/auth/password-reset/link` → `{ email, startedFresh }`): no
  guess budget applies to it, so wrong codes from someone else never block the owner's reset, and once the codes are locked the
  e-mail carries the link alone.
- **Pages and routes**: `/login`, `/register`, `/verify`, `/forgot-password` (`routes.forgotPassword()`),
  `/privacy`; contracts in `lib/api/account.ts` (`register` and `requestPasswordReset` answer 202
  `{status: "check-inbox", message}`, `confirmPasswordReset` 200 `{ startedFresh }`, `confirmPasswordResetLink` 200
  `{ email, startedFresh }`, and the fixtures-only `testMailbox`, which is a 404 unless `EXTERNAL_MODE=fixtures` + `MAIL_PROVIDER=console` off Vercel) and `lib/api/profile.ts`; the AI-consent
  endpoint's spec is still `app/(auth)/_lib/contracts.ts authExtraApi`.

## Route auth modes (`defineRoute`)

| `auth`     | Who                                                                 | Failure              |
| ---------- | ------------------------------------------------------------------- | -------------------- |
| `public`   | anyone; cookies never read (required for `cache: "public-catalog"`) | —                    |
| `user`     | signed in                                                           | 401                  |
| `verified` | signed in + `emailVerifiedAt` + `@davidson.edu` (alumni)            | 401 / 403            |
| `admin`    | verified mailbox + address in `ADMIN_EMAILS`                        | 401 / 403            |
| `cron`     | `Authorization: Bearer $CRON_SECRET` (constant-time compare)        | 401; 503 while unset |

Non-GET requests also need the app's `Origin` (or `Sec-Fetch-Site: same-origin`) → 403, a JSON body when the
route takes one → 415, at most 16 KB → 413, and a body matching the strict schema → 400. The `verified` 403
message is `verifiedOnlyMessage(switch)` (lib/types/ai-constants.ts), true in either state of AI_ALLOW_UNVERIFIED.
"Report this" (POST /api/ai/report) is `user`: `reportEntry` answers 403 unless `isAiVerified` (below).

## AI wire format (`lib/types/ai.ts`, `lib/api/ai.ts`)

The generating AI routes are `auth: "user"` + `aiResult: true`. The handler returns an `AiResult` for every
outcome it decides, failures included: first
`const gate = aiGateFailure(await aiGateInput(user.id, feature)); if (gate) return gate;` (disabled →
not_configured → unverified → consent_required), then the generation result. `aiGateInput` (server/ai/gate.ts)
reads the account once: `verified` is `isAiVerified(account, feature, switch)` and `unverifiedMessage` what a
student who fails it is told (`aiUnverifiedMessage`). A page that shows or hides an AI panel decides it with
`aiGateInput` too (plan suggestions, course About, the career panels: one input per feature), so a page and its
route never disagree. defineRoute sends the result with `AI_RESULT_STATUS[kind]` (quota 429, unverified 403, ...),
and `callApi` returns it instead of throwing, so client code does `switch (result.kind)`. Only problems outside the
handler (401 signed out, 400 bad body, 429 route rate limit, 500) use the generic error body and throw
`ApiClientError`.

### Temporary: `AI_ALLOW_UNVERIFIED` (remove once mail works)

An owner switch (server/env.ts, boolean, default `false`), there only because email verification cannot work in
production without a mail provider. Read with `aiAllowsUnverified()` on route paths (a malformed value throws,
like `getFlags()`) or `loadAiAllowsUnverified()` for pages and copy (never throws: malformed = off), both in
`server/ai/access.ts`:

- `isAiVerified(account, feature, allowUnverified)`: a verified @davidson.edu mailbox, always; an unverified
  @davidson.edu address only while the switch is on and never for `VERIFIED_ONLY_AI_FEATURES` (`cold-email`: it
  uses alumni data); legacy non-Davidson accounts, never. Alumni data stays verified-only whatever the switch
  says: `alumniForCareer`, the alumni pages, the search provider and `defineRoute` `verified` use
  `isVerifiedDavidsonUser`.
- Consent and the 18+ attestation are still required (the Profile AI section lets any signed-in student consent);
  per-user quotas, AI_DAILY_TOKEN_BUDGET and the payload allow-lists are unchanged. **Known risk (owner
  decision)**: with the switch on, a quota limits an address nobody has proven they own (registration sends no
  mail and allows 5 accounts an hour per IP), so `AI_DAILY_TOKEN_BUDGET` is the only real cost limit, and a few
  throwaway sign-ups can use it up: the owner pays the full budget that day and every student sees "AI is paused
  for today". Options that add a limit without changing the existing ones (none built): a token sub-budget for
  accounts verified only through the switch, a lower generation quota for them, or a per-IP limit on the
  generating routes while the switch is on. Today every production account is unverified (no mail provider), so
  each of these would also limit every real student.
- "Report this": only reports from a verified @davidson.edu mailbox count toward `REPORTS_TO_HIDE`
  (`reports.entries[].verified: false` is kept for the admin but left out of `REPORTER_COUNT`; reports from before
  the switch have no `verified` field and count). **This rule is permanent**: the `verified` field and the
  `$filter` on `$$entry.verified` in `REPORTER_COUNT` stay when the switch is turned off or removed. The
  `verified: false` entries stay in `reports.entries` after that, and every recount (the next report,
  `server/ai/account-data.ts` erasing an account) must keep leaving them out, or the old throwaway reports count
  and hide any shared answer with 3 or more of them. Dropping the field or the filter needs a migration that first
  deletes the `verified: false` entries and their ids from `reports.userIds`.
- Copy says what is true in both states. Copy that states a RULE follows the switch: `verifiedOnlyMessage(switch)` /
  `aiUnverifiedMessage(feature, switch)`, what verifying opens (the verify banner, Profile) and /privacy (rendered
  per request). Copy that PROMISES AI without verifying also needs AI to work: `aiOpenWithoutVerifying()` (the
  switch AND `AI_ENABLED` AND `aiConfigured()`, what the landing's AI claim checks too) chooses
  `verificationUnavailableMessage(switch, aiOpen)` ("… the AI features in the meantime" only then; /verify, the
  alumni gate, the resend 503) and the Profile AI note, so no page offers AI while it is off or not set up. The
  landing's AI claim is `landingClaims` (AI on and configured, and a mail provider OR the switch). The verify
  links stay tied to the `unverified` gate, so they are offered only where verifying still helps (cold e-mail,
  alumni).
- e2e: a second server with the switch on (playwright.config.ts, `E2E_ALT_PORT`, helpers.ts `E2E_ALT_ORIGIN`)
  runs `tests/e2e/ai-unverified.spec.ts`; remove both with the switch.
- Removing the switch (once mail works): remove `AI_ALLOW_UNVERIFIED` from server/env.ts and the docs, the
  switch's paths in `server/ai/access.ts` (`isAiVerified` becomes `isVerifiedDavidsonUser`) and in the copy above,
  and the e2e server. Keep the report rule above (the `verified` model field, `REPORTER_COUNT`'s filter, and
  `reportEntry` marking a re-report from a now-verified student `verified: true`) unless the migration it
  describes has run first.

## Models (collections)

New data goes only to new collections: `plans`, `syllabi`, `moodleconnections`, `catalogsections`, `catalogmeta`, `programs`, `rmpteachers`, `rmptagsyncs`,
`feeditems`, `sourcesyncs`, `aicache_v2`, `aiusages`, `ratelimits` (TTL), `verificationcodes` (TTL). The legacy
`courseplans` collection is read through `models/legacy/CoursePlanV1.ts` only: READ-ONLY, never write, except that
account deletion erases the student's own documents (the `courseplans-legacy` built-in eraser). The same holds for
the legacy `careergoals` (by userId) and `aicaches` (the personal "roadmap", "career-plan" and "recommendations"
rows, whose cacheKey starts with `{"userId":"<id or e-mail>"`): export and deletion of the student's own account
are their only readers and writers. Legacy "cold-email" rows are keyed by the student's name only and are not
attributable, so no eraser touches them (the privacy notice says to ask).

## Look (`app/globals.css`, `components/ui`)

Owner's decision, 2026-10-25: the classic MakeItSo fonts with Davidson's official colours. This supersedes the
Lakeside palette and Instrument Sans named in PLAN §1 ("Visual") and §7 ("Colours": `--line-strong` is now
#80868F light / #66768E dark; "red means now/urgent" becomes the rules below).

- Type: Inter (`font-sans`, everything by default); Playfair Display bold (`font-display`) for the wordmark, page
  h1s and card/section titles only; IBM Plex Mono (`font-mono`) only for course codes, CRNs and the verification
  code. Counts or meta inside a `font-display` heading say `font-sans`; `SourceNote`, `SourceLine`, `AiChip`,
  `Badge` and `Chip` already do. The next/font definitions live in `app/fonts.ts`: a document that renders its own `<html>`
  (`app/global-error.tsx`) puts `fontVariables` on it, as the root layout does.
- Colour: Davidson Red fills (`bg-primary-fill`, white text) for the one primary action per screen (the whole
  page: a second action beside it, a jump link to it, a header or banner button, is `variant="secondary"`) and
  selected fills; red text and tint (`text-primary`, `bg-primary-wash`) for the current page and selection;
  `--urgent` for "now" and the student's own items due today. Red is never a status: planned work and the
  registration term are neutral and courses in progress keep their course colour; only this term's own marks (its
  "now" label, its credits on the progress bar, a requirement it fills) are red, as "now". Text links use the
  `link` utility, never `text-primary`. Info notices and icons are neutral (`bg-surface-2`, `text-fg-2`); status
  green and amber are icon + words (a form's "saved" line is `SuccessStatus` from `components/ui/field`).
- Never colour alone: the now pill has a clock icon beside the time (the 56px gutter has no room for the word
  too: "now" is in the current block's "now · 20 m left" and the screen-reader line "Now: 12:00p"), urgent due
  labels an alarm icon, errors an icon (`FieldError` from `components/ui/field` for a field or a line beside a
  button, `Notice` from `components/ui/notice` for an inline message, which picks the icon by tone),
  destructive actions `variant="danger"` (outlined crimson; `--danger` has no fill) with a trash icon, words and
  a confirm (`ConfirmButton`'s "Yes, …" carries the icon too). The current nav item carries a `--nav-mark` bar
  (≥ 3:1). Focus is `--focus` (Lake Blue), never red.
- Navigation (owner's decision, 2026-10-28; `components/app/nav-items.ts`): five top-level sections, the same
  five and in the same order everywhere: Today, Courses, My plan, Careers, Events (the phone tabs, the
  720–1179px rail, the parents of the full sidebar). Syllabi is nested under My plan and Alumni under Careers,
  nothing else: from 1180px the children are listed indented under their parent, always shown; on a nested page
  the child is current (`aria-current`, red, bar) and its parent carries the `--nav-mark` bar too, without
  `aria-current`. The rail and the tabs show only the five parents, so a nested page highlights its parent there
  (`activeNavKey(path, "tabs")`: syllabi → plan, alumni → careers) and the parent's page header links to the
  child (a secondary "Syllabi" on My plan, "Alumni" on Careers while the Alumni section is on; beside it
  "Alumni directory concept · sample data" while FEATURE_ALUMNI_PREVIEW is on). A flagged-off section leaves every surface
  (`hubNavKeys`); ⌘K's Pages lists all seven in sidebar reading order.
- Provenance (owner's decision, 2026-10-28: quiet labels, minimal repetition; `components/ui/source-tag.tsx`). No
  boxed source tags anywhere. Every aggregated item carries `data-source="<id>"`, and its source is said in plain
  sentence-case `--fg-3` words:
  - a single-source list or card says it ONCE, in one `SourceLine` with its freshness where it has one
    ("Course schedule · seats as of Oct 28, 12:00 PM" next to the /courses count and under a course page's seats;
    "From the Registrar's academic calendar" under Plan's registration dates; the career courses' intro); the
    container carries `provenance(ids)` and its rows no label;
  - a mixed list says it in each row's existing meta line with a `SourceNote` ("via Registrar", "via Matthews
    Center", "via <office short name>", the feed's name on Events), once per run of consecutive rows with the
    same words (`runHeads`; the others keep the sr-only "Source: …"). Only what is not obvious is said: the
    student's own typed deadlines say nothing on screen (the card is "Due for you"; screen readers hear "Source:
    your plan"); a deadline read from a syllabus says "From your syllabus" with the compact `AiChip`; one imported
    from the student's Moodle calendar says "via Moodle", like any synced source (`studentDeadlineSource`);
  - the Today timeline's blocks have no room for words: one `SourceLine` under it names its sources ("Sources:
    your plan, the course schedule and WildcatSync") and each item says its source to screen readers.
    `tests/e2e/helpers.ts expectAllAttributed` checks it (NOTE, RUN, YOURS, AI, L0) on Today, Courses, Plan and
    Careers.
- `AddToPlanControl` / `AddCourse` take `emphasis` (`"primary"` default, `"secondary"` in lists with a button
  per row).
- Checked by `tests/e2e/ux`: `primaryFills` (`tests/e2e/helpers.ts`, the controls drawn in `--primary-fill`,
  selection and the current page left out) is at most 1 on every measured page and width, and Today's `urgent`
  (marks drawn with an `--urgent` token class) is exactly the now pill for the seeded student.

## Tests

- `EXTERNAL_MODE=fixtures` and `FIXTURES_NOW=2026-09-30T12:00:00-04:00` in vitest, Playwright and CI; a unit test
  that reaches the network fails, and so does an outbound fetch from the e2e server. Playwright also sets
  `RATE_LIMITS=off`.
- Playwright: one in-memory MongoDB for the server and the workers. `playwright.config.ts` sets `E2E_MONGODB_URI`
  (127.0.0.1:`E2E_MONGO_PORT`, default `E2E_PORT`+1) unless one is given, and `tests/e2e/serve.mjs` starts it, so
  specs that seed the database (legacy accounts and plans) run in CI. Shared helpers live in `tests/e2e/helpers.ts`:
  accounts (`registerViaApi`, `signIn`, `newSignedInAccount`, `newVerifiedAccount`, `verifyMailbox`, `aiStudent`;
  accounts are marked onboarded unless `{ onboarded: false }`) and page checks (`seriousViolations`,
  `expectAllAttributed`, `smallTapTargets`, `horizontalOverflow`, `isMobile`).
- Fixtures: `tests/fixtures/external/` (see its README). Use the real Fall 2026 / Spring 2027 data for catalog
  rules (reg_fors and the Staff instructor exist only in 202602) and the synthetic RMP roster (`cases.json`) for
  matching. `tests/fixtures/content/office-programs.json` indexes the 122 verified office programs.

## Working in the worktrees

- Never `git stash`: every worktree of the repository shares one `refs/stash`, and two agents' pops swapped each
  other's entries (a wrapper now refuses stash push/pop). Commit work in progress on your own branch instead.
