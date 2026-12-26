import { z } from "zod";

/** Mirrors the check on document_versions. The host refuses requests much larger than this. */
export const MAX_FILE_BYTES = 4 * 1024 * 1024;
export const ACCEPTED_FILES = ".pdf,.png,.jpg,.jpeg";

export const DOCUMENT_KINDS = [
  { value: "contract", label: "Contract" },
  { value: "payslip", label: "Payslip" },
  { value: "statement", label: "Payroll statement" },
  { value: "identity", label: "Identity document" },
  { value: "tax", label: "Tax form" },
  { value: "other", label: "Other" },
] as const;
export const documentLabel = (kind: string) =>
  DOCUMENT_KINDS.find(({ value }) => value === kind)?.label ?? "Document";

/** What people may add about themselves. The rest is their employer's to issue. */
export const OWN_KINDS = DOCUMENT_KINDS.filter(({ value }) =>
  ["identity", "tax", "other"].includes(value),
);
/** What belongs to one person, and what to the whole organisation. */
export const PERSON_KINDS = DOCUMENT_KINDS.filter(({ value }) => value !== "statement");
export const ORGANISATION_KINDS = DOCUMENT_KINDS.filter(({ value }) =>
  ["statement", "other"].includes(value),
);
/** These say what people earn, so only those who may read pay can open them. */
export const isAboutPay = (kind: string) => kind === "payslip" || kind === "statement";

export const uploadSchema = z.object({
  file: z.instanceof(File, { message: "Choose a file" }),
  organisationId: z.uuid(),
  workerId: z.uuid().nullable(),
  /** The document this is a newer version of. */
  documentId: z.uuid().nullable(),
  kind: z.enum(DOCUMENT_KINDS.map(({ value }) => value)),
  title: z.string().trim().min(1, "Give it a name").max(120, "Use 120 characters or fewer"),
  shared: z.boolean(),
});
export type DocumentUpload = z.infer<typeof uploadSchema>;
