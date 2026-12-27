import { afterEach, describe, expect, it, vi } from "vitest";
import { isSafeMoment, isSwitchMoment } from "../serviceWorker/safeMoment";
import {
  applyUpdate,
  installServiceWorker,
  resetSwStateForTests,
  swUpdateState,
} from "../serviceWorker/swRegistration";
import swSrc from "../../sw.ts?raw";
import controllerSrc from "../../components/UpdateController.tsx?raw";
import mainSrc from "../../main.tsx?raw";
import viteConfigSrc from "../../../vite.config.ts?raw";
import boundarySrc from "../../components/PageErrorBoundary.tsx?raw";
import { flat } from "./sourceText";

// The service worker (docs/miscellaneous-specs/OFFLINE_ATTENDANCE_SPEC.md, slice E).

describe("isSafeMoment", () => {
  const clear = {
    online: true,
    locked: false,
    hasDrafts: false,
    hasUnsent: false,
  };

  it("allows the switch only online, unlocked, with no draft and nothing unsent", () => {
    expect(isSafeMoment(clear)).toBe(true);
    expect(isSafeMoment({ ...clear, online: false })).toBe(false);
    expect(isSafeMoment({ ...clear, locked: true })).toBe(false);
    expect(isSafeMoment({ ...clear, hasDrafts: true })).toBe(false);
    expect(isSafeMoment({ ...clear, hasUnsent: true })).toBe(false);
  });
});

type Listener = () => void;

/** A browser with a service worker container, enough for the registration code. */
function fakeBrowser(options: {
  controlled: boolean;
  waiting?: boolean;
  loading?: boolean;
}) {
  const containerListeners = new Map<string, Listener[]>();
  const windowListeners = new Map<string, Listener[]>();
  const on = (map: Map<string, Listener[]>, type: string, fn: Listener) =>
    map.set(type, [...(map.get(type) ?? []), fn]);
  const waitingWorker = { postMessage: vi.fn() };
  const registration = {
    waiting: options.waiting ? waitingWorker : null,
    installing: null,
    update: vi.fn(() => Promise.resolve()),
    unregister: vi.fn(() => Promise.resolve(true)),
    addEventListener: vi.fn(),
  };
  const container = {
    controller: options.controlled ? {} : null,
    register: vi.fn(() => Promise.resolve(registration)),
    getRegistrations: vi.fn(() => Promise.resolve([registration])),
    addEventListener: (type: string, fn: Listener) =>
      on(containerListeners, type, fn),
  };
  const reload = vi.fn();
  const win = {
    navigator: { serviceWorker: container, onLine: true },
    location: { reload },
    setInterval: vi.fn(),
    addEventListener: vi.fn((type: string, fn: Listener) =>
      on(windowListeners, type, fn),
    ),
    document: {
      addEventListener: vi.fn(),
      visibilityState: "visible",
      readyState: options.loading ? "loading" : "complete",
    },
  } as unknown as Window;
  const fire = (type: string) =>
    containerListeners.get(type)?.forEach((fn) => fn());
  const fireWindow = (type: string) =>
    windowListeners.get(type)?.forEach((fn) => fn());
  return {
    win,
    container,
    registration,
    waitingWorker,
    reload,
    fire,
    fireWindow,
  };
}

const settle = () => new Promise((r) => setTimeout(r, 0));

describe("isSwitchMoment", () => {
  const base = { signedIn: true, formTouched: false };

  it("switches at a page change while signed in", () => {
    expect(
      isSwitchMoment({
        ...base,
        prevPath: "/dashboard",
        path: "/dashboard/attendance/general",
      }),
    ).toBe(true);
    expect(
      isSwitchMoment({ ...base, prevPath: "/dashboard", path: "/dashboard" }),
    ).toBe(false);
  });

  it("on the sign-in page, only while nothing has been typed", () => {
    const signIn = { prevPath: "/login", path: "/login", signedIn: false };
    expect(isSwitchMoment({ ...signIn, formTouched: false })).toBe(true);
    expect(isSwitchMoment({ ...signIn, formTouched: true })).toBe(false);
    expect(
      isSwitchMoment({
        ...signIn,
        path: "/login/inst1/teacher",
        formTouched: false,
      }),
    ).toBe(true);
  });

  it("never on the page change straight after signing in, while its background work may still run", () => {
    expect(
      isSwitchMoment({ ...base, prevPath: "/login", path: "/dashboard" }),
    ).toBe(false);
    expect(
      isSwitchMoment({ ...base, prevPath: "/login", path: "/login" }),
    ).toBe(false);
  });
});

