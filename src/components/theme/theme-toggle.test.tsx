import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it } from "vitest";
import { THEME_STORAGE_KEY, themeScript } from "./theme";
import { ThemeToggle } from "./theme-toggle";

afterEach(() => {
  delete document.documentElement.dataset.theme;
  localStorage.clear();
});

it("applies and remembers a theme, and goes back to the device setting", async () => {
  const user = userEvent.setup();
  render(<ThemeToggle />);

  await user.click(screen.getByRole("button", { name: "Theme" }));
  await user.click(screen.getByRole("menuitemradio", { name: "Dark" }));
  expect(document.documentElement).toHaveAttribute("data-theme", "dark");
  expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe("dark");

  await user.click(screen.getByRole("button", { name: "Theme" }));
  expect(screen.getByRole("menuitemradio", { name: "Dark" })).toBeChecked();
  await user.click(screen.getByRole("menuitemradio", { name: "Match device" }));
  expect(document.documentElement).not.toHaveAttribute("data-theme");
});

it("restores a saved theme before paint and ignores anything else in storage", () => {
  const run = () => new Function(themeScript)();

  localStorage.setItem(THEME_STORAGE_KEY, "dark");
  run();
  expect(document.documentElement).toHaveAttribute("data-theme", "dark");

  delete document.documentElement.dataset.theme;
  localStorage.setItem(THEME_STORAGE_KEY, "nonsense");
  run();
  expect(document.documentElement).not.toHaveAttribute("data-theme");
});
