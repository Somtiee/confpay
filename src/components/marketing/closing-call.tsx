import Link from "next/link";
import { Button } from "@/components/ui/button";

export function ClosingCall({ title, children }: { title: string; children: string }) {
  return (
    <section className="container-page py-section">
      <div className="grid gap-8 border-t pt-12 lg:grid-cols-[1fr_auto] lg:items-end">
        <div>
          <h2 className="max-w-2xl text-title">{title}</h2>
          <p className="mt-4 max-w-prose text-lead text-muted-foreground">{children}</p>
        </div>
        <div className="flex flex-wrap gap-3">
          <Button asChild variant="accent" size="lg">
            <Link href="/register">Register your organisation</Link>
          </Button>
          <Button asChild variant="outline" size="lg">
            <Link href="/sign-in">Sign in</Link>
          </Button>
        </div>
      </div>
    </section>
  );
}
