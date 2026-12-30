import { Check } from "lucide-react";

// The app's green confirmation line after a save, with a tick so it does not rely on colour.
export function MockStatus({
  children,
  className = "",
}: {
  children: string;
  className?: string;
}) {
  return (
    <p
      className={`ld-mock-status flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-semibold ${className}`}
    >
      <Check className="size-3.5 shrink-0" aria-hidden="true" />
      {children}
    </p>
  );
}
