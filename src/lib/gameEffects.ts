import type { GameEffectKind } from "./types";

/**
 * On-screen illustrations of in-game lighting, drawn on a small generic
 * keyboard. They show the idea of an effect, not a recording of the game, and
 * never flash more than two or three times a second (photosensitivity).
 */
type C = readonly [number, number, number];
type Paint = (x: number, y: number, t: number) => C;

export const COLS = 22;
export const ROWS = 6;
/** Columns 15 and 18 start the navigation block and the numpad. */
export const GAPS = [15, 18];

const OFF: C = [36, 45, 62];
const RED: C = [255, 24, 48];
const BLUE: C = [30, 90, 255];
const GREEN: C = [40, 255, 90];
const VIOLET: C = [150, 80, 255];
const GOLD: C = [255, 190, 40];
const ORANGE: C = [255, 120, 20];
const CYAN: C = [0, 220, 255];
const WHITE: C = [235, 240, 255];

const mix = (a: C, b: C, k: number): C => {
  const m = Math.max(0, Math.min(1, k));
  return [a[0] + (b[0] - a[0]) * m, a[1] + (b[1] - a[1]) * m, a[2] + (b[2] - a[2]) * m];
};
const wave = (t: number, period: number) => 0.5 - 0.5 * Math.cos((t / period) * 2 * Math.PI);
const isOn = (t: number, period: number, duty = 0.5) => (t % period) / period < duty;
const hue = (h: number): C => {
  const f = (n: number) => {
    const k = (n + h * 6) % 6;
    return (1 - Math.max(0, Math.min(k, 4 - k, 1))) * 255;
  };
  return [f(5), f(3), f(1)];
};
/** W A S D and Q E R on this grid. */
const at = (x: number, y: number, keys: readonly (readonly [number, number])[]) => keys.some(([kx, ky]) => kx === x && ky === y);
const WASD = [[2, 2], [1, 3], [2, 3], [3, 3]] as const;
const QWER = [[1, 2], [2, 2], [3, 2], [4, 2]] as const;

