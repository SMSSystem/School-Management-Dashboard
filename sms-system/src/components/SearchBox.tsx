import { useRef } from "react";
import { Search, X } from "lucide-react";
import {
  searchClearClass,
  searchIconClass,
  searchInputClass,
  searchKeyAction,
  type SearchBoxTone,
} from "@/lib/searchBox";

// The one search box every list uses (LESSON_PLANS_FEATURE_SPEC.md clean-up C2). It is a search landmark holding a
// labelled `type="search"` input, so screen readers announce it as a search box with its name; the label is for screen
// readers only, and the icon and placeholder are the visual cue. A Clear button shows while there is text, and Escape
// clears it too; the browser's own clear icon is hidden so there is never a second one. 44 px tall, for a finger.
// The page owns the text and what a change does (such as going back to page 1).
export default function SearchBox({
  label,
  placeholder,
  value,
  onChange,
  className = "",
  tone = "app",
}: {
  /** The box's name for screen readers, such as "Search by name". */
  label: string;
  placeholder: string;
  value: string;
  onChange: (value: string) => void;
  /** The wrapper's layout on the page, such as "flex-1 min-w-40 max-w-xs". */
  className?: string;
  /** "public" keeps the registration page's look, which has no dark mode. */
  tone?: SearchBoxTone;
}) {
  const input = useRef<HTMLInputElement>(null);
  const clear = () => {
    onChange("");
    input.current?.focus();
  };
  return (
    <div role="search" className={`relative ${className}`}>
      <label className="relative block">
        <span className="sr-only">{label}</span>
        <Search className={searchIconClass(tone)} aria-hidden="true" />
        <input
          ref={input}
          type="search"
          autoComplete="off"
          enterKeyHint="search"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => {
            if (searchKeyAction(e.key, value) === "clear") {
              // A dialog around the box closes on Escape; the first press only clears the text.
              e.preventDefault();
              e.stopPropagation();
              onChange("");
            }
          }}
          placeholder={placeholder}
          className={searchInputClass(tone)}
        />
      </label>
      {value !== "" && (
        <button
          type="button"
          onClick={clear}
          aria-label="Clear search"
          title="Clear search"
          className={searchClearClass(tone)}
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
