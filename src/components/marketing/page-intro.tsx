import type { ReactNode } from "react";

/** The top of an inner page. */
export function PageIntro({ title, children }: { title: string; children: ReactNode }) {
  return (
    <header className="relative isolate overflow-hidden">
      <span
        aria-hidden
        className="absolute inset-x-0 top-0 -z-1 h-full bg-[radial-gradient(50rem_22rem_at_50%_-10%,var(--glow),transparent)]"
      />
      <div className="container-page pt-14 pb-14 text-center sm:pt-20 lg:pt-24 lg:pb-16">
        <h1 className="mx-auto max-w-4xl animate-enter text-hero">{title}</h1>
        <p className="mx-auto mt-7 max-w-2xl animate-enter text-lead text-muted-foreground [animation-delay:90ms]">
          {children}
        </p>
      </div>
    </header>
  );
}
