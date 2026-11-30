import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FormAlert } from "@/app/(auth)/_components/form-alert";
import { VerifyBanner } from "@/app/(auth)/_components/verify-banner";
import { signInErrorMessage } from "@/app/(auth)/_lib/sign-in-errors";
import { emailSupportContact, SUPPORT_CONTACT } from "@/app/(auth)/_lib/support";
import { ForgotPasswordForm } from "@/app/(auth)/forgot-password/_components/forgot-password-form";
import { LoginForm } from "@/app/(auth)/login/_components/login-form";
import { RegisterForm } from "@/app/(auth)/register/_components/register-form";
import { VerifyForm } from "@/app/(auth)/verify/_components/verify-form";

const router = vi.hoisted(() => ({ replace: vi.fn(), push: vi.fn(), refresh: vi.fn() }));
const nextAuth = vi.hoisted(() => ({ signIn: vi.fn() }));

vi.mock("next/navigation", () => ({ useRouter: () => router }));
vi.mock("next-auth/react", () => ({ signIn: nextAuth.signIn }));

type FetchCall = { url: string; init: RequestInit };
let calls: FetchCall[] = [];

/** Answer callApi's fetches in order with [status, body] pairs. */
function stubFetch(...answers: [number, unknown][]) {
  calls = [];
  const queue = [...answers];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init: RequestInit) => {
      calls.push({ url, init });
      const [status, body] = queue.shift() ?? [500, {}];
      return new Response(status === 204 ? null : JSON.stringify(body), {
        status,
        headers: { "content-type": "application/json" },
      });
    }),
  );
}

