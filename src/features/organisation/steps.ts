/** The employer onboarding, in order. "account" is registration, so it is always done by now. */
export const ONBOARDING_STEPS = [
  { id: "account", label: "Your account" },
  { id: "organisation", label: "Organisation" },
  { id: "profile", label: "Profile and country" },
  { id: "payroll", label: "Payroll preferences" },
  { id: "team", label: "Your team" },
  { id: "wallet", label: "Payment wallet" },
  { id: "finish", label: "Finish" },
] as const;

export type StepId = (typeof ONBOARDING_STEPS)[number]["id"];
/** What organisations.onboarding_step can hold: the furthest step reached. */
export type OnboardingStep = Exclude<StepId, "account" | "organisation">;

export const stepIndex = (id: StepId) => ONBOARDING_STEPS.findIndex((step) => step.id === id);

/** The step after a finished one, unless the organisation had already got further. */
export function furthestStep(reached: OnboardingStep, finished: OnboardingStep): OnboardingStep {
  const next = ONBOARDING_STEPS[Math.min(stepIndex(finished) + 1, ONBOARDING_STEPS.length - 1)]!;
  return stepIndex(next.id) > stepIndex(reached) ? (next.id as OnboardingStep) : reached;
}
