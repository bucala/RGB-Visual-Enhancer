import { useCallback, useEffect, useState } from "react";
import { errorMessage, getBackend } from "../lib/backend";
import type { GameLighting, GamesView, Playing } from "../lib/types";

const EMPTY: GamesView = { scanned: false, games: [], folders: [], unreadable: [], duration_ms: 0 };
const POLL_MS = 5000;

/** Installed games. Running ones are polled only while `visible`. */
export function useGames(visible: boolean) {
  const [view, setView] = useState<GamesView>(EMPTY);
  const [catalog, setCatalog] = useState<GameLighting[]>([]);
  const [playing, setPlaying] = useState<Playing>({ games: [], ghub: false });
  const [scanning, setScanning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    let off: (() => void) | undefined;
    (async () => {
      const b = await getBackend();
      const stop = await b.onGames((busy) => {
        if (!live) return;
        setScanning(busy);
        if (!busy) b.getGames().then((v) => live && setView(v), () => {});
      });
      if (!live) return stop();
      off = stop;
      const [games, known] = await Promise.all([b.getGames(), b.getGameCatalog()]);
      if (!live) return;
      setView(games);
      setCatalog(known);
    })().catch((e) => live && setError(errorMessage(e)));
    return () => {
      live = false;
      off?.();
    };
  }, []);

  useEffect(() => {
    if (!visible) return;
    let live = true;
    const poll = () => getBackend().then((b) => b.gamesPlaying()).then((p) => live && setPlaying(p), () => {});
    poll();
    const timer = window.setInterval(poll, POLL_MS);
    return () => {
      live = false;
      window.clearInterval(timer);
    };
  }, [visible, view]);

  const run = useCallback(async (f: (b: Awaited<ReturnType<typeof getBackend>>) => Promise<GamesView>) => {
    setError(null);
    try {
      setView(await f(await getBackend()));
      return true;
    } catch (e) {
      setError(errorMessage(e));
      return false;
    }
  }, []);

  return {
    view,
    catalog,
    playing,
    scanning,
    error,
    scan: () => run((b) => b.scanGames()),
    addFolder: (path: string) => run((b) => b.addGameFolder(path)),
    removeFolder: (path: string) => run((b) => b.removeGameFolder(path)),
    pickFolder: async () => {
      const path = await getBackend().then((b) => b.pickGameFolder()).catch((e) => (setError(errorMessage(e)), null));
      if (path) await run((b) => b.addGameFolder(path));
    },
    openSource: (id: string) => getBackend().then((b) => b.openGameSource(id)).catch((e) => setError(errorMessage(e))),
  };
}
