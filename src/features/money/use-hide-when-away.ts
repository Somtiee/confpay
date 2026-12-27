"use client";

import { useEffect, useEffectEvent } from "react";

/** Seals what is open as soon as its reader leaves the tab, so it is not left on a screen. */
export function useHideWhenAway(open: boolean, hide: () => void) {
  const onLeave = useEffectEvent(() => {
    if (document.visibilityState === "hidden") hide();
  });
  useEffect(() => {
    if (!open) return;
    document.addEventListener("visibilitychange", onLeave);
    return () => document.removeEventListener("visibilitychange", onLeave);
  }, [open]);
}
