import { expect, it } from "vitest";
import { claimsPaid, namesAnAmount } from "./wording";

it.each([
  "You get $500",
  "It is 1,250 this time",
  "Everyone gets 300 USDT",
  "USDC 40 each",
  "A bonus of 4000",
  "That is 12.5 euros",
  "50 tokens",
  "€ 20",
])("finds the amount in: %s", (text) => expect(namesAnAmount(text)).toBe(true));

it.each([
  "The office is closed on 28 January 2027.",
  "Payday is 2027-01-28, in 3 days.",
  "Room 204 at 10:30.",
  "There are 12 of us.",
  "The January 2027 pay run is approved.",
])("finds none in: %s", (text) => expect(namesAnAmount(text)).toBe(false));

it.each([
  "Everyone has been paid.",
  "The January payroll is complete, and payments have been sent.",
  "Your salary was sent today.",
  "We have paid you all.",
  "You were all paid yesterday.",
  "Your pay has arrived.",
])("hears that people were paid in: %s", (text) => expect(claimsPaid(text)).toBe(true));

it.each([
  "We plan to pay you on Friday.",
  "Payday is coming up.",
  "You will be paid on 28 January.",
  "Please check that your pay wallet is set.",
  "Your payment is still being prepared.",
])("does not in: %s", (text) => expect(claimsPaid(text)).toBe(false));
