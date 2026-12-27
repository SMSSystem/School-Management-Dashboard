import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { setErrorNotifier } from "./reportError";
import { subscribeToastHosts, topToastHost } from "./toastHost";

type ToastVariant = "info" | "warning" | "error" | "success";

type ToastOptions = {
  message: string;
  variant?: ToastVariant;
  /** Auto-dismiss after this many ms; DEFAULT_DURATION_MS when omitted. */
  durationMs?: number;
};

type ToastItem = ToastOptions & { id: string };

type ToastContextValue = {
  showToast: (options: ToastOptions) => string;
  dismissToast: (id: string) => void;
};

const ToastContext = createContext<ToastContextValue | undefined>(undefined);

// How long a toast stays when the caller doesn't say. Every toast goes by itself: the inactivity countdown, once a
// toast that stayed until the person acted, is a dialog now (components/InactivityWarningDialog.tsx).
const DEFAULT_DURATION_MS = 5000;
// A failure message stays a little longer: it says what to do next.
const ERROR_TOAST_MS = 8000;

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const timers = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  // Toasts a screen reader has already been given (see ToastRow).
  const announced = useRef<Set<string>>(new Set());

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
    announced.current.delete(id);
    const timer = timers.current.get(id);
    if (timer) {
      clearTimeout(timer);
      timers.current.delete(id);
    }
  }, []);

  const showToast = useCallback(
    (options: ToastOptions) => {
      const id = crypto.randomUUID();
      const durationMs = options.durationMs ?? DEFAULT_DURATION_MS;
      setToasts((prev) => [...prev, { ...options, id }]);
      timers.current.set(id, setTimeout(() => dismissToast(id), durationMs));
      return id;
    },
    [dismissToast],
  );

  // Lets code outside React (the query cache, the unhandled-error listeners, a page's
  // onLoadError) show an error toast; see lib/reportError.ts.
  useEffect(() => {
    setErrorNotifier((message) => {
      showToast({ message, variant: "error", durationMs: ERROR_TOAST_MS });
    });
    return () => setErrorNotifier(null);
  }, [showToast]);

  return (
    <ToastContext.Provider value={{ showToast, dismissToast }}>
      {children}
      <ToastContainer toasts={toasts} onDismiss={dismissToast} announced={announced.current} />
    </ToastContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error("useToast must be used within ToastProvider");
  return ctx;
}

const VARIANT_STYLES: Record<ToastVariant, string> = {
  info: "border-sky-500",
  warning: "border-amber-500",
  error: "border-red-500",
  success: "border-emerald-500",
};

/**
 * How a toast is announced: errors and warnings interrupt (role="alert"), everything else waits its turn
 * (role="status"). With `announce` off the toast was read already and is only being drawn again, so it is plain text.
 */
function ToastBody({ toast, announce }: { toast: ToastItem; announce: boolean }) {
  if (!announce) return <span className="flex-1">{toast.message}</span>;
  const urgent = toast.variant === "error" || toast.variant === "warning";
  return (
    <span role={urgent ? "alert" : "status"} className="flex-1">
      {toast.message}
    </span>
  );
}

// One toast. Opening or closing a dialog moves the toasts into or out of it, which mounts them again; only a toast's
// first mount announces it (`announced` remembers which were), so a dialog opening doesn't read every toast twice.
function ToastRow({
  toast,
  onDismiss,
  announced,
}: {
  toast: ToastItem;
  onDismiss: (id: string) => void;
  announced: Set<string>;
}) {
  const [announce] = useState(() => !announced.has(toast.id));
  useEffect(() => {
    announced.add(toast.id);
  }, [announced, toast.id]);
  return (
    <div
      className={`flex items-start gap-2 rounded-md border-l-4 bg-white dark:bg-gray-800 shadow-lg p-3 text-sm text-gray-800 dark:text-gray-100 ${VARIANT_STYLES[toast.variant ?? "info"]}`}
    >
      <ToastBody toast={toast} announce={announce} />
      <button
        type="button"
        title="Dismiss"
        aria-label="Dismiss"
        onClick={() => onDismiss(toast.id)}
        className="text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200"
      >
        ✕
      </button>
    </div>
  );
}

// Toasts are drawn in the most recently opened dialog while one is open (lib/toastHost.ts): a dialog in the browser's
// top layer would otherwise cover them and make them unclickable. With none open they're drawn on the page.
function ToastContainer({
  toasts,
  onDismiss,
  announced,
}: {
  toasts: ToastItem[];
  onDismiss: (id: string) => void;
  announced: Set<string>;
}) {
  const host = useSyncExternalStore(subscribeToastHosts, topToastHost, () => null);
  if (toasts.length === 0) return null;
  const list = (
    <div className="print:hidden fixed bottom-4 right-4 z-100 flex flex-col gap-2 w-80 max-w-[calc(100vw-2rem)]">
      {toasts.map((t) => (
        <ToastRow key={t.id} toast={t} onDismiss={onDismiss} announced={announced} />
      ))}
    </div>
  );
  return host ? createPortal(list, host) : list;
}
