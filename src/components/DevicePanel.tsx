import { Layers, Palette, Sparkles } from "lucide-react";
import { useEffect, useState } from "react";
import { useI18n } from "../i18n";
import { effectKey } from "../lib/deviceText";
import type { Device, Rgb } from "../lib/types";
import { ColorPicker } from "./ColorPicker";
import { DeviceStage } from "./DeviceStage";
import { EffectPanel } from "./EffectPanel";
import { KeyboardEditor } from "./KeyboardEditor";
import type { Template } from "../lib/templates";
import { Card, Chip } from "./ui";
import { ZoneList } from "./ZoneList";

const DEFAULT_COLOR: Rgb = { r: 124, g: 92, b: 255 };

export function DevicePanel({ device, syncAll, syncCount, onColor, onApplyAll, onZoneColor, onEffect, onKeys, onSaveProfile }: {
  device: Device;
  syncAll: boolean;
  syncCount: number;
  onColor: (c: Rgb) => void;
  onApplyAll: (c: Rgb) => void;
  onZoneColor: (zone: number, c: Rgb) => void;
  onEffect: (effect: number, speed: number) => void;
  onKeys: (keys: [string, Rgb][]) => Promise<unknown>;
  onSaveProfile: (keys: Record<string, Rgb>, template?: Template) => void;
}) {
  const { t } = useI18n();
  // The picker owns the "draft" colour; hardware state follows asynchronously.
  const [color, setColor] = useState<Rgb>(device.color ?? DEFAULT_COLOR);
  // Reset only when switching devices, not on every hardware echo.
  useEffect(() => setColor(device.color ?? DEFAULT_COLOR), [device.id]);

  const activeEffect = device.effects.find((e) => e.id === device.effect);
  const colorRelevant = !activeEffect || activeEffect.uses_color;
  const canColor = device.effects.some((e) => e.uses_color);

  return (
    <div className="flex flex-col gap-4">
      <DeviceStage device={device} />

      {device.status.state === "error" && (
        <div className="bg-rose-500/12 px-4 py-3 text-xs text-rose-200">
          {device.status.message}
        </div>
      )}

      <div className="grid gap-4 xl:grid-cols-2">
        <Card
          title={t("panel.colour")}
          icon={<Palette size={15} />}
          actions={syncAll ? <Chip tone="warn">{t("panel.syncing", { n: syncCount })}</Chip> : undefined}
        >
          {canColor ? (
            <ColorPicker
              value={color}
              onChange={(c) => {
                setColor(c);
                // Per-key keyboards: the picker is the brush for the key editor.
                if (!device.layout) onColor(c);
              }}
              onApplyAll={onApplyAll}
            />
          ) : (
            <p className="text-xs text-muted">{t("panel.noColour")}</p>
          )}
          {device.layout && <p className="mt-3 text-[11px] text-muted">{t("kb.brushHint")}</p>}
          {canColor && !colorRelevant && activeEffect && (
            <p className="mt-3 text-[11px] text-muted">{t("panel.ignoresColour", { effect: t(effectKey(activeEffect.id)) })}</p>
          )}
        </Card>

        <Card title={t("panel.effects")} icon={<Sparkles size={15} />}>
          <EffectPanel device={device} onEffect={onEffect} />
        </Card>
      </div>

      {device.layout && (
        <KeyboardEditor device={device} brush={color} onBrush={setColor} onSend={onKeys} onSaveProfile={onSaveProfile} />
      )}

      <Card title={t("panel.zones", { n: device.zones.length })} icon={<Layers size={15} />}>
        <ZoneList device={device} color={color} onApply={onZoneColor} />
      </Card>
    </div>
  );
}
