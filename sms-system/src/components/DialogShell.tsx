import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { X } from "lucide-react";
import { pushToastHost } from "@/lib/toastHost";
import SheetHandle from "@/components/SheetHandle";

// The frame every app dialog shares (docs/miscellaneous-specs/DIALOGS_SPEC.md): a native <dialog> opened with
// showModal(), so it sits in the browser's top layer, above everything (headers, banners, other overlays), and the
// page behind it is inert: nothing there can be clicked, focused or read by a screen reader until it closes.
//
// - Open while mounted: callers render it when they want it shown and stop rendering it to close it, as before.
// - Labelled by its title (and described by `describedBy`); `role="dialog"` stays explicit because code and tests find
//   dialogs by it (hooks/useSwipe.ts), even though <dialog> has that role already.
// - Escape and the X close it, except while `busy` (a save in flight). Escape goes through React's events on the
//   dialog, so a key press something inside already handled (a search box clearing itself, an inner dialog) is left
//   alone, and one press closes one thing. The browser's own ways to close (the Android back gesture) are
//   caught too and treated as Escape.
// - Focus goes to an element marked data-autofocus, else the first field or button (not the X), when it opens, and
//   back to what had it when it closes. showModal() keeps Tab inside the dialog and the browser's own controls, so
//   no hand-written trap is needed.
// - `alert` is for a consequential choice (submitting an exam, deleting, deactivating): role="alertdialog" and no X,
//   so the dialog's own buttons are the way out; Escape still cancels unless busy.
// - Toasts are drawn inside the top dialog (lib/toastHost.ts), or they'd be hidden behind it.
// - Sizes come from --dialog-unit (src/index.css), which grows on wide screens; the sheet closes with a downward
//   swipe on touch screens (components/SheetHandle.tsx).
// - The close handler is read through a ref, so a parent that makes a new one on every render does not move the
//   focus back to the first field while someone is typing.
// Anything inside drawn with position: fixed is placed against the screen, as it would be outside a dialog.

// Each box's look. Sizes (width, padding, gaps) are in src/index.css, keyed by data-variant, in multiples of
// --dialog-unit so they grow on wide screens.
const BOX_CLS = {
  sheet:
    "dialog-box relative flex max-h-[85dvh] w-full flex-col overflow-y-auto rounded-t-xl bg-white dark:bg-gray-800",
  wide: "dialog-box relative flex max-h-[90dvh] w-full flex-col overflow-y-auto rounded-md bg-white dark:bg-gray-800",
  plain:
    "dialog-box relative flex max-h-[90dvh] w-full flex-col overflow-y-auto rounded-md bg-white dark:bg-gray-800",
  card: "dialog-box relative flex max-h-[90dvh] w-full flex-col overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-xl dark:border-gray-700 dark:bg-gray-800",
  alert:
    "dialog-box relative flex max-h-[90dvh] w-full flex-col overflow-y-auto rounded-md bg-white dark:bg-gray-800",
};

const variantOf = (
  sheet: boolean,
  card: boolean,
  wide: boolean,
  alert: boolean,
): keyof typeof BOX_CLS => {
  if (sheet) return "sheet";
  if (card) return "card";
  if (alert) return "alert";
  return wide ? "wide" : "plain";
};

// What gets focus on opening: an element the dialog marks data-autofocus, else the first field or button that isn't
// the X or disabled. A <select> counts (a scope picker or a time block list is often the first thing to fill in).
const FIRST_FOCUS =
  "input:not([type='hidden']):not(:disabled), select:not(:disabled), textarea:not(:disabled), button:not([data-dialog-close]):not(:disabled):not([aria-disabled='true'])";

// The <dialog> itself is a see-through layer over the whole screen that places the box; the backdrop dims the page.
const FRAME_CLS =
  "dialog-frame m-0 h-full max-h-none w-full max-w-none overflow-hidden border-0 bg-transparent text-inherit open:flex justify-center backdrop:bg-black/60";

