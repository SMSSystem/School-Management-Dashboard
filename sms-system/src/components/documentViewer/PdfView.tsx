import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import { MoveHorizontal, RectangleVertical } from "lucide-react";
import { useSwipe } from "@/hooks/useSwipe";
import type { SwipeDirection } from "@/lib/examCarousel";
import type { PdfLink } from "@/lib/documentViewer/pdfDocument";
import {
  defaultZoom,
  pageCapNote,
  scaleFor,
  viewerKeyAction,
  viewerText,
  type ViewerKeyAction,
  type Zoom,
} from "@/lib/documentViewer/viewerLogic";
import PdfPage from "./PdfPage";
import ViewerToolbar, { type ToolbarItem } from "./ViewerToolbar";
import { useInnerBox, useOpenedPdf, usePageTracking } from "./usePdfPages";
import { useTouchZoom } from "./useTouchZoom";
import { onTouchZoom, zoomControls } from "./zoomControls";

// The document viewer's PDF view (DOCUMENT_VIEWER_SPEC.md section 6). The pages are drawn on canvases by pdf.js,
// never shown in an iframe: Chrome and Firefox on Android don't show a PDF inside a page (they offer a download
// instead), and iOS Safari shows only its first page.
//
// - Every page's box is sized before anything is drawn, so nothing jumps; pages are drawn near the screen and kept
//   within the memory limits (usePdfPages.ts, PdfPage.tsx).
// - Fit width, fit page and zoom levels; a pinch scales the pages smoothly, then they redraw sharp when the fingers
//   lift. ← and → turn the page at fit width and pan a page zoomed wider than the screen.
// - The page counter follows scrolling silently; a key, a button or the page box also says the page (DV21).

/** The padding around the pages (p-4), taken off the room a page can fit into. */
const AREA_PADDING_PX = 32;
const PAN_STEP_PX = 48;

