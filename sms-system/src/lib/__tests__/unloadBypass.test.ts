import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { allowUnload, unloadAllowed } from "../unloadBypass";
import { watchUnload } from "../navigationGuardWatch";
import { flat } from "./sourceText";

// The reload after a sign-out must never be stopped by a page's "leave this page?" guard (lib/unloadBypass.ts): found in
// the countdown's browser check, where the inactivity sign-out on a page with unsaved changes signed out but never
// reloaded, so the signed-out tab kept the Firestore SDK's memory cache and never showed the login page's reason.

const SRC = fileURLToPath(new URL("../../", import.meta.url));
const read = (path: string) => readFileSync(join(SRC, path), "utf8");

/** Fires the guard's beforeunload listener on a window made for the test; says whether it asked to stay. */
function guardAsks(): boolean {
  let handler: ((event: never) => void) | undefined;
  const stop = watchUnload({
    window: {
      addEventListener: ((_: string, h: (event: never) => void) =>
        (handler = h)) as never,
      removeEventListener: (() => undefined) as never,
    },
  });
  let prevented = false;
  handler?.({ preventDefault: () => (prevented = true) } as never);
  stop();
  return prevented;
}

describe("the reload after a sign-out", () => {
  it("is stopped by nothing once a sign-out reloads the tab", () => {
    // before: the unsaved-changes guard asks the browser to confirm leaving
    expect(unloadAllowed()).toBe(false);
    expect(guardAsks()).toBe(true);
    allowUnload();
    // after: it lets the reload go
    expect(unloadAllowed()).toBe(true);
    expect(guardAsks()).toBe(false);
  });

  it("is allowed before the page is replaced", () => {
    const purge = flat(read("lib/sessionPurge.ts"));
    const reload = purge.slice(purge.indexOf("export function reloadToLogin"));
    expect(reload.indexOf("allowUnload();")).toBeGreaterThan(-1);
    expect(reload.indexOf("allowUnload();")).toBeLessThan(
      reload.indexOf('window.location.replace("/login");'),
    );
  });

  it("gets past the exam attempt and the academic-year wizard, and the gradebook skips its save", () => {
    for (const path of [
      "hooks/useRunningAttempt.ts",
      "scenes/(dashboard)/academic-calendar/AcademicYearWizard.tsx",
    ]) {
      const src = flat(read(path));
      const guard = src.slice(src.lastIndexOf("if (unloadAllowed()) return;"));
      expect(guard, path).toContain("preventDefault();");
    }
    expect(flat(read("scenes/(dashboard)/list/gradebook/index.tsx"))).toContain(
      flat("if (isDirtyRef.current && !unloadAllowed()) saveRef.current();"),
    );
  });

  it("is respected by every beforeunload listener in the app", () => {
    const files = readdirSync(SRC, {
      recursive: true,
      encoding: "utf8",
    }).filter((f) => /\.(ts|tsx)$/.test(f) && !f.includes("__tests__"));
    // Any quoted event name or `onbeforeunload` counts, however the listener is written or wrapped; a mention in a
    // comment (in backticks) does not.
    const listener = /["']beforeunload["']|onbeforeunload/;
    const listeners = files
      .map((file) => ({ file, src: read(file) }))
      .filter(({ src }) => listener.test(src));
    expect(listeners.length).toBeGreaterThanOrEqual(4);
    for (const { file, src } of listeners)
      expect(src, file).toContain("unloadAllowed()");
  });
});
