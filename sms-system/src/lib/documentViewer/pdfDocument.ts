import { withTimeout } from "../blobStoreLogic";
import {
  loadPdfLib,
  pdfAssetBase,
  type PdfDocumentProxy,
  type PdfLib,
  type PdfPageProxy,
  type PdfPageViewport,
} from "../pdfLib";
import {
  PDF_TIMEOUT_MS,
  boxFromCorners,
  safeWebUrl,
  shownPageCount,
  ViewerError,
  type LinkBox,
} from "./viewerLogic";

// Opening, drawing and closing one PDF for the document viewer (DOCUMENT_VIEWER_SPEC.md section 6), on pdf.js through
// the shared loader. Every file the viewer opens in a tab goes through one pdf.js worker, so moving between files
// doesn't start another. A PDF is parsed in that worker, with no scripting layer and no XFA forms, so the file's own
// JavaScript never runs. Opening it, or drawing one page, that runs past 20 seconds is cancelled and the worker is
// replaced, because a crafted or badly made file can keep it busy (DV18).

/** A link on a drawn page: a web page, opened through the "You're leaving" dialog, or another page of the same file. */
export type PdfLink =
  | { kind: "web"; url: string; box: LinkBox }
  | { kind: "page"; pageNumber: number; box: LinkBox };

export type PdfFile = {
  /** The pages in the file, and how many the viewer shows (at most 500, DV6). */
  pageCount: number;
  shownCount: number;
  page: (pageNumber: number) => Promise<PdfPageProxy>;
  links: (page: PdfPageProxy, viewport: PdfPageViewport) => Promise<PdfLink[]>;
  /** Lays pdf.js's text layer over a drawn page, so text can be selected and read; `done` says if it has any text. */
  drawText: (
    page: PdfPageProxy,
    container: HTMLElement,
    viewport: PdfPageViewport,
  ) => { done: Promise<boolean>; cancel: () => void };
  close: () => Promise<void>;
};

/** The settings every PDF opens with (section 6.1). `base` is where the build put pdf.js's extra files. */
export function pdfOpenOptions(base: string) {
  return {
    enableXfa: false,
    standardFontDataUrl: `${base}standard_fonts/`,
    cMapUrl: `${base}cmaps/`,
    cMapPacked: true,
    iccUrl: `${base}iccs/`,
    wasmUrl: `${base}wasm/`,
    verbosity: 0,
  } as const;
}

type PdfWorker = InstanceType<PdfLib["PDFWorker"]>;
let sharedWorker: PdfWorker | null = null;

function workerFor(lib: PdfLib): PdfWorker {
  if (!sharedWorker || sharedWorker.destroyed)
    sharedWorker = new lib.PDFWorker();
  return sharedWorker;
}

/** After a stall: the worker may still be busy with the bad file, so it goes, and the next file gets a new one. */
function replaceWorker(): void {
  sharedWorker?.destroy();
  sharedWorker = null;
}

/** Whether pdf.js stopped a drawing because the viewer asked it to (a page scrolled away), which is no failure. */
export function isDrawingCancelled(error: unknown): boolean {
  return (
    (error as { name?: string } | null)?.name === "RenderingCancelledException"
  );
}

/** pdf.js's own failures as the viewer's problems; anything else (the worker failed to load, say) is passed on. */
function asViewerError(error: unknown): unknown {
  const name = (error as { name?: string } | null)?.name;
  if (error instanceof ViewerError) return error;
  if (name === "PasswordException") return new ViewerError("password");
  if (name === "InvalidPDFException" || name === "UnknownErrorException")
    return new ViewerError("damaged");
  return error;
}

/** Opens a PDF's bytes with the given pdf.js. Exported for the tests, which run pdf.js under Node. */
export async function openPdfWith(
  lib: PdfLib,
  bytes: Uint8Array,
  {
    base = pdfAssetBase(lib.version),
    timeoutMs = PDF_TIMEOUT_MS,
  }: { base?: string; timeoutMs?: number } = {},
): Promise<PdfFile> {
  const task = lib.getDocument({
    data: bytes,
    worker: workerFor(lib),
    ...pdfOpenOptions(base),
  });
  const tooSlow = () => {
    replaceWorker();
    return new ViewerError("too-slow");
  };
  let doc: PdfDocumentProxy;
  try {
    doc = await withTimeout(task.promise, timeoutMs, tooSlow);
  } catch (error) {
    // The task is done with either way; a failure to tidy it up must not hide why it failed.
    await task.destroy().catch(() => undefined);
    throw asViewerError(error);
  }
  if (doc.numPages < 1) {
    await task.destroy();
    throw new ViewerError("no-pages");
  }
  return {
    pageCount: doc.numPages,
    shownCount: shownPageCount(doc.numPages),
    page: (pageNumber) =>
      withTimeout(doc.getPage(pageNumber), timeoutMs, tooSlow),
    links: (page, viewport) => pageLinks(doc, page, viewport),
    drawText: (page, container, viewport) =>
      drawTextLayer(lib, page, container, viewport),
    close: () => task.destroy(),
  };
}

