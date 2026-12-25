import type { ReactNode } from "react";

export function PageIntro({ title, children }: { title: string; children: ReactNode }) {
  return (
    <header className="container-page pt-12 pb-14 sm:pt-20 lg:pt-28 lg:pb-20">
      <h1 className="max-w-4xl text-hero">{title}</h1>
      <p className="mt-7 max-w-2xl text-lead text-muted-foreground">{children}</p>
    </header>
  );
}
