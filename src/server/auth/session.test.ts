import { beforeEach, expect, it, vi } from "vitest";
import type { MemberRole } from "@/features/access/roles";
import { managesOrganisation, readsAuditLog, workspaceOf } from "@/features/access/roles";
import { createSupabaseClient } from "@/server/supabase/client";
import {
  authoriseEmployer,
  getSession,
  ORGANISATION_COOKIE,
  requireSession,
  requireWorkspace,
} from "./session";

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

type Row = { role: MemberRole; organisation?: string; ready?: boolean };

/** Someone whose token is valid and who holds these roles in the database. */
function signedIn(rows: Row[], { onboarded = true, claims = { sub: "me" } as object | null } = {}) {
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
          maybeSingle: async () => ({ data: profile, error: null }),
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
