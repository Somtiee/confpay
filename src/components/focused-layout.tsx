import type { ReactNode } from "react";
import { Logo } from "@/components/brand/logo";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { cn } from "@/lib/utils";

/** One task, no navigation. `aside` fills the other half of the screen when there is room for it. */
export function FocusedLayout({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
  return (
    <div className={cn("min-h-dvh", aside && "lg:grid lg:grid-cols-2")}>
      <div className="flex min-h-dvh flex-col px-gutter py-4">
        <header className="flex items-center justify-between">
          <Logo />
          <ThemeToggle />
        </header>
        <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center py-12">
          {children}
        </main>
      </div>
      {aside ? (
        <aside className="hidden border-l bg-subtle p-12 lg:flex lg:flex-col lg:justify-center xl:p-20">
          {aside}
        </aside>
      ) : null}
    </div>
  );
}