export default function DialogShell({
  title,
  onClose,
  busy = false,
  wide = false,
  sheet = false,
  card = false,
  alert = false,
  describedBy,
  closeLabel = "Close",
  tourHostId,
  children,
}: {
  title: ReactNode;
  onClose: () => void;
  busy?: boolean;
  /** A wider box, for a picture. */
  wide?: boolean;
  /** Rises from the bottom of the screen, as a phone's sheet does (the exam's list of questions). */
  sheet?: boolean;
  /** A roomier rounded card, for reading a rubric. */
  card?: boolean;
  /** A consequential choice: role="alertdialog", no X; the dialog's buttons (and Escape) are the way out. */
  alert?: boolean;
  /** The id of the text that explains the choice, read after the title (aria-describedby). */
  describedBy?: string;
  /** What the X says to screen readers and on hover, when closing does something else (stops a download). */
  closeLabel?: string;
  /**
   * An id for a full-screen layer inside the dialog that a page tour draws into (a tour step's viewportID), so the
   * tour's card sits above the dialog instead of behind it (the gradebook's Add column).
   */
  tourHostId?: string;
  children: ReactNode;
}) {
  const titleId = useId();
  const variant = variantOf(sheet, card, wide, alert);
  const dialog = useRef<HTMLDialogElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const toastHost = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  const busyRef = useRef(busy);
  useEffect(() => {
    closeRef.current = onClose;
    busyRef.current = busy;
  });

  // Into the top layer while mounted. The element that had focus is noted before showModal() moves it, and gets it
  // back after close(). Listeners come off before close(), so closing on unmount isn't mistaken for the browser
  // closing it.
  useLayoutEffect(() => {
    const el = dialog.current;
    if (!el) return;
    const onCancel = (e: Event) => {
      e.preventDefault();
      if (!busyRef.current) closeRef.current();
    };
    // A browser may still close it (some ignore preventDefault on cancel without a recent click or key press).
    // The close event arrives a moment after close(), so one from an earlier close() can reach a dialog that's open
    // again (React mounts effects twice in development); a dialog that's open now wasn't closed, so that's ignored.
    const onNativeClose = () => {
      if (el.open) return;
      if (busyRef.current) el.showModal();
      else closeRef.current();
    };
    el.addEventListener("cancel", onCancel);
    el.addEventListener("close", onNativeClose);
    const before = document.activeElement as HTMLElement | null;
    if (!el.open) el.showModal();
    (
      box.current?.querySelector<HTMLElement>("[data-autofocus]") ??
      box.current?.querySelector<HTMLElement>(FIRST_FOCUS)
    )?.focus();
    return () => {
      el.removeEventListener("cancel", onCancel);
      el.removeEventListener("close", onNativeClose);
      if (el.open) el.close();
      before?.focus?.();
    };
  }, []);

  // Escape, through React's own events so anything inside handles it first (a search box clearing itself, an inner
  // dialog): if that stopped the event or called preventDefault, this one stays open. Otherwise preventDefault here
  // stops the browser's own cancel, and this dialog decides.
  const onKeyDown = (e: KeyboardEvent<HTMLDialogElement>) => {
    if (e.key !== "Escape" || e.defaultPrevented) return;
    e.preventDefault();
    if (!busyRef.current) closeRef.current();
  };

  useEffect(() => {
    if (!toastHost.current) return;
    return pushToastHost(toastHost.current);
  }, []);

  return (
    <dialog
      ref={dialog}
      role={alert ? "alertdialog" : "dialog"}
      aria-modal="true"
      aria-labelledby={titleId}
      aria-describedby={describedBy}
      onKeyDown={onKeyDown}
      data-sheet={sheet || undefined}
      className={`${FRAME_CLS} ${sheet ? "items-end" : "items-center"}`}
    >
      <div ref={box} data-variant={variant} className={BOX_CLS[variant]}>
        {sheet && <SheetHandle boxRef={box} onClose={onClose} busy={busy} />}
        {!alert && (
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            aria-label={closeLabel}
            title={closeLabel}
            data-dialog-close=""
            className="dialog-close absolute right-1 top-1 flex min-h-11 min-w-11 items-center justify-center text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-gray-200"
          >
            <X className="dialog-close-icon" aria-hidden="true" />
          </button>
        )}
        <h2 id={titleId} className="dialog-title font-semibold">
          {title}
        </h2>
        {children}
      </div>
      {/* Toasts shown while this is the top dialog are drawn here (lib/toastHost.ts). */}
      <div ref={toastHost} data-toast-host="" />
      {/* A page tour's card and spotlight, drawn above the dialog (a tour step's viewportID names it). */}
      {tourHostId && (
        <div id={tourHostId} className="pointer-events-none fixed inset-0" />
      )}
    </dialog>
  );
}
