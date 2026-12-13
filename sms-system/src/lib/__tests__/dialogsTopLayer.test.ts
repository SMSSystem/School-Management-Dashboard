import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import DialogShell from "../../components/DialogShell";
import { pushToastHost, subscribeToastHosts, topToastHost } from "../toastHost";
import {
  FLICK_MIN_PX,
  FLICK_SPEED,
  SWIPE_CLOSE_PX,
  sheetOffset,
  swipeCloses,
} from "../sheetSwipe";
import { createModuleLoader } from "../moduleLoader";
import shellRaw from "../../components/DialogShell.tsx?raw";
import handleRaw from "../../components/SheetHandle.tsx?raw";
import toastRaw from "../ToastContext.tsx?raw";
import linkRaw from "../../components/OutsideLink.tsx?raw";
import confirmRaw from "../../components/ConfirmDialog.tsx?raw";
import leavingRaw from "../../components/LeavingDialog.tsx?raw";
import dashboardRaw from "../../scenes/(dashboard)/index.tsx?raw";
import createUserFormRaw from "../../components/forms/AdminCreateUserForm.tsx?raw";
import exportMenuRaw from "../../components/ExportMenu.tsx?raw";
import { flat } from "./sourceText";

// Dialogs in the browser's top layer (docs/miscellaneous-specs/DIALOGS_SPEC.md): the native <dialog> frame, toasts
// drawn inside the top dialog, the sheet's swipe, the "You're leaving" load fallback, scaling and reduced motion.

const css = readFileSync(new URL("../../index.css", import.meta.url), "utf8");
const shell = flat(shellRaw);
const fakeEl = (name: string) => ({ name }) as unknown as HTMLElement;

