import type { Device, Rgb } from "./types";
import { EffectIds } from "./types";

export const DEFAULT_ACCENT: Rgb = { r: 47, g: 224, b: 255 };

/** WCAG relative luminance, 0–1. */
export function luminance({ r, g, b }: Rgb): number {
  const f = (n: number) => {
    const c = n / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}

/**
 * The interface takes on the colour of the lighting. Dark or deep colours
 * (pure blue, dim red) are lifted until they reach roughly 5:1 against the
 * background, which also keeps dark text on accent buttons readable.
 */
export function readableAccent(c: Rgb): Rgb {
  const peak = Math.max(c.r, c.g, c.b);
  if (peak < 12) return DEFAULT_ACCENT;
  let out: Rgb = { r: (c.r / peak) * 255, g: (c.g / peak) * 255, b: (c.b / peak) * 255 };
  for (let i = 0; i < 40 && luminance(out) < 0.24; i++) {
    out = { r: out.r + (255 - out.r) * 0.05, g: out.g + (255 - out.g) * 0.05, b: out.b + (255 - out.b) * 0.05 };
  }
  return { r: Math.round(out.r), g: Math.round(out.g), b: Math.round(out.b) };
}

const lit = (c: Rgb) => Math.max(c.r, c.g, c.b) > 60;

/** Distinct colours painted on individual keys, most used first. */
function keyLights(d: Device): Rgb[] {
  const count = new Map<string, { c: Rgb; n: number }>();
  for (const c of Object.values(d.keys)) {
    if (!lit(c)) continue;
    const key = `${c.r},${c.g},${c.b}`;
    const hit = count.get(key);
    if (hit) hit.n++;
    else count.set(key, { c, n: 1 });
  }
  return [...count.values()].sort((a, b) => b.n - a.n).map((x) => x.c);
}

/**
 * Colours a device currently shows, one per zone; `null` when unlit or
 * unknown. Keyboards painted key by key show the colours used instead.
 */
export function zoneLights(d: Device, painted = false): (Rgb | null)[] {
  const off = d.effect === EffectIds.Off;
  const keys = painted ? keyLights(d) : [];
  if (keys.length) return keys.slice(0, 8);
  const n = Math.max(1, d.zones.length);
  return Array.from({ length: n }, (_, i) => {
    if (off) return null;
    const index = d.zones[i]?.index ?? i;
    return d.zone_colors[index] ?? d.color;
  });
}

export function deviceAccent(d: Device | null): Rgb {
  if (!d) return DEFAULT_ACCENT;
  // On a painted keyboard, the most used actual colour (white says little).
  const key = keyLights(d).find((k) => Math.min(k.r, k.g, k.b) < 200);
  if (key) return readableAccent(key);
  if (d.effect === EffectIds.Off) return DEFAULT_ACCENT;
  const c = d.color ?? Object.values(d.zone_colors)[0];
  const usesColor = d.effects.find((e) => e.id === d.effect)?.uses_color ?? true;
  return c && usesColor ? readableAccent(c) : DEFAULT_ACCENT;
}
