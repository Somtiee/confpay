import type { ReactNode } from "react";
import { Logo } from "@/components/brand/logo";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { cn } from "@/lib/utils";

/** One task, no navigation. `aside` fills the other half of the screen when there is room for it. */
export function FocusedLayout({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
  return (
    <div className={cn("relative isolate min-h-dvh", aside && "lg:grid lg:grid-cols-[1fr_1.05fr]")}>
      <span
        aria-hidden
        className="absolute inset-x-0 top-0 -z-1 h-96 bg-[radial-gradient(40rem_16rem_at_50%_-10%,var(--glow),transparent)]"
      />
      <div className="flex min-h-dvh flex-col px-gutter py-4">
        <header className="flex items-center justify-between">
          <Logo />
          <ThemeToggle />
        </header>
        <main
          className={cn(
            "mx-auto flex w-full flex-1 animate-enter flex-col justify-center py-12",
            aside ? "max-w-sm" : "max-w-md",
          )}
        >
          {children}
        </main>
      </div>
      {aside ? (
        <aside
          data-theme="dark"
          className="relative isolate m-3 hidden overflow-hidden rounded-xl border bg-surface p-12 text-foreground lg:flex lg:flex-col lg:justify-center xl:p-16"
        >
          <span
            aria-hidden
            className="absolute inset-0 -z-1 bg-[radial-gradient(44rem_30rem_at_70%_110%,color-mix(in_oklab,var(--accent),transparent_58%),transparent_75%)]"
          />
          <span aria-hidden className="absolute inset-0 -z-1 ledger-lines opacity-50" />
          {aside}
        </aside>
      ) : null}
    </div>
  );
}
