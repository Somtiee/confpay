"use client";

import { ChevronRight } from "lucide-react";
import { usePathname } from "next/navigation";
import { isActive, navigation } from "@/config/modules";

/** Where someone is, in the bar above the page. */
export function CurrentPage() {
  const pathname = usePathname();
  for (const { title, modules } of navigation.employer) {
    const page = modules.find((candidate) => isActive(pathname, candidate));
    if (page) {
      return (
        <p className="hidden items-center gap-2 text-sm text-muted-foreground lg:flex">
          {title}
          <ChevronRight aria-hidden className="size-3.5" />
          <span className="font-medium text-foreground">{page.label}</span>
        </p>
      );
    }
  }
  return null;
}