export default function PdfView({
  blob,
  name,
  onFailure,
  announce,
  onSwipe,
  onWebLink,
}: {
  blob: Blob;
  name: string;
  onFailure: (error: unknown) => void;
  announce: (text: string) => void;
  onSwipe: (direction: SwipeDirection) => void;
  onWebLink: (url: string) => void;
}) {
  const { file, sizes } = useOpenedPdf(blob, name, onFailure, announce);
  const [zoom, setZoom] = useState<Zoom>(() => defaultZoom(window.innerWidth));
  const [pinch, setPinch] = useState(1);
  const area = useRef<HTMLDivElement | null>(null);
  const box = useInnerBox(area, AREA_PADDING_PX);
  const pages = file?.shownCount ?? 0;

  const scaleOf = useCallback(
    (n: number) => (sizes[n - 1] ? scaleFor(zoom, sizes[n - 1], box) : 1),
    [sizes, zoom, box],
  );
  const { page, kept, register, goTo, keepPlace } = usePageTracking({
    area,
    pages,
    sizes,
    scaleOf,
    announce,
  });
  const scale = scaleOf(page);

  // After a zoom, bring the page that was in view back to the top, so zooming never loses the reader's place.
  const zoomKey = zoom.mode === "level" ? `level:${zoom.level}` : zoom.mode;
  useLayoutEffect(() => keepPlace(), [zoomKey, keepPlace]);

  const setLevel = (level: number) => {
    setZoom({ mode: "level", level });
    announce(viewerText.zoomed(level));
  };
  const setFit = (mode: "fit-width" | "fit-page") => {
    setZoom({ mode });
    announce(mode === "fit-width" ? "Fit width" : "Fit page");
  };
  const atFit = zoom.mode !== "level";
  const steps = zoomControls(scale, setLevel);

  const touch = useTouchZoom<HTMLDivElement>((event) =>
    onTouchZoom(event, {
      scale,
      setPinch,
      setLevel,
      toggleFit: () => (atFit ? setLevel(1) : setFit("fit-width")),
    }),
  );
  const swipe = useSwipe<HTMLDivElement>(onSwipe, atFit, {
    insideDialog: true,
  });

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const el = area.current;
    const action = viewerKeyAction(e);
    const run =
      el && action
        ? pdfKeys({
            el,
            page,
            pages,
            goTo,
            steps,
            fitWidth: () => setFit("fit-width"),
          })[action]
        : undefined;
    if (!run) return;
    e.preventDefault();
    run();
  };

  const onWebLinkRef = useRef(onWebLink);
  const failRef = useRef(onFailure);
  useEffect(() => {
    onWebLinkRef.current = onWebLink;
    failRef.current = onFailure;
  });
  const onLink = useCallback(
    (link: PdfLink) => {
      if (link.kind === "page") goTo(link.pageNumber, "button");
      else onWebLinkRef.current(link.url);
    },
    [goTo],
  );
  const onFileFailure = useCallback(
    (error: unknown) => failRef.current(error),
    [],
  );

  const pageBox: ToolbarItem[] = pages
    ? [
        {
          kind: "page",
          key: "page",
          page,
          pages,
          onGo: (n) => goTo(n, "page-box"),
        },
      ]
    : [];

  const note = file ? pageCapNote(file.pageCount) : null;
  const wanted = new Set(kept);
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="order-last md:order-first">
        <ViewerToolbar
          label="Page and zoom"
          items={[
            ...pageBox,
            fitButton("fit-width", zoom, setFit),
            fitButton("fit-page", zoom, setFit),
            ...steps.items,
          ]}
        />
      </div>
      <div
        ref={(el) => {
          area.current = el;
          touch.current = el;
          swipe.current = el;
        }}
        tabIndex={0}
        role="region"
        aria-label={viewerText.pagesArea(name)}
        onKeyDown={onKeyDown}
        style={{ touchAction: atFit ? "pan-y" : "pan-x pan-y" }}
        className="dv-pages min-h-0 flex-1 overflow-auto bg-slate-200 p-4 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-sky-600 dark:bg-slate-950"
      >
        {note && (
          <p className="mx-auto mb-4 max-w-prose rounded-md bg-white p-3 text-sm text-slate-700 dark:bg-slate-800 dark:text-slate-200">
            {note}
          </p>
        )}
        {!file && (
          <div className="dv-skeleton mx-auto aspect-[1/1.414] w-full max-w-[40rem] bg-slate-100 dark:bg-slate-800" />
        )}
        <div
          className="flex w-max min-w-full flex-col items-center gap-4"
          style={
            pinch === 1
              ? undefined
              : { transform: `scale(${pinch})`, transformOrigin: "top center" }
          }
        >
          {file &&
            sizes.map((size, i) => (
              <PdfPage
                key={i + 1}
                file={file}
                pageNumber={i + 1}
                pages={pages}
                width={size.width}
                height={size.height}
                scale={scaleOf(i + 1)}
                wanted={wanted.has(i + 1)}
                register={register}
                onLink={onLink}
                onFileFailure={onFileFailure}
              />
            ))}
        </div>
      </div>
    </div>
  );
}

/** What each key does on the pages area (section 9.3): ← and → turn the page at fit width, and pan when zoomed wider. */
function pdfKeys({
  el,
  page,
  pages,
  goTo,
  steps,
  fitWidth,
}: {
  el: HTMLElement;
  page: number;
  pages: number;
  goTo: (page: number, change: "key") => void;
  steps: { zoomIn: () => void; zoomOut: () => void };
  fitWidth: () => void;
}): Partial<Record<ViewerKeyAction, () => void>> {
  const wider = el.scrollWidth > el.clientWidth + 1;
  const pan = (left: number) => el.scrollBy({ left });
  return {
    "zoom-in": steps.zoomIn,
    "zoom-out": steps.zoomOut,
    fit: fitWidth,
    "previous-page": () => goTo(page - 1, "key"),
    "next-page": () => goTo(page + 1, "key"),
    "first-page": () => goTo(1, "key"),
    "last-page": () => goTo(pages, "key"),
    left: () => (wider ? pan(-PAN_STEP_PX) : goTo(page - 1, "key")),
    right: () => (wider ? pan(PAN_STEP_PX) : goTo(page + 1, "key")),
  };
}

/** Fit width or fit page, pressed while it is the zoom in use. */
function fitButton(
  mode: "fit-width" | "fit-page",
  zoom: Zoom,
  setFit: (mode: "fit-width" | "fit-page") => void,
): ToolbarItem {
  const Icon = mode === "fit-width" ? MoveHorizontal : RectangleVertical;
  return {
    kind: "button",
    key: mode,
    label: mode === "fit-width" ? "Fit width" : "Fit page",
    icon: <Icon className="h-5 w-5" aria-hidden="true" />,
    pressed: zoom.mode === mode,
    onPress: () => setFit(mode),
  };
}
