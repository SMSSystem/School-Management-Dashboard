import DialogShell from "@/components/DialogShell";
import {
  DIALOG_ACTIONS_CLS,
  DIALOG_PRIMARY_CLS,
  DIALOG_PRIMARY_STYLE,
  DIALOG_SECONDARY_CLS,
} from "@/components/dialogStyles";

// Convert a standalone assignment to a gradebook column: pick the column; one-way and retroactive. The shared dialog
// (components/DialogShell.tsx): the focus starts on Cancel, since the column list is off while it loads, and
// Escape and the X cancel, except while converting.
export function ConversionDialog({
  conversionColumnsLoading,
  conversionColumnId,
  setConversionColumnId,
  conversionColumns,
  conversionError,
  conversionLoading,
  setConversionOpen,
  handleConversionSubmit,
}: {
  conversionColumnsLoading: boolean;
  conversionColumnId: string;
  setConversionColumnId: (id: string) => void;
  conversionColumns: { id: string; label: string; maxScore: number; order: number }[];
  conversionError: string | null;
  conversionLoading: boolean;
  setConversionOpen: (open: boolean) => void;
  handleConversionSubmit: () => Promise<void>;
}) {
  return (
    <DialogShell title="Convert to Gradebook" onClose={() => setConversionOpen(false)} busy={conversionLoading}>
        <p className="text-xs text-gray-600 dark:text-gray-400">
          This is one-way and applies retroactively: every student already graded on this
          assignment will have their result rescaled to the chosen column's max score and
          moved into that column. This can't be undone from here.
        </p>

        <div className="flex flex-col gap-2">
          <label htmlFor="conversion-column" className="text-xs text-gray-600 dark:text-gray-300">Gradebook column</label>
          <select
            id="conversion-column"
            value={conversionColumnId}
            onChange={(e) => setConversionColumnId(e.target.value)}
            disabled={conversionColumnsLoading}
            className="ring-[1.5px] ring-gray-300 p-2 rounded-md text-sm w-full dark:ring-gray-600 dark:bg-gray-900 dark:text-gray-100"
          >
            <option value="">
              {conversionColumnsLoading
                ? "Loading columns…"
                : conversionColumns.length > 0
                  ? "Select a column"
                  : "No columns yet for this class/subject/term"}
            </option>
            {conversionColumns.map((col) => (
              <option key={col.id} value={col.id}>
                {col.label} (out of {col.maxScore})
              </option>
            ))}
          </select>
        </div>

        {conversionError && <p role="alert" className="text-xs text-red-700 dark:text-red-400">{conversionError}</p>}

        <div className={`${DIALOG_ACTIONS_CLS} pt-2 border-t border-gray-100 dark:border-gray-700`}>
          <button
            type="button"
            className={DIALOG_SECONDARY_CLS}
            onClick={() => setConversionOpen(false)}
            disabled={conversionLoading}
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={conversionLoading || !conversionColumnId}
            className={DIALOG_PRIMARY_CLS}
            style={DIALOG_PRIMARY_STYLE}
            onClick={handleConversionSubmit}
          >
            {conversionLoading ? "Converting…" : "Convert"}
          </button>
        </div>
    </DialogShell>
  );
}
