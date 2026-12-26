"use client";

import { useInView } from "motion/react";
import { type RefObject, useEffect, useState } from "react";
import { useReducedMotion } from "./use-reduced-motion";

/**
 * Steps through a demonstration while it is on screen. It rests at the end, then starts over when
 * `loop` is set. People who ask for less motion get the finished state and the controls.
 */
export function usePlayback(
  ref: RefObject<Element | null>,
  {
    steps,
    interval,
    rest = 5000,
    loop = false,
  }: {
    /** The last step. The first is 0. */ steps: number;
    interval: number;
    rest?: number;
    loop?: boolean;
  },
) {
  const inView = useInView(ref, { amount: 0.35 });
  const reducedMotion = useReducedMotion();
  const [chosen, setChosen] = useState<number | null>(null);
  const [paused, setPaused] = useState(false);
  const step = chosen ?? (reducedMotion ? steps : 0);
  const finished = step >= steps;
  const playing = inView && !paused && !reducedMotion && (loop || !finished);

  useEffect(() => {
    if (!playing) return;
    const timer = setTimeout(() => setChosen(finished ? 0 : step + 1), finished ? rest : interval);
    return () => clearTimeout(timer);
  }, [playing, finished, step, interval, rest]);

  return {
    step,
    finished,
    /** Whether it moves on by itself, on screen or not. */
    running: !paused && !reducedMotion && (loop || !finished),
    /** Jumps to a step and stays there. */
    goTo: (next: number) => {
      setPaused(true);
      setChosen(next);
    },
    toggle: () => {
      if (finished && !loop) setChosen(0);
      setPaused(finished && !loop ? false : !paused);
    },
    replay: () => {
      setPaused(false);
      setChosen(0);
    },
  };
}
