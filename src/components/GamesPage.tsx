import { ExternalLink, FolderOpen, FolderPlus, Gamepad2, Info, Pencil, Play, Plus, RefreshCw, Search, TriangleAlert, X } from "lucide-react";
import { useMemo, useState } from "react";
import type { useGames } from "../hooks/useGames";
import { useI18n, type Key } from "../i18n";
import { effectColors } from "../lib/gameEffects";
import type { GameLighting, GameSource, InstalledGame, LightTech, Profile } from "../lib/types";
import { EffectPreview } from "./EffectPreview";
import { Button, Chip, FilterChip } from "./ui";

const TECH: Record<LightTech, { name: string; app: string }> = {
  logitech: { name: "Logitech LIGHTSYNC", app: "Logitech G HUB" },
  razer: { name: "Razer Chroma", app: "Razer Synapse" },
  corsair: { name: "Corsair iCUE", app: "Corsair iCUE" },
  steelseries: { name: "SteelSeries GameSense", app: "SteelSeries GG" },
  asus: { name: "ASUS Aura Sync", app: "ASUS Armoury Crate" },
};

const SOURCE_NAME: Partial<Record<GameSource, string>> = {
  steam: "Steam",
  epic: "Epic Games",
  gog: "GOG",
  ubisoft: "Ubisoft Connect",
  ea: "EA app",
  xbox: "Xbox",
};

type Tab = "lit" | "all" | "catalog";

/** A row of the list: an installed game, a catalogue entry, or both. */
interface Entry {
  id: string;
  title: string;
  game: InstalledGame | null;
  light: GameLighting | null;
}

/** Programs that identify the game for a profile. */
function programs({ game, light }: Entry): string[] {
  const own = (game?.executables ?? []).map((e) => e.toLowerCase());
  const known = own.filter((e) => light?.exes.includes(e));
  if (known.length) return known;
  if (light?.exes.length) return light.exes;
  return own.slice(0, 1);
}

