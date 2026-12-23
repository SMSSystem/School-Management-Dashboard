import { useEffect, useRef, useState } from "react";
import DialogShell from "@/components/DialogShell";
import type { OutboxItem } from "@/lib/offline/outboxStore";
import { downloadOutboxCsv } from "@/lib/offline/outboxExport";
import { wakeOutbox } from "@/lib/offline/outboxSender";
import { signOutDetail, signOutWarning } from "@/lib/offline/copyLabels";
import { registerCount, waitingCount } from "@/lib/offline/outboxPolicy";
import { TRAY_BUTTON } from "./OutboxPanel";
import { useBrowserOnline } from "@/hooks/useDeviceOnline";

// Asked before the Sign Out button signs out while register saves are still on this device
// (docs/miscellaneous-specs/OFFLINE_ATTENDANCE_SPEC.md, slice C2). The idle sign-out doesn't ask: the work stays, and
// the next sign-in says so.

/** How long "Send now" waits for the outbox to empty before giving the choice back. */
const SEND_WAIT_MS = 15_000;

export default function OutboxSignOutDialog({
  items,
  now,
  sending,
  onCancel,
  onSignOut,
}: {
  items: OutboxItem[];
  /** When `items` was read (useOutboxItems), for expiry. */
  now: number;
  sending: boolean;
  onCancel: () => void;
  onSignOut: () => void;
}) {
  const [trying, setTrying] = useState(false);
  const signOutRef = useRef(onSignOut);
  useEffect(() => {
    signOutRef.current = onSignOut;
  });

  // Once "Send now" has sent everything that sends on its own, sign out as asked. A clash, a refusal or an expired
  // save never sends by itself; it stays on the device, as the warning says.
  const waiting = waitingCount(items, now);
  useEffect(() => {
    if (trying && waiting === 0) signOutRef.current();
  }, [trying, waiting]);

  useEffect(() => {
    if (!trying) return;
    const timer = setTimeout(() => setTrying(false), SEND_WAIT_MS);
    return () => clearTimeout(timer);
  }, [trying]);

  // Browser-only, and live: "Send now" tries the network itself, so the banner's state mustn't hold it back.
  const online = useBrowserOnline();

  return (
    <DialogShell title="Unsent attendance" onClose={onCancel} busy={trying}>
      <p className="text-sm">{signOutWarning(registerCount(items))}</p>
      <p className="text-sm text-gray-600 dark:text-gray-300">
        {signOutDetail(registerCount(items))}
      </p>
      <div className="flex flex-wrap justify-end gap-2">
        {sending && online && waiting > 0 && (
          <button
            type="button"
            className={TRAY_BUTTON}
            disabled={trying}
            onClick={() => {
              setTrying(true);
              void wakeOutbox();
            }}
          >
            {trying ? "Sending…" : "Send now"}
          </button>
        )}
        <button
          type="button"
          className={TRAY_BUTTON}
          disabled={trying}
          onClick={() => void downloadOutboxCsv(items)}
        >
          Export
        </button>
        <button
          type="button"
          disabled={trying}
          onClick={onSignOut}
          className="rounded-md bg-red-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50"
        >
          Sign Out Anyway
        </button>
      </div>
    </DialogShell>
  );
}
