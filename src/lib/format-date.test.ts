import { expect, it } from "vitest";
import { formatMoment } from "./format-date";

it("shows a moment on the organisation's own clock and names the offset", () => {
  // Midnight in Lagos is still the day before in UTC.
  expect(formatMoment("2026-12-27T23:00:00Z", "Africa/Lagos")).toBe("28 Dec 2026, 00:00 GMT+1");
  expect(formatMoment("2026-12-27T00:00:00Z", "UTC")).toBe("27 Dec 2026, 00:00 UTC");
});
