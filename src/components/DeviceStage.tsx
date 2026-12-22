import { useI18n } from "../i18n";
import { zoneLights } from "../lib/accent";
import { rgbCss } from "../lib/color";
import { batteryLabel, connectionLabel, effectKey } from "../lib/deviceText";
import { EffectIds, type Device, type DeviceType } from "../lib/types";
import { Chip } from "./ui";

const UNLIT = "#2a3445";

/** Class that animates light the way the device's current effect does. */
function motion(effect: number | null): string {
  switch (effect) {
    case EffectIds.Breathing:
    case EffectIds.ColorPulse:
      return "light-breathe";
    case EffectIds.Flashing:
      return "light-flash";
    case EffectIds.SpectrumCycle:
      return "light-hue";
    default:
      return "";
  }
}

/** Seconds per animation cycle for a speed of 0–100. */
const cycle = (speed: number) => `${(8 - speed * 0.065).toFixed(2)}s`;

/**
 * The selected device "on stage": a drawing whose light parts show the
 * colours last applied, over a light bar with one segment per zone (or per colour painted on keys).
 */
export function DeviceStage({ device }: { device: Device }) {
  const { t } = useI18n();
  const battery = batteryLabel(device, t);
  const b = device.battery;
  const wave = device.effect === EffectIds.RainbowWave;
  const colourless = device.effect === EffectIds.SpectrumCycle || wave;
  const lights = zoneLights(device, true).map((c) => (colourless ? "#ff2d6b" : c ? rgbCss(c) : UNLIT));
  const move = wave ? "light-hue" : motion(device.effect);

  return (
    <section className="panel" style={{ ["--light-speed" as string]: cycle(device.speed) }}>
      <div className="mesh relative flex min-h-48 items-stretch gap-4 overflow-hidden p-5">
        <div className="relative z-10 flex min-w-0 flex-1 flex-col">
          <p className="font-display text-sm text-accent">{device.vendor}</p>
          <h2 dir="auto" className="font-display text-[28px] leading-[1.1] font-bold text-balance rtl:text-right">
            {device.name}
          </h2>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {device.status.state === "error" ? <Chip tone="error">{t("status.error")}</Chip> : <Chip tone="ok">{t("status.ready")}</Chip>}
            <Chip>{connectionLabel(device, t)}</Chip>
            {b && battery && (
              <Chip tone={b.percent <= 15 && !b.charging ? "error" : b.percent <= 30 ? "warn" : "ok"}>
                {t("battery")} {battery}
              </Chip>
            )}
            {device.effect != null && <Chip tone="accent">{t(effectKey(device.effect))}</Chip>}
            {device.firmware && (
              <Chip>
                {t("panel.firmware")} {device.firmware}
              </Chip>
            )}
          </div>
          <p className="mt-auto truncate pt-3 font-mono text-[11px] text-muted" title={device.location}>
            {device.location}
          </p>
        </div>
        <div className={`relative hidden w-[38%] max-w-72 shrink-0 items-center justify-center sm:flex ${move}`}>
          <div className="absolute inset-4 rounded-full opacity-35 blur-3xl" style={{ background: lights[0] }} />
          <DeviceArt type={device.device_type} lights={lights} />
        </div>
      </div>
      {/* Light bar: one segment per zone. */}
      <div className="flex h-1.5 gap-[3px] px-5 pb-0" aria-hidden>
        {wave ? (
          <span className="light-wave h-full flex-1" />
        ) : (
          lights.map((c, i) => (
            <span key={i} className={`h-full flex-1 ${move}`} style={{ background: c }} />
          ))
        )}
      </div>
      <div className="h-3" />
    </section>
  );
}

