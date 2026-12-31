import { memo, useEffect, useRef, useState } from "react";
import { reportError } from "@/lib/reportError";
import {
  drawPage,
  isDrawingCancelled,
  type PdfFile,
  type PdfLink,
} from "@/lib/documentViewer/pdfDocument";
import {
  ViewerError,
  canvasSize,
  viewerText,
} from "@/lib/documentViewer/viewerLogic";
import { VIEWER_BUTTON_CLS } from "./ViewerToolbar";

// One page of the PDF view (DOCUMENT_VIEWER_SPEC.md section 6.2). Its box is sized before it is drawn, so nothing
// jumps; it is drawn only while `wanted` (near the screen and within the memory limits), with pdf.js's text layer on
// top, so its text can be selected and read, and its links as buttons over the drawing. When it stops being wanted the
// drawing is cancelled and the canvas set to 0 × 0, since Safari frees a canvas's memory only then. A page that fails
// to draw shows its own Try again; the other pages stay. A page over 20 seconds fails the whole file (DV18), since the
// worker that held it is replaced.

type Drawn = { key: string; hasText: boolean; links: PdfLink[] };

function PdfPage({
  file,
  pageNumber,
  pages,
  width,
  height,
  scale,
  wanted,
  register,
  onLink,
  onFileFailure,
}: {
  file: PdfFile;
  pageNumber: number;
  pages: number;
  /** The page's size at scale 1, in CSS pixels. */
  width: number;
  height: number;
  scale: number;
  wanted: boolean;
  register: (pageNumber: number, el: HTMLElement | null) => void;
  onLink: (link: PdfLink) => void;
  onFileFailure: (error: unknown) => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const text = useRef<HTMLDivElement>(null);
  const [attempt, setAttempt] = useState(0);
  const [drawn, setDrawn] = useState<Drawn | null>(null);
  const [failedKey, setFailedKey] = useState<string | null>(null);
  const drawKey = wanted ? `${scale}:${attempt}` : null;
  const shown = drawn && drawn.key === drawKey ? drawn : null;
  const failed = failedKey !== null && failedKey === drawKey;

  const onFileFailureRef = useRef(onFileFailure);
  useEffect(() => {
    onFileFailureRef.current = onFileFailure;
  });

  useEffect(() => {
    const board = canvas.current;
    const layer = text.current;
    if (drawKey === null || !board || !layer) return;
    let live = true;
    const drawing = drawInto(file, pageNumber, scale, board, layer);
    drawing.done
      .then((result) => {
        if (live) setDrawn({ key: drawKey, ...result });
      })
      .catch((error: unknown) => {
        // Cancelled because the page scrolled away or the viewer closed: nothing went wrong.
        if (!live || isDrawingCancelled(error)) return;
        if (error instanceof ViewerError) {
          onFileFailureRef.current(error);
          return;
        }
        reportError(error, { quiet: true, what: "a page of a file" });
        setFailedKey(drawKey);
      });
    return () => {
      live = false;
      drawing.cancel();
      board.width = 0;
      board.height = 0;
      layer.replaceChildren();
    };
  }, [file, pageNumber, scale, drawKey]);

  const label = viewerText.page(pageNumber, pages);
  return (
    <div
      ref={(el) => register(pageNumber, el)}
      data-page={pageNumber}
      role="group"
      aria-label={label}
      style={{ width: width * scale, height: height * scale }}
      className={`dv-page relative mx-auto shrink-0 shadow-sm ${shown ? "bg-white" : "dv-skeleton bg-slate-100 dark:bg-slate-800"}`}
    >
      <canvas
        ref={canvas}
        aria-hidden="true"
        className={`absolute inset-0 h-full w-full ${shown ? "dv-fade-in" : "opacity-0"}`}
      />
      <div ref={text} className="textLayer" />
      {shown?.links.map((link, i) => (
        <button
          key={i}
          type="button"
          onClick={() => onLink(link)}
          title={linkLabel(link)}
          style={link.box}
          className="dv-link absolute rounded-sm focus-visible:outline-2 focus-visible:outline-sky-600"
        >
          <span className="sr-only">{linkLabel(link)}</span>
        </button>
      ))}
      {shown && !shown.hasText && (
        <p className="sr-only">{viewerText.noText}</p>
      )}
      {failed && (
        <div
          role="alert"
          className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-white p-4 text-center text-sm text-slate-700"
        >
          <p>{viewerText.pageFailed}</p>
          <button
            type="button"
            title="Try again"
            onClick={() => setAttempt((n) => n + 1)}
            className={`${VIEWER_BUTTON_CLS} border border-slate-300`}
          >
            Try again
          </button>
        </div>
      )}
    </div>
  );
}

/**
 * Draws one page into its canvas and text layer at `scale`: the canvas at the device's pixel ratio (capped, and kept
 * under 16 million pixels), the text layer over it, and the page's links. `cancel` stops all of it.
 */
function drawInto(
  file: PdfFile,
  pageNumber: number,
  scale: number,
  board: HTMLCanvasElement,
  layer: HTMLElement,
): {
  done: Promise<{ hasText: boolean; links: PdfLink[] }>;
  cancel: () => void;
} {
  let cancelled = false;
  let stop: (() => void)[] = [];
  const done = (async () => {
    const page = await file.page(pageNumber);
    if (cancelled) throw cancelledDrawing();
    const viewport = page.getViewport({ scale });
    const size = canvasSize(
      viewport.width,
      viewport.height,
      window.devicePixelRatio,
    );
    board.width = size.width;
    board.height = size.height;
    const drawing = drawPage(
      page,
      board,
      page.getViewport({ scale: scale * size.ratio }),
    );
    layer.replaceChildren();
    layer.style.setProperty("--total-scale-factor", String(scale));
    const words = file.drawText(page, layer, viewport);
    stop = [drawing.cancel, words.cancel];
    const [, hasText, links] = await Promise.all([
      drawing.done,
      words.done,
      file.links(page, viewport),
    ]);
    return { hasText, links };
  })();
  return {
    done,
    cancel: () => {
      cancelled = true;
      for (const cancel of stop) cancel();
    },
  };
}

/** The same kind of error pdf.js gives a cancelled drawing, for one cancelled before pdf.js began. */
const cancelledDrawing = () =>
  Object.assign(new Error("cancelled"), {
    name: "RenderingCancelledException",
  });

function linkLabel(link: PdfLink): string {
  if (link.kind === "page") return `Go to page ${link.pageNumber}`;
  try {
    return `Link to ${new URL(link.url).hostname}`;
  } catch {
    // safeWebUrl only passes addresses that parse, so this never happens; the full address is still a fair name.
    return `Link to ${link.url}`;
  }
}

/** Only a page whose size, scale or wanted state changed draws again, not all 500 on every scroll. */
export default memo(PdfPage);
