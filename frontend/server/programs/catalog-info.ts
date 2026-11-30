import "server-only";

/**
 * The Acalog catalog MakeItSo reads (PLAN §5 "Majors", §6.1 W1b). One catalog is pinned on purpose: requirements
 * depend on the catalog year, so moving to the next year's catalog is a deliberate change here, not something the
 * weekly sync decides.
 *
 * Source: https://catalog.davidson.edu/widget-api/catalog/4 → `{"id": 4, "legacy-id": 28, "name": "2026-2027
 * Catalog", "published": true}`, checked 2026-09-30. `legacy-id` is the `catoid` of the public catalog pages
 * (https://catalog.davidson.edu/preview_program.php?catoid=28&poid=<program legacy-id>).
 */
export const ACALOG_CATALOG = {
  id: 4,
  legacyId: 28,
  /** Same form as AcademicProgram.catalogYear ("YYYY-YYYY"). */
  year: "2026-2027",
} as const;

export const ACALOG_ORIGIN = "https://catalog.davidson.edu";

/** Page size used for the program list: the whole catalog fits in one page (52 programs on 2026-09-30). */
export const PROGRAM_LIST_PAGE_SIZE = 100;
/** At most this many list pages are read (a catalog of more than 500 programs is not Davidson's). */
export const PROGRAM_LIST_MAX_PAGES = 5;

/**
 * A program list with fewer entries than this is treated as a failed ingest (the 2026-2027 catalog lists 52), and
 * the last good copy is kept (PLAN §6.1 W1b).
 */
export const MIN_PROGRAM_COUNT = 45;

/**
 * A list that would stop listing more than this share of the programs we have is refused as a failed ingest too
 * (Acalog hiding programs by mistake), even when enough remain.
 */
export const MAX_LIST_DROP_SHARE = 0.2;

/** Program pages (requirement text) are cached this long before a read refreshes them (PLAN §6.1 W1b). */
export const PROGRAM_DETAIL_TTL_MS = 7 * 24 * 60 * 60_000;

/**
 * After a failed page read, requests do not ask Acalog again for this long: they get the stale copy, or a 503 with
 * Retry-After (so an outage or a WAF challenge is not retried on every request).
 */
export const PROGRAM_DETAIL_RETRY_MS = 30 * 60_000;

/**
 * The weekly sync reads changed program pages one at a time, never in parallel. catalog.davidson.edu/robots.txt
 * asks every crawler for `crawl-delay: 120` (fetched 2026-11-30); the widget API is not disallowed. One request at
 * a time is the gentlest this job can be inside one 60 s function: the full 120 s delay needs a different design
 * (a queue across runs) and the Registrar's word on an acceptable rate, which the owners have not asked for yet.
 *
 * The run's time limit does not depend on this number (tests/programs/sync.test.ts): no page read starts after
 * SYNC_DETAIL_BUDGET_MS and each read ends within fetchExternal's 8 s timeout, so a run ends by 40 s + 8 s, inside
 * the route's 60 s (app/api/cron/programs/route.ts maxDuration). What it changes is how many pages one run reads:
 * at about 1.3 s a page (one page timed on 2026-11-30) roughly 30 of the 51, so the first read of a new catalog
 * takes two weekly runs, or the pages are read when a student first opens them (getProgram). A normal week has
 * only the few pages whose `modified` stamp moved.
 */
export const SYNC_DETAIL_CONCURRENCY = 1;
/** The sync starts no new page fetch after this long (the rest load lazily or on the next run). */
export const SYNC_DETAIL_BUDGET_MS = 40_000;

export function programListUrl(page?: number): string {
  const params = new URLSearchParams();
  if (page !== undefined && page > 1) params.set("page", String(page));
  params.set("page-size", String(PROGRAM_LIST_PAGE_SIZE));
  return `${ACALOG_ORIGIN}/widget-api/catalog/${ACALOG_CATALOG.id}/programs?${params.toString()}`;
}

export function programDetailUrl(acalogId: number): string {
  return `${ACALOG_ORIGIN}/widget-api/catalog/${ACALOG_CATALOG.id}/program/${acalogId}`;
}

/**
 * The public catalog page of a program (what students open to read the official text). Without a legacy id there
 * is no stable program URL, so the catalog's "Academic Fields" index (navoid 1340 on the catalog home page,
 * checked 2026-09-30) is the honest fallback.
 */
export function programPublicUrl(legacyId: number | null): string {
  if (legacyId === null) {
    return `${ACALOG_ORIGIN}/content.php?catoid=${ACALOG_CATALOG.legacyId}&navoid=1340`;
  }
  return `${ACALOG_ORIGIN}/preview_program.php?catoid=${ACALOG_CATALOG.legacyId}&poid=${legacyId}`;
}