describe("installServiceWorker", () => {
  afterEach(() => resetSwStateForTests());

  it("does nothing outside a production build", () => {
    const b = fakeBrowser({ controlled: false });
    installServiceWorker(b.win, { mode: "on", production: false });
    expect(b.container.register).not.toHaveBeenCalled();
  });

  it("registers /sw.js for the whole site, never from the HTTP cache", async () => {
    const b = fakeBrowser({ controlled: false });
    installServiceWorker(b.win, { mode: "on", production: true });
    await settle();
    expect(b.container.register).toHaveBeenCalledWith("/sw.js", {
      scope: "/",
      updateViaCache: "none",
    });
  });

  it("waits for the page to finish loading before registering, so its download doesn't slow the first visit", async () => {
    const b = fakeBrowser({ controlled: false, loading: true });
    installServiceWorker(b.win, { mode: "on", production: true });
    await settle();
    expect(b.container.register).not.toHaveBeenCalled();
    b.fireWindow("load");
    await settle();
    expect(b.container.register).toHaveBeenCalledTimes(1);
  });

  it("with the safety switch, registers nothing and removes the worker", async () => {
    const b = fakeBrowser({ controlled: true });
    installServiceWorker(b.win, { mode: "remove", production: true });
    await settle();
    expect(b.container.register).not.toHaveBeenCalled();
    expect(b.registration.unregister).toHaveBeenCalled();
  });

  it("notes a waiting update, and moves to it only when asked, reloading once it has taken over", async () => {
    const b = fakeBrowser({ controlled: true, waiting: true });
    installServiceWorker(b.win, { mode: "on", production: true });
    await settle();
    expect(swUpdateState().waiting).toBe(true);
    expect(b.waitingWorker.postMessage).not.toHaveBeenCalled();
    expect(applyUpdate(b.win)).toBe(true);
    expect(b.waitingWorker.postMessage).toHaveBeenCalledWith({
      type: "SKIP_WAITING",
    });
    expect(b.reload).not.toHaveBeenCalled();
    b.fire("controllerchange");
    expect(b.reload).toHaveBeenCalledTimes(1);
  });

  it("waits for a safe moment when another tab switched first, and ignores the first install taking over", async () => {
    const first = fakeBrowser({ controlled: false });
    installServiceWorker(first.win, { mode: "on", production: true });
    await settle();
    first.fire("controllerchange");
    expect(swUpdateState().reloadPending).toBe(false);
    expect(first.reload).not.toHaveBeenCalled();

    resetSwStateForTests();
    const other = fakeBrowser({ controlled: true });
    installServiceWorker(other.win, { mode: "on", production: true });
    await settle();
    other.fire("controllerchange");
    expect(swUpdateState().reloadPending).toBe(true);
    expect(other.reload).not.toHaveBeenCalled();
    expect(applyUpdate(other.win)).toBe(true);
    expect(other.reload).toHaveBeenCalledTimes(1);
  });
});

