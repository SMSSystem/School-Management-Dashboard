import { useRef } from "react";
import { formatBytes } from "@/lib/fileLimits";
import {
  compressedNote,
  focusTargetAfterRemove,
  rowLabel,
  rowStateText,
  type PickedFile,
  type SendState,
} from "@/lib/submissionUpload/pickedFiles";
import { BUTTON } from "./uploadStyles";

// The files picked and not yet handed in, one row each (SUBMISSION_FILES_SPEC.md sections 11.1 to 11.4): the name, the
// size, "compressed from …" for a photo made smaller, the row's state with its own small bar while it uploads, a tick
// when it is sent, and Remove. A row's problem is tied to it with aria-describedby. Rows fade and grow in, fade and
// shrink out after Remove, and the tick draws itself, each in about 150 ms (section 11.4); under reduced motion all of
// it happens at once. After Remove, focus moves to the next file's Remove, else the previous one, else (onEmpty) to
// Choose files (section 11.3), so a keyboard or screen-reader user isn't sent back to the top of the page.
export function PickedFileList({
  list,
  sendStates,
  sending,
  onRemove,
  onEmpty,
}: {
  list: readonly PickedFile[];
  /** Each row's place in the upload while it is sent, by row id; null before. */
  sendStates: ReadonlyMap<string, SendState> | null;
  sending: boolean;
  onRemove: (id: string) => void;
  /** Called when Remove empties the list, to move focus to Choose files. */
  onEmpty: () => void;
}) {
  const ul = useRef<HTMLUListElement>(null);
  if (list.length === 0) return null;
  const remove = (id: string) => {
    const next = focusTargetAfterRemove(list, id);
    onRemove(id);
    if (next === null) onEmpty();
    else
      ul.current
        ?.querySelector<HTMLButtonElement>(`[data-remove-for="${next}"]`)
        ?.focus();
  };
  return (
    <ul
      ref={ul}
      className="flex max-w-prose flex-col"
      aria-label="Files to hand in"
    >
      {list.map((picked) => (
        <PickedRow
          key={picked.id}
          picked={picked}
          send={sendStates?.get(picked.id) ?? null}
          sending={sending}
          onRemove={remove}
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
  // The row's height moves between grid-rows 0fr and 1fr, so it can grow in and shrink out without a fixed height.
  return (
    <li
      data-leaving={picked.leaving ? "true" : undefined}
      aria-hidden={picked.leaving || undefined}
      inert={picked.leaving || undefined}
      className={ROW_MOTION}
    >
      <div className="min-h-0 overflow-hidden">
        <div className="pb-2">
          <div className="flex flex-col gap-1 rounded-md border border-gray-200 p-2 text-sm dark:border-gray-700">
            <RowSummary picked={picked} send={send} />
            {picked.problem && (
              <p
                id={problemId}
                className="text-xs text-red-700 dark:text-red-300"
              >
                {picked.problem}
              </p>
            )}
            {!sending && (
              <button
                type="button"
                data-remove-for={picked.id}
                onClick={() => onRemove(picked.id)}
                aria-label={`Remove ${picked.file.name}`}
                aria-describedby={picked.problem ? problemId : undefined}
                className={`self-start ${BUTTON}`}
              >
                Remove
              </button>
            )}
          </div>
        </div>
      </div>
    </li>
  );
}

// The row's text for a screen reader, then what is shown: name, size, "compressed from", state, tick and bar.
function RowSummary({
  picked,
  send,
}: {
  picked: PickedFile;
  send: SendState | null;
}) {
  return (
    <>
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
          {send?.state === "done" && <DrawnTick />}
          {rowStateText(picked, send)}
        </span>
      </div>
      {send && (
        <div
          className="h-1 w-full overflow-hidden rounded-full bg-gray-200 dark:bg-gray-700"
          aria-hidden="true"
        >
          <div
            className="h-full w-full origin-left bg-blue-600 transition-transform! duration-150! motion-reduce:transition-none! dark:bg-blue-400"
            style={{ transform: `scaleX(${send.percent / 100})` }}
          />
        </div>
      )}
    </>
  );
}

// The "!" marks are needed: index.css gives every element transition-colors duration-500 outside Tailwind's layers,
// which would otherwise replace these transitions and leave the rows, the tick and the bar without motion.
const ROW_MOTION =
  "grid grid-rows-[1fr] opacity-100 transition-[grid-template-rows,opacity]! duration-150! starting:grid-rows-[0fr] starting:opacity-0 data-[leaving=true]:grid-rows-[0fr] data-[leaving=true]:opacity-0 motion-reduce:transition-none!";

// A tick whose line draws itself when the file is sent (section 11.4), at once under reduced motion.
function DrawnTick() {
  return (
    <svg
      viewBox="0 0 16 16"
      className="h-4 w-4 text-green-700 dark:text-green-400"
      aria-hidden="true"
    >
      <path
        d="M3 8.5l3 3 7-7"
        fill="none"
        stroke="currentColor"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
        pathLength={1}
        className="[stroke-dasharray:1] [stroke-dashoffset:0] transition-[stroke-dashoffset]! duration-150! starting:[stroke-dashoffset:1] motion-reduce:transition-none!"
      />
    </svg>
  );
}
