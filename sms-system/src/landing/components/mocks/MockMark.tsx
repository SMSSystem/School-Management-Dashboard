import type { RegisterMark } from "../../content";

// An attendance mark as the app's register draws it: a pastel square with its letter, so it reads without its colour
// (WCAG 1.4.1) and in forced colours. The colours are landing tokens that follow the app's (`--att-*` in landing.css,
// checked by landingContrast.test.ts). `empty` is a cell with no mark yet: the app's dashed box.
export function MockMark({
  mark,
  className = "",
}: {
  mark?: RegisterMark;
  className?: string;
}) {
  return mark ? (
    <span className={`ld-att ld-att-${mark} ${className}`}>{mark}</span>
  ) : (
    <span className={`ld-att ld-att-empty ${className}`} />
  );
}
