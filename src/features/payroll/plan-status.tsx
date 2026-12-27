import { Archive, CircleCheck, PauseCircle } from "lucide-react";
import { StatusBadge } from "@/components/ui/status-badge";
import type { PlanStatus } from "@/server/supabase/database.types";

const STATUS = {
  active: { label: "Running", tone: "success", icon: CircleCheck },
  paused: { label: "Paused", tone: "warning", icon: PauseCircle },
  archived: { label: "Archived", tone: "neutral", icon: Archive },
} as const;

export function PlanStatusBadge({ status }: { status: PlanStatus }) {
  const { label, tone, icon } = STATUS[status];
  return (
    <StatusBadge tone={tone} icon={icon}>
      {label}
    </StatusBadge>
  );
}