/** Simple line drawings, one per device type. `lights` colour the lit parts. */
export function DeviceArt({ type, lights }: { type: DeviceType; lights: string[] }) {
  const l = (i: number) => lights[i % lights.length] ?? UNLIT;
  const body = { fill: "#10151e", stroke: "#4a586f", strokeWidth: 1.6, strokeLinejoin: "round" as const };
  const detail = { fill: "none", stroke: "#33405a", strokeWidth: 1.4 };
  const glow = (c: string) => ({ filter: `drop-shadow(0 0 5px ${c})` });
  const art: Record<DeviceType, React.ReactNode> = {
    keyboard: (
      <>
        <path d="M14 46 24 36h152l10 10v52l-8 8H22l-8-8z" {...body} />
        {[0, 1, 2, 3].map((r) =>
          Array.from({ length: 14 }, (_, c) => {
            const color = l(Math.floor((c / 14) * lights.length));
            return <rect key={`${r}-${c}`} x={25 + c * 11} y={45 + r * 13} width={8.5} height={9.5} rx={1.5} fill={color} opacity={0.55 + ((r + c) % 3) * 0.2} />;
          }),
        )}
      </>
    ),
    mouse: (
      <>
        <path d="M100 14c26 0 38 20 38 48 0 38-14 68-38 68S62 100 62 62c0-28 12-48 38-48z" {...body} />
        <path d="M100 14v44M63 58h74" {...detail} />
        <rect x="95" y="28" width="10" height="20" rx="5" fill={l(0)} style={glow(l(0))} />
        <path d="M88 98h24l-6 10H94z" fill={l(1)} style={glow(l(1))} />
      </>
    ),
    headset: (
      <>
        <path d="M44 84V66c0-32 24-52 56-52s56 20 56 52v18" fill="none" stroke="#4a586f" strokeWidth="9" />
        <path d="M44 84V66c0-32 24-52 56-52s56 20 56 52v18" fill="none" stroke="#10151e" strokeWidth="6" />
        <path d="M36 72h20l6 10v32l-6 10H36l-6-10V82zM144 72h20l6 10v32l-6 10h-20l-6-10V82z" {...body} />
        <path d="M38 84v28M162 84v28" stroke={l(1)} strokeWidth="5" strokeLinecap="square" style={glow(l(1))} />
        <circle cx="50" cy="98" r="4" fill={l(0)} style={glow(l(0))} />
        <circle cx="150" cy="98" r="4" fill={l(0)} style={glow(l(0))} />
      </>
    ),
    speaker: (
      <>
        {[0, 1].map((s) => {
          const x = s * 92;
          return (
            <g key={s}>
              <path d={`M${20 + x} 26 ${30 + x} 16h36l10 10v90l-6 8H${26 + x}l-6-8z`} {...body} />
              <circle cx={48 + x} cy={84} r={19} {...detail} />
              <circle cx={48 + x} cy={84} r={9} {...detail} />
              <circle cx={48 + x} cy={42} r={9} {...detail} />
              <path d={`M${22 + x} 116h52`} stroke={l(s)} strokeWidth="4" style={glow(l(s))} />
              <path d={`M${24 + x} 30v30`} stroke={l(s + 2)} strokeWidth="3" style={glow(l(s + 2))} />
            </g>
          );
        })}
      </>
    ),
    motherboard: (
      <>
        <path d="M34 12h124l10 10v108l-8 8H34z" {...body} />
        <rect x="74" y="36" width="36" height="36" {...detail} />
        <rect x="82" y="44" width="20" height="20" {...detail} />
        <path d="M124 30v52M131 30v52M138 30v52M145 30v52M62 92h72M62 104h72M62 116h50" {...detail} strokeWidth={3} />
        <path d="M42 22h18v48H42z" fill="#161d29" stroke={l(0)} style={glow(l(0))} />
        {[0, 1, 2, 3].map((i) => (
          <rect key={i} x={146} y={92 + i * 10} width={12} height={5} fill={l(i + 1)} style={glow(l(i + 1))} />
        ))}
      </>
    ),
    gpu: (
      <>
        <path d="M18 40 28 30h148l8 8v62l-10 10H26l-8-8z" {...body} />
        <path d="M10 26v92M40 110v10h70v-10" {...detail} strokeWidth={3} />
        {[56, 124].map((x) => (
          <g key={x} {...detail}>
            <circle cx={x} cy={72} r={25} />
            <circle cx={x} cy={72} r={7} />
            {Array.from({ length: 7 }, (_, i) => (
              <path key={i} d={`M${x} 65c8-4 12-10 11-17`} transform={`rotate(${(i * 360) / 7} ${x} 72)`} />
            ))}
          </g>
        ))}
        <path d="M34 35h134" stroke={l(0)} strokeWidth="4" style={glow(l(0))} />
        <path d="m162 58 12-6v38l-12-6z" fill={l(1)} style={glow(l(1))} />
      </>
    ),
    dram: (
      <>
        {[0, 1].map((i) => (
          <g key={i}>
            <path d={`M20 ${34 + i * 48}h160v30H20z`} {...body} />
            <path d={`M20 ${34 + i * 48}h160`} stroke={l(i)} strokeWidth="6" style={glow(l(i))} />
            <path d={`M36 ${50 + i * 48}h128`} {...detail} strokeWidth={6} strokeDasharray="16 6" />
          </g>
        ))}
      </>
    ),
    led_strip: (
      <>
        <path d="M14 96c30-60 56-60 86-24s56 36 86-24" fill="none" stroke="#4a586f" strokeWidth="18" />
        <path d="M14 96c30-60 56-60 86-24s56 36 86-24" fill="none" stroke="#10151e" strokeWidth="15" />
        <path d="M14 96c30-60 56-60 86-24s56 36 86-24" fill="none" stroke={l(0)} strokeWidth="7" strokeDasharray="7 7" style={glow(l(0))} />
      </>
    ),
    light: (
      <>
        <path d="M100 16c24 0 40 17 40 38 0 24-20 30-22 50H82c-2-20-22-26-22-50 0-21 16-38 40-38z" fill={l(0)} opacity="0.85" stroke="#4a586f" style={glow(l(0))} />
        <path d="M84 110h32M86 118h28M92 126h16" stroke="#4a586f" strokeWidth="4" />
      </>
    ),
    unknown: (
      <>
        <path d="M40 40 100 14l60 26v56l-60 28-60-28z" {...body} />
        <path d="M40 40l60 26 60-26M100 66v58" stroke={l(0)} strokeWidth="3" fill="none" style={glow(l(0))} />
      </>
    ),
  };
  return (
    <svg viewBox="0 0 200 144" className="relative h-full max-h-44 w-full" aria-hidden>
      {art[type]}
    </svg>
  );
}
