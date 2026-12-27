"use client";

import type { ComponentProps } from "react";
import { CommandCentre } from "@/features/payments/command-centre";
import type { Payee } from "@/features/payments/payee";
import { tallyOf } from "@/features/payments/execution-state";
import { leaveOutUnpaid } from "./actions";
import { ReasonDialog } from "./reason-dialog";

const isAnyMoving = (payees: Payee[]) => {
  const { moving, unsure } = tallyOf(payees.map(({ state }) => state));
  return moving + unsure > 0;
};

/** Everyone in a run that has been approved, with a way to give up on whoever cannot be paid. */
export const RunPayments = ({
  mayLeaveOut,
  ...props
}: Omit<ComponentProps<typeof CommandCentre>, "rowAction"> & {
  /** Whether what is left may be given up on. */
  mayLeaveOut: boolean;
}) => (
  <CommandCentre
    {...props}
    // The database refuses as long as anything is on its way.
    {...(mayLeaveOut &&
      !isAnyMoving(props.payees) && {
        rowAction: ({ key, item }) => (
          <ReasonDialog
            trigger="Leave out"
            title={`Leave out ${item.name}?`}
            description="They are not paid in this run, and the reason stays on record. You can pay them another way later."
            confirm="Leave out"
            placeholder="Such as paid by bank this time"
            action={(reason) => leaveOutUnpaid(key, reason)}
          />
        ),
      })}
  />
);
