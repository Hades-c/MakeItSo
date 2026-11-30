# MakeItSo

**A college and career planner for Davidson College students.**

MakeItSo started at hack@DAVIDSON 2026. The goal is one place for what is scattered today across Handshake,
WildcatSync, Davidson One, RateMyProfessors and email: the course schedule, a four-year plan, careers and campus
events.

> **Status: live** at https://make-it-so.vercel.app; signing up needs an @davidson.edu address. The hackathon
> version has been replaced by a tested rewrite (Next.js 16, React 19, Mongoose 9, Anthropic Claude for the optional
> AI features). What each page does, and which parts sit behind a switch, is listed below.
> MakeItSo is an independent student project, not a Davidson College service: the College does not run, review or
> endorse it. Degree requirement information in the app is a planning aid: always verify in Degree Works and with
> your advisor.

---

## What it does today

Signed-in pages:

- **Today**: the day's classes from the student's plan, "Due for you" (their own deadlines and the Registrar's
  dates, downloadable as a one-off calendar file, `.ics`), this week's campus events (while Events is on), upcoming
  office programs and quick links.
- **Courses**: search of Davidson's course schedule by department, requirement, meeting time and open seats; a page
  per course and term with its sections, seats and the requirements it fills.
- **My plan**: next semester's WebTree list (ranked choices and alternates, time conflicts, a week grid, a print
  view), a four-year plan with a requirement tracker, summers, and a printable appointment prep sheet
  (`/plan/prep`) in a version for an advisor and one for the Matthews Center. The tracker counts credits and
  Davidson's general graduation requirements only; majors, minors and GPA are not checked, and it is not a degree
  audit.
- **Syllabi**: class deadlines for the plan, from a pasted syllabus (AI finds the dates and the student reviews
  them; the pasted text is not stored) or from the student's own Moodle calendar link (`MOODLE_IMPORT_ENABLED`).
- **Careers** (`FEATURE_CAREERS`): curated career paths with the Davidson courses, programs and office resources
  connected to each; the paths a student chose come first, under "Your paths".
- **Events** (`FEATURE_EVENTS`): the campus calendars in one list.
- **Profile**: account, academics, interests, AI consent, and "your data" (download or delete everything stored).

Behind a switch (the defaults are in the environment table below; a deployment may set them differently):

- **Alumni** (`FEATURE_ALUMNI`, with Careers on): a directory compiled from public sources, each fact with its
  source, shown only to accounts with a verified @davidson.edu mailbox. While the switch is off the directory
  answers 404 and career pages carry "Find Davidson alumni" instead: plain links to the alumni channels
  Davidson's own pages point to, with no person listed.
- **Alumni directory concept** (`FEATURE_ALUMNI_PREVIEW`, `/alumni/preview`): fictional sample profiles, marked
  "Sample" on every card. MakeItSo has no Davidson Connect data and no connection to it.
- **RateMyProfessors ratings** (`RMP_ENABLED`): beside an instructor matched by full name: the rating, the number
  of ratings, difficulty, "would take again", tag counts and a link to the profile. No review text is stored or
  shown. While the switch is off nothing is read from RateMyProfessors and no rating is shown. AI summaries of
  reviews are a separate switch (`RMP_SUMMARIES_ENABLED`, default off).
- **AI features** (`AI_ENABLED`): a course's "About" summary, plan suggestions, career plans and summer picks,
  syllabus deadlines, and cold-email drafts to a listed alumnus (only while Alumni is on). Off for each student
  until they turn it on in Profile and confirm they are 18 or older, and limited to verified @davidson.edu
  accounts (see `AI_ALLOW_UNVERIFIED` below); every output is marked "AI · verify with your advisor".
- **"What Davidson's support would add"** (`FEATURE_ROADMAP`, `/proposed`, default off): one page of words that
  sets what is live beside what is proposed. Nothing on its "proposed" side is built or agreed.