const EFFECTS: Record<GameEffectKind, { colors: C[]; paint: Paint }> = {
  police_chase: {
    colors: [RED, BLUE],
    paint: (x, _y, t) => {
      const left = x < COLS / 2;
      const phase = Math.floor(t / 0.28) % 4;
      if (phase === 1 || phase === 3) return left ? mix(OFF, RED, 0.35) : mix(OFF, BLUE, 0.35);
      return left === (phase === 0) ? (left ? RED : BLUE) : OFF;
    },
  },
  gas_alarm: { colors: [GREEN], paint: (_x, _y, t) => mix(OFF, GREEN, isOn(t, 0.7) ? 1 : 0.1) },
  gas_mask_key: {
    colors: [GREEN],
    paint: (x, y, t) => (x === 5 && y === 2 ? mix(OFF, GREEN, 0.35 + 0.65 * wave(t, 0.8)) : OFF),
  },
  team_colour: { colors: [RED, BLUE], paint: (_x, _y, t) => mix(RED, BLUE, isOn(t, 4) ? 0 : 1) },
  damage_flash: {
    colors: [BLUE, WHITE],
    paint: (_x, _y, t) => {
      const k = t % 1.8;
      return k < 0.12 ? WHITE : k < 0.4 ? OFF : BLUE;
    },
  },
  low_health: { colors: [RED], paint: (_x, _y, t) => mix(OFF, RED, 0.1 + 0.9 * wave(t, 1.1)) },
  death: { colors: [RED, OFF], paint: (_x, y, t) => mix(RED, OFF, (t % 3) * 1.1 - y * 0.18) },
  war_state: { colors: [RED], paint: (_x, _y, t) => mix(OFF, RED, 0.8 + 0.2 * wave(t, 2.5)) },
  peace_state: { colors: [VIOLET], paint: (_x, _y, t) => mix(OFF, VIOLET, 0.75 + 0.25 * wave(t, 4)) },
  enemy_alert: { colors: [RED], paint: (_x, _y, t) => mix(OFF, RED, isOn(t, 2, 0.5) && isOn(t, 0.5) ? 1 : 0.15) },
  limit_break: {
    colors: [GOLD, CYAN],
    paint: (x, y, t) => {
      const k = t % 4;
      if (k > 3) return mix(CYAN, GOLD, wave(k, 0.5));
      return y <= 1 && x < 15 && x < k * 5 ? CYAN : OFF;
    },
  },
  match_found: { colors: [GOLD], paint: (_x, _y, t) => mix(OFF, GOLD, isOn(t, 2.6, 0.5) && isOn(t, 0.65) ? 1 : 0.05) },
  key_bindings: {
    colors: [ORANGE, VIOLET, GREEN],
    paint: (x, y) => {
      if (at(x, y, WASD)) return VIOLET;
      if (y === 1 && x > 0 && x < 13) return ORANGE;
      if (x >= 15 && x < 18 && y > 3) return GREEN;
      return OFF;
    },
  },
  mood: { colors: [GREEN, GOLD, BLUE], paint: (x, _y, t) => mix(OFF, hue((t * 0.07 + x * 0.004) % 1), 0.9) },
  plumbob: {
    colors: [GREEN],
    paint: (x, y, t) => {
      const d = Math.abs(x - 10.5) * 0.55 + Math.abs(y - 2.5);
      const r = (t % 2.6) * 3.2;
      return mix(OFF, GREEN, d < r ? 1 - Math.max(0, r - 5) * 0.4 : 0);
    },
  },
  slow_motion: { colors: [CYAN, BLUE], paint: (x, y, t) => mix(BLUE, CYAN, wave(t + x * 0.12 + y * 0.1, 3.5)) },
  biome: {
    colors: [GREEN, GOLD, CYAN],
    paint: (x, _y, t) => {
      const lands = [GREEN, GOLD, CYAN, VIOLET] as const;
      const k = t * 0.45 + x / COLS;
      const i = Math.floor(k) % lands.length;
      return mix(lands[i]!, lands[(i + 1) % lands.length]!, (k % 1) * 3 - 2);
    },
  },
  speeding: {
    colors: [RED, ORANGE],
    paint: (x, y, t) => {
      if (at(x, y, WASD)) return WHITE;
      return mix(OFF, x > (t % 1.2) * 24 - 4 ? ORANGE : RED, isOn(t, 0.6) ? 1 : 0.35);
    },
  },
  abilities: {
    colors: [CYAN, GOLD],
    paint: (x, y, t) => {
      const i = QWER.findIndex(([kx, ky]) => kx === x && ky === y);
      return i < 0 ? OFF : mix(OFF, i === 3 ? GOLD : CYAN, ((t + i * 0.8) % 3.2) / 2);
    },
  },
  kills: {
    colors: [GOLD],
    paint: (x, y, t) => {
      const d = Math.hypot((x - 10.5) * 0.6, y - 2.5);
      return mix(OFF, GOLD, 1.2 - Math.abs(d - (t % 1.6) * 7));
    },
  },
};

const css = (c: C) => `rgb(${c[0]} ${c[1]} ${c[2]})`;
export const effectColors = (k: GameEffectKind): string[] => EFFECTS[k].colors.map(css);

const PAD = 0.09;
const GAP = 0.45;
export const WIDTH_UNITS = COLS + GAPS.length * GAP;

/** Draw one frame; returns the average colour for the surrounding glow. */
export function drawEffect(ctx: CanvasRenderingContext2D, width: number, kind: GameEffectKind, t: number): string {
  const u = width / WIDTH_UNITS;
  const sum = [0, 0, 0];
  ctx.clearRect(0, 0, width, u * ROWS);
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      const c = EFFECTS[kind].paint(x, y, t);
      for (const i of [0, 1, 2] as const) sum[i]! += c[i];
      // Space bar: one long key.
      if (y === ROWS - 1 && x > 3 && x < 9) continue;
      const w = y === ROWS - 1 && x === 3 ? 6 : 1;
      const px = x + GAPS.filter((g) => x >= g).length * GAP;
      ctx.fillStyle = css(c);
      ctx.fillRect((px + PAD) * u, (y + PAD) * u, (w - 2 * PAD) * u, (1 - 2 * PAD) * u);
    }
  }
  const n = COLS * ROWS;
  return `rgb(${sum.map((s) => Math.round(s / n)).join(" ")})`;
}
