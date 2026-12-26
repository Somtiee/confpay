"use client";

import { useEffect } from "react";
import { type Theme, THEME_STORAGE_KEY, THEMES } from "@/components/theme/theme";
import { saveSetting } from "./actions";

/**
 * Carries the theme from one device to the next. A device that has its own choice keeps it; a new
 * one starts with the last theme its owner chose while signed in.
 */
export function ThemeSync({ saved }: { saved: Theme | null }) {
  useEffect(() => {
    const root = document.documentElement;
    const read = (): Theme => THEMES.find((theme) => theme === root.dataset.theme) ?? "system";
    let known = saved ?? "system";
    try {
      if (localStorage.getItem(THEME_STORAGE_KEY) === null && saved) {
        localStorage.setItem(THEME_STORAGE_KEY, saved);
        if (saved !== "system") root.dataset.theme = saved;
      } else known = read();
    } catch {
      // Storage can be blocked. The theme then follows the device, as it does when signed out.
    }
    const observer = new MutationObserver(() => {
      const theme = read();
      if (theme === known) return;
      known = theme;
      // A preference: if it is not saved this time, nothing is lost but the other devices' start.
      void saveSetting({ theme }).catch(() => undefined);
    });
    observer.observe(root, { attributeFilter: ["data-theme"] });
    return () => observer.disconnect();
  }, [saved]);
  return null;
}
