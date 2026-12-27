import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, test } from "vitest";
import { pageHref, PageLinks } from "./page-bar";
import { PagedList } from "./paged-list";

const people = (count: number) =>
  Array.from({ length: count }, (_, index) => <li key={index}>Person {index + 1}</li>);

test("shows some at a time, and says where that is", async () => {
  const user = userEvent.setup();
  render(<PagedList label="People">{people(23)}</PagedList>);
  const list = screen.getByRole("list", { name: "People" });
  expect(within(list).getAllByRole("listitem")).toHaveLength(10);
  expect(screen.getByRole("status")).toHaveTextContent("1 to 10 of 23");
  expect(screen.getByRole("button", { name: "Previous page" })).toBeDisabled();
  await user.click(screen.getByRole("button", { name: "Next page" }));
  await user.click(screen.getByRole("button", { name: "Next page" }));
  expect(within(list).getAllByRole("listitem")).toHaveLength(3);
  expect(screen.getByRole("status")).toHaveTextContent("21 to 23 of 23");
  expect(screen.getByRole("button", { name: "Next page" })).toBeDisabled();
});

test("a short list has no pages, and one that shrinks never leaves an empty page", async () => {
  const user = userEvent.setup();
  const { rerender } = render(<PagedList>{people(11)}</PagedList>);
  await user.click(screen.getByRole("button", { name: "Next page" }));
  expect(screen.getByText("Person 11")).toBeInTheDocument();
  rerender(<PagedList>{people(10)}</PagedList>);
  expect(screen.getAllByRole("listitem")).toHaveLength(10);
  expect(screen.queryByRole("navigation")).not.toBeInTheDocument();
});

test("pages with addresses keep what else is in the address", () => {
  const href = (to: number) => pageHref("/runs", "runs", to, { keep: { show: "paid", x: "" } });
  render(<PageLinks page={2} size={10} total={30} href={href} />);
  expect(screen.getByRole("link", { name: "Previous page" })).toHaveAttribute(
    "href",
    "/runs?show=paid#runs",
  );
  expect(screen.getByRole("link", { name: "Next page" })).toHaveAttribute(
    "href",
    "/runs?show=paid&page=3#runs",
  );
});
