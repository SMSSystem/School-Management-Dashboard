import { MAX_REASON } from "@/lib/sessions";
import { FIELD_CLS } from "./fieldStyles";
import { TbdText } from "./TbdText";
import type { ActionChoice } from "./useChangeSessionForm";

// Parts of the Change session dialog (ChangeSessionDialog.tsx; SESSION_CHANGES_SPEC.md 9.1 and 9.4): what happens to
// the sessions, the reason the class can see (SC17), and the warnings, offline note and error.

const ACTION_LABEL: Record<Exclude<ActionChoice, "tbd">, string> = {
  move: "Move to a date",
  cancel: "Cancel session",
  undo: "Undo change",
};

const ACTION_TITLE: Record<ActionChoice, string> = {
  move: "Move the session to another date",
  tbd: "Postpone the session; the new date is to be determined",
  cancel: "Cancel the session",
  undo: "Undo the change and bring the session back on its original date",
};

function ActionLabel({ choice }: { choice: ActionChoice }) {
  if (choice !== "tbd") return <>{ACTION_LABEL[choice]}</>;
  return (
    <>
      {/* TbdText already reads "to be determined" aloud; the words in brackets are for sighted readers. */}
      Postpone, new date <TbdText />{" "}
      <span aria-hidden="true">(to be determined)</span>
    </>
  );
}

/** "What happens": a radio group of the choices this session allows. */
export function ActionChoices({
  choices,
  action,
  onChange,
}: {
  choices: ActionChoice[];
  action: ActionChoice;
  onChange: (choice: ActionChoice) => void;
}) {
  return (
    <fieldset className="space-y-[0.25em]">
      <legend className="font-medium">What happens</legend>
      {choices.map((choice) => (
        <label
          key={choice}
          className="flex min-h-[44px] items-center gap-[0.5em]"
          title={ACTION_TITLE[choice]}
        >
          <input
            type="radio"
            name="session-action"
            value={choice}
            checked={action === choice}
            onChange={() => onChange(choice)}
            title={ACTION_TITLE[choice]}
          />
          <ActionLabel choice={choice} />
        </label>
      ))}
    </fieldset>
  );
}

/** The reason, with its counter and the hint that the class can see it (SC17). */
export function ReasonField({
  reason,
  onChange,
}: {
  reason: string;
  onChange: (reason: string) => void;
}) {
  return (
    <label className="block text-[0.875em]">
      Reason
      <textarea
        required
        maxLength={MAX_REASON}
        rows={2}
        value={reason}
        onChange={(e) => onChange(e.target.value)}
        className={FIELD_CLS}
        title="Why the session changes. Students and parents can see this."
      />
      <span className="mt-[0.25em] flex justify-between text-[0.75em] text-gray-600 dark:text-gray-400">
        <span>
          Students and parents can see this. Don't include personal details.
        </span>
        <span aria-live="polite">
          {reason.length}/{MAX_REASON}
        </span>
      </span>
    </label>
  );
}

/** Warnings about the new dates, the offline note (SC9) and the save's error. */
export function DialogMessages({
  warnings,
  online,
  error,
}: {
  warnings: string[];
  online: boolean;
  error: string | null;
}) {
  return (
    <>
      {warnings.length > 0 && (
        <ul
          role="status"
          className="list-disc pl-[1.25em] text-[0.875em] text-amber-800 dark:text-amber-200"
        >
          {warnings.map((w) => (
            <li key={w}>{w}</li>
          ))}
        </ul>
      )}
      {!online && (
        <p
          role="status"
          className="text-[0.875em] text-gray-700 dark:text-gray-300"
        >
          Changing a session needs a connection. Save is available again once
          you're back online.
        </p>
      )}
      {error && (
        <p
          role="alert"
          className="text-[0.875em] text-red-700 dark:text-red-400"
        >
          {error}
        </p>
      )}
    </>
  );
}