/** Opens a PDF for the viewer, loading pdf.js the first time. */
export async function openPdf(bytes: Uint8Array): Promise<PdfFile> {
  return openPdfWith(await loadPdfLib(), bytes);
}

/**
 * Draws a page onto a canvas at the viewport's size. `cancel` stops it (a page that scrolled away); past 20 seconds it
 * is cancelled for good and the worker replaced (DV18).
 */
export function drawPage(
  page: PdfPageProxy,
  canvas: HTMLCanvasElement,
  viewport: PdfPageViewport,
  timeoutMs = PDF_TIMEOUT_MS,
): { done: Promise<void>; cancel: () => void } {
  const task = page.render({ canvas, viewport });
  const done = withTimeout(task.promise, timeoutMs, () => {
    task.cancel();
    replaceWorker();
    return new ViewerError("too-slow");
  });
  return { done, cancel: () => task.cancel() };
}

type TextContent = Awaited<ReturnType<PdfPageProxy["getTextContent"]>>;

const hasReadableText = (content: TextContent): boolean =>
  content.items.some((item) => "str" in item && item.str.trim() !== "");

/** Whether a page has any text a screen reader can read; a scan has none (section 6.4). */
export async function pageHasText(page: PdfPageProxy): Promise<boolean> {
  return hasReadableText(await page.getTextContent());
}

/**
 * pdf.js's text layer for one page, in `container`: see-through text placed over the drawing. Its size follows
 * --total-scale-factor, which the page sets to the scale it is drawn at.
 */
function drawTextLayer(
  lib: PdfLib,
  page: PdfPageProxy,
  container: HTMLElement,
  viewport: PdfPageViewport,
): { done: Promise<boolean>; cancel: () => void } {
  let cancelled = false;
  let layer: InstanceType<PdfLib["TextLayer"]> | null = null;
  const done = (async () => {
    const content = await page.getTextContent();
    if (cancelled) return false;
    layer = new lib.TextLayer({
      textContentSource: content,
      container,
      viewport,
    });
    await layer.render();
    return hasReadableText(content);
  })();
  return {
    done,
    cancel: () => {
      cancelled = true;
      layer?.cancel();
    },
  };
}

type LinkAnnotation = {
  subtype?: string;
  rect?: number[];
  url?: unknown;
  dest?: unknown;
};

/**
 * A page's links, and nothing else of its annotations (section 6.2): http and https addresses, and links to another
 * page of the same file within the pages shown. `javascript:`, `file:` and every other kind are dropped.
 */
async function pageLinks(
  doc: PdfDocumentProxy,
  page: PdfPageProxy,
  viewport: PdfPageViewport,
): Promise<PdfLink[]> {
  const annotations = (await page.getAnnotations({
    intent: "display",
  })) as LinkAnnotation[];
  const links: PdfLink[] = [];
  for (const annotation of annotations) {
    if (annotation.subtype !== "Link" || !annotation.rect) continue;
    const [x1, y1, x2, y2] = annotation.rect;
    const box = boxFromCorners([
      ...viewport.convertToViewportPoint(x1, y1),
      ...viewport.convertToViewportPoint(x2, y2),
    ]);
    const url = safeWebUrl(annotation.url);
    if (url) {
      links.push({ kind: "web", url, box });
      continue;
    }
    const pageNumber = await destinationPage(doc, annotation.dest);
    if (pageNumber !== null && pageNumber <= shownPageCount(doc.numPages))
      links.push({ kind: "page", pageNumber, box });
  }
  return links;
}

/** The page a link inside the file points to, or null when its destination can't be found. */
async function destinationPage(
  doc: PdfDocumentProxy,
  dest: unknown,
): Promise<number | null> {
  try {
    const explicit =
      typeof dest === "string" ? await doc.getDestination(dest) : dest;
    if (!Array.isArray(explicit) || explicit.length === 0) return null;
    const target: unknown = explicit[0];
    if (typeof target === "number") return target + 1;
    if (target && typeof target === "object")
      return (
        (await doc.getPageIndex(target as { num: number; gen: number })) + 1
      );
    return null;
  } catch {
    // A broken destination in the file is a dead link: drawn, but not clickable.
    return null;
  }
}
