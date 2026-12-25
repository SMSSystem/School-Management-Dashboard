import { shortDate } from "@/lib/blockDates";

/** "This subject's sessions for this class run to 12 Jan 2027, past the block's end, …" (SC7), or null. */
export function subjectEndHint(subjectEnd: string | null): string | null {
  return subjectEnd
    ? `This subject's sessions for this class run to ${shortDate(subjectEnd)}, past the block's end, so it may be due up to then.`
    : null;
}
