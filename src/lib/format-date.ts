const dateFormat = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeZone: "UTC" });
const timeFormat = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "UTC",
});

/** In UTC, so the server and every reader of a shared record see the same day. */
export const formatDate = (value: string) => dateFormat.format(new Date(value));
/** A moment where an organisation is, naming its offset: "28 Dec 2026, 00:00 GMT+1". */
export const formatMoment = (value: string, timeZone: string) =>
  new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone,
    timeZoneName: "short",
  }).format(new Date(value));
export const formatDateTime = (value: string) => `${timeFormat.format(new Date(value))} UTC`;
