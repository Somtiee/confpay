/**
 * What a server action returns. Expected failures come back as `ok: false` with a message that is
 * safe to show; unexpected ones throw and reach the nearest error boundary.
 */
export type ActionResult<T = undefined> = { ok: true; data: T } | { ok: false; message: string };

export const done = { ok: true, data: undefined } as const;
export const failed = (message: string) => ({ ok: false, message }) as const;
