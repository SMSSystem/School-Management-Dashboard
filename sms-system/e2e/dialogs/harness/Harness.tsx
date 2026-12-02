import { useState } from "react";
import DialogShell from "../../../src/components/DialogShell";
import ConfirmDialog from "../../../src/components/ConfirmDialog";
import SearchBox from "../../../src/components/SearchBox";
import { useToast } from "../../../src/lib/ToastContext";

// The test page behind e2e/dialogs/dialogs.spec.ts: the real DialogShell, ConfirmDialog, SearchBox and toasts, with
// buttons to open each case.

type Open =
  | null
  | "plain"
  | "busy"
  | "sheet"
  | "alert"
  | "select"
  | "note"
  | "viewer";

function PlainDialog({ onClose }: { onClose: () => void }) {
  const [nested, setNested] = useState(false);
  const [query, setQuery] = useState("");
  const { showToast } = useToast();
  return (
    <DialogShell title="A dialog" onClose={onClose}>
      <label className="flex flex-col gap-1">
        Name
        <input type="text" />
      </label>
      <SearchBox
        label="Search things"
        placeholder="Search…"
        value={query}
        onChange={setQuery}
      />
      <button type="button" onClick={() => setNested(true)}>
        Open nested
      </button>
      <button
        type="button"
        onClick={() =>
          showToast({ message: "Dialog toast", durationMs: 60_000 })
        }
      >
        Show toast
      </button>
      {nested && (
        <ConfirmDialog
          title="Are you sure?"
          message="A nested confirm."
          confirmLabel="Yes"
          onConfirm={() => setNested(false)}
          onCancel={() => setNested(false)}
        />
      )}
    </DialogShell>
  );
}

export default function Harness() {
  const [open, setOpen] = useState<Open>(null);
  const { showToast } = useToast();
  const close = () => setOpen(null);
  return (
    <main className="flex flex-col items-start gap-3 p-4 dark:bg-gray-950">
      <h1 className="text-lg font-semibold">Dialog checks</h1>
      <button type="button" onClick={() => setOpen("plain")}>
        Open dialog
      </button>
      <button type="button" onClick={() => setOpen("busy")}>
        Open busy dialog
      </button>
      <button type="button" onClick={() => setOpen("sheet")}>
        Open sheet
      </button>
      <button type="button" onClick={() => setOpen("alert")}>
        Open alert
      </button>
      <button type="button" onClick={() => setOpen("select")}>
        Open select dialog
      </button>
      <button type="button" onClick={() => setOpen("note")}>
        Open note
      </button>
      <button type="button" onClick={() => setOpen("viewer")}>
        Open viewer
      </button>
      <button
        type="button"
        onClick={() => showToast({ message: "Page toast" })}
      >
        Page button
      </button>
      {open === "plain" && <PlainDialog onClose={close} />}
      {open === "busy" && (
        <DialogShell title="Saving" onClose={close} busy>
          <p>Saving…</p>
        </DialogShell>
      )}
      {open === "alert" && (
        <DialogShell
          title="Delete this house?"
          onClose={close}
          alert
          describedBy="alert-detail"
        >
          <p id="alert-detail">It can&apos;t be undone.</p>
          <button type="button" onClick={close}>
            Cancel
          </button>
          <button type="button" data-autofocus="" onClick={close}>
            Keep it
          </button>
        </DialogShell>
      )}
      {open === "note" && (
        <DialogShell title="A lesson note" onClose={close} sheetOnPhone>
          <p>Files and links.</p>
          <button type="button" onClick={close}>
            Done
          </button>
        </DialogShell>
      )}
      {open === "viewer" && (
        <DialogShell
          title="Report card"
          onClose={close}
          fullscreen
          headerActions={
            <button type="button" className="text-sm text-white">
              Download PDF
            </button>
          }
        >
          <p className="p-4">The document.</p>
        </DialogShell>
      )}
      {open === "select" && (
        <DialogShell title="Export" onClose={close}>
          <label className="flex flex-col gap-1">
            Class
            <select>
              <option>Form 1</option>
            </select>
          </label>
          <button type="button" onClick={close}>
            Generate
          </button>
        </DialogShell>
      )}
      {open === "sheet" && (
        <DialogShell title="A sheet" onClose={close} sheet>
          <button type="button" onClick={close}>
            Done
          </button>
        </DialogShell>
      )}
    </main>
  );
}
