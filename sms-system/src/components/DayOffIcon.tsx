import { DoorClosed, PartyPopper } from "lucide-react";
import type { DayOffKind } from "@/lib/nonSchoolDays";

// The icon beside every day-off mark (PUBLIC_HOLIDAYS_SPEC.md 8; owner, 2026-12-10): a party popper for a public
// holiday, a closed door for a day the school closed. Always beside words, so it is hidden from screen readers.
export function DayOffIcon({
  kind = "closure",
  className = "h-3.5 w-3.5",
}: {
  kind?: DayOffKind;
  className?: string;
}) {
  const Icon = kind === "public" ? PartyPopper : DoorClosed;
  return <Icon aria-hidden="true" focusable="false" className={className} />;
}
