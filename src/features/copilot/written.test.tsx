import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import type { Names } from "./cards";
import { Written } from "./written";

const names: Names = {
  "person-0123456789": { name: "Ada Quill", href: "/app/employer/workforce/1" as never },
};

it("puts names where the model only had references", () => {
  render(<Written names={names}>{"[[person-0123456789]] has **no wallet** yet."}</Written>);
  expect(screen.getByRole("link", { name: "Ada Quill" })).toHaveAttribute(
    "href",
    "/app/employer/workforce/1",
  );
  expect(document.body).toHaveTextContent("Ada Quill has no wallet yet.");
});

it("does not give away or link a reference it does not know", () => {
  render(<Written names={names}>{"See [[person-ffffffffff]]."}</Written>);
  expect(document.body).toHaveTextContent("See a record you cannot see.");
  expect(screen.queryByRole("link")).toBeNull();
});

it("shows HTML and links as the text they are", () => {
  render(
    <Written names={names}>
      {'<img src=x onerror="alert(1)"> [pay](https://evil.example) <script>1</script>'}
    </Written>,
  );
  expect(document.querySelector("img, script, a")).toBeNull();
  expect(document.body).toHaveTextContent("<img src=x");
});

it("does not show half of a reference while it arrives", () => {
  render(
    <Written names={names} streaming>
      {"Ready for [[person-01"}
    </Written>,
  );
  expect(document.body.textContent).toBe("Ready for ");
});

it("understands lists", () => {
  render(<Written names={names}>{"To do:\n- One\n- Two\n\n1. First"}</Written>);
  expect(screen.getAllByRole("listitem").map((item) => item.textContent)).toEqual([
    "One",
    "Two",
    "First",
  ]);
});
