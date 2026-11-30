import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SupportLink } from "@/app/(auth)/_components/support-link";
import { emailSupportContact, SUPPORT_CONTACT } from "@/app/(auth)/_lib/support";
import ForgotPasswordPage from "@/app/(auth)/forgot-password/page";
import { ProvenanceLine } from "@/app/(hub)/alumni/_components/provenance-line";
import { EnvError, readEnv } from "@/server/env";
import { loadSupportContact, loadSupportEmail } from "@/server/support";

// connection() needs a request scope; the page only awaits it so the configuration is read per request.
vi.mock("next/server", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  connection: async () => undefined,
}));

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

/**
 * The published contact (app/(auth)/_lib/support.ts, server/support.ts): the project's GitHub page until the owner
 * sets SUPPORT_EMAIL, then a mailto whose text is the address, on every page that tells someone how to reach the
 * maintainers. The privacy notice's Contact section is covered in privacy-page.test.tsx, the sign-up form in
 * auth-pages.test.tsx.
 */
describe("SUPPORT_EMAIL", () => {
  it("is optional, trimmed, and must be one e-mail address", () => {
    expect(readEnv("SUPPORT_EMAIL", {})).toBeUndefined();
    expect(readEnv("SUPPORT_EMAIL", { SUPPORT_EMAIL: "   " })).toBeUndefined();
    expect(readEnv("SUPPORT_EMAIL", { SUPPORT_EMAIL: " help@makeitso.example " })).toBe(
      "help@makeitso.example",
    );
    for (const bad of [
      "help",
      "a@b.example, c@d.example",
      "https://github.com/x",
      "a b@c.example",
    ]) {
      expect(() => readEnv("SUPPORT_EMAIL", { SUPPORT_EMAIL: bad })).toThrow(EnvError);
    }
    // The error names the variable, never the value.
    try {
      readEnv("SUPPORT_EMAIL", { SUPPORT_EMAIL: "not-an-address" });
    } catch (error) {
      expect((error as EnvError).message).toMatch(/SUPPORT_EMAIL must be one e-mail address/);
      expect((error as EnvError).message).not.toMatch(/not-an-address/);
    }
  });

  it("unset: the contact is the GitHub page, unchanged", () => {
    expect(loadSupportEmail({})).toBeNull();
    expect(loadSupportContact({})).toEqual(SUPPORT_CONTACT);
    expect(SUPPORT_CONTACT).toEqual({
      kind: "github",
      label: "the MakeItSo project on GitHub",
      url: "https://github.com/Hades-c/MakeItSo",
    });
  });

  it("set: the contact is a mailto to exactly that address", () => {
    const source = { SUPPORT_EMAIL: "help@makeitso.example" };
    expect(loadSupportEmail(source)).toBe("help@makeitso.example");
    expect(loadSupportContact(source)).toEqual({
      kind: "email",
      address: "help@makeitso.example",
      url: "mailto:help@makeitso.example",
    });
  });

  it("malformed: logged by name, and the GitHub page is used (a page never fails over it)", () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(loadSupportContact({ SUPPORT_EMAIL: "call me maybe" })).toEqual(SUPPORT_CONTACT);
    expect(loadSupportEmail({ SUPPORT_EMAIL: "call me maybe" })).toBeNull();
    for (const call of log.mock.calls) expect(String(call[0])).not.toMatch(/call me maybe/);
  });
});

describe("SupportLink", () => {
  it("GitHub: opens in a new tab and says so", () => {
    render(<SupportLink contact={SUPPORT_CONTACT} />);
    const link = screen.getByRole("link", {
      name: /^the MakeItSo project on GitHub\s?\(opens in a new tab\)$/,
    });
    expect(link).toHaveAttribute("href", "https://github.com/Hades-c/MakeItSo");
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", "noopener noreferrer");
  });

  it("e-mail: the link's text is the address itself, selectable, in the same tab", () => {
    render(<SupportLink contact={emailSupportContact("help@makeitso.example")} />);
    const link = screen.getByRole("link", { name: "help@makeitso.example" });
    expect(link).toHaveAttribute("href", "mailto:help@makeitso.example");
    expect(link).not.toHaveAttribute("target");
    expect(link).toHaveClass("select-text");
  });
});

describe("/forgot-password without a mail provider", () => {
  it("points to the GitHub page and warns about public issues while no address is published", async () => {
    vi.stubEnv("MAIL_PROVIDER", "none");
    render(await ForgotPasswordPage());
    expect(screen.getByRole("link", { name: /MakeItSo project on GitHub/ })).toHaveAttribute(
      "href",
      SUPPORT_CONTACT.url,
    );
    expect(document.body).toHaveTextContent(/do not post your email address in a public issue/);
  });

  it("prints the published address as a mailto link, and no public-issue wording", async () => {
    vi.stubEnv("MAIL_PROVIDER", "none");
    vi.stubEnv("SUPPORT_EMAIL", "help@makeitso.example");
    render(await ForgotPasswordPage());
    expect(screen.getByRole("link", { name: "help@makeitso.example" })).toHaveAttribute(
      "href",
      "mailto:help@makeitso.example",
    );
    expect(document.body).toHaveTextContent(
      "Write to the people who run it at help@makeitso.example, from the email address your account uses if you can.",
    );
    expect(document.body).toHaveTextContent(/Never share your password/);
    expect(document.body).not.toHaveTextContent(/GitHub|public issue/);
  });
});

describe("alumni provenance line: Request removal/correction", () => {
  it("is a mailto to the published address, shown as the link", () => {
    render(<ProvenanceLine checkedAt="2026-09-30" supportEmail="help@makeitso.example" />);
    expect(screen.getByTestId("alumni-provenance")).toHaveTextContent(
      "Compiled from public sources · checked Sep 30, 2026 · Request removal/correction: help@makeitso.example",
    );
    expect(screen.getByRole("link", { name: "help@makeitso.example" })).toHaveAttribute(
      "href",
      "mailto:help@makeitso.example",
    );
  });

  it("links the privacy notice's alumni section while no address is published", () => {
    render(<ProvenanceLine checkedAt="2026-09-30" supportEmail={null} />);
    expect(screen.getByRole("link", { name: "Request removal/correction" })).toHaveAttribute(
      "href",
      "/privacy#alumni",
    );
  });
});
