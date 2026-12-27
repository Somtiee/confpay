"use server";

import { randomUUID } from "node:crypto";
import { getAddress } from "viem";
import { z } from "zod";
import { payrollToken } from "@/blockchain/network";
import { readsPay, runsWorkforce } from "@/features/access/roles";
import type { Invited } from "@/features/people/actions";
import { invitationLink } from "@/features/people/invitation-link";
import { NOT_ALLOWED, outcome } from "@/features/people/outcome";
import { type ActionResult, failed } from "@/lib/action-result";
import { parseTokenAmount } from "@/lib/token-amount";
import { authoriseEmployer, requireSession } from "@/server/auth/session";
import { removeFiles } from "@/server/documents";
import { queueInvitations } from "@/server/mail/invitations";
import { openPay, sealingConfigured, sealPay } from "@/server/sealed";
import { requireSupabase } from "@/server/supabase/client";
import {
  detailsSchema,
  type PayInput,
  paySchema,
  type PayUnit,
  personSchema,
  type PersonToAdd,
  type WorkerDetails,
} from "./fields";
import { type Issue, MAX_ROWS, reviewPeople } from "./import";
import { getOrganisationSettings } from "./queries";

const uuid = z.uuid();
const NO_KEY =
  "Agreed pay cannot be kept yet: this site has no encryption key. Everything else can be saved.";
const refused = failed(NOT_ALLOWED);

const baseUnits = (amount: string) => parseTokenAmount(amount, payrollToken.decimals)!;

// Adding people ------------------------------------------------------------------------------

const listSchema = z
  .array(z.record(z.string(), z.string().max(400)))
  .min(1)
  .max(MAX_ROWS);

/**
 * What stands in the way of adding these people, checked against who is here now. In a very large
 * organisation it may miss someone; the database then refuses the whole list.
 */
async function findIssues(organisationId: string, people: readonly PersonToAdd[]) {
  const access = await authoriseEmployer(organisationId, runsWorkforce);
  if (!access || !listSchema.safeParse(people).success) return null;
  const { data, error } = await (
    await requireSupabase()
  )
    .from("workers")
    .select("wallet_address, staff_number")
    .eq("organisation_id", organisationId)
    .neq("status", "ended");
  if (error) throw new Error("Could not load the workforce", { cause: error });
  const lower = (values: (string | null)[]) =>
    new Set(values.flatMap((value) => value?.toLowerCase() ?? []));
  const issues = reviewPeople(people, {
    wallets: lower(data.map((row) => row.wallet_address)),
    staffNumbers: lower(data.map((row) => row.staff_number)),
  });

  const mayReadPay = readsPay(
    access.membership.role,
    await getOrganisationSettings(organisationId),
  );
  if (!mayReadPay || !sealingConfigured) {
    people.forEach(({ payAmount }, row) => {
      if (!payAmount) return;
      const message = mayReadPay ? NO_KEY : "Your role cannot set pay. Leave this empty";
      issues.push({ row, field: "payAmount", message });
    });
  }
  return issues;
}

export async function checkPeople(
  organisationId: string,
  people: PersonToAdd[],
): Promise<ActionResult<Issue[]>> {
  const issues = await findIssues(organisationId, people);
  return issues ? { ok: true, data: issues } : refused;
}

export type Added = Invited & { name: string };

/**
 * Adds all of them or none, each with an invitation only their own wallet can accept. Emailing the
 * invitations comes after that, and people are added whether or not it works.
 */
export async function addPeople(
  organisationId: string,
  input: PersonToAdd[],
  byEmail = false,
): Promise<ActionResult<Added[]>> {
  const issues = await findIssues(organisationId, input);
  if (!issues) return refused;
  if (issues.length > 0) {
    const { row, message } = issues[0]!;
    return failed(input.length === 1 ? `${message}.` : `Person ${row + 1}: ${message}.`);
  }
  const people = input.map((person) => {
    const parsed = personSchema.parse(person);
    return { ...parsed, id: randomUUID(), wallet: getAddress(parsed.wallet) };
  });

  const { data, error } = await (
    await requireSupabase()
  ).rpc("invite_workers", {
    target_organisation: organisationId,
    people: people.map(({ id, wallet, classification, payAmount, payUnit, ...details }) => ({
      id,
      wallet,
      classification,
      ...toColumns(details),
      ...(payAmount && payUnit
        ? { pay: { sealed: sealPay(id, payUnit, baseUnits(payAmount)), unit: payUnit } }
        : {}),
    })),
  });
  const result = outcome("adding people", error);
  if (!result.ok) return result;
  const invitations = new Map(data!.map((row) => [row.worker_id, row.invitation_id]));
  const written = byEmail ? people.filter(({ contactEmail }) => contactEmail) : [];
  const problems = await queueInvitations(
    written.map(({ id, contactEmail }) => ({ id: invitations.get(id)!, address: contactEmail })),
  );
  const emails = new Map(
    written.map(({ id, contactEmail }, index) => [
      id,
      { to: contactEmail, problem: problems[index] ?? null },
    ]),
  );
  return {
    ok: true,
    data: people.map(({ id, fullName, wallet }) => {
      const invitationId = invitations.get(id)!;
      return {
        id: invitationId,
        name: fullName,
        wallet,
        link: invitationLink(invitationId),
        email: emails.get(id) ?? null,
      };
    }),
  };
}