export function GamesPage({ games, profiles, onCreateProfile, onEditProfile }: {
  games: ReturnType<typeof useGames>;
  profiles: Profile[];
  onCreateProfile: (name: string, exes: string[], template: string | null) => void;
  onEditProfile: (p: Profile) => void;
}) {
  const { t } = useI18n();
  const { view, catalog, playing, scanning } = games;
  const [tab, setTab] = useState<Tab>("lit");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<string | null>(null);
  const [foldersOpen, setFoldersOpen] = useState(false);

  const lists = useMemo(() => {
    const installed: Entry[] = view.games.map((g) => ({ id: g.id, title: g.title, game: g, light: g.lighting }));
    const known: Entry[] = catalog.map((c) => {
      const own = installed.find((e) => e.light?.id === c.id);
      return own ?? { id: `catalog:${c.id}`, title: c.title, game: null, light: c };
    });
    known.sort((a, b) => Number(!!b.light?.effects.length) - Number(!!a.light?.effects.length) || a.title.localeCompare(b.title));
    return { lit: installed.filter((e) => e.light || e.game?.sdk.length), all: installed, catalog: known };
  }, [view.games, catalog]);

  const q = query.trim().toLowerCase();
  const rows = lists[tab].filter((e) => !q || e.title.toLowerCase().includes(q));
  const current = rows.find((e) => e.id === selected) ?? rows[0] ?? null;
  const searching = scanning || !view.scanned;

  return (
    <div className="flex h-full min-h-0 flex-col gap-4 p-5">
      <div className="flex flex-wrap items-center gap-2">
        <div className="me-auto min-w-0">
          <h2 className="font-display text-2xl leading-tight font-bold">{t("nav.games")}</h2>
          <p className="mt-0.5 text-xs text-muted" aria-live="polite">
            {searching ? t("games.scanning") : t("games.found", { n: lists.all.length, lit: lists.lit.length })}
          </p>
        </div>
        <Chip tone={playing.ghub ? "ok" : "warn"}>{playing.ghub ? t("games.ghubOn") : t("games.ghubOff")}</Chip>
        <Button aria-expanded={foldersOpen} onClick={() => setFoldersOpen(!foldersOpen)} icon={<FolderOpen size={14} />}>
          {t("games.folders")}
          {view.folders.length > 0 && ` (${view.folders.length})`}
        </Button>
        <Button onClick={games.scan} disabled={scanning} icon={<RefreshCw size={14} className={scanning ? "animate-spin" : ""} />}>
          {t("games.scan")}
        </Button>
      </div>

      {foldersOpen && <Folders games={games} />}
      {games.error && !foldersOpen && <Problem text={games.error} />}

      <div className="grid min-h-0 flex-1 grid-cols-[minmax(250px,340px)_1fr] gap-4">
        <div className="flex min-h-0 flex-col gap-3">
          <label className="panel panel-sm flex shrink-0 items-center gap-2 px-3 py-2 focus-within:[--frame:var(--color-accent)]">
            <Search size={14} className="text-muted" />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("games.search")} aria-label={t("games.search")} className="w-full bg-transparent text-sm outline-none" />
          </label>
          <div className="flex shrink-0 flex-wrap gap-1.5">
            {(["lit", "all", "catalog"] as const).map((id) => (
              <FilterChip key={id} on={tab === id} onClick={() => setTab(id)}>
                {t(`games.tab.${id}` as Key)} <span className="opacity-60">{lists[id].length}</span>
              </FilterChip>
            ))}
          </div>
          <ul className="-me-2 flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto pe-2">
            {rows.length === 0 && !searching && (
              <li className="panel panel-deep p-5 text-center text-xs leading-relaxed text-muted">
                {q ? t("games.noResults") : tab === "lit" && lists.all.length ? t("games.emptyLit") : t("games.empty")}
                {!q && (
                  <Button className="mt-3" onClick={() => setFoldersOpen(true)} icon={<FolderPlus size={14} />}>
                    {t("games.addFolder")}
                  </Button>
                )}
              </li>
            )}
            {rows.map((e) => (
              <li key={e.id}>
                <GameRow entry={e} on={e === current} running={!!e.game && playing.games.includes(e.game.id)} onClick={() => setSelected(e.id)} />
              </li>
            ))}
          </ul>
        </div>

        {current ? (
          <GameDetail
            key={current.id}
            entry={current}
            running={!!current.game && playing.games.includes(current.game.id)}
            profile={profiles.find((p) => programs(current).some((e) => p.games.includes(e))) ?? null}
            onCreate={() => onCreateProfile(current.title, programs(current), current.light?.template ?? null)}
            onEdit={onEditProfile}
            onSource={games.openSource}
          />
        ) : (
          <div className="panel panel-deep flex items-center justify-center text-muted">
            <Gamepad2 size={40} strokeWidth={1.2} className={searching ? "animate-pulse" : ""} />
          </div>
        )}
      </div>
    </div>
  );
}

function sourceName(s: GameSource, t: ReturnType<typeof useI18n>["t"]): string {
  return SOURCE_NAME[s] ?? t(s === "folder" ? "games.src.folder" : "games.src.installed");
}

function GameRow({ entry, on, running, onClick }: { entry: Entry; on: boolean; running: boolean; onClick: () => void }) {
  const { t } = useI18n();
  const { game, light } = entry;
  const colors = [...new Set((light?.effects ?? []).flatMap((e) => effectColors(e.kind)))].slice(0, 6);
  const lit = !!light || !!game?.sdk.length;
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={on || undefined}
      className={`panel panel-sm flex w-full items-stretch gap-3 p-0 text-start transition ${on ? "panel-on panel-raised" : ""}`}
    >
      {/* Colours of the known effects; hatched when they aren't documented. */}
      <span className="ms-px my-px flex w-1.5 shrink-0 flex-col" aria-hidden>
        {colors.length ? (
          colors.map((c) => <span key={c} className="flex-1" style={{ background: c }} />)
        ) : (
          <span className={`flex-1 ${lit ? "bg-[repeating-linear-gradient(135deg,var(--color-muted)_0_2px,transparent_2px_5px)]" : "bg-line"}`} />
        )}
      </span>
      <span className="min-w-0 flex-1 py-2.5">
        <span dir="auto" className="block truncate font-display text-sm font-bold rtl:text-right">
          {entry.title}
        </span>
        <span className="block truncate text-[11px] text-muted">
          {game ? sourceName(game.source, t) : t("games.notInstalled")}
          {!!light?.effects.length && ` · ${t("games.effectCount", { n: light.effects.length })}`}
        </span>
      </span>
      {running && (
        <span className="flex items-center pe-3 text-emerald-300" title={t("games.running")}>
          <Play size={13} fill="currentColor" aria-label={t("games.running")} />
        </span>
      )}
    </button>
  );
}

