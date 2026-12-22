import { Gauge } from "lucide-react";
import { useEffect, useState } from "react";
import { useI18n } from "../i18n";
import { effectKey } from "../lib/deviceText";
import type { Device } from "../lib/types";

export function EffectPanel({ device, onEffect }: { device: Device; onEffect: (effect: number, speed: number) => void }) {
  const { t } = useI18n();
  const [speed, setSpeed] = useState(device.speed);
  useEffect(() => setSpeed(device.speed), [device.id, device.speed]);

  const active = device.effects.find((e) => e.id === device.effect);

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {device.effects.map((e) => {
          const on = e.id === device.effect;
          return (
            <button
              key={e.id}
              type="button"
              onClick={() => onEffect(e.id, speed)}
              aria-pressed={on}
              className={`panel panel-sm px-3.5 py-2.5 text-start font-display text-[13px] font-bold transition ${
                on ? "panel-on panel-raised text-accent" : "panel-deep text-text/85"
              }`}
            >
              {t(effectKey(e.id))}
              <span className="mt-0.5 block font-sans text-[11px] font-normal text-muted">
                {e.uses_color ? t("effect.usesColour") : e.uses_speed ? t("effect.animated") : e.id === 0 ? t("effect.lightsOff") : ""}
              </span>
            </button>
          );
        })}
      </div>

      <label className="flex items-center gap-3 text-xs text-muted">
        <Gauge size={14} />
        {t("panel.speed")}
        <input
          type="range"
          min={0}
          max={100}
          value={speed}
          disabled={!active?.uses_speed}
          onChange={(e) => {
            const s = Number(e.target.value);
            setSpeed(s);
            if (active?.uses_speed) onEffect(active.id, s);
          }}
          className="slider flex-1"
        />
        <span className="w-8 text-right font-mono text-text">{speed}</span>
      </label>
    </div>
  );
}
