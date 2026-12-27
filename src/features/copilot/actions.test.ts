import { beforeEach, expect, it, vi } from "vitest";
import { postAnnouncement } from "@/features/announcements/actions";
import { createRun, prepareNextCycle, saveRun } from "@/features/payroll/actions";
import { getRun } from "@/features/payroll/queries";
import { authoriseEmployer } from "@/server/auth/session";
import { cycleAhead, type Draft } from "@/server/copilot/draft";
import { recordsFor } from "@/server/copilot/records";
import { claimDraft, settleDraft } from "@/server/copilot/store";
import { contextOf, id, person, plan } from "@/server/copilot/testing";
import { confirmMessage, confirmProposal } from "./actions";

vi.mock("@/env/server", () => ({ serverEnv: { DATA_ENCRYPTION_KEY: "k".repeat(44) } }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/server/supabase/client", () => ({ requireSupabase: vi.fn() }));
vi.mock("@/server/auth/session", () => ({ authoriseEmployer: vi.fn() }));
vi.mock("@/features/workforce/queries", () => ({
  getOrganisationSettings: async () => ({ admins_read_pay: false }),
}));
vi.mock("@/features/announcements/actions", () => ({ postAnnouncement: vi.fn() }));
vi.mock("@/features/mail/actions", () => ({ saveMailRules: vi.fn() }));
vi.mock("@/features/mail/queries", () => ({ getMailSettings: vi.fn() }));
vi.mock("@/features/payroll/actions", () => ({
  createRun: vi.fn(),
  prepareNextCycle: vi.fn(),
  saveRun: vi.fn(),
}));
vi.mock("@/features/payroll/queries", async (original) => ({
  ...(await original<object>()),
  getRun: vi.fn(),
}));
vi.mock("@/server/copilot/records", () => ({ recordsFor: vi.fn() }));
vi.mock("@/server/copilot/store", () => ({ claimDraft: vi.fn(), settleDraft: vi.fn() }));

const [organisation, proposal] = [id(1000), id(2000)];
const world = {
  staff: [person(1, "Ada Quill"), person(2, "Ben Marsh")],
  plans: [plan(50, "Crew", [1, 2])],
  pay: { 1: 10, 2: 20 },
};
const use = (changed: Partial<Parameters<typeof contextOf>[0]> = {}) =>
  vi.mocked(recordsFor).mockReturnValue(contextOf({ ...world, ...changed }).records);
const cycle = async (): Promise<Draft> => ({
  type: "cycle",
  planId: id(50),
  fingerprint: (await cycleAhead(contextOf(world).records, world.plans[0]!))!.fingerprint,
});
const bonus: Draft = {
  type: "run",
  kind: "bonus",
  name: "Bonus",
  payDate: "2027-01-20",
  lines: [
    {
      workerId: id(1),
      base: "5",
      bonus: "",
      deduction: "",
      reason: "",
      note: "",
      imported: false,
      excluded: null,
    },
  ] as never,
};
const confirm = () => confirmProposal(organisation, proposal);
const asRole = (role: string) =>
  vi
    .mocked(authoriseEmployer)
    .mockImplementation(
      async (_, allowed) => (allowed(role as never) ? { membership: { role } } : null) as never,
    );

beforeEach(() => {
  vi.clearAllMocks();
  use();
  asRole("payroll_manager");
  vi.mocked(prepareNextCycle).mockResolvedValue({ ok: true, data: "run-1" });
  vi.mocked(createRun).mockResolvedValue({ ok: true, data: "run-2" });
  vi.mocked(getRun).mockResolvedValue({ id: "run-2", version: 1, items: [] } as never);
  vi.mocked(saveRun).mockResolvedValue({ ok: true, data: 2 } as never);
});

it("prepares a confirmed cycle through the payroll service, once", async () => {
  vi.mocked(claimDraft).mockResolvedValue(await cycle());
  expect(await confirm()).toEqual({ ok: true, data: { runId: "run-1" } });
  expect(prepareNextCycle).toHaveBeenCalledExactlyOnceWith(id(50));
  expect(settleDraft).toHaveBeenCalledExactlyOnceWith(proposal, "confirmed", {
    runId: "run-1",
  });
});

it("saves nothing when pay changed after the preview", async () => {
  vi.mocked(claimDraft).mockResolvedValue(await cycle());
  use({ pay: { 1: 10, 2: 2000 } });
  expect(await confirm()).toMatchObject({ ok: false, message: expect.stringMatching(/changed/) });
  expect(prepareNextCycle).not.toHaveBeenCalled();
  expect(settleDraft).toHaveBeenLastCalledWith(proposal, "discarded");
});

it("saves a run of its own under the proposal's name, so that a second try makes no second run", async () => {
  vi.mocked(claimDraft).mockResolvedValue(bonus);
  expect(await confirm()).toEqual({ ok: true, data: { runId: "run-2" } });
  expect(createRun).toHaveBeenCalledWith(organisation, expect.objectContaining({ key: proposal }));
  expect(saveRun).toHaveBeenCalledOnce();
  vi.mocked(getRun).mockResolvedValue({ id: "run-2", version: 2, items: [{}] } as never);
  await confirm();
  expect(saveRun).toHaveBeenCalledOnce();
});

it("does not pay someone who can no longer be paid", async () => {
  vi.mocked(claimDraft).mockResolvedValue(bonus);
  use({ staff: [person(1, "Ada Quill", { payState: "suspended", status: "suspended" })] });
  expect(await confirm()).toMatchObject({ ok: false });
  use({ staff: [] });
  expect(await confirm()).toMatchObject({ ok: false });
  expect(createRun).not.toHaveBeenCalled();
});

it("never says that it is saved when it is not, and leaves it open to try again", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.mocked(claimDraft).mockResolvedValue(await cycle());
  vi.mocked(prepareNextCycle).mockResolvedValue({ ok: false, message: "It is prepared already." });
  expect(await confirm()).toEqual({ ok: false, message: "It is prepared already." });
  expect(settleDraft).toHaveBeenLastCalledWith(proposal, "proposed");
  vi.mocked(prepareNextCycle).mockRejectedValue(new Error("no connection"));
  expect(await confirm()).toMatchObject({ ok: false });
  expect(settleDraft).not.toHaveBeenCalledWith(proposal, "confirmed", expect.anything());
});

it.each(["admin", "auditor", "employee"])("is not for %s without permission", async (role) => {
  asRole(role);
  expect(await confirm()).toMatchObject({ ok: false });
  expect(claimDraft).not.toHaveBeenCalled();
});

it("does not take a made-up name", async () => {
  expect(await confirmProposal(organisation, "1 or 1=1")).toMatchObject({ ok: false });
  expect(claimDraft).not.toHaveBeenCalled();
});

const announcement: Draft = {
  type: "announcement",
  title: "Closed",
  body: "On Friday.",
  audience: "employee",
  byEmail: false,
};
const send = (byEmail = true) => confirmMessage(organisation, proposal, byEmail);

it("posts a message as the person who confirmed it, and emails it only if they said so", async () => {
  vi.mocked(claimDraft).mockResolvedValue(announcement);
  vi.mocked(postAnnouncement).mockResolvedValue({ ok: true, data: "post-1" });
  expect(await send(true)).toMatchObject({ ok: true });
  expect(postAnnouncement).toHaveBeenCalledExactlyOnceWith(organisation, {
    title: "Closed",
    body: "On Friday.",
    audience: "employee",
    byEmail: true,
  });
  expect(settleDraft).toHaveBeenCalledExactlyOnceWith(proposal, "confirmed", {
    announcementId: "post-1",
  });
});

it("keeps the draft when the organisation does not let this person send", async () => {
  vi.mocked(claimDraft).mockResolvedValue(announcement);
  vi.mocked(postAnnouncement).mockResolvedValue({ ok: false, message: "An owner decides." });
  expect(await send()).toEqual({ ok: false, message: "An owner decides." });
  expect(settleDraft).toHaveBeenCalledExactlyOnceWith(proposal, "proposed");
});

it("does not take a pay run for a message, or the other way round", async () => {
  vi.mocked(claimDraft).mockResolvedValue(bonus);
  expect(await send()).toMatchObject({ ok: false });
  vi.mocked(claimDraft).mockResolvedValue(announcement);
  expect(await confirm()).toMatchObject({ ok: false });
  expect(postAnnouncement).not.toHaveBeenCalled();
  expect(createRun).not.toHaveBeenCalled();
});

it("does not even open a message for an auditor", async () => {
  asRole("auditor");
  expect(await send()).toMatchObject({ ok: false });
  expect(claimDraft).not.toHaveBeenCalled();
});
