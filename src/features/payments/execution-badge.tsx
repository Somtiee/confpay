import { StatusBadge } from "@/components/ui/status-badge";
import { EXECUTION_STATES, type ExecutionState } from "./execution-state";

export const ExecutionBadge = ({ state }: { state: ExecutionState }) => (
  <StatusBadge tone={EXECUTION_STATES[state].tone}>{EXECUTION_STATES[state].label}</StatusBadge>
);
