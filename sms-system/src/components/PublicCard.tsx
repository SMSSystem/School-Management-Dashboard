import {
  forwardRef,
  useState,
  type FormEvent,
  type ReactNode,
  type Ref,
} from "react";
import { KeyRound } from "lucide-react";
import PublicPageShell from "@/components/PublicPageShell";

// The card every signed-out page shares (the login page, the register pages, Set a new password, and the
// forgot-password pages): the page frame, a picture tile (a key icon unless `media` gives a school logo), and a
// heading that can take focus, so each step change moves screen-reader and keyboard focus to the new step's heading.
// `top` sits above the tile, such as the login form's Back button. `width` picks the card's size: narrow for the
// sign-in and password steps, wide for the register list, form for the registration form.
// `layout="split"` (the sign-in form and the forgot-password page's first step) opens into two columns from a 64rem
// window when `wide` is on: Back, the tile, the heading, the intro and `aside` (the Institution box) on a tinted left
// panel, the fields (`children`) on the right. Below 64rem, or while not wide, everything stacks in one column, in the
// same order as on screen. With `formProps` the card's body is that one <form>, so both columns sit in it. `footer`
// (a link or hint under the fields, with its own top margin) goes after the field list in the same column; inside the
// list it would also get the list's 20px gap after an inline-block button, doubling the space. The sizes and the
// motion are in index.css ("the wide card").
// `corner` (the login page's help tip) sits in the card's top-right corner. It comes right after the heading in the
// page's order, so screen readers read the heading first and Tab reaches it before the card's buttons; it places
// itself against the card box, which is `relative` for that (the fields' icons sit in their own `relative` wrappers).

const WIDTH_CLS = {
  narrow: "max-w-105",
  wide: "max-w-xl",
  form: "max-w-2xl",
} as const;

type Props = {
  title: string;
  intro?: ReactNode;
  media?: ReactNode;
  top?: ReactNode;
  width?: keyof typeof WIDTH_CLS;
  /** Long pages (the register list and form) start at the top instead of the middle, on a plain background. */
  align?: "center" | "start";
  dotGrid?: boolean;
  /** "split": two columns from a 64rem window while `wide` is on. */
  layout?: "single" | "split";
  wide?: boolean;
  /** Split only: under the heading in the left column, such as the Institution box. */
  aside?: ReactNode;
  /** Split only: the card's body becomes this form, wrapping both columns. */
  formProps?: {
    onSubmit: (e: FormEvent<HTMLFormElement>) => void;
    noValidate?: boolean;
  };
  /** Split only: after the fields, in their column, such as "Back to sign in" or the three-failures hint. */
  footer?: ReactNode;
  /** In the card's top-right corner, after the heading in reading order, such as a help tip. */
  corner?: ReactNode;
  children: ReactNode;
};

// True from the moment the card widens after the page opened, so the fields fade in then, and not when a page opens
// already wide (a sign-in link, or the forgot-password page). React's "adjust state while rendering" pattern.
function useWidenReveal(wide: boolean) {
  const [prevWide, setPrevWide] = useState(wide);
  const [reveal, setReveal] = useState(false);
  if (wide !== prevWide) {
    setPrevWide(wide);
    setReveal(wide);
  }
  return reveal;
}

function CardHeader({
  top,
  media,
  title,
  intro,
  headingRef,
}: Pick<Props, "top" | "media" | "title" | "intro"> & {
  headingRef: Ref<HTMLHeadingElement>;
}) {
  return (
    <>
      {top}
      <div className="flex justify-center mb-6">
        <div className="w-16 h-16 rounded-xl bg-tile border border-line flex items-center justify-center overflow-hidden">
          {media ?? (
            <KeyRound className="w-7 h-7 text-tile-ink" aria-hidden="true" />
          )}
        </div>
      </div>
      <div className="text-center mb-6">
        <h1
          ref={headingRef}
          tabIndex={-1}
          className="text-2xl font-bold text-ink leading-tight mb-1.5 outline-none"
        >
          {title}
        </h1>
        {intro && <div className="text-ink-muted text-sm">{intro}</div>}
      </div>
    </>
  );
}

