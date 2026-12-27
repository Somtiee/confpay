import { beforeEach, expect, it, vi } from "vitest";
import type { MemberRole } from "@/features/access/roles";
import { managesOrganisation, readsAuditLog, workspaceOf } from "@/features/access/roles";
import { createSupabaseClient } from "@/server/supabase/client";
import {
  authoriseEmployer,
  getSession,
  ORGANISATION_COOKIE,
  ORGANISATION_COOKIE_OPTIONS,
  requireSession,
  requireWorkspace,
} from "./session";

vi.mock("@/env/client", () => ({ clientEnv: { NEXT_PUBLIC_SITE_URL: "https://confpay.example" } }));

const cookieValue = vi.hoisted(() => ({ current: undefined as string | undefined }));

// Outside a server render, React's cache() calls through, so each test reads afresh.
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) =>
      name === ORGANISATION_COOKIE && cookieValue.current
        ? { value: cookieValue.current }
        : undefined,
  }),
}));
vi.mock("next/navigation", () => ({
  redirect: (path: string) => {
    throw new Error(`redirect ${path}`);
  },
  notFound: () => {
    throw new Error("not found");
  },
}));
vi.mock("@/server/supabase/client", () => ({ createSupabaseClient: vi.fn() }));

const WALLET = "0x52908400098527886E0F7030069857D2E4169EE7";

type Row = { role: MemberRole; organisation?: string; ready?: boolean };

/** Someone whose token is valid and who holds these roles in the database. */
function signedIn(
  rows: Row[],
  {
    onboarded = true,
    claims = { sub: "me", session_id: "this" } as object | null,
    walletSession = true,
  } = {},
) {
  const profile = {
    email: "me@example.com",
    full_name: "Me",
    preferred_name: null,
    country: null,
    onboarded_at: onboarded ? "2026-01-01" : null,
  };
  const roles = rows.map(({ role, organisation = "acme", ready = true }) => ({
    organisation_id: organisation,
    role,
    workspace: workspaceOf(role),
    organisations: { name: organisation, onboarded_at: ready ? "2026-01-01" : null },
  }));
  const client = {
    auth: { getClaims: async () => ({ data: claims && { claims } }) },
    from: (table: string) => ({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({
            data:
              table === "wallet_sessions"
                ? walletSession
                  ? { wallets: { address: WALLET } }
                  : null
                : profile,
            error: null,
          }),
          order: async () => ({ data: table === "member_roles" ? roles : [], error: null }),
        }),
      }),
    }),
  };
  vi.mocked(createSupabaseClient).mockResolvedValue(client as never);
}

beforeEach(() => {
  cookieValue.current = undefined;
});

it("treats a missing or expired session as signed out", async () => {
  signedIn([{ role: "owner" }], { claims: null });
  expect(await getSession()).toBeNull();
  await expect(requireSession()).rejects.toThrow("redirect /sign-in");
  await expect(requireWorkspace("employer")).rejects.toThrow("redirect /sign-in");
});

it("opens nothing for a valid token without a live wallet session", async () => {
  // Signed out elsewhere, expired, or a session made with an email link instead of a wallet.
  signedIn([{ role: "owner" }], { walletSession: false });
  expect(await getSession()).toBeNull();
  await expect(requireWorkspace("employer")).rejects.toThrow("redirect /sign-in?notice=expired");
  await expect(authoriseEmployer("acme", () => true)).rejects.toThrow("redirect /sign-in");
});

it("knows the wallet that signed in", async () => {
  signedIn([]);
  expect((await requireSession()).wallet).toBe(WALLET);
});

it.each(["employee", "contractor"] as const)(
  "keeps a %s out of the employer side",
  async (role) => {
    signedIn([{ role }]);
    await expect(requireWorkspace("employer")).rejects.toThrow("redirect /app");
    expect((await requireWorkspace("employee")).membership.role).toBe(role);
  },
);

it("keeps the employer side out of the employee portal", async () => {
  signedIn([{ role: "owner" }]);
  await expect(requireWorkspace("employee")).rejects.toThrow("redirect /app");
});

it("ignores a cookie that names an organisation the person is not in", async () => {
  signedIn([{ role: "auditor" }]);
  cookieValue.current = "rival";
  expect((await requireWorkspace("employer")).membership.organisationId).toBe("acme");
});

it("ignores roles claimed by the token", async () => {
  signedIn([], { claims: { sub: "me", role: "owner", user_metadata: { role: "owner" } } });
  await expect(requireWorkspace("employer")).rejects.toThrow("redirect /app");
});

it("hides pages the role may not open", async () => {
  signedIn([{ role: "payroll_manager" }]);
  await expect(requireWorkspace("employer", readsAuditLog)).rejects.toThrow("not found");
});

it("holds people in an onboarding they have not finished", async () => {
  signedIn([{ role: "owner", ready: false }]);
  await expect(requireWorkspace("employer")).rejects.toThrow("redirect /onboarding");
  signedIn([{ role: "employee" }], { onboarded: false });
  await expect(requireWorkspace("employee")).rejects.toThrow("redirect /welcome");
});

it("authorises actions by the caller's role in that very organisation", async () => {
  signedIn([{ role: "admin" }, { role: "auditor", organisation: "rival" }, { role: "employee" }]);
  expect(await authoriseEmployer("acme", managesOrganisation)).not.toBeNull();
  expect(await authoriseEmployer("rival", managesOrganisation)).toBeNull();
  expect(await authoriseEmployer("elsewhere", () => true)).toBeNull();
});

it("keeps the remembered organisation away from scripts and off plain connections", () => {
  expect(ORGANISATION_COOKIE_OPTIONS).toMatchObject({ httpOnly: true, secure: true });
});
