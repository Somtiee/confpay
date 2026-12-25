import { beforeEach, expect, it, vi } from "vitest";
import { createSupabaseClient } from "@/server/supabase/client";
import { registerAccount, requestPasswordReset, resetPassword } from "./actions";

vi.mock("next/navigation", () => ({
  redirect: (path: string) => {
    throw new Error(`redirect ${path}`);
  },
}));
vi.mock("@/server/auth/session", () => ({ requireSession: vi.fn() }));
vi.mock("@/server/supabase/client", () => ({
  createSupabaseClient: vi.fn(),
  requireSupabase: vi.fn(),
}));

const auth = {
  signUp: vi.fn(),
  resetPasswordForEmail: vi.fn(),
  getClaims: vi.fn(),
  updateUser: vi.fn(),
  signOut: vi.fn(),
};

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(createSupabaseClient).mockResolvedValue({ auth } as never);
});

const signedInWith = (method: string) =>
  auth.getClaims.mockResolvedValue({
    data: { claims: { amr: [{ method, timestamp: Date.now() / 1000 }] } },
  });

it("registers a person, never a role", async () => {
  auth.signUp.mockResolvedValue({ data: { session: null }, error: null });
  await registerAccount({
    fullName: "Ada",
    email: "ada@example.com",
    password: "long enough password",
    role: "owner",
  } as never);
  expect(auth.signUp.mock.calls[0]![0].options.data).toEqual({ full_name: "Ada" });
});

it("does not say whether an address has an account", async () => {
  const errors = vi.spyOn(console, "error").mockImplementation(() => {});
  auth.resetPasswordForEmail.mockResolvedValue({ error: null });
  const known = await requestPasswordReset({ email: "ada@example.com" });
  auth.resetPasswordForEmail.mockResolvedValue({ error: { status: 400, code: "user_not_found" } });
  expect(await requestPasswordReset({ email: "nobody@example.com" })).toEqual(known);
  errors.mockRestore();
});

it("refuses to reset a password without a fresh link", async () => {
  auth.getClaims.mockResolvedValue({ data: null });
  expect((await resetPassword({ password: "long enough password" })).ok).toBe(false);
  signedInWith("password");
  expect((await resetPassword({ password: "long enough password" })).ok).toBe(false);
  expect(auth.updateUser).not.toHaveBeenCalled();
});

it("ends other sessions once the password is reset", async () => {
  signedInWith("otp");
  auth.updateUser.mockResolvedValue({ error: null });
  await expect(resetPassword({ password: "long enough password" })).rejects.toThrow(
    "redirect /app",
  );
  expect(auth.signOut).toHaveBeenCalledWith({ scope: "others" });
});
