"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ShieldCheck } from "lucide-react";
import { FormAlert } from "@/app/(auth)/_components/form-alert";
import { AiChip } from "@/components/ui/ai-chip";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { FieldError, SuccessStatus } from "@/components/ui/field";
import { Label } from "@/components/ui/label";
import { callApi } from "@/lib/api/client";
import { authExtraEndpoints } from "@/lib/api/endpoints";
import { formatMediumDate } from "@/lib/format";
import { queryString, routes } from "@/lib/routes";
import { verifiedOnlyMessage } from "@/lib/types/ai-constants";
import { describeFailure } from "../_lib/errors";

/**
 * AI features are opt-in per student (PLAN §1 "AI"): this panel is the consent notice (what is sent, that it goes
 * to Anthropic, what is never sent: the same features and items as /privacy#ai lists for the same switches, see
 * server/ai/payloads.ts; the career features only while Careers is on, cold-email drafts and what they send only
 * while the alumni directory is on), the 18+ attestation (until the owner decides on minors) and the on/off switch,
 * through W3's dedicated endpoint (PUT/DELETE /api/profile/ai-consent). Nothing is optimistic here: the state
 * shown is the server's answer. Any signed-in student may give consent; it alone does not open AI: the feature
 * must be on for MakeItSo and the account a verified @davidson.edu one (while the temporary AI_ALLOW_UNVERIFIED
 * switch is on, any @davidson.edu one, though cold-email drafts still need a verified address), and the panel says
 * what is missing (with a link to /verify only for a Davidson address while a mail provider can send the code).
 * After turning AI on or off, focus moves to the button that replaced the one pressed.
 */

const ATTEST_ID = "ai-adult-attest";
const ATTEST_MESSAGE = "Confirm that you are 18 or older to turn on AI features.";
/** An unverified @davidson.edu account while AI works without verifying (aiOpenWithoutVerifying). */
const AI_OPEN_UNVERIFIED_NOTE =
  "For now, AI features work before your @davidson.edu address is verified.";
/** Added while the alumni directory is on: what still needs a verified address. */
const ALUMNI_STILL_VERIFIED_NOTE =
  "Cold-email drafts and the alumni network still need a verified address.";

export interface AiConsentPanelProps {
  aiConsentAt: string | null;
  adultAttestedAt: string | null;
  /** AI_ENABLED for the whole app. */
  aiEnabled: boolean;
  verifiedDavidson: boolean;
  /** Verified for AI as the routes decide it (server/ai/access.ts isAiVerified); default verifiedDavidson. */
  aiVerified?: boolean;
  /** The temporary AI_ALLOW_UNVERIFIED switch: decides the rule the lock notice states. */
  allowUnverifiedAi?: boolean;
  /**
   * server/ai/access.ts aiOpenWithoutVerifying: the switch with AI on and set up. Only then does the panel say AI
   * works before the address is verified (default false).
   */
  aiOpenWithoutVerifying?: boolean;
  davidson: boolean;
  /** A mail provider is configured, so /verify can send a code. */
  mailAvailable: boolean;
  /** The Careers section is on (FEATURE_CAREERS): career plans and summer picks exist. Default true. */
  careersEnabled?: boolean;
  /** The alumni directory is on (FEATURE_ALUMNI): cold-email drafts exist. Default true. */
  alumniEnabled?: boolean;
  timeZone: string;
}

