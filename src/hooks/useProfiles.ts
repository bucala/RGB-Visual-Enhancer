import { useCallback, useEffect, useState } from "react";
import { errorMessage, getBackend } from "../lib/backend";
import type { Profile, ProfilesView } from "../lib/types";

const EMPTY: ProfilesView = { profiles: [], default_profile: null, auto_switch: true, active: { id: null, game: null } };

export function useProfiles(onError: (message: string) => void) {
  const [view, setView] = useState<ProfilesView>(EMPTY);

  const reload = useCallback(async () => setView(await (await getBackend()).getProfiles()), []);

  useEffect(() => {
    let live = true;
    let off: (() => void) | undefined;
    (async () => {
      const stop = await (await getBackend()).onProfile((active) => setView((v) => ({ ...v, active })));
      if (!live) return stop();
      off = stop;
      await reload();
    })().catch((e) => onError(errorMessage(e)));
    return () => {
      live = false;
      off?.();
    };
  }, [reload, onError]);

  /** Resolves to whether it worked; failures are reported to the user. */
  const run = useCallback(
    async (f: (b: Awaited<ReturnType<typeof getBackend>>) => Promise<unknown>) => {
      try {
        await f(await getBackend());
        await reload();
        return true;
      } catch (e) {
        onError(errorMessage(e));
        return false;
      }
    },
    [reload, onError],
  );

  return {
    view,
    save: (p: Profile) => run((b) => b.saveProfile(p)),
    remove: (id: string) => run((b) => b.deleteProfile(id)),
    apply: (id: string) => run((b) => b.applyProfile(id)),
    setDefault: (id: string | null) => run((b) => b.setDefaultProfile(id)),
    setAutoSwitch: (on: boolean) => run((b) => b.setAutoSwitch(on)),
  };
}

export function newProfileId(): string {
  return `p-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}
