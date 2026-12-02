import { useEffect, useRef, useState } from 'react';

type ExportFormat = 'csv' | 'xlsx';

type ExportMenuProps = {
  formats: ExportFormat[];
  disabled?: boolean;
  onExport: (format: ExportFormat) => void | Promise<void>;
  label?: string;
};

const FORMAT_LABEL: Record<ExportFormat, string> = {
  csv: 'Download CSV',
  xlsx: 'Download XLSX',
};

const BTN_CLASS =
  'rounded-md border border-sky-700 bg-sky-700 px-3 py-1.5 text-sm font-medium text-white hover:bg-sky-800 focus:outline-none focus:ring-2 focus:ring-sky-400 disabled:opacity-50 disabled:cursor-not-allowed';

export default function ExportMenu({ formats, disabled, onExport, label = 'Export' }: ExportMenuProps) {
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [open]);

  // Escape closes the open menu, on the menu itself: inside a dialog (the gridsheet's PDF preview,
  // components/DialogShell.tsx) it is handled before the dialog's own Escape, and preventDefault keeps the dialog open.
  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'Escape' || !open) return;
    e.preventDefault();
    setOpen(false);
  };

  const trigger = async (format: ExportFormat) => {
    if (disabled) return;
    setOpen(false);
    setLoading(true);
    try {
      await onExport(format);
    } finally {
      setLoading(false);
    }
  };

  if (formats.length === 0) return null;

  if (formats.length === 1) {
    const only = formats[0];
    return (
      <button type="button" disabled={disabled || loading} onClick={() => trigger(only)} className={BTN_CLASS}>
        {loading ? 'Preparing…' : FORMAT_LABEL[only]}
      </button>
    );
  }

  return (
    // inline-block, not the default block: this div is the dropdown's
    // `absolute right-0` anchor, so it must shrink to the button's own
    // width — a plain block div in a non-flex parent stretches to fill the
    // row, which pushes the dropdown to the far right of that row instead
    // of under the button.
    <div className="relative inline-block" ref={ref} onKeyDown={onKeyDown}>
      <button type="button" disabled={disabled || loading} onClick={() => setOpen((o) => !o)} aria-expanded={open} className={BTN_CLASS}>
        {loading ? 'Preparing…' : `${label} ▾`}
      </button>
      {open && !disabled && (
        <div className="absolute right-0 z-20 mt-1 w-40 rounded-md border border-gray-200 bg-white py-1 shadow-lg dark:border-gray-700 dark:bg-gray-800">
          {formats.map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => trigger(f)}
              className="block w-full px-3 py-2 text-left text-sm text-gray-700 hover:bg-gray-50 dark:text-gray-200 dark:hover:bg-gray-700"
            >
              {FORMAT_LABEL[f]}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
