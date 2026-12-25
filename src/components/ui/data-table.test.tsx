import { render, screen, within } from "@testing-library/react";
import { expect, it } from "vitest";
import { type Column, DataTable } from "./data-table";

type Row = { name: string; team: string };
const columns: Column<Row>[] = [
  { id: "name", header: "Name", compact: "lead", cell: (row) => row.name },
  { id: "team", header: "Team", compact: "detail", cell: (row) => row.team },
];

it("offers the same rows as a table and as a compact list", () => {
  render(
    <DataTable
      caption="People"
      columns={columns}
      rows={[{ name: "Ada", team: "Research" }]}
      rowKey={(row) => row.name}
    />,
  );
  expect(within(screen.getByRole("table", { name: "People" })).getByText("Research")).toBeVisible();
  const list = within(screen.getByRole("list", { name: "People" }));
  expect(list.getByText("Team")).toBeInTheDocument();
  expect(list.getByText("Research")).toBeInTheDocument();
});

it("shows the empty state instead of bare headers", () => {
  render(
    <DataTable
      caption="People"
      columns={columns}
      rows={[]}
      rowKey={(r) => r.name}
      empty="No one"
    />,
  );
  expect(screen.getByText("No one")).toBeInTheDocument();
  expect(screen.queryByRole("table")).not.toBeInTheDocument();
});
