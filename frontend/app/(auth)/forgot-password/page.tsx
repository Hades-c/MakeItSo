import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { AuthCard } from "@/app/(auth)/_components/auth-card";
import { FormAlert } from "@/app/(auth)/_components/form-alert";
import { SupportLink } from "@/app/(auth)/_components/support-link";
import { STANDALONE_LINK } from "@/app/(auth)/_lib/styles";
import { routes } from "@/lib/routes";
import { isMailAvailable } from "@/server/auth/mailer";
import { loadSupportContact } from "@/server/support";
import { ForgotPasswordForm } from "./_components/forgot-password-form";

export const metadata: Metadata = { title: "Forgot password" };

/**
 * /forgot-password: with a mail provider, a reset link and code by e-mail (server/auth/password-reset.ts; the
 * link opens this page with #token=…, which the form reads in the browser); without one,
 * how to reach the maintainers (nobody can prove they own an address without mail, so there is no self-service
 * reset until the owner configures a provider): the published contact address when there is one (SUPPORT_EMAIL),
 * else the project's public GitHub page, with the warning not to post private details there.
 */
export default async function ForgotPasswordPage() {
  // The mail provider is runtime configuration: never decide it at build time.
  await connection();
  if (isMailAvailable()) return <ForgotPasswordForm />;
  const contact = loadSupportContact();
  return (
    <AuthCard
      title="Forgot your password?"
      description="Password reset by email is not available yet."
      footer={
        <Link href={routes.login()} className={STANDALONE_LINK}>
          Back to sign in
        </Link>
      }
    >
      <div className="flex flex-col gap-4 text-sm text-fg-2">
        <FormAlert tone="info" title="Contact the maintainers">
          {contact.kind === "email" ? (
            <p>
              MakeItSo cannot email you a reset code yet. Write to the people who run it at{" "}
              <SupportLink contact={contact} />, from the email address your account uses if you
              can.
            </p>
          ) : (
            <p>
              MakeItSo cannot email you a reset code yet. Reach the people who run it through{" "}
              <SupportLink contact={contact} /> and say which email address your account uses.
            </p>
          )}
        </FormAlert>
        {contact.kind === "email" ? (
          <p>Never share your password (MakeItSo or Davidson) with anyone, in an email either.</p>
        ) : (
          <p>
            Never share your password (MakeItSo or Davidson) with anyone, and do not post your email
            address in a public issue: ask for a private way to get in touch instead.
          </p>
        )}
      </div>
    </AuthCard>
  );
}
