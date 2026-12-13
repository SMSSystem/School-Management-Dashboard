import { Check } from "lucide-react";
import { formatBytes } from "@/lib/fileLimits";
import {
  compressedNote,
  rowLabel,
  rowStateText,
  type PickedFile,
  type SendState,
} from "@/lib/submissionUpload/pickedFiles";
import { BUTTON } from "./uploadStyles";

// The files picked and not yet handed in, one row each (SUBMISSION_FILES_SPEC.md sections 11.1 to 11.4): the name, the
// size, "compressed from …" for a photo made smaller, the row's state with its own small bar while it uploads, a tick
// when it is sent, and Remove. A row's problem is tied to it with aria-describedby. Rows fade in, and appear at once
// when reduced motion is asked for.
export function PickedFileList({
  list,
  sendStates,
  sending,
  onRemove,
}: {
  list: readonly PickedFile[];
  /** Each row's place in the upload while it is sent, in the list's order; null before. */
  sendStates: readonly SendState[] | null;
  sending: boolean;
  onRemove: (id: string) => void;
}) {
  if (list.length === 0) return null;
  return (
    <ul
      className="flex max-w-prose flex-col gap-2"
      aria-label="Files to hand in"
    >
      {list.map((picked, i) => (
        <PickedRow
          key={picked.id}
          picked={picked}
          send={sendStates?.[i] ?? null}
          sending={sending}
          onRemove={onRemove}
        />
      ))}
    </ul>
  );
}

// One file: its name, size and state, a small bar while it uploads, its problem, and Remove.
function PickedRow({
  picked,
  send,
  sending,
  onRemove,
}: {
  picked: PickedFile;
  send: SendState | null;
  sending: boolean;
  onRemove: (id: string) => void;
}) {
  const problemId = `${picked.id}-problem`;
  return (
    <li className="flex flex-col gap-1 rounded-md border border-gray-200 p-2 text-sm opacity-100 transition-opacity duration-150 starting:opacity-0 motion-reduce:transition-none dark:border-gray-700">
      <span className="sr-only">{rowLabel(picked, send)}</span>
      <div
        className="flex items-center justify-between gap-3"
        aria-hidden="true"
      >
        <span className="min-w-0 break-words">
          {picked.file.name}
          <span className="text-xs text-gray-600 dark:text-gray-300">
            {" · "}
            {formatBytes(picked.file.size)}
            {picked.compressedFrom !== undefined &&
              ` · ${compressedNote(picked.compressedFrom)}`}
          </span>
        </span>
        <span className="flex shrink-0 items-center gap-1 text-xs text-gray-600 dark:text-gray-300">
          {send?.state === "done" && (
            <Check className="h-4 w-4 text-green-700 dark:text-green-400" />
          )}
          {rowStateText(picked, send)}
        </span>
      </div>
      {send && (
        <div
          className="h-1 w-full overflow-hidden rounded-full bg-gray-200 dark:bg-gray-700"
          aria-hidden="true"
        >
          <div
            className="h-full w-full origin-left bg-blue-600 transition-transform duration-150 motion-reduce:transition-none dark:bg-blue-400"
            style={{ transform: `scaleX(${send.percent / 100})` }}
          />
        </div>
      )}
      {picked.problem && (
        <p id={problemId} className="text-xs text-red-700 dark:text-red-300">
          {picked.problem}
        </p>
      )}
      {!sending && (
        <button
          type="button"
          onClick={() => onRemove(picked.id)}
          aria-label={`Remove ${picked.file.name}`}
          aria-describedby={picked.problem ? problemId : undefined}
          className={`self-start ${BUTTON}`}
        >
          Remove
        </button>
      )}
    </li>
  );
}
