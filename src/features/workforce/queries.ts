import "server-only";
import { cache } from "react";
import { shortAddress } from "@/lib/address";
import { requireSupabase } from "@/server/supabase/client";
import type { PayState, WorkerStatus } from "@/server/supabase/database.types";
import type { Classification } from "./fields";
import { type Filters, PAGE_SIZE } from "./filters";

const LIST_COLUMNS =
  "id, user_id, worker_name, pay_state, status, classification, job_title, department, wallet_address, contact_email";

export type ListedWorker = {
  id: string;
  /** Null until they accept their invitation. */
  userId: string | null;
  name: string;
  /** Their job and department, or the wallet they were invited with. */
  detail: string;
  classification: Classification;
  status: WorkerStatus;
  payState: PayState;
  wallet: string | null;
  email: string | null;
};

type Row = {
  id: string;
  user_id: string | null;
  worker_name: string;
  pay_state: PayState;
  status: WorkerStatus;
  classification: Classification;
  job_title: string | null;
  department: string | null;
  wallet_address: string | null;
  contact_email: string | null;
};
const listed = (row: Row): ListedWorker => ({
  id: row.id,
  userId: row.user_id,
  name: row.worker_name,
  detail:
    [row.job_title, row.department].filter(Boolean).join(", ") ||
    (row.wallet_address ? shortAddress(row.wallet_address) : "Joined before wallets"),
  classification: row.classification,
  status: row.status,
  payState: row.pay_state,
  wallet: row.wallet_address,
  email: row.contact_email,
});

/** A value inside an or() filter: quoted, so what someone types cannot add a condition. */
const quoted = (value: string) => `"${value.replace(/[\\"]/g, "\\$&")}"`;
/** Matches the text itself, wherever it stands. */
const containing = (value: string) => quoted(`%${value.replace(/[\\%_*]/g, "\\$&")}%`);

/** One page of the list. The database searches, sorts and decides what this person may see. */
export async function getDirectory(organisationId: string, filters: Filters) {
  const { q, status, type, department, pay, sort, page } = filters;
  let query = (await requireSupabase())
    .from("workers")
    .select(LIST_COLUMNS, { count: "exact" })
    .eq("organisation_id", organisationId);
  if (status === "current") query = query.neq("status", "ended");
  else query = query.eq("status", status);
  if (type !== "all") query = query.eq("classification", type);
  if (department) query = query.eq("department", department);
  if (pay !== "all") query = query.eq("pay_state", pay);
  if (q) {
    query = query.or(
      ["worker_name", "job_title", "department", "staff_number", "contact_email", "wallet_address"]
        .map((column) => `${column}.ilike.${containing(q)}`)
        .join(","),
    );
  }
  if (sort === "newest") query = query.order("created_at", { ascending: false });
  if (sort === "started")
    query = query.order("start_date", { ascending: false, nullsFirst: false });
  if (sort === "department") query = query.order("department", { nullsFirst: false });

  const from = (page - 1) * PAGE_SIZE;
  const { data, error, count } = await query
    .order("worker_name")
    .order("id")
    .range(from, from + PAGE_SIZE - 1);
  // Past the last page: someone followed an old address.
  if (error?.code === "PGRST103") return { workers: [], total: 0, pastEnd: true };
  if (error) throw new Error("Could not load the workforce", { cause: error });
  return { workers: data.map(listed), total: count ?? 0, pastEnd: false };
}

/** Counts for the figures above the list, and the departments there are to choose from. */
export async function getWorkforceSummary(organisationId: string) {
  const { data, error } = await (
    await requireSupabase()
  ).rpc("workforce_summary", { target_organisation: organisationId });
  if (error) throw new Error("Could not count the workforce", { cause: error });
  const rows = data ?? [];
  const people = (test: (row: (typeof rows)[number]) => boolean) =>
    rows.filter(test).reduce((sum, row) => sum + row.people, 0);
  const current = rows.filter(({ status }) => status !== "ended");
  const names = [...new Set(current.map(({ department }) => department))];

  return {
    everyone: people(() => true),
    current: people(({ status }) => status !== "ended"),
    active: people(({ status }) => status === "active"),
    invited: people(({ status }) => status === "invited"),
    suspended: people(({ status }) => status === "suspended"),
    ready: people(({ pay_state }) => pay_state === "ready"),
    withoutWallet: people(({ pay_state }) => pay_state === "no_wallet"),
    unapproved: people(({ pay_state }) => pay_state === "unapproved"),
    /** Largest first. The null one holds those without a department. */
    departments: names
      .map((name) => {
        const inside = current.filter(({ department }) => department === name);
        const count = (kind: Classification) =>
          inside
            .filter(({ classification }) => classification === kind)
            .reduce((sum, row) => sum + row.people, 0);
        return { name, employees: count("employee"), contractors: count("contractor") };
      })
      .sort((a, b) => b.employees + b.contractors - (a.employees + a.contractors)),
  };
}
export type WorkforceSummary = Awaited<ReturnType<typeof getWorkforceSummary>>;

