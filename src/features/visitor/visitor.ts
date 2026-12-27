/** Who is looking at the public pages. Only what the header shows about the person themselves. */
export type Visitor = {
  wallet: string;
  /** What to call them: a name, or nothing until they give one. */
  name: string | null;
  /** The organisation their workspace opens on. Null when they belong to none yet. */
  organisation: string | null;
};

export const VISITOR_PATH = "/api/visitor";

const STORAGE_KEY = "confpay-signed-in";

/**
 * Runs before first paint. The public pages are the same file for everyone, so a browser that was
 * signed in last time keeps "Connect wallet" out of sight until the server has answered. This is a
 * guess about what to draw and nothing more: it opens no page and reads no data.
 */
export const visitorScript = `try{if(localStorage.getItem("${STORAGE_KEY}"))document.documentElement.dataset.returning=""}catch{}`;

export function rememberVisitor(signedIn: boolean) {
  delete document.documentElement.dataset.returning;
  try {
    if (signedIn) localStorage.setItem(STORAGE_KEY, "1");
    else localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Storage can be switched off. The button then changes a moment after the page appears.
  }
}
