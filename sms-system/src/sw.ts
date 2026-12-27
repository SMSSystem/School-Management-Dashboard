/// <reference lib="webworker" />
// The service worker (docs/miscellaneous-specs/OFFLINE_ATTENDANCE_SPEC.md, slice E). It keeps the app's code on the
// device, never school data: the page, the core app and the two registers' code (lib/serviceWorker/precacheSelection.ts).
// Online, every page load is fetched from the network, so a tab opened before a deploy gets the current version's page;
// offline, it is answered with the stored copy, so a signed-in tab can reload. The worker stores only its own files,
// when it installs, and nothing at run time: Firebase, reCAPTCHA and EmailJS are on other origins, which it never sees.
//
// A new version installs in the background and waits. The app tells it to take over at a safe moment
// (components/UpdateController.tsx), so it never switches during marking.

import {
  cleanupOutdatedCaches,
  matchPrecache,
  precacheAndRoute,
} from "workbox-precaching";
import { NavigationRoute, registerRoute } from "workbox-routing";
import {
  networkThenAnyStored,
  networkThenStored,
} from "./lib/serviceWorker/networkThenStored";

declare const self: ServiceWorkerGlobalScope & {
  __WB_MANIFEST: Array<{ url: string; revision: string | null }>;
};

precacheAndRoute(self.__WB_MANIFEST);
cleanupOutdatedCaches();

// The network first, and the stored copy `storedPage` when there is no connection, the server answers with an error,
// or there is no answer within PAGE_NETWORK_TIMEOUT_MS (lib/serviceWorker/networkThenStored.ts).
const PAGE_NETWORK_TIMEOUT_MS = 4000;
const pageFromNetworkThen =
  (storedPage: string) =>
  ({ request }: { request: Request }) =>
    networkThenStored({
      network: fetch(request),
      stored: () => matchPrecache(storedPage),
      timeoutMs: PAGE_NETWORK_TIMEOUT_MS,
    });

// `/` is whatever dist/index.html is: the app, or the public landing page when VITE_LANDING_ENABLED is on
// (docs/miscellaneous-specs/LANDING_PAGE_SPEC.md). Registered first: the first matching route wins.
registerRoute(
  ({ request, url }) => request.mode === "navigate" && url.pathname === "/",
  pageFromNetworkThen("index.html"),
);

// Every other page load. Its stored copy is `app.html`, which the build always writes as a copy of the app's
// index.html (scripts/landingBuild.mjs), so app pages keep working offline when `/` is the landing page. Files
// (anything with an extension), the built assets and this worker are not page loads, as in the Vercel rewrite in
// vercel.json; built files use the route below.
registerRoute(
  new NavigationRoute(pageFromNetworkThen("app.html"), {
    denylist: [/^\/$/, /^\/assets\//, /^\/sw\.js$/, /\/[^/]+\.[^/]+$/],
  }),
);

// Built files this worker doesn't keep (precacheAndRoute, registered first, answers its own): the network, and offline
// any stored copy, such as a newer version's files that its waiting worker has stored (networkThenAnyStored).
registerRoute(
  ({ url }) =>
    url.origin === self.location.origin && url.pathname.startsWith("/assets/"),
  ({ request }) =>
    networkThenAnyStored(fetch(request), () => caches.match(request)),
);

self.addEventListener("message", (event) => {
  if (event.data?.type === "SKIP_WAITING") void self.skipWaiting();
});

// The first install takes the open tabs at once, so they can reload offline without visiting again. An update only
// gets here after the app asked it to take over.
self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});
