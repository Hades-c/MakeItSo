/**
 * The public information pages beside the privacy notice: where each lives and what it is called. One name per
 * page: the h1, the browser title and every link to the page say `title`.
 *
 *   /sources            where MakeItSo's information comes from: every source, how and how often it is read, when
 *                       it last succeeded, and the office listings in short
 *   /sources/<office>   everything MakeItSo says about one Davidson office, word for word, to print alone
 *   /staff              for Davidson faculty and staff: what MakeItSo is and is not, corrections, accessibility
 *
 * These hrefs are NOT in lib/routes.ts on purpose: that module is in the client bundle of every hub page, and
 * /plan's first-load JavaScript has no room left (scripts/check-built-js.mjs). Only server components link these
 * pages (the public footers, the privacy notice), so the builders stay in a module no client island imports.
 * They are not hub sections either: nothing here belongs in the sidebar, the tabs or ⌘K.
 */
export const publicPages = {
  sources: {
    href: "/sources",
    title: "Where MakeItSo’s information comes from",
  },
  staff: {
    href: "/staff",
    title: "For Davidson faculty and staff",
  },
} as const;

/** One office's full listing: /sources/matthews-center. */
export function officeListingHref(officeSlug: string): string {
  return `${publicPages.sources.href}/${encodeURIComponent(officeSlug)}`;
}

/** The part of /sources that lists the offices (the way back from one office's listing). */
export const OFFICES_SECTION_ID = "offices";
