import { z } from "zod";

export const emailSchema = z.object({
  email: z.email("Enter a valid email address").max(254),
});
export type EmailInput = z.infer<typeof emailSchema>;

export const codeSchema = z.object({
  code: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9]{4}[\s-]*[A-Za-z0-9]{4}$/, "Enter the 8 characters from the email"),
});
export type CodeInput = z.infer<typeof codeSchema>;

/** What the address of a page says after coming back from Google with someone's own address. */
export const ADDRESS_OUTCOMES: Record<string, string> = {
  taken: "That address cannot be used here. Choose another one.",
  declined: "You did not allow it at Google, so nothing changed.",
  invalid:
    "That answer from Google could not be used. It may have taken longer than ten minutes. Start again here.",
  unavailable: "Google could not complete this. Try again in a moment.",
  unsaved: "We could not save it. Try again in a moment.",
};
