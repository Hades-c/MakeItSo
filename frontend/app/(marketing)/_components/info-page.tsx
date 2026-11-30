import type * as React from "react";
import Link from "next/link";
import { FooterLinks } from "@/app/(marketing)/_components/footer-links";
import { Wordmark } from "@/components/app/wordmark";
import { Button } from "@/components/ui/button";
import { routes } from "@/lib/routes";
import { cn } from "@/lib/utils";
import "./print-light.css";

/**
 * The frame of a public information page (the privacy notice's look: the wordmark and Sign in above, one readable
 * column, the public footer below) and its sections. Server components only: these pages add no client JavaScript.
 *
 * - `InfoPage`: `eyebrow` is the small line above the h1 ("Last updated …"), `lead` the paragraph under it.
 *   On paper the Sign in button and the footer links are left out and the page prints in the light look
 *   (./print-light.css, switched on by `data-print-light`).
 * - `InfoSection`: one titled part, with the same text styles as the notice's own sections (`b` is the emphasis,
 *   `ul` a bulleted list unless `plainLists`). The privacy notice uses it too.
 *
 * The footer says what every public page says, in the same words as the pages' own text: an independent student
 * project, not a Davidson College service. Never "not an official Davidson College service", which can be read
 * as an unofficial one.
 */
export function InfoPage({
  eyebrow,
  title,
  lead,
  wide = false,
  children,
}: {
  eyebrow?: React.ReactNode;
  title: string;
  lead?: React.ReactNode;
  /** A wider column for pages that are lists, not prose (/sources). */
  wide?: boolean;
  children: React.ReactNode;
}) {
  const column = wide ? "max-w-5xl" : "max-w-3xl";
  return (
    <div className="min-h-dvh bg-bg" data-print-light="">
      <header className="border-b border-line bg-surface">
        <div
          className={cn(
            "mx-auto flex h-16 items-center justify-between gap-3 px-4 md:px-6",
            column,
          )}
        >
          <Link
            href={routes.home()}
            aria-label="MakeItSo home"
            className="-m-1 inline-flex min-h-11 items-center rounded-md p-1"
          >
            <Wordmark />
          </Link>
          <Button asChild variant="ghost" className="print:hidden">
            <Link href={routes.login()}>Sign in</Link>
          </Button>
        </div>
      </header>

      <main className={cn("mx-auto px-4 py-10 md:px-6 md:py-14 print:py-6", column)}>
        {eyebrow ? (
          <p className="mb-3 text-xs font-medium tracking-label text-fg-3 uppercase">{eyebrow}</p>
        ) : null}
        <h1 className="font-display text-xl font-strong text-fg md:text-2xl">{title}</h1>
        {lead ? (
          <div className="mt-4 flex max-w-3xl flex-col gap-3 text-base text-fg-2 md:text-lg [&_b]:font-semibold [&_b]:text-fg">
            {lead}
          </div>
        ) : null}
        <div className="mt-10 flex flex-col gap-10 print:mt-6 print:gap-6">{children}</div>
      </main>

      <footer className="border-t border-line">
        <div
          className={cn("mx-auto flex flex-col gap-2 px-4 py-6 text-xs text-fg-3 md:px-6", column)}
        >
          <span>An independent student project, not a Davidson College service.</span>
          <FooterLinks />
        </div>
      </footer>
    </div>
  );
}

export function InfoSection({
  id,
  title,
  plainLists = false,
  children,
}: {
  id: string;
  title: string;
  /** The section's lists are not prose bullets: they bring their own layout (the rows of /sources). */
  plainLists?: boolean;
  children: React.ReactNode;
}) {
  return (
    <section aria-labelledby={id} className="border-t border-line pt-6">
      <h2 id={id} className="font-display text-lg font-strong tracking-title text-fg md:text-xl">
        {title}
      </h2>
      <div
        className={cn(
          "mt-3 flex flex-col gap-3 text-base text-fg-2 [&_b]:font-semibold [&_b]:text-fg",
          !plainLists && "[&_li]:mt-1.5 [&_ul]:list-disc [&_ul]:pl-5",
        )}
      >
        {children}
      </div>
    </section>
  );
}
