import { Gamepad2, Info, Pencil, Play, Plus, Star, Trash2 } from "lucide-react";
import { useState } from "react";
import { useI18n } from "../i18n";
import { rgbCss } from "../lib/color";
import { TEMPLATES } from "../lib/templates";
import type { Profile, Rgb } from "../lib/types";
import { useProfiles, newProfileId } from "../hooks/useProfiles";
import { useContextMenu } from "./ContextMenu";
import { Button, Chip, PageHeader, Toggle } from "./ui";

export function ProfilesPage({ profiles, onEdit, keyboardKeys }: {
  profiles: ReturnType<typeof useProfiles>;
  onEdit: (p: Profile) => void;
  keyboardKeys: Record<string, Rgb> | null;
}) {
  const { t } = useI18n();
  const ctx = useContextMenu();
  const { view, apply, remove, setDefault, setAutoSwitch } = profiles;
  const [confirm, setConfirm] = useState<string | null>(null);

  const create = (base?: Partial<Profile>) =>
    onEdit({ id: newProfileId(), name: "", games: [], color: null, keys: keyboardKeys ?? {}, ...base });

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-5">
      <PageHeader title={t("nav.profiles")} subtitle={t("prof.subtitle")}>
        <Toggle label={t("prof.autoSwitch")} checked={view.auto_switch} onChange={setAutoSwitch} />
        <Button kind="solid" onClick={() => create()} icon={<Plus size={14} />}>
          {t("prof.new")}
        </Button>
      </PageHeader>

      <div className="flex flex-wrap items-center gap-2">
        <span className="text-[11px] text-muted">{t("kb.templates")}:</span>
        {TEMPLATES.map((tpl) => (
          <Button key={tpl.id} className="py-1.5" onClick={() => create({ name: t(tpl.label), keys: tpl.keys(), games: tpl.games })} icon={<Gamepad2 size={12} />}>
            {t(tpl.label)}
          </Button>
        ))}
      </div>

      {view.profiles.length === 0 && (
        <div className="panel panel-deep p-8 text-center text-sm text-muted">{t("prof.empty")}</div>
      )}

      <ul className="grid gap-3 md:grid-cols-2">
        {view.profiles.map((p) => {
          const active = view.active.id === p.id;
          const isDefault = view.default_profile === p.id;
          const swatches = Object.values(p.keys).filter((c) => c.r || c.g || c.b);
          const unique = [...new Map(swatches.map((c) => [rgbCss(c), c])).values()].slice(0, 12);
          return (
            <li
              key={p.id}
              className={`panel flex flex-col gap-3 p-4 transition ${active ? "panel-on" : ""}`}
              onContextMenu={(e) =>
                ctx.open(e, [
                  { kind: "header", label: p.name },
                  { kind: "item", label: t("prof.apply"), icon: <Play size={13} />, onSelect: () => apply(p.id) },
                  { kind: "item", label: t("prof.edit"), icon: <Pencil size={13} />, onSelect: () => onEdit(p) },
                  { kind: "item", label: t("prof.makeDefault"), icon: <Star size={13} />, checked: isDefault, onSelect: () => setDefault(isDefault ? null : p.id) },
                  { kind: "separator" },
                  { kind: "item", label: t("prof.delete"), icon: <Trash2 size={13} />, danger: true, onSelect: () => remove(p.id) },
                ])
              }
            >
              <div className="flex items-start gap-2">
                <div className="min-w-0 flex-1">
                  <h3 dir="auto" className="truncate rtl:text-right font-display text-lg font-bold">{p.name}</h3>
                  <div className="mt-1 flex flex-wrap gap-1.5">
                    {active && (
                      <Chip tone="accent">{view.active.game ? t("prof.activeGame", { game: view.active.game }) : t("prof.active")}</Chip>
                    )}
                    {isDefault && <Chip tone="warn">{t("prof.default")}</Chip>}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setDefault(isDefault ? null : p.id)}
                  title={t("prof.makeDefault")}
                  aria-label={t("prof.makeDefault")}
                  aria-pressed={isDefault}
                  className={`p-1.5 transition ${isDefault ? "text-amber-300" : "text-muted hover:text-amber-200"}`}
                >
                  <Star size={16} fill={isDefault ? "currentColor" : "none"} />
                </button>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {p.games.map((g) => (
                  <span key={g} className="flex items-center gap-1 bg-bg px-2 py-0.5 font-mono text-[11px] text-muted">
                    <Gamepad2 size={10} /> {g}
                  </span>
                ))}
              </div>

              <div className="flex items-center gap-1">
                {p.color && <span className="me-1 h-5 w-5" style={{ background: rgbCss(p.color) }} />}
                {unique.map((c, i) => (
                  <span key={i} className="h-4 w-3" style={{ background: rgbCss(c) }} />
                ))}
                {Object.keys(p.keys).length > 0 && (
                  <span className="ms-1 text-[11px] text-muted">{t("prof.keysCount", { n: Object.keys(p.keys).length })}</span>
                )}
              </div>

              <div className="mt-auto flex flex-wrap gap-2">
                <Button kind="solid" onClick={() => apply(p.id)} icon={<Play size={12} />}>
                  {t("prof.apply")}
                </Button>
                <Button onClick={() => onEdit(p)} icon={<Pencil size={12} />}>
                  {t("prof.edit")}
                </Button>
                <Button
                  kind={confirm === p.id ? "danger" : "ghost"}
                  className="ms-auto"
                  icon={<Trash2 size={12} />}
                  onClick={() => (confirm === p.id ? (remove(p.id), setConfirm(null)) : setConfirm(p.id))}
                  onBlur={() => setConfirm(null)}
                >
                  {confirm === p.id ? t("prof.deleteConfirm", { name: p.name }) : t("prof.delete")}
                </Button>
              </div>
            </li>
          );
        })}
      </ul>

      <p className="flex gap-2 bg-surface/70 px-4 py-3 text-[11px] leading-relaxed text-muted">
        <Info size={14} className="mt-0.5 shrink-0" /> {t("prof.autoSwitch.hint")} {t("prof.sdkNote")}
      </p>
    </div>
  );
}
