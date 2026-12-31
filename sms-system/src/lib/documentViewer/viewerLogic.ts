import { PDF_MIME, type AttachmentMimeType } from "../documentUpload";

// The document viewer's rules (docs/miscellaneous-specs/DOCUMENT_VIEWER_SPEC.md), pure and without React, pdf.js or
// Firebase, so each is tested on its own: which view a file gets, zoom, pages, the canvas and memory limits, the keys,
// when the screen-reader line speaks, and the words of every state.

// ── The files a place hands the viewer (section 5.2) ────────────────────────────────────────────────────────────────

/** One file, read through the place's own loader, so its costs, limits and messages stay the place's. */
export type ViewerFile = {
  id: string;
  name: string;
  /** In bytes; a large one (kept in the Realtime Database) says it may take a moment. */
  size: number;
  /** The type recorded at upload; with the name, it tells a Word file from a PowerPoint one (sniffDocumentType). */
  type: string;
  /** Reads the file, a copy in memory or on the device first. Rejects at once with FileOfflineError when offline. */
  load: () => Promise<Blob>;
  /** Saves it as the place's Download does (DV5); given only to people who may download it. */
  download?: () => Promise<void>;
};

// ── What the viewer shows ──────────────────────────────────────────────────────────────────────────────────────────

/** The photo types the viewer draws (the same three the app accepts; HEIC is refused at upload). */
const PHOTO_TYPES: ReadonlySet<string> = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
]);

export type ViewKind = "pdf" | "photo" | "unsupported";

/**
 * Whether this build can show a file of this recorded type, so the place shows View (default A). PDFs and photos in
 * V1a; Word and PowerPoint wait for the text view (V4). The bytes still decide the view once it is open.
 */
export function canViewRecordedType(mimeType: string): boolean {
  return mimeType === PDF_MIME || PHOTO_TYPES.has(mimeType);
}

/**
 * The files of a record the viewer can open, in their order, each read through the place's own loader. Only those
 * this build can show are listed (default A), so Previous and Next never land on one the viewer would turn away.
 */
export function viewerFilesFrom<
  F extends { id: string; fileName: string; size: number; mimeType: string },
>(
  files: readonly F[],
  read: (file: F) => Pick<ViewerFile, "load" | "download">,
): ViewerFile[] {
  return files
    .filter((file) => canViewRecordedType(file.mimeType))
    .map((file) => ({
      id: file.id,
      name: file.fileName,
      size: file.size,
      type: file.mimeType,
      ...read(file),
    }));
}

/** The view for a file, from the type its first bytes show (sniffDocumentType). */
export function viewForType(sniffed: AttachmentMimeType | null): ViewKind {
  if (sniffed === PDF_MIME) return "pdf";
  if (sniffed && PHOTO_TYPES.has(sniffed)) return "photo";
  return "unsupported";
}

// ── Zoom (section 6.3) ─────────────────────────────────────────────────────────────────────────────────────────────

/** The zoom steps, as scales of the page's own size. */
export const ZOOM_STEPS = [0.5, 0.75, 1, 1.25, 1.5, 2, 3] as const;
export const MIN_ZOOM = ZOOM_STEPS[0];
export const MAX_ZOOM = ZOOM_STEPS[ZOOM_STEPS.length - 1];

/** Fit width and fit page follow the screen; a level is fixed. */
export type Zoom =
  | { mode: "fit-width" }
  | { mode: "fit-page" }
  | { mode: "level"; level: number };

/** Fit width on phones and tablets, fit page from 1024px wide (section 6.3). */
export function defaultZoom(screenWidth: number): Zoom {
  return { mode: screenWidth >= 1024 ? "fit-page" : "fit-width" };
}

/** The scale a page of this size is drawn at for the zoom chosen and the room there is. */
export function scaleFor(
  zoom: Zoom,
  page: { width: number; height: number },
  box: { width: number; height: number },
): number {
  return zoom.mode === "level" ? zoom.level : fitScale(zoom.mode, page, box);
}

/** A level after a pinch: the scale shown times the pinch, kept between 50% and 300%. */
export function pinchedLevel(scale: number, factor: number): number {
  const level = scale * factor;
  if (!Number.isFinite(level)) return scale;
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, level));
}

