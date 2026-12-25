import { expect, it } from "vitest";
import { safeNextPath } from "./safe-path";

it("keeps paths of signed-in pages", () => {
  expect(safeNextPath("/app/employer/settings")).toBe("/app/employer/settings");
  expect(safeNextPath("/onboarding")).toBe("/onboarding");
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