describe("the worker", () => {
  const sw = flat(swSrc);

  it("keeps only the built files, and answers app page loads from the network first, with the stored app shell (app.html) offline", () => {
    expect(sw).toContain(flat("precacheAndRoute(self.__WB_MANIFEST);"));
    expect(sw).toContain(flat('new NavigationRoute(pageFromNetworkThen("app.html"), {'));
    expect(sw).toContain(
      flat("denylist: [/^\\/$/, /^\\/assets\\//, /^\\/sw\\.js$/, /\\/[^/]+\\.[^/]+$/]"),
    );
    // Never the stored page while online: it asks for the old version's files after a deploy (ISSUES_AND_GAPS item 102).
    expect(swSrc).not.toContain("createHandlerBoundToURL");
  });

  it("fetches every page load from the network first, and the stored copy offline or after 4 s", () => {
    expect(sw).toContain(flat("const PAGE_NETWORK_TIMEOUT_MS = 4000;"));
    expect(sw).toContain(
      flat(
        "networkThenStored({ network: fetch(request), stored: () => matchPrecache(storedPage), timeoutMs: PAGE_NETWORK_TIMEOUT_MS, });",
      ),
    );
    expect(sw).toContain(
      flat(
        '({ request, url }) => request.mode === "navigate" && url.pathname === "/", pageFromNetworkThen("index.html"));',
      ),
    );
    // The `/` route is registered before the app-shell route, because the first match wins.
    expect(swSrc.indexOf('url.pathname === "/"')).toBeLessThan(swSrc.indexOf("new NavigationRoute("));
  });

  it("never caches anything else: no runtime caching, no Firebase, no writes to the store", () => {
    for (const banned of [
      "CacheFirst",
      "NetworkFirst",
      "StaleWhileRevalidate",
      "googleapis",
      "firebase",
      "caches.open",
      ".put(",
    ])
      expect(swSrc, banned).not.toContain(banned);
  });

  it("answers built files it doesn't keep from the network, and offline from any stored copy", () => {
    expect(sw).toContain(
      flat('url.origin === self.location.origin && url.pathname.startsWith("/assets/"),'),
    );
    expect(sw).toContain(
      flat("networkThenAnyStored(fetch(request), () => caches.match(request)));"),
    );
    // After precacheAndRoute, so this worker's own files are still answered from the store first.
    expect(swSrc.indexOf("precacheAndRoute(self.__WB_MANIFEST)")).toBeLessThan(
      swSrc.indexOf('url.pathname.startsWith("/assets/")'),
    );
  });

  it("takes over only when the app asks", () => {
    expect(sw).toContain(
      flat('if (event.data?.type === "SKIP_WAITING") void self.skipWaiting();'),
    );
    expect(swSrc.match(/skipWaiting\(/g)).toHaveLength(1);
  });
});

describe("wiring", () => {
  it("registers from main.tsx and mounts the update controller with the app's code, never on demand", () => {
    expect(flat(mainSrc)).toContain(flat("installServiceWorker();"));
    expect(flat(mainSrc)).toContain(
      flat("import UpdateController from '@/components/UpdateController';"),
    );
    expect(mainSrc).toContain("<UpdateController />");
  });

  it("switches only at a switch moment (isSwitchMoment), and only at a safe one, noticing typing on the sign-in page", () => {
    const src = flat(controllerSrc);
    expect(src).toContain(
      flat(
        "if (!isSwitchMoment({ prevPath, path: pathname, signedIn: !!user, formTouched })) return;",
      ),
    );
    expect(src).toContain(
      flat("if (!cancelled && isSafeMoment(facts)) applyUpdate();"),
    );
    expect(src).toContain(
      flat('document.addEventListener("input", onInput, true);'),
    );
  });

  it("builds the worker from src/sw.ts, keeps the chosen files, and has the safety switch", () => {
    const config = flat(viteConfigSrc);
    expect(config).toContain(flat("strategies: 'injectManifest'"));
    expect(config).toContain(flat("const keep = selectPrecache(manifest);"));
    expect(config).toContain(flat("selfDestroying: swMode === 'remove',"));
    expect(config).toContain(
      flat(
        "const swMode = process.env.SERVICE_WORKER === 'remove' ? 'remove' : 'on';",
      ),
    );
  });

  it("tells someone offline that a page needs the internet, instead of an error", () => {
    expect(flat(boundarySrc)).toContain(
      flat("if (!deviceOnline()) return <OfflinePage />;"),
    );
  });
});
