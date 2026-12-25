import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = { title: "Register your organisation" };

export default function RegisterPage() {
  return (
    <>
      <h1 className="text-2xl">Register your organisation</h1>
      <p className="mt-4 text-muted-foreground">
        Registration is not open yet. You can read how CONFPAY works in the meantime.
      </p>
      <Button asChild className="mt-6 self-start">
        <Link href="/product">How it works</Link>
      </Button>
    </>
  );
}