function GameDetail({ entry, running, profile, onCreate, onEdit, onSource }: {
  entry: Entry;
  running: boolean;
  profile: Profile | null;
  onCreate: () => void;
  onEdit: (p: Profile) => void;
  onSource: (id: string) => void;
}) {
  const { t } = useI18n();
  const { game, light } = entry;
  const effects = light?.effects ?? [];
  const [shown, setShown] = useState(effects[0]?.kind ?? null);
  const tech = [...new Set([...(light?.tech ?? []), ...(game?.sdk ?? [])])];
  const apps = [...new Set(tech.map((x) => TECH[x].app))].join(", ");
  const path = game?.path;

  return (
    <article className="flex min-h-0 flex-col gap-4 overflow-y-auto">
      <section className="panel shrink-0">
        <div className="mesh p-5">
          <div className="flex flex-wrap items-start gap-3">
            <div className="me-auto min-w-0">
              <h3 dir="auto" className="font-display text-2xl leading-tight font-bold text-balance rtl:text-right">
                {entry.title}
              </h3>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {running && <Chip tone="ok">{t("games.running")}</Chip>}
                <Chip>{game ? sourceName(game.source, t) : t("games.notInstalled")}</Chip>
                {tech.map((x) => (
                  <Chip key={x} tone="accent">
                    {TECH[x].name}
                  </Chip>
                ))}
              </div>
            </div>
            {profile ? (
              <Button onClick={() => onEdit(profile)} icon={<Pencil size={13} />}>
                {t("games.editProfile")}
              </Button>
            ) : (
              <Button kind="solid" onClick={onCreate} icon={<Plus size={14} />}>
                {t("games.createProfile")}
              </Button>
            )}
          </div>

          {shown && (
            <div className="mx-auto mt-5 max-w-2xl">
              <EffectPreview kind={shown} label={t(`fx.${shown}` as Key)} />
              <p className="mt-3 text-center text-[11px] text-muted">{t("games.preview")}</p>
            </div>
          )}
        </div>
      </section>

      <section className="panel shrink-0 p-4">
        <h4 className="font-display text-[15px] font-bold">{t("games.effects")}</h4>
        {effects.length > 0 ? (
          <ul className="mt-3 grid gap-2 lg:grid-cols-2">
            {effects.map((e) => (
              <li key={e.kind}>
                <button
                  type="button"
                  aria-pressed={shown === e.kind}
                  onClick={() => setShown(e.kind)}
                  className={`panel panel-sm flex h-full w-full items-center gap-3 px-3.5 py-3 text-start text-[13px] transition ${
                    shown === e.kind ? "panel-on panel-raised" : "panel-deep"
                  }`}
                >
                  <span className="flex h-8 w-2 shrink-0 flex-col" aria-hidden>
                    {effectColors(e.kind).map((c) => (
                      <span key={c} className="flex-1" style={{ background: c }} />
                    ))}
                  </span>
                  <span className="min-w-0 flex-1">{t(`fx.${e.kind}` as Key)}</span>
                  <Chip tone={e.evidence === "official" ? "ok" : e.evidence === "press" ? "default" : "warn"}>{t(`games.evidence.${e.evidence}` as Key)}</Chip>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 max-w-prose text-[13px] leading-relaxed text-muted">
            {light ? t("games.unknown") : tech.length ? t("games.sdkFound") : t("games.none")}
          </p>
        )}

        {(light?.note || apps) && (
          <ul className="mt-4 flex max-w-prose flex-col gap-1.5 text-xs leading-relaxed text-muted">
            {light?.note && (
              <li className="flex gap-2 text-amber-200/90">
                <TriangleAlert size={14} className="mt-0.5 shrink-0" /> {t(`games.note.${light.note}` as Key)}
              </li>
            )}
            {apps && (
              <li className="flex gap-2">
                <Info size={14} className="mt-0.5 shrink-0" /> {t("games.needs", { app: apps })}
              </li>
            )}
          </ul>
        )}

        {(light || path) && (
          <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-line pt-3 text-[11px] text-muted">
            {light && (
              <button type="button" onClick={() => onSource(light.id)} title={light.source} className="inline-flex items-center gap-1.5 text-accent hover:underline">
                <ExternalLink size={12} /> {t("games.source")}: {new URL(light.source).hostname.replace(/^www\./, "")}
              </button>
            )}
            {path && (
              <span dir="ltr" className="min-w-0 truncate font-mono select-text" title={path}>
                {path}
              </span>
            )}
          </div>
        )}
      </section>
    </article>
  );
}

function Problem({ text: raw }: { text: string }) {
  const { t } = useI18n();
  // The one error people run into themselves; others are shown as reported.
  const missing = /^'(.*)' is not an existing folder$/.exec(raw);
  const text = missing ? `${t("games.unreadable")}: ${missing[1]}` : raw;
  return (
    <p role="alert" className="flex items-center gap-2 bg-rose-500/12 px-3 py-2 text-xs text-rose-200">
      <TriangleAlert size={14} className="shrink-0" /> {text}
    </p>
  );
}

function Folders({ games }: { games: ReturnType<typeof useGames> }) {
  const { t } = useI18n();
  const [path, setPath] = useState("");
  const { folders, unreadable } = games.view;
  const add = async () => {
    if (path.trim() && (await games.addFolder(path))) setPath("");
  };
  return (
    <section className="panel shrink-0 p-4" aria-label={t("games.folders")}>
      <p className="max-w-prose text-xs leading-relaxed text-muted">{t("games.foldersHint")}</p>
      {folders.length > 0 && (
        <ul className="mt-3 flex max-h-32 flex-col gap-1.5 overflow-y-auto">
          {folders.map((f) => (
            <li key={f} className="flex items-center gap-2 bg-bg px-3 py-1.5 text-xs">
              <FolderOpen size={14} className="shrink-0 text-accent" />
              <span dir="ltr" className="min-w-0 flex-1 truncate font-mono" title={f}>
                {f}
              </span>
              {unreadable.includes(f) && <Chip tone="error">{t("games.unreadable")}</Chip>}
              <button type="button" onClick={() => games.removeFolder(f)} title={t("games.removeFolder")} aria-label={`${t("games.removeFolder")}: ${f}`} className="p-1 text-muted hover:text-rose-300">
                <X size={14} />
              </button>
            </li>
          ))}
        </ul>
      )}
      <form
        className="mt-3 flex flex-wrap gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void add();
        }}
      >
        <Button kind="solid" onClick={games.pickFolder} disabled={games.scanning} icon={<FolderPlus size={14} />}>
          {t("games.addFolder")}
        </Button>
        <input
          dir="ltr"
          value={path}
          onChange={(e) => setPath(e.target.value)}
          placeholder={t("games.folderPath")}
          aria-label={t("games.folderPath")}
          spellCheck={false}
          className="min-w-48 flex-1 border border-line bg-bg px-3 py-2 font-mono text-xs outline-none focus:border-accent"
        />
        <Button type="submit" disabled={!path.trim() || games.scanning}>
          {t("prof.addGame")}
        </Button>
      </form>
      {games.error && (
        <div className="mt-2">
          <Problem text={games.error} />
        </div>
      )}
    </section>
  );
}
