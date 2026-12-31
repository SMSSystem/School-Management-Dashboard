// The one way the app loads Mozilla's pdf.js (docs/miscellaneous-specs/DOCUMENT_VIEWER_SPEC.md section 6.1): the exam
// import and its snapshot tool, the rubric reader and the document viewer all come here, so the library and its worker
// are fetched once, from the app's own origin, never a CDN. Only this file names `pdfjs-dist`; the others take its types
// from here. The legacy build runs on older school machines, and the same code runs in the unit tests under Node.
//
// The viewer also needs pdf.js's font, character-map, colour-profile and image-decoder files. The build copies them
// under /assets/pdfjs-{version}/ (scripts/pdfjsAssets.mjs): /assets/ is never rewritten to the app's page (vercel.json),
// so a missing file is a 404, and the version folder keeps an update's files apart from the last one's.

export type PdfLib = typeof import("pdfjs-dist/legacy/build/pdf.mjs");
/** An opened PDF. */
export type PdfDocumentProxy = Awaited<
  ReturnType<PdfLib["getDocument"]>["promise"]
>;
/** One page of an opened PDF. */
export type PdfPageProxy = Awaited<ReturnType<PdfDocumentProxy["getPage"]>>;
/** A page's size and scale for one drawing. */
export type PdfPageViewport = ReturnType<PdfPageProxy["getViewport"]>;

/** Where the build puts pdf.js's extra files for this version (scripts/pdfjsAssets.mjs writes the same path). */
export function pdfAssetBase(version: string): string {
  return `/assets/pdfjs-${version}/`;
}

/** Loads pdf.js and its worker the first time it is needed. */
export async function loadPdfLib(): Promise<PdfLib> {
  const [lib, worker] = await Promise.all([
    import("pdfjs-dist/legacy/build/pdf.mjs"),
    import("pdfjs-dist/legacy/build/pdf.worker.min.mjs?url"),
  ]);
  lib.GlobalWorkerOptions.workerSrc = worker.default;
  return lib;
}
