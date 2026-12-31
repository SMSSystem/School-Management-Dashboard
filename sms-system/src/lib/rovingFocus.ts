// Roving focus for a toolbar (WAI-ARIA Authoring Practices, "Toolbar"): one control takes Tab, and the arrow keys move
// between the rest. Shared by the people lists' letter filter (components/LetterFilter.tsx) and the document viewer's
// toolbar (DOCUMENT_VIEWER_SPEC.md DV17).

/**
 * The next control's index: Left and Right step (stopping at the ends), Home and End jump.
 * Returns null for any other key, so the caller leaves it alone.
 */
export function moveRovingFocus(
  index: number,
  key: string,
  length: number,
): number | null {
  switch (key) {
    case "ArrowLeft":
      return Math.max(0, index - 1);
    case "ArrowRight":
      return Math.min(length - 1, index + 1);
    case "Home":
      return 0;
    case "End":
      return length - 1;
    default:
      return null;
  }
}
