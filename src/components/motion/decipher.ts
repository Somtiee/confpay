import { animate } from "motion/react";

const DIGITS = "0123456789";

/**
 * Spins every digit of an element and lets them settle from the left, as if the number were being
 * worked out. The element must hold one plain string. Returns a way to stop early.
 */
export function decipher(element: HTMLElement, text: string, duration = 0.65) {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return () => {};
  const controls = animate(0, 1, {
    duration,
    ease: "easeOut",
    onUpdate: (progress) => {
      const settled = Math.floor(progress * text.length);
      element.textContent = [...text]
        .map((character, index) =>
          index < settled || !DIGITS.includes(character)
            ? character
            : DIGITS[Math.floor(Math.random() * 10)],
        )
        .join("");
    },
    onComplete: () => {
      element.textContent = text;
    },
  });
  return () => {
    controls.stop();
    element.textContent = text;
  };
}