describe("the dialog frame", () => {
  it("is a native <dialog> opened with showModal while mounted, keeping an explicit role for code that finds dialogs by it", () => {
    expect(shell).toContain(
      flat(
        '<dialog ref={dialog} role={alert ? "alertdialog" : "dialog"} aria-modal="true" aria-labelledby={titleId} aria-describedby={describedBy}',
      ),
    );
    expect(shell).toContain(flat("if (!el.open) el.showModal();"));
    expect(shell).toContain(flat("if (el.open) el.close();"));
  });

  it("as an alert, is an alertdialog with no X; otherwise its X can carry another label", () => {
    const render = (props: Record<string, unknown>) =>
      renderToStaticMarkup(
        createElement(DialogShell, {
          title: "Delete this?",
          onClose: () => {},
          children: createElement("p", { id: "why" }, "It can't be undone."),
          ...props,
        }),
      );
    const alert = render({ alert: true, describedBy: "why" });
    expect(alert).toContain('role="alertdialog"');
    expect(alert).toContain('aria-describedby="why"');
    expect(alert).toContain('data-variant="alert"');
    expect(alert).not.toContain("data-dialog-close");
    const plain = render({ closeLabel: "Stop the download" });
    expect(plain).toContain('role="dialog"');
    expect(plain).toContain('aria-label="Stop the download"');
    expect(plain).toContain("data-dialog-close");
    expect(flat(css)).toContain(
      flat(
        '.dialog-box[data-variant="alert"] .dialog-title { padding-right: 0; }',
      ),
    );
  });

  it("focuses what is marked data-autofocus, else the first field (a select counts) or button that isn't the X", () => {
    expect(shell).toContain(
      flat('box.current?.querySelector<HTMLElement>("[data-autofocus]") ??'),
    );
    expect(shell).toContain(flat("select:not(:disabled)"));
    expect(shell).toContain(
      flat(
        "button:not([data-dialog-close]):not(:disabled):not([aria-disabled='true'])",
      ),
    );
  });

  it("as sheetOnPhone, is a sheet below 768px and a card above (the lesson-note view)", () => {
    expect(shell).toContain(
      flat("const onPhone = useMediaQuery(MOBILE_QUERY);"),
    );
    expect(shell).toContain(
      flat("const asSheet = sheet || (sheetOnPhone && onPhone);"),
    );
    expect(shell).toContain(flat("card: card || (sheetOnPhone && !onPhone)"));
    // without a window (this test) it renders as the card
    const html = renderToStaticMarkup(
      createElement(DialogShell, {
        title: "A note",
        onClose: () => {},
        sheetOnPhone: true,
        children: null,
      }),
    );
    expect(html).toContain('data-variant="card"');
    expect(html).not.toContain("data-sheet");
  });

  it("as fullscreen, fills the screen under a dark bar with the title, the page's buttons and the X", () => {
    const html = renderToStaticMarkup(
      createElement(DialogShell, {
        title: "Report card",
        onClose: () => {},
        fullscreen: true,
        headerActions: createElement(
          "button",
          { type: "button" },
          "Download PDF",
        ),
        children: createElement("p", null, "The PDF"),
      }),
    );
    expect(html).toContain("data-fullscreen");
    expect(html).toContain('data-variant="fullscreen"');
    const bar = html.slice(html.indexOf("dialog-fullscreen-bar"));
    expect(bar.indexOf("Report card</h2>")).toBeLessThan(
      bar.indexOf(">Download PDF<"),
    );
    expect(bar.indexOf(">Download PDF<")).toBeLessThan(
      bar.indexOf('aria-label="Close"'),
    );
    expect(html).toContain('<div class="min-h-0 flex-1"><p>The PDF</p></div>');
    expect(flat(css)).toContain(
      flat(
        '.dialog-box[data-variant="fullscreen"] { max-width: none; padding: 0; gap: 0; }',
      ),
    );
  });

  it("offers a page tour a layer above its contents when asked (a tour step's viewportID)", () => {
    const html = renderToStaticMarkup(
      createElement(DialogShell, {
        title: "Add column",
        onClose: () => {},
        tourHostId: "column-tour",
        children: null,
      }),
    );
    expect(html).toContain(
      '<div id="column-tour" class="pointer-events-none fixed inset-0"></div>',
    );
    expect(
      renderToStaticMarkup(
        createElement(DialogShell, {
          title: "x",
          onClose: () => {},
          children: null,
        }),
      ),
    ).not.toContain("pointer-events-none fixed inset-0");
  });

  it("handles Escape through React's events, after anything inside it, and respects busy", () => {
    // React runs an inner handler (a search box, an inner dialog) before the dialog's own; a native listener on the
    // element would run first and close the dialog before a search box could clear itself.
    expect(shell).toContain(flat("onKeyDown={onKeyDown}"));
    expect(shell).toContain(
      flat('if (e.key !== "Escape" || e.defaultPrevented) return;'),
    );
    expect(shell).toContain(flat("if (!busyRef.current) closeRef.current();"));
    // the dialog's Escape goes no further: a window listener (the gradebook tour's) must not take it as well
    expect(shell).toContain(
      flat(
        "e.preventDefault(); e.stopPropagation(); if (!busyRef.current) closeRef.current();",
      ),
    );
    expect(shell).not.toContain(flat('addEventListener("keydown"'));
  });

  it("closes only itself on Escape, not the mobile sidebar drawer it was opened from", () => {
    // The drawer listens on document, after the dialog has handled the key; it skips what the dialog already took.
    expect(flat(dashboardRaw)).toContain(
      flat(
        'if (e.key !== "Escape" || e.defaultPrevented) return; setDrawerOpen(false);',
      ),
    );
  });

  it("gives focus back to what had it before showModal moved it", () => {
    const layout = shell.slice(shell.indexOf(flat("useLayoutEffect(() => {")));
    expect(
      layout.indexOf(
        flat("const before = document.activeElement as HTMLElement | null;"),
      ),
    ).toBeLessThan(layout.indexOf(flat("if (!el.open) el.showModal();")));
    expect(layout.indexOf(flat("if (el.open) el.close();"))).toBeLessThan(
      layout.indexOf(flat("before?.focus?.();")),
    );
  });

  it("treats the browser's own close (back gesture, cancel) like Escape, and reopens itself while busy", () => {
    expect(shell).toContain(flat('el.addEventListener("cancel", onCancel);'));
    expect(shell).toContain(flat("if (busyRef.current) el.showModal();"));
    // listeners come off before close() on unmount, so that close isn't taken for the browser's
    expect(
      shell.indexOf(flat('el.removeEventListener("close", onNativeClose);')),
    ).toBeLessThan(shell.indexOf(flat("if (el.open) el.close();")));
  });

  it("offers toasts a place inside itself, and dims the page with its backdrop", () => {
    expect(shell).toContain(flat('<div ref={toastHost} data-toast-host="" />'));
    expect(shell).toContain(flat("return pushToastHost(toastHost.current);"));
    expect(shell).toContain("backdrop:bg-black/60");
  });
});

