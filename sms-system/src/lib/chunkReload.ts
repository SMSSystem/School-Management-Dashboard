// A page is loaded on demand (see src/routes/lazyPages.ts), and each deploy gives every chunk a new
// file name. A tab opened before a deploy can therefore ask for a chunk that no longer exists.
// Vite reports that as a "vite:preloadError" event; the fix is to load the new version of the app.
//
// The reload gets the current version's page, because the service worker fetches page loads from the
// network while online (src/sw.ts). When the new worker is already waiting and it is a safe moment
// (lib/serviceWorker/safeMoment.ts: no register draft, nothing unsent), the reload also moves to it,
// so the tab doesn't need a second reload later; otherwise the update notice stays.
//
// Reload at most once a minute, and never while offline: the service worker keeps only the core app
// and the registers' code (lib/serviceWorker/precacheSelection.ts), so a reload can't fetch the
// missing chunk either. In those cases the error reaches PageErrorBoundary, which says offline that
// the page needs the internet, and online offers a Reload button.

import { applyUpdate, swUpdateState } from "@/lib/serviceWorker/swRegistration";
import { isSafeMoment, safeMomentFacts } from "@/lib/serviceWorker/safeMoment";

export const CHUNK_RELOAD_KEY = "sms_chunk_reload_at";
export const CHUNK_RELOAD_WINDOW_MS = 60_000;
/** How long to wait for the new version to take over before reloading anyway. */
export const SWITCH_FALLBACK_MS = 3_000;

export function shouldReloadForChunkError(input: {
  online: boolean;
  now: number;
  lastReloadAt: number | null;
  windowMs?: number;
}): boolean {
  if (!input.online) return false;
  if (input.lastReloadAt === null) return true;
  return input.now - input.lastReloadAt >= (input.windowMs ?? CHUNK_RELOAD_WINDOW_MS);
}

/** The service-worker update, as the guard sees it (a seam for the tests). */
export type ChunkReloadUpdate = {
  /** A new version is installed and waiting. */
  waiting: () => boolean;
  /** Whether switching now is safe. */
  safe: () => Promise<boolean>;
  /** Tells the waiting version to take over; the tab reloads once it has. Whether anything happens. */
  apply: (win: Window) => boolean;
};

const serviceWorkerUpdate: ChunkReloadUpdate = {
  waiting: () => swUpdateState().waiting,
  safe: async () => isSafeMoment(await safeMomentFacts()),
  apply: applyUpdate,
};

/** Moves to the waiting version when that is safe, else reloads. */
function switchOrReload(win: Window, update: ChunkReloadUpdate): void {
  if (!update.waiting()) return win.location.reload();
  const reload = () => win.location.reload();
  update
    .safe()
    .then((safe) => {
      if (!safe || !update.apply(win)) return reload();
      setTimeout(reload, SWITCH_FALLBACK_MS); // in case the new version never takes over
    })
    .catch(reload);
}

// Returns a function that removes the listener again (used by the tests).
export function installChunkReloadGuard(
  win: Window = window,
  update: ChunkReloadUpdate = serviceWorkerUpdate,
): () => void {
  const onPreloadError = () => {
    let lastReloadAt: number | null;
    try {
      const stored = win.sessionStorage.getItem(CHUNK_RELOAD_KEY);
      const parsed = stored === null ? NaN : Number(stored);
      lastReloadAt = Number.isFinite(parsed) ? parsed : null;
    } catch {
      return; // storage blocked: without a record of the last reload, a reload loop is possible
    }
    const now = Date.now();
    if (!shouldReloadForChunkError({ online: win.navigator.onLine, now, lastReloadAt })) return;
    try {
      win.sessionStorage.setItem(CHUNK_RELOAD_KEY, String(now));
    } catch {
      return;
    }
    switchOrReload(win, update);
  };
  win.addEventListener("vite:preloadError", onPreloadError);
  return () => win.removeEventListener("vite:preloadError", onPreloadError);
}
