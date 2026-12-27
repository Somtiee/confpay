import { formatUnits } from "viem";
import { payrollToken } from "@/blockchain/network";
import type { Flag, Line } from "./allocation";
import type { Candidate, PayRun } from "./queries";

/** An amount the way someone would type it. Nothing at all for zero. */
export const typed = (amount: bigint) =>
  amount === 0n ? "" : formatUnits(amount, payrollToken.decimals);

/** The people of a stored run, as the studio edits them. */
export const toLines = (run: Pick<PayRun, "items">): Line[] =>
  run.items.flatMap((item) =>
    item.workerId
      ? [
          {
            workerId: item.workerId,
            name: item.name,
            detail: item.detail,
            classification: item.classification,
            payState: item.payState,
            base: item.allocation ? typed(item.allocation.base) : "",
            bonus: item.allocation ? typed(item.allocation.bonus) : "",
            adjustment: item.allocation ? typed(item.allocation.adjustment) : "",
            note: item.note ?? "",
            excluded: item.excluded,
          },
        ]
      : [],
  );

export const flagsOf = (run: Pick<PayRun, "items">) =>
  new Map<string, readonly Flag[]>(
    run.items.flatMap(({ workerId, flags }) => (workerId ? [[workerId, flags]] : [])),
  );

/** Someone who is added to a run or a plan. */
export const newLine = (person: Candidate, base = ""): Line => ({
  workerId: person.id,
  name: person.name,
  detail: person.detail,
  classification: person.classification,
  payState: person.payState,
  base,
  bonus: "",
  adjustment: "",
  note: "",
  excluded: null,
});
