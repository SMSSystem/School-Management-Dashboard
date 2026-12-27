// Lets a forced sign-out leave the page. After a sign-out (any kind: the button, the inactivity timeout, a displaced or
// deactivated account, an expired token) AuthContext purges the browser's copies and reloads to /login
// (lib/sessionPurge.ts reloadToLogin): only a reload empties the Firestore SDK's memory cache. A page that asks the
// browser to confirm leaving (unsaved changes, an exam in progress, the academic-year wizard) would cancel that reload
// and leave a signed-out tab holding the last person's data, so every `beforeunload` listener checks this first.
// No imports, so any listener can use it without loading Firebase.

let leaving = false;

/** The tab is reloading for a sign-out: no page may stop it. Called by reloadToLogin. */
export function allowUnload(): void {
  leaving = true;
}

/** Whether a sign-out is reloading the tab, so a `beforeunload` listener must neither ask nor save. */
export function unloadAllowed(): boolean {
  return leaving;
}
