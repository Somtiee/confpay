import { formatDate } from "@/lib/format-date";
import type { Progress } from "./queries";

/** How the emails about one invitation went, in a few words. */
export const progressText = ({ sent, waiting, lastAt }: Progress) =>
  waiting > 0
    ? "The email is on its way"
    : sent > 0
      ? `Emailed ${formatDate(lastAt)}`
      : "The email was not sent";
