import type { Metadata } from "next";
import { Alert } from "@/components/ui/alert";
import { managesOrganisation } from "@/features/access/roles";
import { CalendarForm } from "@/features/payroll/calendar-form";
import { getPayCalendar } from "@/features/payroll/queries";
import { TIME_ZONES } from "@/features/payroll/schema";
import { requireWorkspace } from "@/server/auth/session";

export const metadata: Metadata = { title: "Pay calendar" };

export default async function CalendarPage() {
  const { membership } = await requireWorkspace("employer");
  const calendar = await getPayCalendar(membership.organisationId);
  return managesOrganisation(membership.role) ? (
    <CalendarForm
      organisationId={membership.organisationId}
      calendar={calendar}
      timeZones={TIME_ZONES}
    />
  ) : (
    <Alert>
      Pay dates follow {calendar.timeZone.replaceAll("_", " ")}, with {calendar.holidays.length}{" "}
      days off on record. An owner or administrator can change that.
    </Alert>
  );
}
