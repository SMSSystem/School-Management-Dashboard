import type { ReactNode, Ref } from "react";
import { ChevronDown } from "lucide-react";
import {
  PUBLIC_ERROR_CLS,
  PUBLIC_INPUT_CLS,
  PUBLIC_LABEL_CLS,
} from "@/components/PublicCard";
import type { DirectoryOption } from "@/lib/registrationDirectory";

// The Institution picker of the login page and the forgot-password page. It stays a native <select>, which the e2e
// helpers choose from by its "Institution" label. iOS ignores vertical padding on a native select, so appearance-none,
// a fixed 44 px height and our own chevron give every browser the same box.

/** The help line under the box on the sign-in form and the forgot-password page. */
export const INSTITUTION_HINT = "Not sure which to pick? Ask your school.";

type Props = {
  id: string;
  value: string;
  onChange: (value: string) => void;
  institutions: DirectoryOption[];
  error?: string;
  /** A short line under the box, such as "Not sure which to pick? Ask your school."; read out with the box. */
  hint?: string;
  selectRef?: Ref<HTMLSelectElement>;
  /** Options between the placeholder and the institutions, such as Platform Administration. */
  leadingOptions?: ReactNode;
  /** Options after the institutions, such as "My school isn't listed". */
  trailingOptions?: ReactNode;
  /** Messages under the picker, such as a failed list load. */
  children?: ReactNode;
};

export function InstitutionSelect({
  id,
  value,
  onChange,
  institutions,
  error,
  hint,
  selectRef,
  leadingOptions,
  trailingOptions,
  children,
}: Props) {
  const errorId = `${id}-error`;
  const hintId = `${id}-hint`;
  const describedBy =
    [hint && hintId, error && errorId].filter(Boolean).join(" ") || undefined;
  return (
    <div>
      <label className={PUBLIC_LABEL_CLS} htmlFor={id}>
        Institution
      </label>
      <div className="relative">
        <select
          id={id}
          ref={selectRef}
          required
          value={value}
          onChange={(e) => onChange(e.target.value)}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          className={`${PUBLIC_INPUT_CLS} h-11 appearance-none pr-10 ${error ? "border-danger-line" : "border-field-line"}`}
        >
          <option value="">Select your institution</option>
          {leadingOptions}
          {institutions.map((i) => (
            <option key={i.id} value={i.id}>
              {i.name}
            </option>
          ))}
          {trailingOptions}
        </select>
        <ChevronDown
          className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-faint w-4 h-4 pointer-events-none"
          aria-hidden="true"
        />
      </div>
      {hint && (
        <p id={hintId} className="mt-1.5 text-xs text-ink-muted">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} role="alert" className={PUBLIC_ERROR_CLS}>
          {error}
        </p>
      )}
      {children}
    </div>
  );
}
