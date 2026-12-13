import { useState } from "react";
import { Eye, EyeOff, Lock } from "lucide-react";
import { PASSWORD_HINT } from "@/lib/passwordPolicy";

// The "New Password" and "Confirm New Password" pair, shared by the first-sign-in Set a new password page and the
// forgot-password change page. The labels and ids are matched by the e2e helpers; keep them.

type FieldProps = {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  hint?: string;
};

function inputClass(error: string | undefined): string {
  return `w-full min-h-11 pl-9 pr-12 py-2.5 rounded-lg border text-slate-900 text-sm placeholder:text-slate-400 outline-none transition-all duration-150 bg-slate-50 ${
    error
      ? "border-red-400 focus:ring-2 focus:ring-red-200"
      : "border-slate-200 focus:border-slate-400 focus:ring-2 focus:ring-slate-900/8"
  }`;
}

function PasswordField({
  id,
  label,
  value,
  onChange,
  error,
  hint,
}: FieldProps) {
  const [shown, setShown] = useState(false);
  const noteId = `${id}-note`;
  const note = error ?? hint;
  return (
    <div>
      <label
        className="block text-sm font-semibold text-slate-700 mb-1.5"
        htmlFor={id}
      >
        {label}
      </label>
      <div className="relative">
        <Lock className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 w-4 h-4 pointer-events-none" />
        <input
          id={id}
          type={shown ? "text" : "password"}
          className={inputClass(error)}
          placeholder="••••••••"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          autoComplete="new-password"
          aria-invalid={error ? true : undefined}
          aria-describedby={note ? noteId : undefined}
        />
        <button
          type="button"
          onClick={() => setShown((v) => !v)}
          className="absolute right-1 top-1/2 -translate-y-1/2 min-h-11 min-w-11 flex items-center justify-center text-slate-400 hover:text-slate-600 transition-colors"
          aria-label={shown ? "Hide password" : "Show password"}
        >
          {shown ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
        </button>
      </div>
      {error ? (
        <p id={noteId} role="alert" className="mt-1.5 text-xs text-red-600">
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

type Props = {
  newPassword: string;
  confirmPassword: string;
  onNewPasswordChange: (value: string) => void;
  onConfirmPasswordChange: (value: string) => void;
  errors: { newPassword?: string; confirmPassword?: string };
};

export function NewPasswordFields({
  newPassword,
  confirmPassword,
  onNewPasswordChange,
  onConfirmPasswordChange,
  errors,
}: Props) {
  return (
    <>
      <PasswordField
        id="newPassword"
        label="New Password"
        value={newPassword}
        onChange={onNewPasswordChange}
        error={errors.newPassword}
        hint={PASSWORD_HINT}
      />
      <PasswordField
        id="confirmPassword"
        label="Confirm New Password"
        value={confirmPassword}
        onChange={onConfirmPasswordChange}
        error={errors.confirmPassword}
      />
    </>
  );
}
