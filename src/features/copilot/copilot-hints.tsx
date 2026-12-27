import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { CopilotMark } from "@/components/product/copilot-mark";
import { cn } from "@/lib/utils";
import { copilotLink, TASKS, type TaskId } from "./tasks";

/** Ways into the copilot from another page, about what is on that page. A click starts the check. */
export function CopilotHints({
  tasks,
  subject,
  className,
}: {
  tasks: readonly TaskId[];
  subject?: Parameters<typeof copilotLink>[1];
  className?: string;
}) {
  return (
    <nav
      aria-label="Ask the copilot"
      className={cn("mb-6 flex scrollbar-none items-center gap-2 overflow-x-auto py-1", className)}
    >
      <span className="flex shrink-0 items-center gap-2 pr-1 text-sm font-medium">
        <CopilotMark className="size-7 p-1.5" /> Copilot
      </span>
      {tasks.map((task) => (
        <Link
          key={task}
          href={copilotLink(task, subject)}
          prefetch={false}
          className="group flex h-10 shrink-0 items-center gap-1.5 rounded-full border bg-surface px-4 text-sm transition-colors hover:border-accent hover:text-accent-text"
        >
          {TASKS[task].title}
          <ArrowRight
            aria-hidden
            className="size-3.5 text-muted-foreground transition-transform duration-300 group-hover:translate-x-0.5"
          />
        </Link>
      ))}
    </nav>
  );
}
