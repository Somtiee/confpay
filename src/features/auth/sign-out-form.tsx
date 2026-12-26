"use client";

import type { ComponentProps } from "react";
import { forgetDecrypted } from "@/blockchain/credential-store";

/** A form that signs someone out, and drops what this tab decrypted for them on the way. */
export function SignOutForm(props: Omit<ComponentProps<"form">, "onSubmit">) {
  return <form {...props} onSubmit={forgetDecrypted} />;
}
