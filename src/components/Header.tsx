import { Copy, Database, Gamepad2, Layers, Minus, RefreshCw, Settings, SlidersHorizontal, Square, X, type LucideIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { useI18n, type Key } from "../i18n";
import type { WindowControls } from "../lib/backend";
import { Button, Toggle } from "./ui";

export type View = "devices" | "games" | "profiles" | "database";

const TABS: [View, Key, LucideIcon][] = [
  ["devices", "nav.devices", Layers],
  ["games", "nav.games", Gamepad2],
  ["profiles", "nav.profiles", SlidersHorizontal],
  ["database", "nav.database", Database],
];

/**
 * App header doubling as the window title bar (the window is frameless):
 * empty areas drag the window, double-click maximises, and the window
 * buttons on the right replace the system ones.
 */
export function Header(props: {
  scanning: boolean;
  onScan: () => void;
  syncAll: boolean;
  onSyncAll: (v: boolean) => void;
  demo: boolean;
  window: WindowControls | null;
}) {
  const { t } = useI18n();
  return (
    <header data-tauri-drag-region className="flex h-14 shrink-0 items-center gap-3 border-b border-line bg-surface/70 select-none">
      <div data-tauri-drag-region className="flex min-w-0 items-center">
        <div className="pointer-events-none flex w-[84px] shrink-0 justify-center">
          <span className="rgb-ring rgb-spin cut h-8 w-8 p-[3px]">
            <span className="cut block h-full w-full bg-bg" />
          </span>
        </div>
        <div className="pointer-events-none min-w-0">
          <h1 className="truncate font-display text-base leading-tight font-bold">RGB Visual Enhancer</h1>
          <p className="truncate text-[11px] text-muted">
            {t("app.subtitle")}
            {props.demo && ` · ${t("app.demo")}`}
          </p>
        </div>
      </div>

      {/* Draggable spacer. */}
      <div data-tauri-drag-region className="h-full flex-1" />

      <div className="flex items-center gap-4 pe-3">
        <Toggle label={t("header.sync")} checked={props.syncAll} onChange={props.onSyncAll} />
        <Button
          onClick={props.onScan}
          disabled={props.scanning}
          icon={<RefreshCw size={14} className={props.scanning ? "animate-spin" : ""} />}
        >
          <span className="hidden sm:inline">{props.scanning ? t("header.scanning") : t("header.rescan")}</span>
        </Button>
      </div>

      {props.window && <WindowButtons controls={props.window} />}
    </header>
  );
}

/** Main navigation: a rail on the leading edge, reachable by keyboard. */
export function NavRail({ view, onView, onSettings, litGames }: {
  view: View;
  onView: (v: View) => void;
  onSettings: () => void;
  /** Installed games with lighting; shown as a badge. */
  litGames: number;
}) {
  const { t } = useI18n();
  const item = "relative flex w-full flex-col items-center gap-1.5 px-1 py-3 text-center font-display text-[11px] leading-tight transition";
  return (
    <nav className="flex w-[84px] shrink-0 flex-col border-e border-line bg-surface/70 py-2" aria-label="RGB Visual Enhancer">
      {TABS.map(([id, label, Icon]) => {
        const on = view === id;
        return (
          <button
            key={id}
            type="button"
            onClick={() => onView(id)}
            aria-current={on ? "page" : undefined}
            className={`${item} ${on ? "text-text" : "text-muted hover:text-text"}`}
          >
            {on && (
              <>
                <span className="absolute inset-0 bg-linear-to-r from-accent/20 to-transparent rtl:bg-linear-to-l" />
                <span className="absolute inset-y-2 start-0 w-[3px] bg-accent shadow-[0_0_12px_var(--color-accent)]" />
              </>
            )}
            <span className="relative">
              <Icon size={22} strokeWidth={1.6} className={on ? "text-accent" : ""} />
              {id === "games" && litGames > 0 && (
                <span className="absolute -end-3 -top-1.5 min-w-4 rounded-[3px] bg-accent px-1 text-[10px] leading-4 font-bold text-on-accent">{litGames}</span>
              )}
            </span>
            <span className="relative max-w-full break-words">{t(label)}</span>
          </button>
        );
      })}
      <button type="button" onClick={onSettings} className={`${item} mt-auto text-muted hover:text-text`}>
        <Settings size={22} strokeWidth={1.6} />
        <span className="max-w-full break-words">{t("header.settings")}</span>
      </button>
    </nav>
  );
}

function WindowButtons({ controls }: { controls: WindowControls }) {
  const { t } = useI18n();
  const [maximized, setMaximized] = useState(false);

  useEffect(() => {
    let live = true;
    let off: (() => void) | undefined;
    const sync = () => controls.isMaximized().then((m) => live && setMaximized(m), () => {});
    sync();
    controls.onResized(sync).then((u) => (live ? (off = u) : u()));
    return () => {
      live = false;
      off?.();
    };
  }, [controls]);

  const base = "flex h-14 w-12 items-center justify-center text-muted transition focus-visible:-outline-offset-2";
  return (
    <div className="flex self-stretch border-s border-line">
      <button type="button" onClick={() => controls.minimize()} title={t("win.minimize")} aria-label={t("win.minimize")} className={`${base} hover:bg-surface-2 hover:text-text`}>
        <Minus size={16} />
      </button>
      <button
        type="button"
        onClick={() => controls.toggleMaximize()}
        title={maximized ? t("win.restore") : t("win.maximize")}
        aria-label={maximized ? t("win.restore") : t("win.maximize")}
        className={`${base} hover:bg-surface-2 hover:text-text`}
      >
        {maximized ? <Copy size={13} className="-scale-x-100" /> : <Square size={13} />}
      </button>
      <button type="button" onClick={() => controls.close()} title={t("win.close")} aria-label={t("win.close")} className={`${base} hover:bg-rose-600 hover:text-white`}>
        <X size={17} />
      </button>
    </div>
  );
}
