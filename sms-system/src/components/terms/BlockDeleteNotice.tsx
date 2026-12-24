import type { BlockDeletePreflight } from "@/hooks/useBlockDelete";

// The delete dialog's extra line for a custom time block's term (SESSION_CHANGES_SPEC.md SC27): checking, or what
// still uses the block. Nothing when the block is unused or the check failed (the delete checks again).
export default function BlockDeleteNotice({
  preflight,
}: {
  preflight: BlockDeletePreflight;
}) {
  if (preflight.state === "loading")
    return (
      <p className="text-center text-sm text-gray-500 dark:text-gray-400">
        Checking what uses this block…
      </p>
    );
  if (preflight.state !== "ready" || !preflight.refusal) return null;
  return (
    <p
      role="alert"
      className="text-center text-sm text-red-600 dark:text-red-400"
    >
      {preflight.refusal}
    </p>
  );
}
