import type { ReactNode } from "react";

// A small labelled chip in a mock: a linked resource, an assignment type, an exam setting or a Gradebook hand-off.
export function MockChip({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={`ld-chip inline-flex items-center gap-1 rounded-full border border-line bg-surface-2 px-2.5 py-0.5 font-ui text-xs font-semibold text-fg ${className}`}
    >
      {children}
    </span>
  );
}
