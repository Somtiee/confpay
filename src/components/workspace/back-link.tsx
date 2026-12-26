import { ArrowLeft } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { Button } from "@/components/ui/button";

/** The way up from a page that is not in the navigation. */
export const BackLink = ({ href, children }: { href: Route; children: string }) => (
  <Button asChild variant="ghost" size="sm" className="mb-4 -ml-3">
    <Link href={href}>
      <ArrowLeft aria-hidden /> {children}
    </Link>
  </Button>
);
