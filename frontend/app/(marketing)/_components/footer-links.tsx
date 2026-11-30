import Link from "next/link";
import { publicPages } from "@/app/(marketing)/_lib/pages";
import { routes } from "@/lib/routes";
import { cn } from "@/lib/utils";

/**
 * The public footer's links: the privacy notice and the two information pages (../_lib/pages.ts), each by its one
 * name. A server component, in the footer of the landing page, the privacy notice and the information pages; it
 * is not printed. Each link is a 44px target on a phone.
 */
const LINKS = [
  { href: routes.privacy(), label: "Privacy" },
  { href: publicPages.sources.href, label: publicPages.sources.title },
  { href: publicPages.staff.href, label: publicPages.staff.title },
] as const;

export function FooterLinks({ className }: { className?: string }) {
  return (
    <nav aria-label="About MakeItSo" className={cn("print:hidden", className)}>
      <ul className="flex flex-col md:flex-row md:flex-wrap md:gap-x-5">
        {LINKS.map((link) => (
          <li key={link.href}>
            <Link
              href={link.href}
              className="inline-flex min-h-11 items-center link md:min-h-0 md:py-1"
            >
              {link.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
