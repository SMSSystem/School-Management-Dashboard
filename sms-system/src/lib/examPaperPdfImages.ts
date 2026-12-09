import type { PackMap } from "./examImagePack";
import { pdfImageRefs, pdfNeedsConversion } from "./examPaperPdfLogic";
import type { ExamQuestion } from "@/types/exams";

// The pictures of a paper PDF (docs/miscellaneous-specs/EXAM_PAPER_REVIEW_SPEC.md §8.2). The PDF engine draws PNG and
// JPEG only, and an exam picture may be WebP, so a WebP picture is decoded by the browser, drawn on a canvas and taken
// out as PNG. Built once per download and loaded with the PDF, never in the paper screen's own chunk.

async function toPng(dataUrl: string): Promise<string | null> {
  try {
    const blob = await (await fetch(dataUrl)).blob();
    const bitmap = await createImageBitmap(blob);
    const canvas = document.createElement("canvas");
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const context = canvas.getContext("2d");
    if (!context) return null;
    context.drawImage(bitmap, 0, 0);
    bitmap.close();
    return canvas.toDataURL("image/png");
  } catch {
    return null;
  }
}

/**
 * The picture map of a PDF: `pack:id` -> a PNG or JPEG data URL. A picture that is missing from its pack or cannot be
 * redrawn is left out; the PDF then says it could not be shown, and prints its alt text.
 */
export async function pdfImageSources(
  packs: PackMap,
  questions: readonly ExamQuestion[],
): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  for (const ref of pdfImageRefs(questions)) {
    const image = packs[ref.pack]?.images[ref.id];
    if (!image) continue;
    const src = pdfNeedsConversion(image.mime)
      ? await toPng(image.data)
      : image.data;
    if (src) out.set(ref.key, src);
  }
  return out;
}
