import { beforeEach, expect, it, vi } from "vitest";
import { getSession } from "@/server/auth/session";
import { GET } from "./[organisationId]/[...path]/route";

vi.mock("@/env/client", () => ({
  clientEnv: { NEXT_PUBLIC_SITE_URL: "https://confpay.example/" },
}));
vi.mock("@/server/auth/session", () => ({
  ORGANISATION_COOKIE: "organisation",
  ORGANISATION_COOKIE_OPTIONS: {},
  getSession: vi.fn(),
}));

const open = async (organisationId: string, ...path: string[]) => {
  const response = await GET(new Request("https://confpay.example/"), {
    params: Promise.resolve({ organisationId, path }),
  });
  return {
    to: response.headers.get("location"),
    chosen: response.cookies.get("organisation")?.value,
  };
};

beforeEach(() => {
  vi.mocked(getSession).mockResolvedValue({
    memberships: [
      { organisationId: "acme", workspace: "employer" },
      { organisationId: "globex", workspace: "employee" },
    ],
  } as never);
});

it("opens the page in the organisation the email is about", async () => {
  expect(await open("globex", "employee", "payslips", "1-2")).toEqual({
    to: "https://confpay.example/app/employee/payslips/1-2",
    chosen: "globex",
  });
});

it.each([
  ["an organisation they are not in", ["initech", "employer", "payments"]],
  ["a portal they do not have there", ["globex", "employer", "payments"]],
  ["another site", ["acme", "employer", "..", "..", "evil.example"]],
])("leads nowhere for %s", async (_, [organisation, ...path]) => {
  expect(await open(organisation!, ...path)).toEqual({
    to: "https://confpay.example/app",
    chosen: undefined,
  });
});

it("asks for the wallet first", async () => {
  vi.mocked(getSession).mockResolvedValue(null);
  expect((await open("acme", "employer")).to).toBe(
    "https://confpay.example/sign-in?notice=expired",
  );
});