export function AiConsentPanel(props: AiConsentPanelProps) {
  const [consentAt, setConsentAt] = useState(props.aiConsentAt);
  const [attested, setAttested] = useState(props.adultAttestedAt !== null);
  const [attestError, setAttestError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const attestBox = useRef<HTMLButtonElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const focusToggle = useRef(false);
  const on = consentAt !== null;
  const careers = props.careersEnabled ?? true;
  const alumni = props.alumniEnabled ?? true;
  // The features that also read the goals at Davidson, as /privacy#ai names them (careerAiNames).
  const goalsUsedBy = careers
    ? alumni
      ? "career plans, summer picks and cold-email drafts"
      : "career plans and summer picks"
    : alumni
      ? "cold-email drafts"
      : null;

  // "Turn on" and "Turn off" are different buttons: after a switch, focus the one now shown.
  useEffect(() => {
    if (!focusToggle.current) return;
    focusToggle.current = false;
    toggle.current?.focus();
  }, [on]);

  async function turnOn() {
    if (busy) return;
    setError(null);
    setStatus("");
    if (!attested) {
      setAttestError(ATTEST_MESSAGE);
      attestBox.current?.focus();
      return;
    }
    setAttestError(null);
    setBusy(true);
    try {
      const { profile } = await callApi(authExtraEndpoints.grantAiConsent, {
        body: { adultAttested: true },
      });
      focusToggle.current = profile.aiConsentAt !== null;
      setConsentAt(profile.aiConsentAt);
      setStatus("AI features are on.");
    } catch (caught) {
      const failure = describeFailure(caught);
      setError(failure.issues[0]?.message ?? failure.message);
    }
    setBusy(false);
  }

  async function turnOff() {
    if (busy) return;
    setError(null);
    setStatus("");
    setBusy(true);
    try {
      const { profile } = await callApi(authExtraEndpoints.revokeAiConsent);
      focusToggle.current = profile.aiConsentAt === null;
      setConsentAt(profile.aiConsentAt);
      setAttested(profile.adultAttestedAt !== null);
      setStatus("AI features are off.");
    } catch (caught) {
      setError(describeFailure(caught).message);
    }
    setBusy(false);
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2" data-testid="ai-consent-state">
        {on ? (
          <Badge variant="success">
            <ShieldCheck aria-hidden />
            On
          </Badge>
        ) : (
          <Badge>Off</Badge>
        )}
        <span className="text-sm text-fg-2">
          {on && consentAt
            ? `You turned AI features on ${formatMediumDate(consentAt, props.timeZone)}.`
            : "AI features stay off until you turn them on."}
        </span>
      </div>

      {!props.aiEnabled ? (
        <FormAlert tone="info">
          MakeItSo&apos;s AI features are switched off for everyone right now. Your choice here
          applies when they return.
        </FormAlert>
      ) : null}
      {!props.verifiedDavidson ? (
        // Not a verified @davidson.edu account: what stays locked. With the switch on and AI working, an
        // unverified Davidson student may use AI (aiVerified) and is told only what still needs a verified address;
        // with AI off or not set up, the panel states the rule and promises nothing.
        <FormAlert tone="info">
          {(props.aiVerified ?? false) && props.aiEnabled && (props.aiOpenWithoutVerifying ?? false)
            ? `${AI_OPEN_UNVERIFIED_NOTE}${alumni ? ` ${ALUMNI_STILL_VERIFIED_NOTE}` : ""}`
            : verifiedOnlyMessage(props.allowUnverifiedAi ?? false)}{" "}
          {!props.davidson ? null : props.mailAvailable ? (
            <Link
              href={`${routes.verify()}${queryString({ next: routes.profile() })}`}
              className="inline-flex min-h-11 items-center font-semibold link md:min-h-0"
            >
              Verify your email
            </Link>
          ) : (
            "Email verification is not available yet."
          )}
        </FormAlert>
      ) : null}

      <div className="rounded-lg border border-line bg-bg p-4 text-sm text-fg-2" id="ai-notice">
        <h3 className="flex flex-wrap items-center gap-2 text-base font-strong text-fg">
          What turning them on means <AiChip />
        </h3>
        <p className="mt-2">
          MakeItSo&apos;s AI features (course summaries, plan suggestions
          {careers ? ", career plans, summer picks" : null}
          {alumni ? ", cold-email drafts" : null} and finding the deadlines in a pasted syllabus)
          use <b className="font-semibold text-fg">Claude, a model made by Anthropic</b>. When you
          use one, MakeItSo sends Anthropic only what that feature needs:
        </p>
        <ul className="mt-2 list-disc pl-5 [&>li+li]:mt-1">
          <li>course codes and public catalog information;</li>
          <li>
            the courses in your plan and the requirements they fill, your majors and minors,
            graduation year, class year and career interests
            {goalsUsedBy ? `, and for ${goalsUsedBy}, the goals at Davidson you chose` : null};
          </li>
          {alumni ? (
            <li>
              for a cold-email draft, what the alumni directory lists about the person you are
              writing to: name, class year, majors, role, organization and the date that role was
              checked;
            </li>
          ) : null}
          <li>the goal or question you type into that feature;</li>
          <li>
            on Syllabi, the syllabus text you paste with its course code and term, sent once and not
            kept.
          </li>
        </ul>
        <p className="mt-2">
          It{" "}
          <b className="font-semibold text-fg">
            never sends your name, your email address, your account id or any grades
          </b>
          . AI answers are marked &quot;AI · verify with your advisor&quot;. You can turn AI
          features off again at any time.{" "}
          <Link href={`${routes.privacy()}#ai`} className="font-semibold link">
            More in the privacy notice
          </Link>
        </p>
      </div>

      {error ? <FormAlert>{error}</FormAlert> : null}

      {on ? (
        <div>
          <Button
            ref={toggle}
            variant="secondary"
            aria-disabled={busy ? true : undefined}
            onClick={turnOff}
          >
            {busy ? "Turning off…" : "Turn off AI features"}
          </Button>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          <div className="flex flex-col gap-1.5">
            <div className="flex items-start gap-3">
              <Checkbox
                ref={attestBox}
                id={ATTEST_ID}
                checked={attested}
                aria-invalid={attestError ? true : undefined}
                aria-describedby={attestError ? `${ATTEST_ID}-error` : undefined}
                onCheckedChange={(checked) => {
                  setAttested(checked === true);
                  if (checked === true) setAttestError(null);
                }}
                className="mt-0.5"
              />
              <Label htmlFor={ATTEST_ID} className="font-normal text-fg">
                I am 18 or older
              </Label>
            </div>
            {attestError ? (
              <FieldError id={`${ATTEST_ID}-error`} role="alert">
                {attestError}
              </FieldError>
            ) : null}
          </div>
          <div>
            {/* Secondary: Save academics is the page's one red action, and consent is never pushed. */}
            <Button
              ref={toggle}
              variant="secondary"
              aria-disabled={busy ? true : undefined}
              onClick={turnOn}
            >
              {busy ? "Turning on…" : "Turn on AI features"}
            </Button>
          </div>
        </div>
      )}
      <SuccessStatus>{status}</SuccessStatus>
    </div>
  );
}