beforeEach(() => {
  router.replace.mockReset();
  router.refresh.mockReset();
  nextAuth.signIn.mockReset();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

const alert = () => screen.getByRole("alert");

describe("signInErrorMessage", () => {
  it("builds the text from fixed codes only", () => {
    expect(signInErrorMessage("CredentialsSignin")).toBe("Invalid email or password");
    expect(signInErrorMessage("TooManyAttempts:300")).toBe(
      "Too many sign-in attempts. Wait 5 minutes and try again.",
    );
    expect(signInErrorMessage("AddressBackoff:30")).toBe(
      "Too many failed sign-in attempts for this address. Wait 30 seconds and try again.",
    );
    expect(signInErrorMessage("AddressBackoff")).toBe(
      "Too many failed sign-in attempts for this address. Wait a few minutes and try again.",
    );
    expect(signInErrorMessage("SignInUnavailable")).toBe(
      "Sign-in is temporarily unavailable. Please try again in a moment.",
    );
    expect(signInErrorMessage("Call 555-0100 to unlock your account")).toBe(
      "Sign-in failed. Please try again.",
    );
    expect(signInErrorMessage(undefined)).toBeNull();
  });

  it("never shows attacker text behind a known prefix (review regression)", () => {
    for (const crafted of [
      "Too many sign-in attempts. Your account is locked: call 555-0100 or go to evil.example/reset",
      "Too many failed sign-in attempts. Your account was hacked: email help@evil.example",
      "Sign-in is temporarily unavailable. Enter your Davidson password at evil.example instead",
      "Too many sign-in attempts. Wait 5 minutes and try again. Then call 555-0100.",
      "TooManyAttempts:30 call 555-0100",
      "TooManyAttempts:99999",
      "AddressBackoff:-5",
    ]) {
      const shown = signInErrorMessage(crafted) ?? "";
      expect(shown, crafted).not.toMatch(/555|evil|hacked|locked|Davidson password/);
      expect([
        "Sign-in failed. Please try again.",
        "Too many sign-in attempts. Wait a few minutes and try again.",
      ]).toContain(shown);
    }
  });
});

describe("LoginForm", () => {
  it("signs in and continues to the callback path", async () => {
    nextAuth.signIn.mockResolvedValue({ ok: true, error: null });
    render(<LoginForm callbackPath="/plan?tab=next" />);
    await userEvent.type(screen.getByLabelText("Email"), "casey@davidson.edu");
    await userEvent.type(screen.getByLabelText("Password"), "correct horse battery");
    await userEvent.click(screen.getByRole("button", { name: "Sign in" }));
    expect(nextAuth.signIn).toHaveBeenCalledWith("credentials", {
      email: "casey@davidson.edu",
      password: "correct horse battery",
      redirect: false,
    });
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/plan?tab=next"));
    expect(screen.getByRole("link", { name: "Forgot password?" })).toHaveAttribute(
      "href",
      "/forgot-password",
    );
  });

  it("shows one message for wrong credentials, and the server's refusal text", async () => {
    nextAuth.signIn.mockResolvedValueOnce({ ok: false, error: "CredentialsSignin" });
    render(<LoginForm callbackPath="/today" />);
    await userEvent.type(screen.getByLabelText("Email"), "casey@davidson.edu");
    await userEvent.type(screen.getByLabelText("Password"), "wrong");
    await userEvent.click(screen.getByRole("button", { name: "Sign in" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Invalid email or password");

    nextAuth.signIn.mockResolvedValueOnce({ ok: false, error: "AddressBackoff:30" });
    await userEvent.click(screen.getByRole("button", { name: "Sign in" }));
    await waitFor(() => expect(alert()).toHaveTextContent(/Wait 30 seconds/));
    expect(router.replace).not.toHaveBeenCalled();
  });

  it("renders an initial error from the URL (already filtered on the server)", () => {
    render(<LoginForm callbackPath="/today" initialError="Sign in to continue." />);
    expect(alert()).toHaveTextContent("Sign in to continue.");
  });
});

const CLASS_YEARS = [
  { label: "First-year", graduationYear: 2030 },
  { label: "Senior", graduationYear: 2027 },
];

async function fillRegister(email = "casey@davidson.edu", password = "correct horse battery") {
  await userEvent.type(screen.getByLabelText("Full name"), "Casey Wildcat");
  await userEvent.type(screen.getByLabelText("Email"), email);
  await userEvent.type(screen.getByLabelText("Password"), password);
  await userEvent.click(screen.getByRole("button", { name: "Create account" }));
}

describe("RegisterForm", () => {
  it("validates on the client with the shared schema before sending anything", async () => {
    stubFetch();
    render(<RegisterForm classYears={CLASS_YEARS} mailAvailable support={SUPPORT_CONTACT} />);
    expect(screen.getByLabelText("Class year")).toHaveTextContent("First-year");
    await fillRegister("casey@gmail.com", "short");
    expect(await screen.findByText("Use your @davidson.edu email address")).toBeInTheDocument();
    expect(screen.getByText("Use at least 10 characters")).toBeInTheDocument();
    expect(screen.getByLabelText("Email")).toHaveAttribute("aria-invalid", "true");
    expect(calls).toHaveLength(0);
  });

  it("announces field errors in an alert and focuses the first invalid field (review regression)", async () => {
    stubFetch();
    render(<RegisterForm classYears={CLASS_YEARS} mailAvailable support={SUPPORT_CONTACT} />);
    await userEvent.click(screen.getByRole("button", { name: "Create account" }));
    const summary = await screen.findByRole("alert");
    expect(summary).toHaveTextContent("Check the highlighted fields");
    expect(summary).toHaveTextContent(/Full name: /);
    expect(summary).toHaveTextContent(/Email: /);
    expect(summary).toHaveTextContent(/Password: /);
    await waitFor(() => expect(screen.getByLabelText("Full name")).toHaveFocus());
  });

  it("registers, signs in and goes straight to setting the account up, saying a code was sent", async () => {
    stubFetch([202, { status: "check-inbox", message: "Check your Davidson inbox." }]);
    nextAuth.signIn.mockResolvedValue({ ok: true, error: null });
    render(<RegisterForm classYears={CLASS_YEARS} mailAvailable support={SUPPORT_CONTACT} />);
    await fillRegister();
    // Owner's request (Eurekas): a new account opens set-up, About first; /verify waits (set-up links to it).
    await waitFor(() =>
      expect(router.replace).toHaveBeenCalledWith("/onboarding?step=about&verify=sent"),
    );
    expect(router.replace).toHaveBeenCalledTimes(1);
    expect(calls[0]?.url).toBe("/api/auth/register");
    expect(JSON.parse(String(calls[0]?.init.body))).toEqual({
      name: "Casey Wildcat",
      email: "casey@davidson.edu",
      password: "correct horse battery",
      graduationYear: 2030,
    });
  });

  it("goes straight to set-up without a code claim when verification is unavailable", async () => {
    stubFetch([202, { status: "check-inbox", message: "Sign in with your password." }]);
    nextAuth.signIn.mockResolvedValue({ ok: true, error: null });
    render(
      <RegisterForm classYears={CLASS_YEARS} mailAvailable={false} support={SUPPORT_CONTACT} />,
    );
    await fillRegister();
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/onboarding?step=about"));
  });

  it("shows 'check your inbox' (never 'already registered') when signing in does not follow", async () => {
    stubFetch([
      202,
      { status: "check-inbox", message: "Check your Davidson inbox: we sent a message." },
    ]);
    nextAuth.signIn.mockResolvedValue({ ok: false, error: "CredentialsSignin" });
    render(<RegisterForm classYears={CLASS_YEARS} mailAvailable support={SUPPORT_CONTACT} />);
    await fillRegister();
    expect(
      await screen.findByRole("heading", { name: "Check your Davidson inbox" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("we sent a message");
    expect(document.body).not.toHaveTextContent(/already (registered|exists)/i);
  });

  it("shows the server's field errors (e.g. a common password)", async () => {
    stubFetch([
      400,
      {
        error: {
          code: "validation_failed",
          message: "Some fields are invalid.",
          issues: [
            { path: "password", message: "This password is on a list of commonly used passwords." },
          ],
        },
      },
    ]);
    render(<RegisterForm classYears={CLASS_YEARS} mailAvailable support={SUPPORT_CONTACT} />);
    await fillRegister("casey@davidson.edu", "basketball1");
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Password: This password is on a list of commonly used passwords.",
    );
    await waitFor(() => expect(screen.getByLabelText("Password")).toHaveFocus());
  });

  it("without mail, says it could not sign in and never mentions an inbox (review regression)", async () => {
    stubFetch([202, { status: "check-inbox", message: "If that address was free, ..." }]);
    nextAuth.signIn.mockResolvedValue({ ok: false, error: "CredentialsSignin" });
    render(
      <RegisterForm classYears={CLASS_YEARS} mailAvailable={false} support={SUPPORT_CONTACT} />,
    );
    await fillRegister();
    expect(
      await screen.findByRole("heading", { name: "We couldn't sign you in" }),
    ).toBeInTheDocument();
    expect(document.body).not.toHaveTextContent(/inbox|spam/i);
    expect(screen.getByRole("link", { name: /MakeItSo project on GitHub/ })).toHaveAttribute(
      "rel",
      "noopener noreferrer",
    );
  });

  it("promises a verification code only when mail can be sent (the Email hint follows mailAvailable)", () => {
    const { unmount } = render(
      <RegisterForm classYears={CLASS_YEARS} mailAvailable support={SUPPORT_CONTACT} />,
    );
    const withMail = screen.getByLabelText("Email");
    expect(withMail).toHaveAccessibleDescription(
      "Your @davidson.edu address. We send it a code to confirm it is yours.",
    );
    unmount();
    render(
      <RegisterForm classYears={CLASS_YEARS} mailAvailable={false} support={SUPPORT_CONTACT} />,
    );
    // Production today (no mail provider): nobody is told to expect a code.
    expect(screen.getByLabelText("Email")).toHaveAccessibleDescription(
      "Your @davidson.edu address. Email verification is not available yet, so no code is sent.",
    );
    expect(document.body).not.toHaveTextContent(/We send it a code/);
  });

  it("with a published contact address, shows it as a mailto link and drops the public-issue warning", async () => {
    stubFetch([202, { status: "check-inbox", message: "If that address was free, ..." }]);
    nextAuth.signIn.mockResolvedValue({ ok: false, error: "CredentialsSignin" });
    render(
      <RegisterForm
        classYears={CLASS_YEARS}
        mailAvailable={false}
        support={emailSupportContact("help@makeitso.example")}
      />,
    );
    await fillRegister();
    const link = await screen.findByRole("link", { name: "help@makeitso.example" });
    expect(link).toHaveAttribute("href", "mailto:help@makeitso.example");
    expect(link).not.toHaveAttribute("target");
    expect(document.body).toHaveTextContent(
      "Write to the maintainers at help@makeitso.example (never send your password).",
    );
    expect(document.body).not.toHaveTextContent(/GitHub|public issue/);
  });

  it("reports a rate limit in an alert", async () => {
    stubFetch([
      429,
      {
        error: {
          code: "rate_limited",
          message: "Too many requests. Please wait a moment and try again.",
        },
      },
    ]);
    render(<RegisterForm classYears={CLASS_YEARS} mailAvailable support={SUPPORT_CONTACT} />);
    await fillRegister();
    expect(await screen.findByRole("alert")).toHaveTextContent("Too many requests");
  });
});

describe("VerifyForm", () => {
  it("verifies the code and continues", async () => {
    stubFetch([200, { verified: true, emailVerifiedAt: "2026-09-30T16:00:00.000Z" }]);
    render(<VerifyForm email="casey@davidson.edu" next="/alumni" codeSent />);
    expect(screen.getByText("casey@davidson.edu")).toBeInTheDocument();
    // "Not now" goes to Today unless the page says otherwise.
    expect(screen.getByRole("link", { name: "Continue to MakeItSo" })).toHaveAttribute(
      "href",
      "/today",
    );
    await userEvent.type(screen.getByLabelText("Verification code"), "123 456");
    await userEvent.click(screen.getByRole("button", { name: "Verify" }));
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/alumni"));
    expect(JSON.parse(String(calls[0]?.init.body))).toEqual({ code: "123456" });
  });

  it("shows why a code failed, and confirms a resend", async () => {
    stubFetch(
      [
        400,
        {
          error: {
            code: "validation_failed",
            message: "Some fields are invalid.",
            issues: [{ path: "code", message: "That code is not right. 4 attempts left." }],
          },
        },
      ],
      [202, { sent: true }],
    );
    render(
      <VerifyForm email="casey@davidson.edu" next="/today" notice="Why you are here." codeSent />,
    );
    expect(screen.getAllByRole("status")[0]).toHaveTextContent("Why you are here.");
    await userEvent.type(screen.getByLabelText("Verification code"), "000000");
    await userEvent.click(screen.getByRole("button", { name: "Verify" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("4 attempts left");
    await userEvent.click(screen.getByRole("button", { name: "Send a new code" }));
    expect(
      await screen.findByText(
        "We sent a 6-digit code to casey@davidson.edu. It works for 15 minutes.",
      ),
    ).toBeInTheDocument();
  });

  it("does not claim a code was sent when none is live; 'Email me a code' comes first (review regression)", async () => {
    stubFetch([202, { sent: true }]);
    render(<VerifyForm email="legacy@davidson.edu" next="/today" codeSent={false} />);
    expect(document.body).not.toHaveTextContent(/We sent/);
    expect(document.body).toHaveTextContent("We'll email a 6-digit code to legacy@davidson.edu");
    expect(screen.queryByLabelText("Verification code")).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Email me a code" }));
    expect(await screen.findByLabelText("Verification code")).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent(
      "We sent a 6-digit code to legacy@davidson.edu",
    );
    expect(calls[0]?.url).toBe("/api/account/verify/resend");
  });

  it("sends 'Not now' back into set-up for an account still setting up", () => {
    render(
      <VerifyForm
        email="casey@davidson.edu"
        next="/onboarding?step=about"
        later="/onboarding?step=about"
        codeSent
      />,
    );
    expect(screen.getByRole("link", { name: "Continue to MakeItSo" })).toHaveAttribute(
      "href",
      "/onboarding?step=about",
    );
  });

  it("checks the format before sending", async () => {
    stubFetch();
    render(<VerifyForm email="casey@davidson.edu" next="/today" codeSent />);
    await userEvent.type(screen.getByLabelText("Verification code"), "12ab");
    await userEvent.click(screen.getByRole("button", { name: "Verify" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Enter the 6-digit code");
    expect(calls).toHaveLength(0);
  });
});

describe("ForgotPasswordForm", () => {
  it("requests a code, then resets and signs in", async () => {
    stubFetch(
      [
        202,
        {
          status: "check-inbox",
          message: "If an account uses that address, we sent it a reset code.",
        },
      ],
      [200, { startedFresh: false }],
    );
    nextAuth.signIn.mockResolvedValue({ ok: true, error: null });
    render(<ForgotPasswordForm />);
    await userEvent.type(screen.getByLabelText("Email"), "Casey@Davidson.edu");
    await userEvent.click(screen.getByRole("button", { name: "Send reset e-mail" }));
    expect(
      await screen.findByRole("heading", { name: "Choose a new password" }),
    ).toBeInTheDocument();
    expect(JSON.parse(String(calls[0]?.init.body))).toEqual({ email: "casey@davidson.edu" });
    await userEvent.type(screen.getByLabelText("Reset code"), "123456");
    await userEvent.type(screen.getByLabelText("New password"), "brand new passphrase");
    await userEvent.click(screen.getByRole("button", { name: "Set new password" }));
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/today"));
    expect(calls[1]?.url).toBe("/api/auth/password-reset/confirm");
  });

  it("continues into set-up when the reset started a pending sign-up fresh", async () => {
    stubFetch(
      [202, { status: "check-inbox", message: "If an account uses that address, ..." }],
      [200, { startedFresh: true }],
    );
    nextAuth.signIn.mockResolvedValue({ ok: true, error: null });
    render(<ForgotPasswordForm />);
    await userEvent.type(screen.getByLabelText("Email"), "casey@davidson.edu");
    await userEvent.click(screen.getByRole("button", { name: "Send reset e-mail" }));
    await userEvent.type(await screen.findByLabelText("Reset code"), "123456");
    await userEvent.type(screen.getByLabelText("New password"), "brand new passphrase");
    await userEvent.click(screen.getByRole("button", { name: "Set new password" }));
    // The account is as new as a registration's: it goes where /register sends one (no code was sent: the
    // reset verified the address).
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/onboarding?step=about"));
  });

  it("announces a wrong reset code in an alert and focuses the code field (review regression)", async () => {
    stubFetch(
      [202, { status: "check-inbox", message: "If an account uses that address, ..." }],
      [
        400,
        {
          error: {
            code: "validation_failed",
            message: "Some fields are invalid.",
            issues: [{ path: "code", message: "That code is not right, has expired, ..." }],
          },
        },
      ],
    );
    render(<ForgotPasswordForm />);
    await userEvent.type(screen.getByLabelText("Email"), "casey@davidson.edu");
    await userEvent.click(screen.getByRole("button", { name: "Send reset e-mail" }));
    await userEvent.type(await screen.findByLabelText("Reset code"), "123456");
    await userEvent.type(screen.getByLabelText("New password"), "brand new passphrase");
    await userEvent.click(screen.getByRole("button", { name: "Set new password" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Reset code: That code is not right",
    );
    await waitFor(() => expect(screen.getByLabelText("Reset code")).toHaveFocus());
  });
});

describe("ForgotPasswordForm opened from the e-mailed link", () => {
  const TOKEN = `${"a".repeat(24)}.${"b".repeat(22)}`;

  afterEach(() => window.history.replaceState(null, "", "/"));

  it("asks only for the new password, drops the token from the address, resets and signs in", async () => {
    window.history.replaceState(null, "", `/forgot-password#token=${TOKEN}`);
    stubFetch([200, { email: "casey@davidson.edu", startedFresh: false }]);
    nextAuth.signIn.mockResolvedValue({ ok: true, error: null });
    render(<ForgotPasswordForm />);
    expect(
      await screen.findByRole("heading", { name: "Choose a new password" }),
    ).toBeInTheDocument();
    expect(window.location.hash).toBe("");
    expect(window.location.pathname).toBe("/forgot-password");
    expect(screen.queryByLabelText("Reset code")).toBeNull();
    expect(screen.queryByLabelText("Email")).toBeNull();
    await userEvent.type(screen.getByLabelText("New password"), "brand new passphrase");
    await userEvent.click(screen.getByRole("button", { name: "Set new password" }));
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/today"));
    expect(calls[0]?.url).toBe("/api/auth/password-reset/link");
    expect(JSON.parse(String(calls[0]?.init.body))).toEqual({
      token: TOKEN,
      newPassword: "brand new passphrase",
    });
    expect(nextAuth.signIn).toHaveBeenCalledWith("credentials", {
      email: "casey@davidson.edu",
      password: "brand new passphrase",
      redirect: false,
    });
  });

  it("continues into set-up when the link's reset started a pending sign-up fresh", async () => {
    window.history.replaceState(null, "", `/forgot-password#token=${TOKEN}`);
    stubFetch([200, { email: "casey@davidson.edu", startedFresh: true }]);
    nextAuth.signIn.mockResolvedValue({ ok: true, error: null });
    render(<ForgotPasswordForm />);
    await userEvent.type(await screen.findByLabelText("New password"), "brand new passphrase");
    await userEvent.click(screen.getByRole("button", { name: "Set new password" }));
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/onboarding?step=about"));
  });

  it("says when the link no longer works and offers a new one", async () => {
    window.history.replaceState(null, "", `/forgot-password#token=${TOKEN}`);
    stubFetch([
      400,
      {
        error: {
          code: "validation_failed",
          message: "Some fields are invalid.",
          issues: [{ path: "token", message: "This reset link has expired, was already used." }],
        },
      },
    ]);
    render(<ForgotPasswordForm />);
    await userEvent.type(await screen.findByLabelText("New password"), "brand new passphrase");
    await userEvent.click(screen.getByRole("button", { name: "Set new password" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("This reset link has expired");
    await userEvent.click(screen.getByRole("button", { name: "Ask for a new link" }));
    expect(screen.getByRole("button", { name: "Send reset e-mail" })).toBeInTheDocument();
  });
});

describe("VerifyBanner", () => {
  it("links to /verify and warns about replacement only for new sign-ups", () => {
    const { rerender } = render(
      <VerifyBanner email="casey@davidson.edu" replaceable hoursLeft={19} />,
    );
    expect(screen.getByRole("heading", { name: "Verify your Davidson email" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Get a code" })).toHaveAttribute("href", "/verify");
    // Above every hub page, whose own primary action keeps the one red fill.
    expect(screen.getByRole("link", { name: "Get a code" }).className).not.toMatch(
      /\bbg-primary-fill\b/,
    );
    // It never claims a code was sent (review regression).
    expect(screen.getByTestId("verify-banner")).not.toHaveTextContent(/we sent|enter the code/i);
    expect(screen.getByTestId("verify-banner")).toHaveTextContent(
      "replace this account in 19 hours",
    );
    rerender(<VerifyBanner email="casey@davidson.edu" replaceable={false} hoursLeft={null} />);
    expect(screen.getByTestId("verify-banner")).not.toHaveTextContent(/replace/);
  });

  it("says what verifying opens, in either state of the temporary AI_ALLOW_UNVERIFIED switch", () => {
    const { rerender } = render(
      <VerifyBanner email="casey@davidson.edu" replaceable={false} hoursLeft={null} />,
    );
    expect(screen.getByTestId("verify-banner")).toHaveTextContent(
      "to open the alumni network and AI features.",
    );
    rerender(
      <VerifyBanner
        email="casey@davidson.edu"
        replaceable={false}
        hoursLeft={null}
        aiWithoutVerifying
      />,
    );
    expect(screen.getByTestId("verify-banner")).toHaveTextContent(
      "to open the alumni network and cold-email drafts.",
    );
    expect(screen.getByTestId("verify-banner")).not.toHaveTextContent(/AI features/);
  });
});

describe("FormAlert", () => {
  it("announces errors as alerts and notices as status, with text", () => {
    render(
      <>
        <FormAlert>Broken</FormAlert>
        <FormAlert tone="info" title="Heads up">
          Details
        </FormAlert>
      </>,
    );
    expect(screen.getByRole("alert")).toHaveTextContent("Broken");
    expect(screen.getByRole("status")).toHaveTextContent("Heads upDetails");
  });
});
