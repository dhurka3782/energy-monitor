import { useEffect, useRef, useState } from "react";

const reduced = () =>
  typeof window !== "undefined" &&
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// Smoothly counts from the previous value to the new one (ease-out).
// Only requestAnimationFrame + state: no animation library needed.
export function useAnimatedNumber(target, duration = 700) {
  const [value, setValue] = useState(target ?? 0);
  const from = useRef(target ?? 0);

  useEffect(() => {
    if (target == null) return;
    if (reduced()) {
      from.current = target;
      setValue(target);
      return;
    }
    const start = performance.now();
    const begin = from.current;
    let raf;
    const tick = (now) => {
      const t = Math.min((now - start) / duration, 1);
      const eased = 1 - Math.pow(1 - t, 3); // easeOutCubic
      const current = begin + (target - begin) * eased;
      from.current = current;
      setValue(current);
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, duration]);

  return value;
}

// Cursor spotlight: writes --x / --y on the card so CSS can draw a glow there.
export function spotlight(event) {
  const rect = event.currentTarget.getBoundingClientRect();
  event.currentTarget.style.setProperty("--x", `${event.clientX - rect.left}px`);
  event.currentTarget.style.setProperty("--y", `${event.clientY - rect.top}px`);
}