/** The people a pay run could include: everyone who has joined and not left. */
export async function getPayees(organisationId: string): Promise<ListedWorker[]> {
  const { data, error } = await (
    await requireSupabase()
  )
    .from("workers")
    .select(LIST_COLUMNS)
    .eq("organisation_id", organisationId)
    .in("status", ["active", "suspended"])
    .not("user_id", "is", null)
    .order("worker_name");
  if (error) throw new Error("Could not load the workforce", { cause: error });
  return data.map(listed);
}

/** Everything the employer side may know about one person. Pay stays sealed until it is asked for. */
export async function getWorker(organisationId: string, id: string) {
  const supabase = await requireSupabase();
  const { data: worker, error } = await supabase
    .from("workers")
    .select(
      `${LIST_COLUMNS}, full_name, staff_number, employment_basis, start_date, end_date, pay_frequency, payroll_eligible, approved_payout_address, approved_payout_at, created_at`,
    )
    .eq("organisation_id", organisationId)
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error("Could not load this person", { cause: error });
  if (!worker) return null;

  const userId = worker.user_id;
  const [payout, history, invitation, pay, profile, member] = await Promise.all([
    userId
      ? supabase.from("personal_wallets").select("address").eq("user_id", userId).maybeSingle()
      : null,
    userId
      ? supabase
          .from("payment_destination_history")
          .select("id, address, verified_at, effective_from, effective_until")
          .eq("purpose", "payout")
          .eq("user_id", userId)
          .order("id", { ascending: false })
          .limit(20)
      : null,
    supabase
      .from("invitations")
      .select("id, expires_at, accepted_at, revoked_at")
      .eq("worker_id", id)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    // How often it changed and when. Row level security leaves this empty for who may not read pay.
    supabase.from("compensation").select("id", { count: "exact", head: true }).eq("worker_id", id),
    userId ? supabase.from("profiles").select("email").eq("id", userId).maybeSingle() : null,
    userId
      ? supabase
          .from("member_roles")
          .select("role")
          .eq("organisation_id", organisationId)
          .eq("user_id", userId)
          .eq("workspace", "employee")
          .maybeSingle()
      : null,
  ]);
  const failure =
    payout?.error ??
    history?.error ??
    invitation.error ??
    pay.error ??
    profile?.error ??
    member?.error;
  if (failure) throw new Error("Could not load this person", { cause: failure });

  return {
    ...listed(worker),
    recordedName: worker.full_name,
    jobTitle: worker.job_title,
    department: worker.department,
    staffNumber: worker.staff_number,
    employmentBasis: worker.employment_basis,
    startDate: worker.start_date,
    endDate: worker.end_date,
    payFrequency: worker.pay_frequency,
    eligible: worker.payroll_eligible,
    addedAt: worker.created_at,
    /** The address they gave themselves and confirmed, if they did. */
    confirmedEmail: profile?.data?.email ?? null,
    payout: payout?.data?.address ?? null,
    approvedAt: worker.approved_payout_at,
    payoutHistory: (history?.data ?? []).map((row) => ({
      id: row.id,
      address: row.address,
      verified: row.verified_at !== null,
      from: row.effective_from,
      until: row.effective_until,
    })),
    invitation: invitation.data && {
      id: invitation.data.id,
      expiresAt: invitation.data.expires_at,
      open: invitation.data.accepted_at === null && invitation.data.revoked_at === null,
    },
    payRecords: pay.count ?? 0,
    /** Whether their portal for this organisation is open. It closes when they are removed. */
    hasAccess: Boolean(member?.data),
  };
}
export type Worker = NonNullable<Awaited<ReturnType<typeof getWorker>>>;

export const getOrganisationSettings = cache(async (organisationId: string) => {
  const { data, error } = await (
    await requireSupabase()
  )
    .from("organisation_settings")
    .select(
      "admins_read_pay, auditors_read_pay, approve_payout_wallets, notify_approvers, notify_wallet_changes, email_invitations",
    )
    .eq("organisation_id", organisationId)
    .single();
  if (error) throw new Error("Could not load the settings", { cause: error });
  return data;
});

/** What every employer has on record about the signed-in person, newest first. No pay in it. */
export async function getOwnEmployments() {
  const { data, error } = await (await requireSupabase()).rpc("my_employment", {});
  if (error) throw new Error("Could not load your employment", { cause: error });
  return data;
}
export const getOwnEmployment = async (organisationId: string) =>
  (await getOwnEmployments()).find((row) => row.organisation_id === organisationId) ?? null;
export type OwnEmployment = NonNullable<Awaited<ReturnType<typeof getOwnEmployment>>>;
