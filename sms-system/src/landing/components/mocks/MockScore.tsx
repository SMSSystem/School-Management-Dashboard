import type { ReactNode } from "react";

// A score cell in a mock, such as "18 / 20", in tabular figures so a column of them lines up.
export function MockScore({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={`ld-score tabular inline-flex items-center justify-center gap-1 rounded-md bg-surface-2 px-1.5 py-0.5 font-ui text-xs font-semibold text-fg ${className}`}
    >
      {children}
    </span>
  );
}