describe("toasts while a dialog is open", () => {
  it("are drawn in the most recently opened dialog, and back on the page once it closes", () => {
    const seen: (string | null)[] = [];
    const name = () =>
      (topToastHost() as unknown as { name: string } | null)?.name ?? null;
    const stop = subscribeToastHosts(() => seen.push(name()));
    expect(topToastHost()).toBeNull();
    const removeOuter = pushToastHost(fakeEl("outer"));
    const removeInner = pushToastHost(fakeEl("inner"));
    expect(name()).toBe("inner");
    removeInner();
    expect(name()).toBe("outer");
    removeOuter();
    removeOuter(); // twice is harmless
    stop();
    expect(topToastHost()).toBeNull();
    expect(seen).toEqual(["outer", "inner", "outer", null]);
  });

  it("go through a portal into the host, and are announced: alerts for errors and warnings, status otherwise", () => {
    const toast = flat(toastRaw);
    expect(toast).toContain(
      flat("return host ? createPortal(list, host) : list;"),
    );
    expect(toast).toContain(
      flat('<span role={urgent ? "alert" : "status"} className="flex-1">'),
    );
    // a countdown is read once, as it first appeared, not every second
    expect(toast).toContain(
      flat('<span role="alert" className="sr-only">{toast.spoken}</span>'),
    );
    expect(toast).toContain(
      flat('<span aria-hidden="true">{toast.message}</span>'),
    );
  });

  it("are announced once: moving into or out of a dialog draws them again without reading them again", () => {
    const toast = flat(toastRaw);
    expect(toast).toContain(
      flat("const [announce] = useState(() => !announced.has(toast.id));"),
    );
    expect(toast).toContain(flat("announced.add(toast.id);"));
    expect(toast).toContain(
      flat(
        'if (!announce) return <span className="flex-1">{toast.message}</span>;',
      ),
    );
    // a dismissed toast's id is forgotten, so the set doesn't grow for the whole session
    expect(toast).toContain(flat("announced.current.delete(id);"));
  });
});

describe("swipe down to close a sheet", () => {
  it("closes on a long drag or a quick flick, never on a short or upward one", () => {
    expect(swipeCloses(SWIPE_CLOSE_PX, 2000)).toBe(true);
    expect(swipeCloses(SWIPE_CLOSE_PX - 1, 2000)).toBe(false);
    expect(swipeCloses(40, 40 / FLICK_SPEED)).toBe(true);
    expect(swipeCloses(FLICK_MIN_PX - 1, 1)).toBe(false); // too short, however fast
    expect(swipeCloses(-200, 100)).toBe(false);
    expect(sheetOffset(-30)).toBe(0);
    expect(sheetOffset(30)).toBe(30);
  });

  it("only on touch screens, only from the handle, never while busy, and the sheet follows only when motion is allowed", () => {
    const handle = flat(handleRaw);
    expect(handle).toContain(flat('useMediaQuery("(pointer: coarse)")'));
    expect(handle).toContain(flat("if (!touch || busy) return;"));
    expect(handle).toContain(flat("if (!box || !motion) return;"));
    expect(handle).toContain(flat('aria-hidden="true"'));
    expect(shell).toContain(
      flat(
        "<SheetHandle boxRef={box} onClose={onClose} busy={busy || !swipe} />",
      ),
    );
  });
});

describe("the \"You're leaving\" check when its code can't be downloaded", () => {
  it("remembers a failed download instead of throwing, and loads only once", async () => {
    let calls = 0;
    const failing = createModuleLoader<string>(() => {
      calls += 1;
      return Promise.reject(new Error("offline"));
    });
    expect(failing.state()).toBe("idle");
    const first = failing.load();
    expect(failing.state()).toBe("loading");
    expect(await first).toBeNull();
    expect(await failing.load()).toBeNull();
    expect(failing.state()).toBe("failed");
    expect(calls).toBe(1);

    const working = createModuleLoader(() =>
      Promise.resolve({ default: "dialog" }),
    );
    expect(await working.load()).toBe("dialog");
    expect(working.state()).toBe("ready");
    expect(working.value()).toBe("dialog");
  });

  it("lets the browser follow the link when the check failed, and preloads it near the link", () => {
    const link = flat(linkRaw);
    expect(link).toContain(
      flat('if (leavingDialog.state() === "failed") return;'),
    );
    expect(
      link.indexOf(flat('if (leavingDialog.state() === "failed") return;')),
    ).toBeLessThan(link.indexOf(flat("e.preventDefault();")));
    expect(link).toContain(flat("else openOutside(href);"));
    for (const event of [
      "onPointerEnter={preload}",
      "onFocus={preload}",
      "onTouchStart={preload}",
    ])
      expect(link).toContain(flat(event));
    expect(link).not.toContain("Suspense");
  });
});