/** The scale that fits a page of this size into the box. Never 0, so a page is always drawn. */
export function fitScale(
  mode: "fit-width" | "fit-page",
  page: { width: number; height: number },
  box: { width: number; height: number },
): number {
  const byWidth = box.width / page.width;
  const scale =
    mode === "fit-width"
      ? byWidth
      : Math.min(byWidth, box.height / page.height);
  return Number.isFinite(scale) && scale > 0 ? scale : MIN_ZOOM;
}

/** An element's padding on each side, in CSS pixels, as getComputedStyle reads it. */
export type Padding = {
  left: number;
  right: number;
  top: number;
  bottom: number;
};

/**
 * The room a page or photo can fit into: the element's inside size less its padding. The padding is read, not assumed,
 * since it is set in rem and grows with the browser's text size; a fit that guessed it would come out too wide. A side
 * that can't be read counts as 0, and the room is never under 1px, so a fit is never 0.
 */
export function innerBox(
  client: { width: number; height: number },
  padding: Padding,
): { width: number; height: number } {
  const px = (n: number) => (Number.isFinite(n) && n > 0 ? n : 0);
  return {
    width: Math.max(1, client.width - px(padding.left) - px(padding.right)),
    height: Math.max(1, client.height - px(padding.top) - px(padding.bottom)),
  };
}

/** The next step up from the scale shown now, or null at 300%. From a fit, it is the first step past the fit. */
export function zoomInFrom(scale: number): number | null {
  return ZOOM_STEPS.find((step) => step > scale + 1e-9) ?? null;
}

/** The next step down from the scale shown now, or null at 50%. */
export function zoomOutFrom(scale: number): number | null {
  return [...ZOOM_STEPS].reverse().find((step) => step < scale - 1e-9) ?? null;
}

/** A zoom level as the toolbar shows it: "125%". */
export function zoomLabel(scale: number): string {
  return `${Math.round(scale * 100)}%`;
}

// ── Pages (sections 6.2 and DV6) ────────────────────────────────────────────────────────────────────────────────────

/** The most pages the viewer shows (DV6). */
export const MAX_VIEWER_PAGES = 500;

/** How many page boxes exist for a PDF of this many pages. */
export function shownPageCount(pageCount: number): number {
  return Math.max(0, Math.min(pageCount, MAX_VIEWER_PAGES));
}

/** The note above the first page when a PDF is cut short, or null. */
export function pageCapNote(pageCount: number): string | null {
  return pageCount > MAX_VIEWER_PAGES
    ? `This file has ${pageCount} pages. The viewer shows the first ${MAX_VIEWER_PAGES}. Download it to read the rest.`
    : null;
}

/** The page most of which is in view; the lowest number wins a tie, and page 1 when none is in view. */
export function mostVisiblePage(ratios: ReadonlyMap<number, number>): number {
  let best = 1;
  let bestRatio = 0;
  for (const [page, ratio] of ratios) {
    if (
      ratio > bestRatio ||
      (ratio === bestRatio && ratio > 0 && page < best)
    ) {
      best = page;
      bestRatio = ratio;
    }
  }
  return best;
}

/** A page number kept between 1 and the last shown page; anything that isn't a number goes to page 1. */
export function clampPage(page: number, shown: number): number {
  if (shown < 1 || !Number.isFinite(page)) return 1;
  return Math.min(shown, Math.max(1, Math.trunc(page)));
}

// ── Canvas and memory limits (section 6.3, default B) ──────────────────────────────────────────────────────────────

/** Sharper than this costs memory and looks the same. */
const MAX_PIXEL_RATIO = 2;
/** iOS Safari refuses a canvas over about 16.7 million pixels. */
export const MAX_CANVAS_PIXELS = 16_000_000;
/** Drawn pages kept at once (default B), whichever of the two limits comes first. */
export const MAX_DRAWN_PAGES = 10;
export const MAX_DRAWN_PIXELS = 64_000_000;

