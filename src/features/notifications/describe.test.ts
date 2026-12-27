import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { tell } from "./describe";

const read = (name: string) => readFileSync(`supabase/migrations/${name}.sql`, "utf8");
const migration = read("20261229000000_workforce");
const execution = read("20270102000000_payment_execution");

it("has words for everything the database tells someone", () => {
  const kinds = new Set(
    [...migration.matchAll(/'((?:payment|people|document|security)\.[a-z_]+)'/g)].map(
      ([, kind]) => kind!,
    ),
  );
  // Written there as 'payment.' || new.status.
  kinds.add("payment.approved").add("payment.rejected");
  // These two are activity log entries of the same shape.
  const logged = ["added", "replaced", "opened", "unshared", "deleted"].map((x) => `document.${x}`);
  const told = [...kinds].filter((kind) => !logged.includes(kind));
  expect(told.length).toBeGreaterThan(10);
  for (const kind of told) {
    expect(tell(kind, {}, "employer").title, kind).not.toBe("Something changed in your account");
  }
});

it("warns when someone may have been paid twice", () => {
  expect(execution).toContain("'payment.extra',\n        jsonb_build_object");
  expect(tell("payment.extra", { reference: "June", payment: "7" }, "employer")).toMatchObject({
    title: "June: someone may have been paid twice",
    href: "/app/employer/payments/7",
  });
});

it("has words for everything that happens to a pay run", () => {
  const told = ["prepared", "due", "completed", "partially_completed", "failed"];
  for (const kind of told) {
    const { title, href } = tell(`payroll.${kind}`, { run: "June", id: "7" }, "employer");
    expect(title, kind).toContain("June");
    expect(href).toBe("/app/employer/payroll/7");
  }
});

it("leads to the page in the workspace someone is in", () => {
  const wallet = { wallet: "0x00000000000000000000000000000000000000aa" };
  expect(tell("security.wallet_added", wallet, "employee").href).toBe("/app/employee/wallet");
  expect(tell("security.wallet_added", wallet, "employer").href).toBe("/app/employer/account");
  expect(tell("people.joined", { person: "Ada", worker: "7" }, "employer")).toMatchObject({
    title: "Ada accepted your invitation",
    href: "/app/employer/workforce/7",
  });
});

it("asks for a check when a pay wallet changes, not when it is first chosen", () => {
  const person = { person: "Ada", worker: "7" };
  expect(tell("people.payout_wallet", person, "employer").body).toContain("whether it was them");
  expect(tell("people.payout_wallet", { ...person, first: "yes" }, "employer").body).toBe(
    undefined,
  );
});

it("has words for everything someone who is paid is told", () => {
  const portal = read("20270103000000_employee_portal");
  const kinds = [
    ...portal.matchAll(/'((?:payment|payday|payslip|announcement|people|security)\.[a-z_]+)'/g),
  ].map(([, kind]) => kind!);
  expect(new Set(kinds).size).toBeGreaterThan(8);
  for (const kind of kinds.filter((kind) => kind !== "announcement.removed")) {
    const { title, href } = tell(kind, {}, "employee");
    expect(title, kind).not.toBe("Something changed in your account");
    expect(href, kind).toMatch(/^\/app\/employee\//);
  }
  expect(tell("payday.soon", { run: "June", date: "2027-06-30" }, "employee")).toMatchObject({
    title: "Payday is near: June",
    body: "It is planned for 30 Jun 2027.",
  });
  expect(tell("payment.received", { transfer: "7" }, "employee").href).toBe(
    "/app/employee/payments/7",
  );
});