describe("a dialog that hosts the account form (Convert to accounts)", () => {
  it("stays busy until the account's audit entry is written and the host has been told", () => {
    // The form reports busy through onBusyChange; clearing it only in a finally after onSuccess means the dialog
    // can't be closed between creating the account and saving the rest of the step.
    const form = flat(createUserFormRaw);
    const tail = form.slice(
      form.indexOf(flat("const createdUser = created.user;")),
    );
    expect(tail.indexOf(flat("await logAccountCreated({"))).toBeLessThan(
      tail.indexOf(
        flat("if (onSuccess) onSuccess(createdName, createdUser.uid);"),
      ),
    );
    expect(
      tail.indexOf(
        flat("if (onSuccess) onSuccess(createdName, createdUser.uid);"),
      ),
    ).toBeLessThan(tail.indexOf(flat("} finally { setLoading(false); }")));
    expect(form).toContain(flat("onBusyChange?.(loading);"));
  });
});

describe("menus inside a dialog", () => {
  it("close on their own Escape first, and keep the dialog open (the gridsheet preview's Export menu)", () => {
    const menu = flat(exportMenuRaw);
    expect(menu).toContain(flat("onKeyDown={onKeyDown}"));
    expect(menu).toContain(
      flat(
        "if (e.key !== 'Escape' || !open) return; e.preventDefault(); setOpen(false);",
      ),
    );
  });
});

describe("a long title", () => {
  it("breaks instead of overflowing the box (a lesson note's name)", () => {
    const at = css.indexOf(".dialog-title {");
    expect(css.slice(at, css.indexOf("}", at))).toContain(
      "overflow-wrap: anywhere;",
    );
  });
});

describe("scaling and motion", () => {
  it("sizes dialogs from --dialog-unit, which grows past 1440px-wide screens with no upper limit", () => {
    expect(flat(css)).toContain(
      flat("--dialog-unit: max(1rem, calc(0.5rem + 0.556vw));"),
    );
    expect(flat(css)).toContain(flat("font-size: var(--dialog-unit);"));
    expect(flat(css)).toContain(
      flat(
        ".dialog-box { gap: var(--dialog-unit); padding: calc(var(--dialog-unit) * 1.25); max-width: calc(var(--dialog-unit) * 28); }",
      ),
    );
    // our own dialog content is in em, so it grows with the dialog; buttons stay at least 44px tall
    for (const src of [confirmRaw, leavingRaw])
      expect(src).toContain("DIALOG_TEXT_CLS");
  });

  it("keeps the page behind an open dialog still", () => {
    expect(flat(css)).toContain(
      flat("html:has(dialog[open]:modal) { overflow: hidden; }"),
    );
  });

  it("animates only when the device allows motion, and stops everything else when it doesn't", () => {
    const text = flat(css);
    // the old rule gave every element a colour transition regardless of the setting; it sits in the base layer, so a
    // transition class on an element wins over it (ISSUES_AND_GAPS item 93)
    expect(text).toContain(
      flat(
        "@layer base { @media (prefers-reduced-motion: no-preference) { * { @apply transition-colors duration-500; } } }",
      ),
    );
    // a transition class with no duration fades at the same 0.5 s as that rule
    expect(text).toContain(flat("--default-transition-duration: 500ms;"));
    expect(text).toContain(flat("@starting-style"));
    const backstop = text.slice(
      text.indexOf(flat("/* ─── Reduced motion backstop")),
    );
    expect(backstop).toContain(flat("@media (prefers-reduced-motion: reduce)"));
    expect(backstop).toContain(flat("animation-duration: 0.01ms !important;"));
    expect(backstop).toContain(flat("transition-duration: 0.01ms !important;"));
  });
});
