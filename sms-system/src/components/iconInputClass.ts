// Shared by PasswordField and the login page's Email Address box. A plain module, so the component files export only
// components (React fast refresh).

/**
 * The look of a text box with an icon at its left, red-bordered while it has an error. `trailingButton` keeps room at
 * the right for a button inside the box, such as the show/hide password button.
 */
export function iconInputClass(
  error: string | undefined,
  { trailingButton = true }: { trailingButton?: boolean } = {},
): string {
  return `w-full min-h-11 pl-9 ${trailingButton ? "pr-12" : "pr-4"} py-2.5 rounded-lg border text-slate-900 text-sm placeholder:text-slate-500 outline-none transition-all duration-150 bg-slate-50 ${
    error
      ? "border-red-400 focus:ring-2 focus:ring-red-200"
      : "border-slate-300 focus:border-slate-500 focus:ring-2 focus:ring-slate-900/10"
  }`;
}
