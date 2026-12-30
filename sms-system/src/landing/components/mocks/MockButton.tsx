import type { ReactNode } from "react";

// A button in a mock: it only looks like one (a span, never focusable; see MockWindow.tsx). `primary` is the app's
// filled confirm button, the rest its outlined small buttons.
export function MockButton({
  children,
  primary = false,
  className = "",
}: {
  children: ReactNode;
  primary?: boolean;
  className?: string;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-ui text-xs font-semibold ${
        primary
          ? "bg-primary text-on-primary"
          : "border border-line bg-surface-2 text-muted"
      } ${className}`}
    >
      {children}
    </span>
  );
}
