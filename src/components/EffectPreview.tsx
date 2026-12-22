import { useEffect, useRef } from "react";
import { drawEffect, ROWS, WIDTH_UNITS } from "../lib/gameEffects";
import type { GameEffectKind } from "../lib/types";

const FRAME_MS = 40;
/** A representative moment, for people who prefer reduced motion. */
const STILL_AT = 0.95;

/** Animated keyboard illustrating an effect. */
export function EffectPreview({ kind, label }: { kind: GameEffectKind; label: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const glow = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = canvas.current;
    const ctx = el?.getContext("2d");
    if (!el || !ctx) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)");
    const started = performance.now();
    let frame = 0;
    let last = 0;
    const draw = (t: number) => {
      const dpr = window.devicePixelRatio || 1;
      const width = el.clientWidth * dpr;
      const height = Math.round((width * ROWS) / WIDTH_UNITS);
      if (el.width !== Math.round(width) || el.height !== height) {
        el.width = Math.round(width);
        el.height = height;
      }
      const average = drawEffect(ctx, width, kind, t);
      if (glow.current) glow.current.style.background = average;
    };
    const tick = (now: number) => {
      if (now - last >= FRAME_MS) {
        last = now;
        draw((now - started) / 1000);
      }
      frame = requestAnimationFrame(tick);
    };
    const start = () => {
      cancelAnimationFrame(frame);
      if (!still.matches) frame = requestAnimationFrame(tick);
      else draw(STILL_AT);
    };
    start();
    const resize = new ResizeObserver(() => still.matches && draw(STILL_AT));
    resize.observe(el);
    still.addEventListener("change", start);
    return () => {
      cancelAnimationFrame(frame);
      resize.disconnect();
      still.removeEventListener("change", start);
    };
  }, [kind]);

  return (
    <div className="relative" dir="ltr">
      <div ref={glow} className="absolute inset-x-6 inset-y-2 opacity-60 blur-2xl" />
      <canvas ref={canvas} role="img" aria-label={label} className="relative block w-full" style={{ aspectRatio: `${WIDTH_UNITS} / ${ROWS}` }} />
    </div>
  );
}
