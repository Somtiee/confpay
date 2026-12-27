/** The pages someone can go to Google from, and so comes back to. Nobody is sent anywhere else. */
export const PLACES = {
  // To connect a mailbox.
  communication: "/app/employer/settings/communication",
  team: "/onboarding/team",
  // To confirm one's own address.
  account: "/app/employer/account#email",
  settings: "/app/employee/settings#email",
  finish: "/onboarding/finish",
  welcome: "/welcome/email",
} as const;

export const MAILBOX_PLACES = ["communication", "team"] as const;
export type MailboxPlace = (typeof MAILBOX_PLACES)[number];
export const ADDRESS_PLACES = ["account", "settings", "finish", "welcome"] as const;
export type AddressPlace = (typeof ADDRESS_PLACES)[number];
