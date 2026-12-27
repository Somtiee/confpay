import { SectionNav } from "@/components/workspace/section-nav";

const PAGES = [
  { href: "/app/employer/settings", label: "Organisation" },
  { href: "/app/employer/settings/team", label: "Team and roles" },
  { href: "/app/employer/settings/payments", label: "Payment control" },
  { href: "/app/employer/settings/calendar", label: "Pay calendar" },
  { href: "/app/employer/settings/privacy", label: "Privacy and alerts" },
  { href: "/app/employer/settings/communication", label: "Communication" },
  { href: "/app/employer/settings/activity", label: "Activity" },
] as const;

export const SettingsNav = ({ showActivity }: { showActivity: boolean }) => (
  <SectionNav
    label="Settings"
    pages={PAGES.filter(({ label }) => showActivity || label !== "Activity")}
  />
);
