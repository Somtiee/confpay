import { NextRequest } from "next/server";
import { expect, it, vi } from "vitest";
import { proxy } from "./proxy";

const claims = vi.hoisted(() => ({ current: null as object | null }));
vi.mock("@/env/client", () => ({
  clientEnv: { NEXT_PUBLIC_SITE_URL: "https://confpay.example" },
  supabaseConfig: { url: "https://project.example", publishableKey: "key" },
}));
vi.mock("@supabase/ssr", () => ({
  createServerClient: () => ({ auth: { getClaims: async () => ({ data: claims.current }) } }),
}));

const visit = async (path: string, cookie = "") => {
  const response = await proxy(
    new NextRequest(`https://confpay.example${path}`, { headers: { cookie } }),
  );
  return response.headers.get("location");
};

it("sends signed-out visitors to sign in, with a way back", async () => {
  claims.current = null;
  expect(await visit("/app/employer/payroll")).toBe(
    "https://confpay.example/sign-in?next=%2Fapp%2Femployer%2Fpayroll",
  );
  expect(await visit("/app")).toBe("https://confpay.example/sign-in");
  expect(await visit("/sign-in")).toBeNull();
});

it("says so when a session has ended", async () => {
  claims.current = null;
  expect(await visit("/app", "sb-project-auth-token=old")).toBe(
    "https://confpay.example/sign-in?notice=expired",
  );
});

it("lets a valid session through", async () => {
  claims.current = { claims: { sub: "me" } };
  expect(await visit("/app/employer/payroll", "sb-project-auth-token=ok")).toBeNull();
});
