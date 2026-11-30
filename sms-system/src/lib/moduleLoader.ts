// Loads a piece of code on demand, once, and remembers how that went (docs/miscellaneous-specs/DIALOGS_SPEC.md). Used
// by components/OutsideLink.tsx for the "You're leaving" dialog: loaded when a person points at, focuses or touches a
// checked link, so it's usually ready by the click, and never on pages without one. If the download fails (offline,
// or a tab left open across a deploy, whose old file names no longer exist), the state stays "failed" for the rest of
// the page's life, and the caller falls back to working without it, instead of the page showing its error screen.

export type LoadState = "idle" | "loading" | "ready" | "failed";

export type ModuleLoader<T> = {
  state: () => LoadState;
  /** The loaded value, or null until it's ready. */
  value: () => T | null;
  /** Starts loading if it hasn't started; resolves to the value, or null when it failed. Never rejects. */
  load: () => Promise<T | null>;
};

export function createModuleLoader<T>(
  importer: () => Promise<{ default: T }>,
): ModuleLoader<T> {
  let state: LoadState = "idle";
  let loaded: T | null = null;
  let pending: Promise<T | null> | null = null;
  const load = () => {
    pending ??= importer().then(
      (mod) => {
        loaded = mod.default;
        state = "ready";
        return loaded;
      },
      () => {
        state = "failed";
        return null;
      },
    );
    if (state === "idle") state = "loading";
    return pending;
  };
  return { state: () => state, value: () => loaded, load };
}
