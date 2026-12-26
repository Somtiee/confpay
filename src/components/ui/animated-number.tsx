"use client";

import { animate, useInView } from "motion/react";
import { useEffect, useRef } from "react";
import { useReducedMotion } from "@/components/motion/use-reduced-motion";

/**
 * Counts up when it first appears and moves between values after that. The server renders the final
 * number and screen readers only ever get that one. Display only: never use it for exact token
 * amounts, which do not fit in a `number`.
 */
export function AnimatedNumber({ value }: { value: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const shown = useRef(0);
  const inView = useInView(ref, { once: true });
  const reducedMotion = useReducedMotion();

  useEffect(() => {
    if (!inView || reducedMotion) return;
    const controls = animate(shown.current, value, {
      duration: 0.9,
      ease: [0.22, 1, 0.36, 1],
      onUpdate: (latest) => {
        shown.current = latest;
        if (ref.current) ref.current.textContent = Math.round(latest).toLocaleString("en-US");
      },
    });
    return () => controls.stop();
  }, [inView, reducedMotion, value]);

  const final = value.toLocaleString("en-US");
  return (
    <>
      <span className="sr-only">{final}</span>
      <span aria-hidden ref={ref} className="tabular-nums">
        {final}
      </span>
    </>
  );
}
