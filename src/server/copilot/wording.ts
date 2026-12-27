import { payrollToken } from "@/blockchain/network";

/*
 * What a drafted message may not say. A person still reads every word before it goes anywhere: this
 * catches what they might read over.
 */

const NUMBER = String.raw`\d[\d.,\s]*`;
const UNITS = `${payrollToken.symbol}|usdt|usdc|usd|eur|gbp|ngn|bnb|dollars?|euros?|pounds?|naira|tokens?`;
const MONEY = new RegExp(
  [
    String.raw`[$€£¥₦₹]\s?\d`,
    String.raw`${NUMBER}(?:${UNITS})\b`,
    String.raw`\b(?:${UNITS})\s?\d`,
    // 1,250 or 4000.50, but not a year.
    String.raw`\b\d{1,3}(?:[,.]\d{3})+\b`,
    String.raw`\b(?!(?:19|20)\d{2}\b)\d{4,}(?:\.\d+)?\b`,
  ].join("|"),
  "i",
);
export const namesAnAmount = (text: string) => MONEY.test(text);

const PAID = [
  /\b(?:was|were|is|are|been|got|already|now|fully)\s+(?:(?:all|now|already|fully|successfully)\s+)*paid\b/i,
  /\b(?:payments?|payroll|salar(?:y|ies)|wages|pay)\b[^.!?\n]{0,40}\b(?:(?:has|have|was|were|is|are)\s+(?:been\s+|now\s+|all\s+)*(?:sent|completed?|made|confirmed|processed|executed|received|arrived|landed|gone out)|went out|arrived|landed)\b/i,
  /\b(?:we|i)(?:'ve|\s+have)?\s+(?:just\s+|already\s+)*(?:paid|sent)\b/i,
];
/** Whether it says that people have been paid, which only a finished pay run can bear out. */
export const claimsPaid = (text: string) => PAID.some((pattern) => pattern.test(text));
