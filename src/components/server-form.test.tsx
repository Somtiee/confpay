import { render, screen } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { expect, it } from "vitest";
import { z } from "zod";
import { ServerForm } from "./server-form";

const form = (
  <ServerForm
    schema={z.object({ amount: z.string() })}
    defaultValues={{ amount: "" }}
    action={async () => ({ ok: true, data: undefined })}
    submitLabel="Send"
    pendingLabel="Sending"
  >
    {({ register }) => <input {...register("amount")} />}
  </ServerForm>
);

it("cannot put its values in the address while the page is still loading", () => {
  const page = document.createElement("div");
  page.innerHTML = renderToString(form);
  expect(page.querySelector("form")!.method).toBe("post");
  expect(page.querySelector("button")!.disabled).toBe(true);
});

it("can be sent once the page has loaded", () => {
  render(form);
  expect(screen.getByRole("button", { name: "Send" })).toHaveProperty("disabled", false);
});
