import type { ReactNode } from "react";

/** Use as a route group's template.tsx: Next.js mounts a template afresh on every navigation. */
export default function PageTransition({ children }: { children: ReactNode }) {
  return <div className="animate-enter">{children}</div>;
}
