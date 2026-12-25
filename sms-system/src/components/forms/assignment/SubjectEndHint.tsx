import { subjectEndHint } from "./subjectEndHintText";

/** The assignment form's line when the class's subject end runs past the block's end (SC7), or nothing. */
export function SubjectEndHint({ subjectEnd }: { subjectEnd: string | null }) {
  const hint = subjectEndHint(subjectEnd);
  if (!hint) return null;
  return (
    <p className="w-full text-xs text-gray-600 dark:text-gray-300" role="note">
      {hint}
    </p>
  );
}
