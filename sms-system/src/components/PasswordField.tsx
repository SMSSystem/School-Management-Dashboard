import { useState, type ReactNode } from "react";
import { Eye, EyeOff, Lock } from "lucide-react";
import { PUBLIC_ERROR_CLS } from "@/components/PublicCard";
import { iconInputClass } from "@/components/iconInputClass";

// A password box with a show/hide button, used by the login page, the Set a new password page and the forgot-password
// change page. Its error or hint is linked to the box (aria-describedby), and the show/hide button is a 44 px target.

type Props = {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
  error?: string;
  hint?: string;
  autoComplete: "current-password" | "new-password";
  /** Shown at the right of the label, such as the Forgot password? link. */
  labelAside?: ReactNode;
};

export function PasswordField({
  id,
  label,
  value,
  onChange,
  onBlur,
  error,
  hint,
  autoComplete,
  labelAside,
}: Props) {
  const [shown, setShown] = useState(false);
  const noteId = `${id}-note`;
  const note = error ?? hint;
  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 mb-1.5">
        <label
          className="block text-sm font-semibold text-slate-700"
          htmlFor={id}
        >
          {label}
        </label>
        {labelAside}
      </div>
      <div className="relative">
        <Lock
          className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 w-4 h-4 pointer-events-none"
          aria-hidden="true"
        />
        <input
          id={id}
          type={shown ? "text" : "password"}
          className={iconInputClass(error)}
          placeholder="••••••••"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onBlur={onBlur}
          autoComplete={autoComplete}
          aria-invalid={error ? true : undefined}
          aria-describedby={note ? noteId : undefined}
        />
        <button
          type="button"
          onClick={() => setShown((v) => !v)}
          className="absolute right-1 top-1/2 -translate-y-1/2 min-h-11 min-w-11 flex items-center justify-center rounded-md text-slate-500 hover:text-slate-800 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900/40"
          aria-label={shown ? "Hide password" : "Show password"}
        >
          {shown ? (
            <EyeOff className="w-4 h-4" aria-hidden="true" />
          ) : (
            <Eye className="w-4 h-4" aria-hidden="true" />
          )}
        </button>
      </div>
      {error ? (
        <p id={noteId} role="alert" className={PUBLIC_ERROR_CLS}>
          {error}
        </p>
      ) : (
        hint && (
          <p id={noteId} className="mt-1.5 text-xs text-slate-500">
            {hint}
          </p>
        )
      )}
    </div>
  );
}
