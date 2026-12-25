const dateFormat = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeZone: "UTC" });
const timeFormat = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "UTC",
});

/** In UTC, so the server and every reader of a shared record see the same day. */
export const formatDate = (value: string) => dateFormat.format(new Date(value));
export const formatDateTime = (value: string) => `${timeFormat.format(new Date(value))} UTC`;
