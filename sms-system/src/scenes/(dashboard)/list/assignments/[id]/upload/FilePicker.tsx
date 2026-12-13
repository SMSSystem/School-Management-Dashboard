import { useState } from "react";
import { BUTTON } from "./uploadStyles";

/**
 * What Choose files accepts. JPEG comes first and HEIC is never listed: since Safari 17, listing image/heic makes
 * Safari turn other photos into HEIC, and leaving it out makes Safari on a Mac hand HEIC photos over as JPEG
 * (SUBMISSION_FILES_SPEC.md section 5.1).
 */
export const CHOOSE_FILES_ACCEPT =
  "image/jpeg,image/png,image/webp,.pdf,.docx,.pptx";
/** Take photo opens the back camera on a phone or tablet. */
export const TAKE_PHOTO_ACCEPT = "image/jpeg,image/png,image/webp";

// A file input styled as a button and reachable by keyboard: the label takes focus, and Enter or Space opens the picker.
function PickerButton({
  label,
  className,
  disabled,
  buttonRef,
  input,
  onPick,
}: {
  label: string;
  className: string;
  disabled: boolean;
  buttonRef?: React.RefObject<HTMLLabelElement | null>;
  input: { accept: string; multiple?: boolean; capture?: "environment" };
  onPick: (files: File[]) => void;
}) {
  return (
    <label
      ref={buttonRef}
      tabIndex={disabled ? -1 : 0}
      aria-disabled={disabled || undefined}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          e.currentTarget.querySelector("input")?.click();
        }
      }}
      className={`${className} ${disabled ? "pointer-events-none opacity-60" : "cursor-pointer"}`}
    >
      {label}
      <input
        type="file"
        className="hidden"
        disabled={disabled}
        {...input}
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []);
          e.target.value = "";
          if (files.length > 0) onPick(files);
        }}
      />
    </label>
  );
}

// Choose files everywhere; Take photo only on touch devices; the drop zone only with a mouse (section 11.1).
export function FilePicker({
  disabled,
  pickerButton,
  onPick,
}: {
  disabled: boolean;
  pickerButton: React.RefObject<HTMLLabelElement | null>;
  onPick: (files: File[]) => void;
}) {
  const [over, setOver] = useState(false);
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-2">
        <PickerButton
          label="Choose files"
          className={BUTTON}
          disabled={disabled}
          buttonRef={pickerButton}
          input={{ accept: CHOOSE_FILES_ACCEPT, multiple: true }}
          onPick={onPick}
        />
        {/* The wrapper hides it: on the button itself, the button's inline-flex would win over hidden. */}
        <span className="hidden pointer-coarse:contents">
          <PickerButton
            label="Take photo"
            className={BUTTON}
            disabled={disabled}
            input={{ accept: TAKE_PHOTO_ACCEPT, capture: "environment" }}
            onPick={onPick}
          />
        </span>
      </div>
      <div
        onDragOver={(e) => {
          if (disabled) return;
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          if (!disabled) onPick(Array.from(e.dataTransfer.files));
        }}
        className={`hidden [@media(hover:hover)_and_(pointer:fine)]:flex max-w-md items-center justify-center rounded-md border-2 border-dashed px-4 py-6 text-xs ${
          over
            ? "border-blue-600 bg-blue-50 text-blue-800 dark:border-blue-400 dark:bg-blue-950 dark:text-blue-200"
            : "border-gray-300 text-gray-600 dark:border-gray-600 dark:text-gray-300"
        } ${disabled ? "opacity-60" : ""}`}
      >
        Or drop files here
      </div>
    </div>
  );
}
