import { SectionNav } from "@/components/workspace/section-nav";

export const WorkforceNav = ({ waiting }: { waiting: number }) => (
  <SectionNav
    label="Workforce"
    pages={[
      { href: "/app/employer/workforce", label: "People" },
      { href: "/app/employer/workforce/invitations", label: "Invitations", count: waiting },
      { href: "/app/employer/workforce/documents", label: "Documents" },
    ]}
  />
);
