import regularUrl from "@/assets/fonts/NotoSans-Regular.ttf?url";
import boldUrl from "@/assets/fonts/NotoSans-Bold.ttf?url";
import mathUrl from "@/assets/fonts/NotoSansMath-Regular.ttf?url";
import { PAPER_FONT_FAMILY, PAPER_MATH_FONT_FAMILY } from "./examPaperPdfLogic";

// The fonts of the paper PDFs (docs/miscellaneous-specs/EXAM_PAPER_REVIEW_SPEC.md §8.2). The PDF engine's built-in
// Helvetica has Western European letters only, so maths and science symbols and Greek or Cyrillic names would print
// wrong. Noto Sans (text, regular and bold) and Noto Sans Math (the operators Noto Sans lacks: √ ≤ ≥ ∑ ∞ ≈ ≠ and arrows)
// are SIL Open Font License fonts (public/licenses/OFL-noto-sans*.txt). The PDF lists both families, and the engine
// takes a glyph from the second when the first has none. Vite emits the files as hashed assets; they are fetched only
// when a paper PDF is made, because this module is loaded with the PDF.

type FontApi = {
  register: (options: {
    family: string;
    fonts: { src: string; fontWeight?: "normal" | "bold" }[];
  }) => void;
};

let registered = false;

/** Registers the paper fonts with the PDF engine, once until forgotten. */
export function registerPaperFont(font: FontApi): void {
  if (registered) return;
  font.register({
    family: PAPER_FONT_FAMILY,
    fonts: [{ src: regularUrl }, { src: boldUrl, fontWeight: "bold" }],
  });
  // One weight: a bold maths symbol is drawn regular.
  font.register({ family: PAPER_MATH_FONT_FAMILY, fonts: [{ src: mathUrl }] });
  registered = true;
}

/**
 * Forgets the paper fonts after a PDF failed, so the next one registers and fetches them again: the PDF engine keeps a
 * failed font download otherwise. Clearing is safe because nothing else in the app registers fonts with the engine.
 */
export function forgetPaperFont(font: { clear: () => void }): void {
  font.clear();
  registered = false;
}
