"use server";

import type { Route } from "next";
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { WORKSPACE_HOME } from "@/features/access/access";
import { TERMS_VERSION } from "@/config/terms";
import { managesOrganisation, type Workspace } from "@/features/access/roles";
import { type ActionResult, done, failed } from "@/lib/action-result";
import { authoriseEmployer, ORGANISATION_COOKIE, requireSession } from "@/server/auth/session";
import { requireSupabase } from "@/server/supabase/client";
import {
  type NewOrganisationInput,
  newOrganisationSchema,
  type OrganisationInput,
  organisationSchema,
  type PayrollInput,
  payrollSchema,
  type ProfileInput,
  profileSchema,
} from "./schema";
import { furthestStep, type OnboardingStep } from "./steps";

// Every action takes the organisation from the browser and checks it with authoriseEmployer.

const NOT_ALLOWED = failed("Only owners and administrators can change this.");
const INVALID = failed("Check the highlighted details.");

function notSaved(what: string, error: { code?: string }) {
  console.error(`[organisation] saving ${what} failed`, { code: error.code });
  return failed("We could not save this. Try again in a moment.");
}

async function rememberOrganisation(organisationId: string) {
  (await cookies()).set(ORGANISATION_COOKIE, organisationId, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
  });
}

/**
 * During onboarding, records that a step is finished and moves on. Afterwards the same forms live in
 * settings, where saving just refreshes the page.
 */
async function finishStep(organisationId: string, step: OnboardingStep): Promise<ActionResult> {
  const supabase = await requireSupabase();
  const { data, error } = await supabase
    .from("organisations")
    .select("onboarding_step, onboarded_at")
    .eq("id", organisationId)
    .single();
  if (error) return notSaved("progress", error);
  if (data.onboarded_at) {
    revalidatePath("/app/employer", "layout");
    return done;
  }

  const reached = furthestStep(data.onboarding_step, step);
  if (reached !== data.onboarding_step) {
    const update = await supabase
      .from("organisations")
      .update({ onboarding_step: reached })
      .eq("id", organisationId);
    if (update.error) return notSaved("progress", update.error);
  }
  // The progress rail lives in the layout, which navigation alone would leave as it was.
  revalidatePath("/onboarding", "layout");
  redirect(`/onboarding/${furthestStep("profile", step)}` as Route);
}

/**
 * Creates the organisation. The database makes the wallet that signed in its owner, in the same
 * transaction, so there is never one without an owner.
 */
export async function createOrganisation(input: NewOrganisationInput): Promise<ActionResult> {
  const parsed = newOrganisationSchema.safeParse(input);
  if (!parsed.success) return INVALID;
  await requireSession();
  const { data, error } = await (
    await requireSupabase()
  ).rpc("create_organisation", {
    organisation_name: parsed.data.name,
    accepted_terms: TERMS_VERSION,
  });
  if (error) return notSaved("the organisation", error);
  await rememberOrganisation(data);
  return saveOrganisation(data, parsed.data);
}

export async function saveOrganisation(
  organisationId: string,
  input: OrganisationInput,
): Promise<ActionResult> {
  const parsed = organisationSchema.safeParse(input);
  if (!parsed.success) return INVALID;
  const { name, legalName, teamSize } = parsed.data;
  if (!(await authoriseEmployer(organisationId, managesOrganisation))) return NOT_ALLOWED;

  const { data, error } = await (
    await requireSupabase()
  )
    .from("organisations")
    .update({ name, legal_name: legalName || null, team_size: teamSize })
    .eq("id", organisationId)
    .select("onboarded_at")
    .single();
  if (error) return notSaved("the organisation", error);
  if (!data.onboarded_at) {
    revalidatePath("/onboarding", "layout");
    redirect("/onboarding/profile");
  }
  revalidatePath("/app/employer", "layout");
  return done;
}

export async function saveOrganisationProfile(
  organisationId: string,
  input: ProfileInput,
): Promise<ActionResult> {
  const parsed = profileSchema.safeParse(input);
  if (!parsed.success) return INVALID;
  if (!(await authoriseEmployer(organisationId, managesOrganisation))) return NOT_ALLOWED;

  const { country, industry, website } = parsed.data;
  const { error } = await (
    await requireSupabase()
  )
    .from("organisations")
    .update({ country, industry: industry || null, website: website || null })
    .eq("id", organisationId);
  return error ? notSaved("the profile", error) : finishStep(organisationId, "profile");
}

export async function savePayrollSettings(
  organisationId: string,
  input: PayrollInput,
): Promise<ActionResult> {
  const parsed = payrollSchema.safeParse(input);
  if (!parsed.success) return INVALID;
  if (!(await authoriseEmployer(organisationId, managesOrganisation))) return NOT_ALLOWED;

  const { error } = await (
    await requireSupabase()
  )
    .from("payroll_settings")
    .upsert({ organisation_id: organisationId, pay_frequency: parsed.data.payFrequency });
  return error ? notSaved("payroll settings", error) : finishStep(organisationId, "payroll");
}

/** For the two steps that can be left for later. */
export async function continueFrom(
  organisationId: string,
  step: "team" | "wallet",
): Promise<ActionResult> {
  if (!(await authoriseEmployer(organisationId, managesOrganisation))) return NOT_ALLOWED;
  return finishStep(organisationId, step === "team" ? "team" : "wallet");
}

export async function completeOnboarding(organisationId: string): Promise<ActionResult> {
  if (!(await authoriseEmployer(organisationId, managesOrganisation))) return NOT_ALLOWED;
  const supabase = await requireSupabase();
  const [organisation, payroll] = await Promise.all([
    supabase.from("organisations").select("country").eq("id", organisationId).single(),
    supabase.from("payroll_settings").select("pay_frequency").eq("organisation_id", organisationId),
  ]);
  if (!organisation.data?.country) redirect("/onboarding/profile");
  if (!payroll.data?.length) redirect("/onboarding/payroll");

  const { error } = await supabase
    .from("organisations")
    .update({ onboarded_at: new Date().toISOString() })
    .eq("id", organisationId);
  if (error) return notSaved("the organisation", error);
  await rememberOrganisation(organisationId);
  redirect(WORKSPACE_HOME.employer);
}

/** Moves to another of the caller's own workspaces. */
export async function switchWorkspace(organisationId: string, workspace: Workspace) {
  const { memberships } = await requireSession();
  const allowed = memberships.some(
    (membership) =>
      membership.organisationId === organisationId && membership.workspace === workspace,
  );
  if (!allowed) redirect("/app");
  await rememberOrganisation(organisationId);
  redirect(WORKSPACE_HOME[workspace]);
}
