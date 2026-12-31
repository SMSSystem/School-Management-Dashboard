import DialogShell from "@/components/DialogShell";
import {
  DIALOG_ACTIONS_CLS,
  DIALOG_SECONDARY_CLS,
  DIALOG_TEXT_CLS,
} from "@/components/dialogStyles";
import {
  SHORTCUTS_NOTE,
  VIEWER_GESTURES,
  VIEWER_SHORTCUTS,
} from "@/lib/documentViewer/viewerLogic";

// The document viewer's "?" list (DOCUMENT_VIEWER_SPEC.md sections 9.3, 9.4 and 18): its keys and gestures. A dialog
// of its own on top of the viewer, so Escape closes the list first and the viewer stays open.

function List({ rows }: { rows: readonly { keys: string; does: string }[] }) {
  return (
    <dl className="grid grid-cols-[minmax(0,auto)_1fr] gap-x-4 gap-y-2 text-sm text-slate-700 dark:text-slate-200">
      {rows.map((row) => (
        <div key={row.keys} className="contents">
          <dt>
            <kbd className="whitespace-nowrap rounded border border-slate-300 bg-slate-50 px-1.5 py-0.5 font-sans text-slate-900 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100">
              {row.keys}
            </kbd>
          </dt>
          <dd>{row.does}</dd>
        </div>
      ))}
    </dl>
  );
}

export default function ShortcutsDialog({ onClose }: { onClose: () => void }) {
  return (
    <DialogShell title="Keyboard shortcuts" onClose={onClose}>
      <List rows={VIEWER_SHORTCUTS} />
      <p className={DIALOG_TEXT_CLS}>{SHORTCUTS_NOTE}</p>
      <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
        On a touch screen
      </h3>
      <List rows={VIEWER_GESTURES} />
      <div className={DIALOG_ACTIONS_CLS}>
        <button
          type="button"
          onClick={onClose}
          title="Close"
          className={DIALOG_SECONDARY_CLS}
        >
          Close
        </button>
      </div>
    </DialogShell>
  );
}
