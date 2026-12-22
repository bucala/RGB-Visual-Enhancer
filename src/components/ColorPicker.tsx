import { useEffect, useRef, useState, type KeyboardEvent as RKeyboardEvent, type PointerEvent as RPointerEvent } from "react";
import { Layers, MousePointerClick } from "lucide-react";
import { useI18n } from "../i18n";
import { hexToRgb, hsvToRgb, PRESETS, rgbCss, rgbToHex, rgbToHsv, type Hsv } from "../lib/color";
import { useContextMenu } from "./ContextMenu";
import type { Rgb } from "../lib/types";

const clamp = (n: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, n));

/** Drag helper: calls `onMove` with 0–1 coords relative to the element. */
function useDrag(onMove: (x: number, y: number) => void) {
  const ref = useRef<HTMLDivElement>(null);
  const handle = (e: RPointerEvent<HTMLDivElement>) => {
    const rect = ref.current!.getBoundingClientRect();
    onMove(clamp((e.clientX - rect.left) / rect.width), clamp((e.clientY - rect.top) / rect.height));
  };
  return {
    ref,
    onPointerDown: (e: RPointerEvent<HTMLDivElement>) => {
      e.currentTarget.setPointerCapture(e.pointerId);
      handle(e);
    },
    onPointerMove: (e: RPointerEvent<HTMLDivElement>) => {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) handle(e);
    },
  };
}

export function ColorPicker({ value, onChange, onApplyAll, disabled }: {
  value: Rgb;
  onChange: (c: Rgb) => void;
  /** Offered from a preset's context menu. */
  onApplyAll?: (c: Rgb) => void;
  disabled?: boolean;
}) {
  const { t } = useI18n();
  const ctx = useContextMenu();
  // Keep HSV locally so hue survives at zero saturation/value.
  const [hsv, setHsv] = useState<Hsv>(() => rgbToHsv(value));
  const [hex, setHex] = useState(rgbToHex(value));
  const lastEmitted = useRef(rgbToHex(value));

  // Follow external changes (device switch, sync from hardware).
  useEffect(() => {
    const h = rgbToHex(value);
    if (h !== lastEmitted.current) {
      lastEmitted.current = h;
      setHsv(rgbToHsv(value));
      setHex(h);
    }
  }, [value]);

  const commit = (next: Hsv) => {
    setHsv(next);
    const rgb = hsvToRgb(next);
    const h = rgbToHex(rgb);
    setHex(h);
    lastEmitted.current = h;
    onChange(rgb);
  };

  const sv = useDrag((x, y) => commit({ ...hsv, s: x, v: 1 - y }));
  const hue = useDrag((x) => commit({ ...hsv, h: x * 360 }));
  /** Arrow keys move by 1 %, with Shift by 10 %. */
  const keys = (move: (dx: number, dy: number) => void) => (e: RKeyboardEvent) => {
    const step = e.shiftKey ? 10 : 1;
    const d: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] };
    const hit = d[e.key];
    if (!hit) return;
    e.preventDefault();
    move(...hit);
  };
  const current = hsvToRgb(hsv);
  const pure = hsvToRgb({ h: hsv.h, s: 1, v: 1 });

  return (
    <div className={`flex flex-col gap-4 ${disabled ? "pointer-events-none opacity-40" : ""}`}>
      <div
        {...sv}
        role="slider"
        aria-label={t("picker.sv")}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(hsv.s * 100)}
        aria-valuetext={`${Math.round(hsv.s * 100)} % / ${Math.round(hsv.v * 100)} %`}
        tabIndex={0}
        dir="ltr"
        onKeyDown={keys((dx, dy) => commit({ ...hsv, s: clamp(hsv.s + dx / 100), v: clamp(hsv.v + dy / 100) }))}
        className="relative h-44 w-full cursor-crosshair touch-none"
      >
        <div className="absolute inset-0 overflow-hidden" style={{ background: rgbCss(pure) }}>
          <div className="absolute inset-0 bg-gradient-to-r from-white to-transparent" />
          <div className="absolute inset-0 bg-gradient-to-t from-black to-transparent" />
        </div>
        <div
          className="pointer-events-none absolute h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-[0_0_0_1px_rgba(0,0,0,.4)]"
          style={{ left: `${hsv.s * 100}%`, top: `${(1 - hsv.v) * 100}%`, background: rgbCss(current) }}
        />
      </div>

      <div
        {...hue}
        role="slider"
        aria-label={t("picker.hue")}
        aria-valuemin={0}
        aria-valuemax={360}
        aria-valuenow={Math.round(hsv.h)}
        tabIndex={0}
        dir="ltr"
        onKeyDown={keys((dx, dy) => commit({ ...hsv, h: clamp(hsv.h + (dx || dy) * 3.6, 0, 360) }))}
        className="hue-track relative h-3 w-full cursor-pointer touch-none"
      >
        <div
          className="pointer-events-none absolute top-1/2 h-6 w-3 -translate-x-1/2 -translate-y-1/2 border-2 border-white shadow"
          style={{ left: `${(hsv.h / 360) * 100}%`, background: rgbCss(pure) }}
        />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="h-10 w-10 shrink-0" style={{ background: rgbCss(current) }} />
        <label className="flex min-w-[8.5rem] flex-1 items-center gap-2 border border-line bg-bg px-3 py-2 focus-within:border-accent">
          <span className="text-[11px] text-muted">HEX</span>
          <input
            value={hex}
            onChange={(e) => {
              setHex(e.target.value);
              const rgb = hexToRgb(e.target.value);
              if (rgb) commit(rgbToHsv(rgb));
            }}
            spellCheck={false}
            className="w-full bg-transparent font-mono text-sm uppercase outline-none"
          />
        </label>
        <div className="flex gap-2">
        {(["r", "g", "b"] as const).map((k) => (
          <label key={k} className="flex w-[4.25rem] items-center gap-1.5 border border-line bg-bg px-2 py-2 focus-within:border-accent">
            <span className="text-[11px] text-muted uppercase">{k}</span>
            <input
              type="number"
              min={0}
              max={255}
              value={current[k]}
              onChange={(e) => {
                const n = Math.round(clamp(Number(e.target.value) || 0, 0, 255));
                commit(rgbToHsv({ ...current, [k]: n }));
              }}
              className="no-spin w-full bg-transparent font-mono text-sm outline-none"
            />
          </label>
        ))}
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {PRESETS.map((p) => (
          <button
            key={rgbToHex(p)}
            type="button"
            aria-label={t("picker.preset", { hex: rgbToHex(p) })}
            onClick={() => commit(rgbToHsv(p))}
            onContextMenu={(e) =>
              ctx.open(e, [
                { kind: "header", label: rgbToHex(p).toUpperCase() },
                { kind: "item", label: t("ctx.applyHere"), icon: <MousePointerClick size={13} />, onSelect: () => commit(rgbToHsv(p)) },
                ...(onApplyAll
                  ? [{ kind: "item" as const, label: t("ctx.applyAll"), icon: <Layers size={13} />, onSelect: () => onApplyAll(p) }]
                  : []),
              ])
            }
            className="h-7 w-7 transition hover:scale-110"
            style={{ background: rgbCss(p) }}
          />
        ))}
      </div>
    </div>
  );
}
