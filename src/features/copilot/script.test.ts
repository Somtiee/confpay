import { expect, it } from "vitest";
import { samplePeople } from "@/components/showcase/sample-data";
import { EXAMPLES } from "./script";

const contractors = EXAMPLES.find(({ id }) => id === "contractors")!;

it("flags exactly the changes the copilot's reply talks about", () => {
  const flagged = contractors
    .comparison!.findings.filter(({ tone }) => tone === "warning")
    .map(({ name, label }) => [name, label]);
  expect(flagged).toEqual([
    ["Lena Fischer", "+100%"],
    ["Idris Bello", "Missing"],
  ]);
});

it("drafts the amounts the sample company has for its contractors", () => {
  for (const { id, amount } of contractors.draft!.lines) {
    expect(samplePeople.find((person) => person.id === id)?.amount).toBe(amount);
  }
});

it("never claims an approval or a signature", () => {
  for (const { readiness = [] } of EXAMPLES) {
    const claims = readiness.filter(({ label }) => label !== "Pay wallets");
    expect(claims.every(({ ok }) => !ok)).toBe(true);
  }
});
