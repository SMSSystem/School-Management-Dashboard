// The one way the app loads Mozilla's pdf.js (docs/miscellaneous-specs/DOCUMENT_VIEWER_SPEC.md section 6.1): the exam
// import and its snapshot tool, the rubric reader and the document viewer all come here, so the library and its worker
// are fetched once, from the app's own origin, never a CDN. Only this file names `pdfjs-dist`; the others take its types
// from here. The legacy build runs on older school machines, and the same code runs in the unit tests under Node.

export type PdfLib = typeof import("pdfjs-dist/legacy/build/pdf.mjs");

/** Loads pdf.js and its worker the first time it is needed. */
export async function loadPdfLib(): Promise<PdfLib> {
  const [lib, worker] = await Promise.all([
    import("pdfjs-dist/legacy/build/pdf.mjs"),
    import("pdfjs-dist/legacy/build/pdf.worker.min.mjs?url"),
  ]);
  lib.GlobalWorkerOptions.workerSrc = worker.default;
  return lib;
}