/** An empty field means there is nothing to record. */
const toColumns = (details: WorkerDetails) => ({
  full_name: details.fullName || null,
  contact_email: details.contactEmail || null,
  staff_number: details.staffNumber || null,
  job_title: details.jobTitle || null,
  department: details.department || null,
  employment_basis: details.employmentBasis || null,
  start_date: details.startDate || null,
  pay_frequency: details.payFrequency || null,
});

/** A new invitation for someone who has not joined, in place of the old one. */
export async function inviteAgain(
  organisationId: string,
  workerId: string,
): Promise<ActionResult<{ link: string }>> {
  const access = await authoriseEmployer(organisationId, runsWorkforce);
  if (!access || !uuid.safeParse(workerId).success) return refused;
  const supabase = await requireSupabase();
  const { data: worker } = await supabase
    .from("workers")
    .select("wallet_address, classification")
    .eq("id", workerId)
    .eq("organisation_id", organisationId)
    .eq("status", "invited")
    .maybeSingle();
  if (!worker?.wallet_address) return refused;
  const { data, error } = await supabase.rpc("create_invitation", {
    target_organisation: organisationId,
    invitee_wallet: worker.wallet_address,
    invitee_role: worker.classification,
  });
  const result = outcome("inviting again", error);
  return result.ok ? { ok: true, data: { link: invitationLink(data!) } } : result;
}

// One person ---------------------------------------------------------------------------------

export async function saveDetails(workerId: string, input: WorkerDetails): Promise<ActionResult> {
  await requireSession();
  const parsed = detailsSchema.safeParse(input);
  if (!uuid.safeParse(workerId).success || !parsed.success) {
    return failed("Check the highlighted details.");
  }
  return updateWorker(workerId, toColumns(parsed.data));
}

export async function setEligible(workerId: string, eligible: boolean): Promise<ActionResult> {
  await requireSession();
  if (!uuid.safeParse(workerId).success || typeof eligible !== "boolean") return refused;
  return updateWorker(workerId, { payroll_eligible: eligible });
}

type Changes = Partial<ReturnType<typeof toColumns>> & { payroll_eligible?: boolean };

async function updateWorker(workerId: string, changes: Changes): Promise<ActionResult> {
  const { data, error } = await (
    await requireSupabase()
  )
    .from("workers")
    .update(changes)
    .eq("id", workerId)
    .select("id");
  // Row level security does not refuse an update; it leaves the row alone.
  if (!error && data.length === 0) return refused;
  return outcome("saving a person", error);
}

export async function setWorkerStatus(
  workerId: string,
  status: "active" | "suspended" | "ended",
): Promise<ActionResult> {
  await requireSession();
  if (!uuid.safeParse(workerId).success) return refused;
  const { error } = await (
    await requireSupabase()
  ).rpc("set_worker_status", { target_worker: workerId, new_status: status });
  return outcome("changing a status", error);
}

/** For someone who never joined. The invitation goes with the record. */
export async function deleteWorker(workerId: string): Promise<ActionResult> {
  await requireSession();
  if (!uuid.safeParse(workerId).success) return refused;
  const { data, error } = await (
    await requireSupabase()
  ).rpc("delete_worker", { target_worker: workerId });
  if (!error) await removeFiles(data);
  return outcome("deleting a person", error);
}

export async function approvePayout(workerId: string, address: string): Promise<ActionResult> {
  await requireSession();
  if (!uuid.safeParse(workerId).success || typeof address !== "string") return refused;
  const { error } = await (
    await requireSupabase()
  ).rpc("approve_payout_wallet", { target_worker: workerId, wallet_address: address });
  return outcome("approving a pay wallet", error);
}

// Agreed pay ---------------------------------------------------------------------------------

export async function savePay(workerId: string, input: PayInput): Promise<ActionResult> {
  await requireSession();
  const parsed = paySchema.safeParse(input);
  if (!uuid.safeParse(workerId).success || !parsed.success) {
    return failed("Check the highlighted details.");
  }
  if (!sealingConfigured) return failed(NO_KEY);
  const { amount, unit, effectiveFrom } = parsed.data;
  const { error } = await (
    await requireSupabase()
  ).rpc("set_compensation", {
    target_worker: workerId,
    sealed: sealPay(workerId, unit, baseUnits(amount)),
    pay_unit: unit,
    starts: effectiveFrom || null,
  });
  return outcome("saving pay", error);
}

export type AgreedPay = { amount: string; unit: PayUnit; from: string; recordedAt: string };

/**
 * Opens someone's pay for a person the database allows, who is then in the activity log for it.
 * Amounts are in the token's smallest unit.
 */
export async function revealPay(workerId: string): Promise<ActionResult<AgreedPay[]>> {
  await requireSession();
  if (!uuid.safeParse(workerId).success) return refused;
  if (!sealingConfigured) return failed(NO_KEY);
  const { data, error } = await (
    await requireSupabase()
  ).rpc("open_compensation", { target_worker: workerId });
  if (error)
    return failed(error.message === "not_allowed" ? NOT_ALLOWED : "Try again in a moment.");
  try {
    return {
      ok: true,
      data: data.map((row) => ({
        amount: String(openPay(workerId, row.unit, row.sealed_amount)),
        unit: row.unit,
        from: row.effective_from,
        recordedAt: row.created_at,
      })),
    };
  } catch {
    console.error("[workforce] agreed pay did not open");
    return failed("This could not be opened. The site's encryption key may have changed.");
  }
}
