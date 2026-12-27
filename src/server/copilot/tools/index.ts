import "server-only";
import { z } from "zod";
import type { ToolSpec } from "@/server/ai/provider";
import type { Tool } from "../tool";
import {
  checkImport,
  checkRecipientEligibility,
  checkWalletDestinations,
  comparePayrollCycles,
  getPayrollDraft,
  validatePayrollRecords,
} from "./check";
import { createMessageDraft } from "./message";
import { createPayrollDraft } from "./propose";
import {
  findPeopleTool,
  generatePayrollReport,
  getPaymentStatus,
  getPayrollChanges,
  getPayrollHistory,
  getPayrollSummary,
  getScheduleDetails,
  getUpcomingPayroll,
  getWorkforceSummary,
} from "./read";

/**
 * Everything the copilot can do, which is all of it: read, check and propose. Nothing here submits,
 * approves, signs or pays, sends an email, changes a role, a policy or a record, or runs a query a
 * model wrote.
 */
export const TOOLS: readonly Tool[] = [
  getPayrollSummary,
  getUpcomingPayroll,
  getPayrollHistory,
  getWorkforceSummary,
  findPeopleTool,
  getPayrollChanges,
  validatePayrollRecords,
  comparePayrollCycles,
  checkRecipientEligibility,
  checkWalletDestinations,
  createPayrollDraft,
  createMessageDraft,
  getPayrollDraft,
  getScheduleDetails,
  getPaymentStatus,
  generatePayrollReport,
  checkImport,
];

export const findTool = (name: string) => TOOLS.find((tool) => tool.name === name);

/** The tools as a model is told about them. The same for everyone, so that it can be cached. */
export const TOOL_SPECS: readonly ToolSpec[] = TOOLS.map(({ name, description, input }) => {
  const parameters = z.toJSONSchema(input, { io: "input" });
  delete parameters.$schema;
  return { name, description, parameters };
});
