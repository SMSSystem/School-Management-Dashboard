// Where toasts are drawn (docs/miscellaneous-specs/DIALOGS_SPEC.md). A dialog opened with showModal() sits in the
// browser's top layer, above everything else on the page, and makes the rest of the page inert: anything outside it
// can't be clicked or reached by a screen reader. Toasts drawn on the page would end up behind an open dialog, hidden
// and out of reach, so each open dialog (components/DialogShell.tsx) offers an element to draw them in, and
// lib/ToastContext.tsx draws them in the most recently opened one. With no dialog open they go back to the page.
//
// `position: fixed` inside a top-layer dialog is still relative to the screen, so toasts keep their usual corner.
// Pure and without React, so it can be tested on its own.

const hosts: HTMLElement[] = [];
const listeners = new Set<() => void>();

const notify = () => listeners.forEach((listener) => listener());

/** Adds a dialog's toast host on top of the stack. Returns a function that removes it again. */
export function pushToastHost(host: HTMLElement): () => void {
  hosts.push(host);
  notify();
  return () => {
    const at = hosts.lastIndexOf(host);
    if (at === -1) return;
    hosts.splice(at, 1);
    notify();
  };
}

/** The host of the most recently opened dialog, or null when none is open (toasts go to the page). */
export function topToastHost(): HTMLElement | null {
  return hosts.length > 0 ? hosts[hosts.length - 1] : null;
}

export function subscribeToastHosts(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
