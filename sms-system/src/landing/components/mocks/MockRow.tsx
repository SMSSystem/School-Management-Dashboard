import type { ReactNode } from "react";

// One row of a mock table: a name on the left, its cells on the right, with the app's thin line between rows.
export function MockRow({
  label,
  children,
  className = "",
}: {
  label: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`flex items-center justify-between gap-3 border-t border-line py-1.5 ${className}`}
    >
      <span className="truncate text-sm">{label}</span>
      {children}
    </div>
  );
}
