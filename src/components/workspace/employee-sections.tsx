import { SectionNav } from "./section-nav";

/** Pages of the employee portal that belong together, in a row under their title. */
export const PaymentsNav = () => (
  <SectionNav
    label="Payments"
    pages={[
      { href: "/app/employee/payments", label: "All payments" },
      { href: "/app/employee/receipts", label: "Receipts" },
    ]}
  />
);

export const PapersNav = () => (
  <SectionNav
    label="Payslips and documents"
    pages={[
      { href: "/app/employee/payslips", label: "Payslips" },
      { href: "/app/employee/documents", label: "Documents" },
    ]}
  />
);
