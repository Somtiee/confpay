"use client";

import { createContext, type ReactNode, useContext, useEffect, useState } from "react";
import { rememberVisitor, type Visitor, VISITOR_PATH } from "./visitor";

/** Undefined until the server has answered. */
const VisitorContext = createContext<Visitor | null | undefined>(null);

export const useVisitor = () => useContext(VisitorContext);

export function VisitorProvider({ children }: { children: ReactNode }) {
  const [visitor, setVisitor] = useState<Visitor | null>();

  useEffect(() => {
    let current = true;
    const ask = async () => {
      const answer = await fetch(VISITOR_PATH, { cache: "no-store" })
        .then((response) =>
          response.ok ? (response.json() as Promise<Visitor | null>) : undefined,
        )
        .catch(() => undefined);
      if (!current) return;
      if (answer !== undefined) rememberVisitor(answer !== null);
      // Without a clear answer the page stays what it was, or becomes the one for a visitor.
      setVisitor((before) => answer ?? (answer === undefined && before ? before : null));
    };
    void ask();
    // Someone may sign in or out in another tab, or come back with the Back button.
    const seen = () => {
      if (document.visibilityState === "visible") void ask();
    };
    const shown = (event: PageTransitionEvent) => {
      if (event.persisted) void ask();
    };
    document.addEventListener("visibilitychange", seen);
    window.addEventListener("pageshow", shown);
    return () => {
      current = false;
      document.removeEventListener("visibilitychange", seen);
      window.removeEventListener("pageshow", shown);
    };
  }, []);

  return <VisitorContext value={visitor}>{children}</VisitorContext>;
}