// The fields as one spaced list, then the footer after it (outside the list, so it keeps its own top margin).
// `spaced` adds the gap above the list when it follows the Institution box in the same column.
function FieldList({
  spaced = false,
  footer,
  children,
}: {
  spaced?: boolean;
  footer?: ReactNode;
  children: ReactNode;
}) {
  const hasFields =
    children !== null && children !== undefined && children !== false;
  return (
    <>
      {hasFields && (
        <div className={spaced ? "mt-5 space-y-5" : "space-y-5"}>
          {children}
        </div>
      )}
      {footer}
    </>
  );
}

function SplitBody({
  header,
  aside,
  wide,
  formProps,
  footer,
  children,
}: Pick<Props, "aside" | "formProps" | "footer" | "children"> & {
  header: ReactNode;
  wide: boolean;
}) {
  const reveal = useWidenReveal(wide);
  const columns = (
    <>
      <div className="public-split-left">
        {header}
        {aside}
        {!wide && (
          <FieldList spaced={Boolean(aside)} footer={footer}>
            {children}
          </FieldList>
        )}
      </div>
      {wide && (
        <div
          className={`public-split-right mt-5 ${reveal ? "public-split-reveal" : ""}`}
        >
          <FieldList footer={footer}>{children}</FieldList>
        </div>
      )}
    </>
  );
  return formProps ? (
    <form
      className="public-split"
      onSubmit={formProps.onSubmit}
      noValidate={formProps.noValidate}
    >
      {columns}
    </form>
  ) : (
    <div className="public-split">{columns}</div>
  );
}

const PublicCard = forwardRef<HTMLHeadingElement, Props>(function PublicCard(
  {
    title,
    intro,
    media,
    top,
    width = "narrow",
    align = "center",
    dotGrid = true,
    layout = "single",
    wide = false,
    aside,
    formProps,
    footer,
    corner,
    children,
  },
  headingRef,
) {
  const split = layout === "split";
  const header = (
    <>
      <CardHeader
        top={top}
        media={media}
        title={title}
        intro={intro}
        headingRef={headingRef}
      />
      {corner}
    </>
  );
  return (
    <PublicPageShell
      className={align === "start" ? "py-12" : "py-8"}
      align={align}
      dotGrid={dotGrid}
    >
      <div
        className={`w-full ${WIDTH_CLS[width]} animate-login-card ${split ? "public-split-card" : ""}`}
        data-wide={split && wide ? "" : undefined}
      >
        <div
          className={`relative bg-card rounded-2xl border border-line shadow-xl px-5 sm:px-8 md:px-10 py-10 ${split ? "public-split-box overflow-hidden" : ""}`}
        >
          {split ? (
            <SplitBody
              header={header}
              aside={aside}
              wide={wide}
              formProps={formProps}
              footer={footer}
            >
              {children}
            </SplitBody>
          ) : (
            <>
              {header}
              {children}
            </>
          )}
        </div>
      </div>
    </PublicPageShell>
  );
});

export default PublicCard;

/** Primary and secondary buttons and links on the public password pages, at least 44 px tall. */
export const PUBLIC_PRIMARY_CLS =
  "w-full min-h-11 py-2.5 rounded-lg font-semibold text-on-primary text-sm tracking-wide bg-primary hover:bg-primary-hover shadow-sm transition-colors disabled:bg-primary-disabled disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2";
export const PUBLIC_SECONDARY_CLS =
  "w-full min-h-11 inline-flex items-center justify-center py-2.5 rounded-lg font-semibold text-ink-soft text-sm border border-field-line bg-card hover:bg-panel transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2";
export const PUBLIC_INPUT_CLS =
  "w-full min-h-11 px-3.5 py-2.5 rounded-lg border text-ink text-sm placeholder:text-ink-faint outline-none bg-field focus:border-field-focus focus:ring-2 focus:ring-focus-soft";
/** A field's label, and the error under a field (`danger`: 4.5:1 or better on the card in both themes). */
export const PUBLIC_LABEL_CLS =
  "block text-sm font-semibold text-ink-soft mb-1.5";
export const PUBLIC_ERROR_CLS = "mt-1.5 text-xs text-danger";
/** The box for a form-wide error, such as a failed sign-in. */
export const PUBLIC_ALERT_CLS =
  "bg-alert border border-alert-line rounded-lg px-3.5 py-2.5";