Public pages: the landing page, `/privacy`, `/sources` (every source, how and when it is read, and each Davidson
office's listing) and `/staff` (for Davidson faculty and staff, with the accessibility statement).

## Data sources

The app's own account of this is the `/sources` page (`frontend/app/(marketing)/sources`), which follows the same
switches. In short:

| Source                                                        | How it is read                                                              |
| ------------------------------------------------------------- | --------------------------------------------------------------------------- |
| Course schedule                                               | Davidson's public course API (api.davidson.edu), no sign-in, kept as a copy |
| Majors and minors                                             | The public data interface of Davidson's online catalog (Acalog)             |
| Campus events (WildcatSync, Hurt Hub, Library, Events Digest) | Each one's public calendar or archive feed                                  |
| The Davidsonian and davidson.edu news                         | Public news feeds: read and stored, but no page shows them yet              |
| Academic calendar, graduation requirements, office programs   | Typed in by hand from Davidson's public pages, each entry with its page     |
| RateMyProfessors                                              | One search of its website (it publishes no API); see the switch above       |
| Moodle                                                        | Only a student's own calendar link, stored encrypted; never a password      |
| Handshake, Davidson One, Athletics                            | Links only; nothing is read from them                                       |
| The plan                                                      | Typed by the student; nothing comes from Banner or Degree Works; no grades  |
| AI text                                                       | Written on request by Anthropic's Claude; not information from Davidson     |

---

## Tech stack

| Layer         | Technology                                                                      |
| ------------- | ------------------------------------------------------------------------------- |
| App           | Next.js 16 (App Router, Turbopack) · React 19 · TypeScript 5.9 (strict)         |
| UI            | Tailwind CSS 4 (design tokens) · Radix UI primitives · lucide-react · sonner    |
| Auth          | NextAuth.js v4 (email + password credentials, JWT sessions)                     |
| Data          | MongoDB + Mongoose 9                                                            |
| AI            | Anthropic Claude via `@anthropic-ai/sdk` (`AI_PROVIDER=mock` for tests and e2e) |
| External data | See "Data sources" above; every outside call goes through `fetchExternal`       |
| Tests         | Vitest + Testing Library · mongodb-memory-server · Playwright                   |
| Hosting       | Vercel (Root Directory = `frontend`)                                            |

## Project structure

```
MakeItSo/
├── .github/workflows/ci.yml   CI: npm ci → typecheck → lint → format → test → build → CSS check → JS check → e2e,
│                              and the production dependency audit as a job of its own
├── .nvmrc                     Node 24
└── frontend/                  the Next.js app
    ├── proxy.ts               request proxy: passes the requested path to layouts, so a signed-out deep link
    │                          goes to /login?callbackUrl=<path> and back
    ├── app/
    │   ├── (auth)/            /login, /register, /verify (mailbox code), /forgot-password
    │   ├── (marketing)/       the landing page (page.tsx) and the public information pages: /privacy,
    │   │                      /sources (every source, how and when it is read; each Davidson office's
    │   │                      listing at /sources/<office>), /staff (for Davidson faculty and staff)
    │   ├── onboarding/        /onboarding: "Set up your account", the first run after sign-up
    │   ├── (hub)/             signed-in pages in the AppShell (layout requires a session): /today,
    │   │                      /courses, /courses/[term]/[code], /plan, /plan/prep (the appointment prep
    │   │                      sheet), /syllabi, /careers, /careers/[slug], /events, /alumni,
    │   │                      /alumni/preview (sample data, behind FEATURE_ALUMNI_PREVIEW), /profile,
    │   │                      /proposed ("What Davidson's support would add", behind FEATURE_ROADMAP)
    │   ├── design/            /design: the component reference (404 in production builds)
    │   ├── globals.css        design tokens (the only place raw colours live)
    │   └── api/               route handlers, all built with defineRoute: account, ai, auth, catalog, cron,
    │                          events, me, moodle, plan, profile, programs, ratings, search, syllabi
    ├── server/                server-only modules
    │   ├── env.ts             zod-validated environment, read lazily, with production checks
    │   ├── db.ts              lazy MongoDB connection (getDb), sanitizeFilter on
    │   ├── http/              defineRoute (auth, CSRF, limits, validation, caching), typed errors,
    │   │                      fetchExternal (the only way to call outside services) + fixtures mode
    │   ├── auth/              NextAuth options, sessions (requireUser() / requireApiUser()), Davidson-only
    │   │                      sign-up with mailbox verification, passwords, profile, mail (console / Resend),
    │   │                      password reset, rate limits
    │   ├── clock.ts           now(): the server's "now" (pinned by FIXTURES_NOW in fixtures mode)
    │   ├── sync.ts            recordSync / getSourceStatuses: the shell's out-of-date notice
    │   ├── account/           per-user data registry for export and account deletion (incl. the student's
    │   │                      own rows in the hackathon-era collections)
    │   ├── catalog/ programs/ rmp/ feeds/ content/   the live course catalog, Acalog majors and minors,
    │   │                      ratings, campus feeds and curated content
    │   ├── plan/              the plan service: items, the requirement tracker, conflicts, the WebTree list,
    │   │                      deadlines, summers
    │   ├── syllabi/ moodle/   deadlines from a pasted syllabus; the Moodle calendar import
    │   ├── today/             what the Today page shows
    │   ├── calendar-file/     the .ics download (GET /api/plan/calendar)
    │   ├── ai/                the AI layer: access and consent, quotas and the daily budget, the shared
    │   │                      cache, prompts, output checks, the mock provider
    │   └── search/            global search over pluggable providers
    ├── components/ui/         UI primitives (Button, Card, SourceNote, CourseCode, Dialog, ...)
    ├── components/app/        AppShell: TopBar, Sidebar, source notice, BottomTabs, theme, user menu
    ├── lib/                   shared (client + server): term, sources, routes, flags, format, event-location
    │   ├── types/             zod schemas + types for catalog, plan, feeds, content, ratings, AI
    │   └── api/               one contract per route (method, path, auth, schemas) + a typed client
    ├── models/                Mongoose models (new collections; models/legacy/ is read-only)
    ├── docs/CONTRACTS.md      the frozen contracts in one page
    ├── types/                 type augmentation (next-auth)
    └── tests/                 Vitest unit/integration tests; tests/e2e = Playwright;
                               tests/fixtures/external = recorded upstream responses
```

### Contracts

Shared interfaces are frozen and documented in [`frontend/docs/CONTRACTS.md`](frontend/docs/CONTRACTS.md):
term rules (`lib/term.ts`), sources (`lib/sources.ts`), domain types (`lib/types/*`), route contracts
(`lib/api/*`, served with `defineRoute` and called with `callApi`), `fetchExternal`, `recordSync`, the account
data registry, feature flags and the service signatures. Outside services are reached only through
`fetchExternal` (ESLint forbids raw `fetch` in `server/`, `lib/` and `app/api/`); with `EXTERNAL_MODE=fixtures`
(tests, e2e, CI) it serves `frontend/tests/fixtures/external` and never touches the network. Server code reads
"now" from `server/clock.ts`, which tests and e2e pin to the fixtures' day with `FIXTURES_NOW`.

---

## Design system (classic MakeItSo, Davidson colours)

The look is the classic MakeItSo type with Davidson's official colours (the owner's decision of 2026-10-25,
which replaced the earlier "Lakeside" palette): a white ground, Davidson Black (#0F1012) text, cool grey
structure and Davidson Red (#D42121, PMS 3546 C) as the one accent, from the College's Marketing Toolbox.
Red marks exactly four things: the one primary action on a screen, the current page (a red bar beside the nav
item, not only a tint), selection, and "now". Text links are near-black and underlined, never red. Since red is
the accent, urgency and danger never rely on colour: the now pill has a clock icon beside the time, an item due
today an alarm icon and its words, errors an icon, and destructive buttons are outlined (crimson, never a red
fill) with a trash icon and words, and ask first. Planned work and the next term are never red, and courses in
progress keep their course colour; only this term's own marks (its "now" label, its credits on the progress bar,
a requirement it fills) are red, as "now". Focus rings are Lake Blue, never red.

- **Tokens** live in `frontend/app/globals.css` as CSS variables for light and dark. With no `data-theme` on
  `<html>` the theme follows the system; the toggle stores an explicit choice in `localStorage` (`mis-theme`),
  and a small inline script applies it before first paint. Tailwind 4 is configured in that CSS file (`@theme`);
  there is no `tailwind.config.ts`.
- **Use tokens only**: `bg-surface`, `text-fg-2`, `border-line`, `bg-primary-fill`, `text-urgent`,
  `bg-course-pine-wash`... Tailwind's default palette, type scale, radii and shadows are switched off.
  `tests/design/no-raw-colors.test.ts` fails on raw hex/rgb colours, palette classes (`bg-red-500`) or dynamically
  built class names in `app/`, `components/` and `lib/`. `tests/design/tokens.test.ts` checks WCAG AA contrast for
  every token pair in both themes.
- **Links and states**: text links use the `link` utility (Davidson Black, a grey underline that darkens on
  hover); the current sidebar item and phone tab carry a bar in `--nav-mark`; field errors use `<FieldError>`
  and inline messages `<Notice>` (icon + words); a list with an add button on every row uses
  `emphasis="secondary"`, and a page's other buttons are `variant="secondary"`, so a screen keeps one red button
  (the UI budgets in `tests/e2e/ux` fail on a second).
- **Type**: Inter for UI and body; Playfair Display bold (`font-display`) for the wordmark, page titles and card
  and section titles only; IBM Plex Mono (`font-mono`) only for course codes, CRNs and the verification code.
  All three are self-hosted from the `@fontsource` packages through `next/font/local`, so the build needs no
  network and the browser never calls Google. Sizes `text-xs` (12px, the floor) to `text-2xl`
  (32px), plus `text-3xl` (44px) for big numbers.
- **Breakpoints**: `md` = 720px (bottom tabs below, sidebar above), `lg` = 900px (two content columns), `xl` =
  1180px (full 240px sidebar; a 96px rail of icons with their labels between 720 and 1180px).
- **Navigation**: five top-level sections everywhere, in this order: Today, Courses, My plan, Careers, Events
  (the phone tabs, the rail, the sidebar). The full sidebar nests Syllabi under My plan and Alumni under Careers,
  indented and always shown; on a nested page the child is current and its parent carries the red bar too. The
  rail and the tabs show the five parents only (a nested page highlights its parent), and My plan and Careers
  link to Syllabi and Alumni from their page headers. ⌘K's Pages lists all seven.
- **Course colours** come from the department (`lib/course-color.ts`); the code is always printed next to the colour.
- **Provenance** (quiet labels, minimal repetition; ids in `lib/sources.ts`, components in
  `components/ui/source-tag.tsx`): no boxed tags. A single-source list says its source once, in one quiet line
  (`<SourceLine>`: "Course schedule · seats as of Oct 28, 12:00 PM"); a mixed list says it in each row's meta line
  (`<SourceNote>`: "via Registrar", "via Moodle"), once per run of rows from one source, and only where it is not
  obvious (the student's own deadlines say nothing; a syllabus deadline says "From your syllabus"). Every item still
  carries `data-source` and "Source: …" for screen readers, and every AI output shows `<AiChip>` ("AI · verify with
  your advisor"). docs/CONTRACTS.md ("Look") has the rule; `expectAllAttributed` checks it.

---

## Local development

Requirements: **Node.js 24** (see `.nvmrc`; `nvm use` picks it up; Node 22.12+ also works), npm, and a MongoDB you can reach (a local
`mongod`, Docker `mongo:8`, or a free MongoDB Atlas cluster).

```bash
git clone https://github.com/Hades-c/MakeItSo
cd MakeItSo/frontend
npm ci
cp .env.example .env.local   # then fill in the values below
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) and create an account: sign-up takes an @davidson.edu address,
and with the development default `MAIL_PROVIDER=console` the verification code is printed in the server log.

**First data.** A new database fills as pages are opened: a term's course schedule on its first read, the campus
feeds when Today or Events is opened, and majors and minors from a checked-in snapshot. Two things arrive only with
the scheduled jobs (see "Deploying to Vercel"): the RateMyProfessors roster, and the backfill of past terms that
"Other terms" on a course page reads.
Locally, set `CRON_SECRET` in `.env.local` and call them once by hand:

```bash
curl -H "Authorization: Bearer $CRON_SECRET" http://localhost:3000/api/cron/rmp
curl -H "Authorization: Bearer $CRON_SECRET" http://localhost:3000/api/cron/catalog
```

### Environment variables

Set these in `frontend/.env.local` locally, or in the Vercel project settings. None of them are needed to
**build**; they are validated on first use at runtime (`server/env.ts`), with an error that names what is missing.

| Variable                 | Required     | Description                                                                                                    |
| ------------------------ | ------------ | -------------------------------------------------------------------------------------------------------------- |
| `MONGODB_URI`            | yes          | MongoDB connection string, e.g. `mongodb://127.0.0.1:27017/makeitso` or `mongodb+srv://…`                      |
| `NEXTAUTH_SECRET`        | yes          | Session signing secret: `openssl rand -base64 32`. In production ≥ 32 characters, not the placeholder          |
| `NEXTAUTH_URL`           | yes\*        | Public URL of the app, e.g. `http://localhost:3000`. \*Optional on Vercel                                      |
| `APP_ORIGIN`             | production   | Public origin checked against the `Origin` of every POST/PUT/PATCH/DELETE (not needed on Vercel previews)      |
| `ANTHROPIC_API_KEY`      | for AI       | Anthropic API key, used by AI features when `AI_PROVIDER=anthropic`                                            |
| `AI_PROVIDER`            | no           | `anthropic` (default) or `mock` (tests and e2e, answers as model `mock`; rejected on Vercel production)        |
| `AI_ENABLED`             | no           | All AI features on/off. Default `true` (AI also needs a verified @davidson.edu account and consent)            |
| `AI_DAILY_TOKEN_BUDGET`  | no           | Tokens per day across all users before AI pauses. Default `2000000`                                            |
| `AI_ALLOW_UNVERIFIED`    | no           | Temporary (remove once mail works): `true` lets unverified @davidson.edu accounts use AI. Default `false`      |
| `MAIL_PROVIDER`          | no           | `none`, `console` (codes in the server log; dev/test default) or `resend`. Default `none` in production        |
| `MAIL_API_KEY`           | for `resend` | Mail provider API key                                                                                          |
| `MAIL_FROM`              | for `resend` | Sender, e.g. `MakeItSo <noreply@example.org>`                                                                  |
| `SUPPORT_EMAIL`          | no           | Contact address (an inbox somebody reads) for every contact link. Default: unset, the GitHub page              |
| `CRON_SECRET`            | for cron     | Bearer secret Vercel Cron sends (≥ 16 characters). Cron routes answer 503 without it                           |
| `ADMIN_EMAILS`           | no           | Comma-separated addresses allowed on admin routes (with a verified mailbox)                                    |
| `EXTERNAL_MODE`          | no           | `live` (default) or `fixtures` (serve `tests/fixtures/external`; tests, e2e, CI)                               |
| `FIXTURES_NOW`           | tests only   | With `fixtures`: pins server "now" (`server/clock.ts`); vitest and e2e use `2026-09-30T12:00:00-04:00`         |
| `RATE_LIMITS`            | tests only   | `on` (default) or `off` (skip rate limits; needs `EXTERNAL_MODE=fixtures`; the e2e server sets it)             |
| `FEATURE_CAREERS`        | no           | Careers pages on/off. Default `true`                                                                           |
| `FEATURE_EVENTS`         | no           | Events page and feeds on/off. Default `true`                                                                   |
| `FEATURE_ALUMNI`         | no           | Alumni directory on/off. Default `true` (off: career pages link the alumni channels Davidson's pages point to) |
| `FEATURE_ALUMNI_PREVIEW` | no           | Alumni directory concept (fictional sample profiles, `/alumni/preview`) on/off. Default `true`                 |
| `FEATURE_ROADMAP`        | no           | "What Davidson's support would add" (`/proposed`: live beside proposed, words only) on/off. Default `false`    |
| `APP_TIMEZONE`           | no           | IANA time zone for "today" logic. Default `America/New_York`                                                   |
| `RMP_ENABLED`            | no           | RateMyProfessors ratings on/off. Default `true`                                                                |
| `RMP_SUMMARIES_ENABLED`  | no           | AI summaries of RateMyProfessors reviews on/off. Default `false` (owner opt-in)                                |
| `MOODLE_IMPORT_ENABLED`  | no           | Moodle calendar import on /syllabi on/off. Default `true` (off: no connecting or syncing)                      |
| `MOODLE_FEED_KEY`        | no           | Key (≥ 32 characters) for the encrypted Moodle calendar URLs. Default: derived from `NEXTAUTH_SECRET`          |

**Moodle calendar import.** On /syllabi a student can paste the calendar URL Moodle gives them (Calendar → Import or
export calendars → Export calendar → All courses, Recent and next 60 days → Get calendar URL); its due dates come in
as plan deadlines marked Moodle (`frontend/server/moodle`). That URL carries the student's Moodle token, so it is
stored encrypted (AES-256-GCM with a key derived by HKDF from `MOODLE_FEED_KEY`, or from `NEXTAUTH_SECRET` when it is
unset), never logged and never sent back to the browser. Set `MOODLE_FEED_KEY` (`openssl rand -base64 32`) to be able
to rotate `NEXTAUTH_SECRET` without touching the Moodle links. Changing whichever key is in use makes every saved link
unreadable: those students are asked to paste their calendar URL again, and their imported deadlines stay until then.
Syncs happen on connect, on "Sync now" and when the student opens Today or /syllabi six hours after the last one (no
cron). `MOODLE_IMPORT_ENABLED=false` turns it off without deleting anything.

`AI_ALLOW_UNVERIFIED` exists only while email verification cannot work in production (no mail provider). With it
on, an @davidson.edu account that has not verified its address may use AI after consenting (18+ attestation
included); cold-email drafts and the alumni network stay verified-only, legacy non-Davidson accounts stay locked,
quotas and the daily token budget are unchanged, and "Report this" from an unverified account never hides a shared
answer (`frontend/server/ai/access.ts`, `frontend/docs/CONTRACTS.md`). When the switch is removed, that report rule
stays: reports kept from unverified accounts must go on not counting (CONTRACTS.md, "Removing the switch").

**Cost risk while it is on**: the per-student quotas (20 generations a day) then limit addresses nobody has proven
they own. Sign-up sends no mail, accepts any @davidson.edu address and allows 5 accounts an hour per IP, so each
throwaway account gets its own quota, and `AI_DAILY_TOKEN_BUDGET` (input, output and cache tokens of everyone) is
the only real cost limit. A handful of such accounts can use up the whole budget (one plan-suggestions or
career-plan model call may use up to 12,000 output tokens), which costs the full budget that day and shows "AI is
paused for today" to every student until midnight in Davidson. Set the budget to what you are willing to spend in a
day, and keep the Anthropic workspace's spend limit, while the switch is on.

Production (`next start` and every Vercel deployment) also checks that the Vercel production environment does not
use `AI_PROVIDER=mock`, `EXTERNAL_MODE=fixtures`, the console mailer or `FIXTURES_NOW`, and `RATE_LIMITS=off` is
refused anywhere without `EXTERNAL_MODE=fixtures`. A bad value fails the request that needs it with a 500 and a
server log naming the variable; it never fails the build.

### Scripts (run in `frontend/`)

| Command              | What it does                                                                     |
| -------------------- | -------------------------------------------------------------------------------- |
| `npm run dev`        | Development server on port 3000                                                  |
| `npm run build`      | Production build (needs no environment variables)                                |
| `npm run check:css`  | After a build: no font size below 12px, and CSS under 80 KB gzipped              |
| `npm run check:js`   | After a build: first-load JS of the key pages under 200 KB gzipped (see below)   |
| `npm start`          | Serve the production build                                                       |
| `npm run typecheck`  | Generate Next.js route types, then `tsc --noEmit`                                |
| `npm run lint`       | ESLint 9 (flat config: `eslint.config.mjs`)                                      |
| `npm run format`     | Prettier (with the Tailwind class sorter); `npm run format:check` to verify only |
| `npm test`           | Vitest unit + integration tests (`tests/**/*.test.ts[x]`)                        |
| `npm run test:watch` | The same tests in watch mode                                                     |
| `npm run test:e2e`   | Playwright end-to-end tests against `next build && next start -p 3210`           |
| `npm run test:ux`    | Only the UI budgets (`tests/e2e/ux`): target-versus-actual tables, axe, overflow |

**JS budget.** `npm run check:js` (`scripts/check-built-js.mjs`) reads the build's own bundle statistics and fails
when the first-load JavaScript of /today, /courses, /courses/[term]/[code] or /plan is over 200 KB gzipped. /plan is
the largest of the four at about 188 KB (Nov 30, 2026); the temporary ceiling of 201 KB it had in that script is
gone, so a key page over the budget fails the check.

**Operations scripts** (in `frontend/scripts`, run by hand by the owners, never by CI; each file's header has the
exact command and what it writes):

- `migrate-plans.ts`: optional bulk conversion of hackathon-era plans; a dry run unless `--apply` is given.
- `flag-legacy-accounts.ts`: marks accounts created before a cutoff date as legacy; a dry run unless `--apply`.
- `ai-smoke.ts`: one real request per AI feature against the Claude API (costs tokens; `--dry-run` sends nothing).
- `rmp-tags-smoke.ts`: a few read-only requests to RateMyProfessors to check its tag list; stores nothing.

### Tests

- **Unit and integration** (`npm test`): server modules are tested directly; database tests use
  [mongodb-memory-server](https://github.com/typegoose/mongodb-memory-server) via `tests/helpers/db.ts`, so no
  MongoDB setup is needed. The first run downloads a `mongod` binary (about 100 MB) into the local cache.
  Tests run with `EXTERNAL_MODE=fixtures` and `FIXTURES_NOW=2026-09-30T12:00:00-04:00`, and any real network
  call from a test fails.
- **End-to-end** (`npm run test:e2e`): builds the app, then `tests/e2e/serve.mjs` starts an in-memory MongoDB and
  `next start` on port 3210 with `AI_PROVIDER=mock`, `EXTERNAL_MODE=fixtures`, `FIXTURES_NOW`, `RATE_LIMITS=off`
  and a throwaway secret; the server process blocks any outbound fetch to a non-local host. Install the browser once with
  `npx playwright install chromium`. Set `E2E_SKIP_BUILD=1` to reuse an existing build, `E2E_MONGODB_URI` to use
  your own database, or `PW_CHROMIUM_EXECUTABLE` to use a Chromium you already have.
- **UI budgets** (`tests/e2e/ux`, part of `test:e2e`; `npm run test:ux` alone): a seeded junior's pages measured at
  390, 768, 1024 and 1440 px against the UI-simplification targets (height, words, type, red, rail labels, tap
  targets, focus behind fixed bars, h2 order, provenance in words). It prints a table per page (and writes it to
  the CI job summary). Misses are warnings; axe serious/critical findings, sideways scrolling at 390, the budgets
  of landed items and an h2 order that differs from screen order fail. The pages whose h2 order is out today are
  listed in `tests/e2e/ux/h2-order-baseline.ts` (`H2_ORDER_WARN_ONLY`, each with the item that fixes it) and only
  warn; once one reads in order it passes with a note to remove its entry, which makes it fail on the next
  mismatch.

CI (`.github/workflows/ci.yml`) runs all of the above on every pull request, on pushes to `main` and once a day on
`main` (so a failure that needs no commit, such as a fixture date the calendar has passed, shows within a day):
typecheck, lint, the format check, the unit tests, the build, `check:css`, `check:js` and then the end-to-end
tests. `npm audit --omit=dev --audit-level=high` runs beside it as a job of its own: a new high or critical
advisory in a production dependency fails that check alone, and the tests still run. It needs no secrets.

**Known dev-only advisories.** The production audit (`npm audit --omit=dev`) reports nothing. A full `npm audit`
(dev dependencies included, last read 2026-11-30) reports two packages that never ship to users and never see request input:
`follow-redirects` 1.16.1 ([GHSA-mrwp-f3q8-3g9p](https://github.com/advisories/GHSA-mrwp-f3q8-3g9p), high), which
`mongodb-memory-server` uses only to download the tests' `mongod` binary, and `minimatch` 10.2.6
([GHSA-g3hv-75wg-m249](https://github.com/advisories/GHSA-g3hv-75wg-m249), moderate) under `typescript-eslint`,
which runs at lint time on this repository's own files. `npm audit fix` resolves both inside the current ranges
(lockfile only). It has not been run yet because it moves the linter's parser and the test database's downloader:
do it as a change of its own with a full CI run.

---

## Deploying to Vercel

1. Import the repository at [vercel.com/new](https://vercel.com/new).
2. Set **Root Directory** to `frontend`. Vercel picks Node.js 24, the newest major allowed by
   `engines.node` (`>=22.12 <25`) in `package.json`.
3. Add the environment variables `MONGODB_URI`, `NEXTAUTH_SECRET`, `APP_ORIGIN`, `CRON_SECRET` and
   `ANTHROPIC_API_KEY` (and `NEXTAUTH_URL` if you use a custom domain).
4. Deploy.

Scheduled jobs live in `frontend/vercel.json` (the Root Directory's config; the repository-root `vercel.json` is not
read when the Root Directory is `frontend`). Vercel Cron calls each route with `Authorization: Bearer $CRON_SECRET`,
so `CRON_SECRET` must be set in Production. The schedules are Hobby-plan safe (at most daily); reads also refresh
stale data in the background, so the jobs only keep data warm. On the Pro plan you can raise the feeds job to every
30 minutes.

| Route                | Schedule (UTC) | Job                                                                                                      |
| -------------------- | -------------- | -------------------------------------------------------------------------------------------------------- |
| `/api/cron/feeds`    | daily 10:23    | campus feeds (WildcatSync, Hurt Hub…)                                                                    |
| `/api/cron/rmp`      | daily 07:17    | RateMyProfessors: the roster (weekly: skipped while under 6 days old), then tag counts (up to 4 minutes) |
| `/api/cron/catalog`  | daily 07:13    | course schedule: the terms list, past terms and the first-run backfill from Fall 2022 (up to 5 minutes)  |
| `/api/cron/programs` | Mondays 06:23  | majors and minors from the Acalog catalog                                                                |

The current and registration terms also refresh in the background on reads (every 15 minutes), so the catalog job
matters most for past terms: "Other terms" availability and the first ingest of a new deployment.

Two more cron routes exist and are **not scheduled**: `/api/cron/ai` (fills the shared course "About" summaries of
the registration term) and `/api/cron/ai/professor-summaries` (the review summaries behind `RMP_SUMMARIES_ENABLED`).
They run only when someone calls them with the cron bearer. Until `/api/cron/ai` has run, the first student to open
a course's "About" panel generates it, which counts against that student's daily AI allowance.

Production: https://make-it-so.vercel.app
