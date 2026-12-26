/** The two ways things move in CONFPAY: they settle, or they glide after a finger or a choice. */
export const settle = { duration: 0.5, ease: [0.22, 1, 0.36, 1] } as const;
export const glide = { type: "spring", bounce: 0.12, duration: 0.45 } as const;
