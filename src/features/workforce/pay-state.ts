import {
  CircleSlash,
  Clock,
  LogOut,
  type LucideIcon,
  PauseCircle,
  ShieldQuestion,
  WalletCards,
  WalletMinimal,
} from "lucide-react";
import type { PayState } from "@/server/supabase/database.types";

/** How each answer of pay_state() is shown. `reason` completes a sentence that starts with a name. */
export const PAY_STATES: Record<
  PayState,
  {
    label: string;
    tone: "success" | "warning" | "neutral";
    icon: LucideIcon;
    reason: string | null;
  }
> = {
  ready: { label: "Ready to pay", tone: "success", icon: WalletCards, reason: null },
  no_wallet: {
    label: "No pay wallet",
    tone: "warning",
    icon: WalletMinimal,
    reason: "has not chosen a pay wallet",
  },
  unapproved: {
    label: "Wallet to approve",
    tone: "warning",
    icon: ShieldQuestion,
    reason: "has a pay wallet that is not approved yet",
  },
  excluded: {
    label: "Left out of payroll",
    tone: "neutral",
    icon: CircleSlash,
    reason: "is left out of payroll",
  },
  invited: { label: "Invited", tone: "neutral", icon: Clock, reason: "has not joined yet" },
  suspended: { label: "Suspended", tone: "warning", icon: PauseCircle, reason: "is suspended" },
  ended: { label: "Left", tone: "neutral", icon: LogOut, reason: "has left" },
};