/**
 * The canvas for a page shown at this CSS size: the device's pixel ratio, capped at 2, and smaller still if that
 * would pass 16 million pixels (CSS then stretches it to the same size on screen).
 */
export function canvasSize(
  cssWidth: number,
  cssHeight: number,
  devicePixelRatio: number,
): { width: number; height: number; ratio: number } {
  const wanted =
    Number.isFinite(devicePixelRatio) && devicePixelRatio > 0
      ? Math.min(devicePixelRatio, MAX_PIXEL_RATIO)
      : 1;
  const area = Math.max(cssWidth, 1) * Math.max(cssHeight, 1);
  const ratio = Math.min(wanted, Math.sqrt(MAX_CANVAS_PIXELS / area));
  return {
    width: Math.max(1, Math.floor(cssWidth * ratio)),
    height: Math.max(1, Math.floor(cssHeight * ratio)),
    ratio,
  };
}

/**
 * Which drawn pages to clear back to their skeletons: the nearest to the page in view are kept, up to 10 pages and 64
 * million pixels in all. The nearest one is always kept, however large.
 */
export function pagesToClear(
  drawn: readonly { page: number; pixels: number }[],
  pageInView: number,
): number[] {
  const nearestFirst = [...drawn].sort(
    (a, b) =>
      Math.abs(a.page - pageInView) - Math.abs(b.page - pageInView) ||
      a.page - b.page,
  );
  let kept = 0;
  let pixels = 0;
  const clear: number[] = [];
  for (const entry of nearestFirst) {
    const fits =
      kept < MAX_DRAWN_PAGES && pixels + entry.pixels <= MAX_DRAWN_PIXELS;
    if (kept === 0 || fits) {
      kept++;
      pixels += entry.pixels;
    } else {
      clear.push(entry.page);
    }
  }
  return clear.sort((a, b) => a - b);
}

// ── Keys (section 9.3, DV17, DV30) ─────────────────────────────────────────────────────────────────────────────────

export type ViewerKeyAction =
  | "zoom-in"
  | "zoom-out"
  | "fit"
  | "previous-page"
  | "next-page"
  | "first-page"
  | "last-page"
  | "left"
  | "right"
  | "help";

/**
 * What a key pressed on the pages area does, or null to leave it to the browser. With Ctrl or Cmd held nothing is
 * taken, so the browser's own zoom keeps working (DV30); with Alt held neither are the arrows, which are Back and
 * Forward (DV10). ← and → are "left" and "right": the view turns the page at fit width and pans when zoomed wider.
 */
export function viewerKeyAction(key: {
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
}): ViewerKeyAction | null {
  if (key.ctrlKey || key.metaKey) return null;
  switch (key.key) {
    case "+":
    case "=":
      return "zoom-in";
    case "-":
    case "−":
      return "zoom-out";
    case "0":
      return "fit";
    case "?":
      return "help";
    case "PageUp":
      return "previous-page";
    case "PageDown":
      return "next-page";
    case "Home":
      return "first-page";
    case "End":
      return "last-page";
    case "ArrowLeft":
      return key.altKey ? null : "left";
    case "ArrowRight":
      return key.altKey ? null : "right";
    default:
      return null;
  }
}

// ── The screen-reader line (DV21, section 12.3) ─────────────────────────────────────────────────────────────────────

/** How the page in view changed. Only scrolling is silent. */
export type PageChange = "key" | "button" | "page-box" | "scroll";

export function announcesPageChange(change: PageChange): boolean {
  return change !== "scroll";
}

export const viewerText = {
  loading: (name: string) => `Loading ${name}…`,
  shown: (name: string, page: number, pages: number) =>
    `${name}, page ${page} of ${pages}`,
  page: (page: number, pages: number) => `Page ${page} of ${pages}`,
  pagesArea: (name: string) => `Pages of ${name}`,
  photoArea: (name: string) => `Photo: ${name}`,
  fileOf: (index: number, count: number) => `File ${index} of ${count}`,
  zoomed: (scale: number) => `Zoom ${zoomLabel(scale)}`,
  noText: "This page is a picture and has no readable text.",
  pageFailed: "This page couldn't be shown.",
  large: "This is a large file and may take a moment.",
};

