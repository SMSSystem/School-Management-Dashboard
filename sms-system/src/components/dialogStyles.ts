// Text and button looks for content written for a dialog (components/DialogShell.tsx). Sizes are in em, so they grow
// with the dialog's --dialog-unit on wide screens (src/index.css); buttons are at least 44px tall for touch.
// The exam builder's rem-based buttons (exam/builder/builderStyles.ts) keep their own sizes.

const BUTTON =
  "inline-flex min-h-11 items-center justify-center gap-[0.375em] rounded-md px-[0.875em] py-[0.5em] text-[0.875em] font-medium disabled:cursor-not-allowed disabled:opacity-50";

/** The main action. Its colour is the school's (--brand-button-bg), set with `style` where it's used. */
export const DIALOG_PRIMARY_CLS = `${BUTTON} text-white`;
/** The `style` for a DIALOG_PRIMARY_CLS button: the school's colour, deepened for 4.5:1 (lib/brandContrast.ts). */
export const DIALOG_PRIMARY_STYLE = {
  backgroundColor: "var(--brand-button-bg, #027cbb)",
} as const;
/** A quiet action (Cancel, Go back). */
export const DIALOG_SECONDARY_CLS = `${BUTTON} text-gray-700 ring-1 ring-gray-300 hover:bg-gray-50 dark:text-gray-200 dark:ring-gray-600 dark:hover:bg-gray-700`;
/** An action that destroys something. */
export const DIALOG_DANGER_CLS = `${BUTTON} bg-red-700 text-white hover:bg-red-800`;
/** A dialog's body text. */
export const DIALOG_TEXT_CLS =
  "text-[0.875em] text-gray-700 dark:text-gray-300";
/** The row of buttons at the foot of a dialog; it wraps on narrow phones. */
export const DIALOG_ACTIONS_CLS = "flex flex-wrap justify-end gap-[0.5em]";
