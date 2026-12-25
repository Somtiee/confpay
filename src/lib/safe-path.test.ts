import { expect, it } from "vitest";
import { safeNextPath } from "./safe-path";

it("keeps paths of our own pages", () => {
  expect(safeNextPath("/app/employer/settings")).toBe("/app/employer/settings");
  expect(safeNextPath("/onboarding")).toBe("/onboarding");
  const invitation = "/invite/8c1c6bd4-6a3b-4a53-9d7f-0c8f7a1f8f10";
  expect(safeNextPath(invitation)).toBe(invitation);
});

it.each([
  "https://evil.example",
  "//evil.example",
  "/\\evil.example",
  "/app/../../evil",
  "/application",
  "/sign-in",
  "/app?x=1",
  undefined,
  ["/app"],
])("sends %j to the default", (value) => {
  expect(safeNextPath(value)).toBe("/app");
});
