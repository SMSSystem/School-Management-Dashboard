import { useCallback, useEffect, useRef, useState } from "react";
import { useOffline } from "@/hooks/useOffline";
import { useToast } from "@/lib/ToastContext";

/** How a write ended for the dialog that started it: "closed" means the dialog was gone by then, and a toast said so. */
type DialogWriteResult = "done" | "failed" | "closed";

// How long the toasts stay. Warnings are sticky unless told otherwise (lib/ToastContext.tsx).
const TOAST_MS = 5000;

/**
 * A dialog's write that waits for the server (the gradebook's Add column and Edit column). Firestore queues a write
 * while the connection is down and only settles it on reconnect, so a dialog that can't close while it saves would
 * trap the person. `locked` (pass it to DialogShell's `busy`) is true only while saving with a connection. Closing the
 * dialog with the write unsettled shows a warning toast, and another toast says how the write ended.
 */
export function useDialogWrite({
  pending,
  done,
  failed,
}: {
  pending: string;
  done: string;
  failed: string;
}) {
  const { showToast } = useToast();
  const offline = useOffline();
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const open = useRef(false);

  useEffect(() => {
    open.current = true;
    return () => {
      open.current = false;
      if (savingRef.current)
        showToast({
          message: pending,
          variant: "warning",
          durationMs: TOAST_MS,
        });
    };
  }, [showToast, pending]);

  const run = useCallback(
    async (write: () => Promise<void>): Promise<DialogWriteResult> => {
      savingRef.current = true;
      setSaving(true);
      let ok = true;
      try {
        await write();
      } catch (err) {
        console.error("Dialog write failed:", err);
        ok = false;
      }
      savingRef.current = false;
      if (!open.current) {
        showToast({
          message: ok ? done : failed,
          variant: ok ? "success" : "error",
          durationMs: TOAST_MS,
        });
        return "closed";
      }
      setSaving(false);
      return ok ? "done" : "failed";
    },
    [showToast, done, failed],
  );

  return { saving, offline, locked: saving && !offline, run };
}
