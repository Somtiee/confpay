import { Check, UserCheck } from "lucide-react";
import type { ReactNode } from "react";
import { StatusBadge } from "@/components/ui/status-badge";
import { cn } from "@/lib/utils";

export type Approval = {
  id: string;
  reference: string;
  payees: number;
  given: number;
  required: number;
  detail: string;
};

/** Payments waiting for people. Shows how far each one is from what the policy asks for. */
export function ApprovalPanel({
  approvals,
  empty,
  action,
}: {
  approvals: readonly Approval[];
  empty: ReactNode;
  /** What the viewer may do about one. Leave out for those who may only watch. */
  action?: (approval: Approval) => ReactNode;
}) {
  if (approvals.length === 0) return empty;
  return (
    <ul className="divide-y">
      {approvals.map((approval) => {
        const { id, reference, payees, given, required, detail } = approval;
        const enough = given >= required;
        return (
          <li key={id} className="px-5 py-4 text-sm">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate font-medium">{reference}</p>
                <p className="text-xs text-muted-foreground">
                  {payees} {payees === 1 ? "person" : "people"} · {detail}
                </p>
              </div>
              <StatusBadge tone={enough ? "success" : "neutral"}>
                {enough ? "Approved" : "Waiting"}
              </StatusBadge>
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <span className="flex gap-1.5" aria-hidden>
                {Array.from({ length: required }, (_, index) => (
                  <span
                    key={index}
                    className={cn(
                      "flex size-7 items-center justify-center rounded-full border border-dashed border-input/60 text-muted-foreground transition-colors duration-300",
                      index < given &&
                        "border-solid border-transparent bg-success-soft text-success",
                    )}
                  >
                    {index < given ? (
                      <Check className="size-3.5" strokeWidth={2.5} />
                    ) : (
                      <UserCheck className="size-3.5" />
                    )}
                  </span>
                ))}
              </span>
              <span className="mr-auto text-xs text-muted-foreground">
                {given} of {required} {required === 1 ? "approval" : "approvals"}
              </span>
              {action?.(approval)}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
