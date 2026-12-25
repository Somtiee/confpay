export const THEMES = ["light", "dark", "system"] as const;
export type Theme = (typeof THEMES)[number];

export const THEME_STORAGE_KEY = "confpay-theme";

/**
 * Runs before first paint, so a saved theme never flashes the other one. "system" is the absence of
 * the attribute: CSS then follows the device by itself.
 */
export const themeScript = `try{var t=localStorage.getItem("${THEME_STORAGE_KEY}");if(t==="light"||t==="dark")document.documentElement.dataset.theme=t}catch{}`;