// ── What went wrong (sections 6.4 and 10) ──────────────────────────────────────────────────────────────────────────

/** How long a read may take before the viewer stops waiting and offers Try again (DV13). */
export const READ_TIMEOUT_MS = 30_000;

/** How long opening a PDF or drawing a page may take before it is cancelled and the worker replaced (DV18). */
export const PDF_TIMEOUT_MS = 20_000;

export type ViewerProblem =
  | "password"
  | "damaged"
  | "no-pages"
  | "too-slow"
  | "read-timeout"
  | "removed"
  | "unsupported"
  | "unexpected";

/** The words for each problem the viewer itself names; the place's own errors bring their own words. */
export const PROBLEM_MESSAGES: Record<ViewerProblem, string> = {
  password: "This PDF is password-protected and can't be shown here.",
  damaged: "This file couldn't be opened. It may be damaged.",
  "no-pages": "This PDF has no pages.",
  "too-slow": "This file couldn't be opened.",
  "read-timeout": "This is taking too long.",
  removed: "This file couldn't be opened. It may have been removed.",
  unsupported: "This kind of file can't be shown here.",
  unexpected: "This file couldn't be opened.",
};

/** A problem the viewer names itself; the dialog words it with PROBLEM_MESSAGES. */
export class ViewerError extends Error {
  constructor(readonly problem: ViewerProblem) {
    super(PROBLEM_MESSAGES[problem]);
    this.name = "ViewerError";
  }
}

/** Whether the message offers Try again (a slow read) rather than Download (the file itself won't show). */
export function offersTryAgain(problem: ViewerProblem): boolean {
  return problem === "read-timeout" || problem === "unexpected";
}

// ── Links inside a file (section 6.2, DV26) ─────────────────────────────────────────────────────────────────────────

/** Where a link sits on the drawn page, in CSS pixels from its top left. */
export type LinkBox = {
  left: number;
  top: number;
  width: number;
  height: number;
};

/** A box from two opposite corners in any order, as pdf.js's convertToViewportPoint gives them for a link. */
export function boxFromCorners([x1, y1, x2, y2]: readonly number[]): LinkBox {
  return {
    left: Math.min(x1, x2),
    top: Math.min(y1, y2),
    width: Math.abs(x2 - x1),
    height: Math.abs(y2 - y1),
  };
}

/**
 * A link's address if it is a web page (http or https), otherwise null: `javascript:`, `file:`, `data:` and the rest
 * are dropped, and so is anything that doesn't parse.
 */
export function safeWebUrl(url: unknown): string | null {
  if (typeof url !== "string") return null;
  try {
    const parsed = new URL(url);
    return parsed.protocol === "http:" || parsed.protocol === "https:"
      ? parsed.href
      : null;
  } catch {
    // Not an absolute address: a file's relative or broken link has nowhere safe to go.
    return null;
  }
}

// ── The "?" list (sections 9.3 and 9.4) ────────────────────────────────────────────────────────────────────────────

export const VIEWER_SHORTCUTS: readonly { keys: string; does: string }[] = [
  { keys: "Escape", does: "Close the viewer, or this list" },
  {
    keys: "← or →",
    does: "Previous or next page at fit width; move a zoomed page or photo",
  },
  { keys: "Page Up or Page Down", does: "Previous or next page" },
  { keys: "Home or End", does: "First or last page" },
  { keys: "+ or =", does: "Zoom in" },
  { keys: "− or -", does: "Zoom out" },
  { keys: "0", does: "Fit width (PDF), fit (photo)" },
  { keys: "?", does: "Show this list" },
];

export const VIEWER_GESTURES: readonly { keys: string; does: string }[] = [
  { keys: "Pinch", does: "Zoom the page or photo" },
  { keys: "Double-tap", does: "Switch between fit and 100%" },
  {
    keys: "Swipe left or right",
    does: "Next or previous file, when the page or photo fits the screen",
  },
];

/** Where the page and zoom keys act: the pages area, not the toolbar or the header (DV17). */
export const SHORTCUTS_NOTE =
  "The page and zoom keys work on the pages area. Previous file and Next file are buttons in the header; no key moves between files.";
