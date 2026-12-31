import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type RefObject,
} from "react";
import { openPdf, type PdfFile } from "@/lib/documentViewer/pdfDocument";
import {
  announcesPageChange,
  canvasSize,
  clampPage,
  mostVisiblePage,
  pagesToClear,
  viewerText,
  type PageChange,
} from "@/lib/documentViewer/viewerLogic";

// The PDF view's state apart from its zoom (DOCUMENT_VIEWER_SPEC.md section 6.2): the open file and its page sizes,
// the room a page can fit into, which page is in view, and which pages are drawn.

export type Size = { width: number; height: number };

/** A function kept current in a ref, so an effect or an observer can call the latest one without starting again. */
function useLatest<T>(value: T): RefObject<T> {
  const ref = useRef(value);
  useEffect(() => {
    ref.current = value;
  });
  return ref;
}

/**
 * Opens the PDF and reads page 1's size, which stands in for every page until each is read in the background, so the
 * first page is quick on a long file. The file is closed when the view goes or the blob changes.
 */
export function useOpenedPdf(
  blob: Blob,
  name: string,
  onFailure: (error: unknown) => void,
  announce: (text: string) => void,
): { file: PdfFile | null; sizes: Size[] } {
  const [opened, setOpened] = useState<{ file: PdfFile; sizes: Size[] } | null>(
    null,
  );
  const fail = useLatest(onFailure);
  const say = useLatest(announce);

  useEffect(() => {
    let live = true;
    let file: PdfFile | null = null;
    (async () => {
      const pdf = await openPdf(new Uint8Array(await blob.arrayBuffer()));
      if (!live) {
        await pdf.close();
        return;
      }
      file = pdf;
      const first = (await pdf.page(1)).getViewport({ scale: 1 });
      if (!live) return;
      const all: Size[] = Array.from({ length: pdf.shownCount }, () => ({
        width: first.width,
        height: first.height,
      }));
      setOpened({ file: pdf, sizes: [...all] });
      say.current(viewerText.shown(name, 1, pdf.shownCount));
      for (let n = 2; n <= pdf.shownCount && live; n++) {
        const viewport = (await pdf.page(n)).getViewport({ scale: 1 });
        all[n - 1] = { width: viewport.width, height: viewport.height };
        if (n % 25 === 0 || n === pdf.shownCount)
          setOpened({ file: pdf, sizes: [...all] });
      }
    })().catch((error: unknown) => {
      if (live) fail.current(error);
    });
    return () => {
      live = false;
      // Closing frees pdf.js's memory for this file; if that fails, the shared worker still opens the next one.
      file?.close().catch(() => undefined);
    };
  }, [blob, name, fail, say]);

  return { file: opened?.file ?? null, sizes: opened?.sizes ?? [] };
}

/** The room inside an element, less its padding; it follows the window and, on phones, the toolbar's height. */
export function useInnerBox(
  element: RefObject<HTMLElement | null>,
  padding: number,
): Size {
  const [box, setBox] = useState<Size>({ width: 0, height: 0 });
  useEffect(() => {
    const el = element.current;
    if (!el) return;
    const measure = () =>
      setBox({
        width: Math.max(1, el.clientWidth - padding),
        height: Math.max(1, el.clientHeight - padding),
      });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [element, padding]);
  return box;
}

/**
 * Which page is in view (the counter follows scrolling silently, DV21) and which pages are drawn: those within one
 * screen of view, and those drawn before, cut to about 10 pages and 64 million pixels nearest the page in view.
 */
export function usePageTracking({
  area,
  pages,
  sizes,
  scaleOf,
  announce,
}: {
  area: RefObject<HTMLElement | null>;
  pages: number;
  sizes: Size[];
  scaleOf: (pageNumber: number) => number;
  announce: (text: string) => void;
}) {
  const [page, setPage] = useState(1);
  const [kept, setKept] = useState<number[]>([]);
  const pageEls = useRef(new Map<number, HTMLElement>());
  const near = useRef(new Set<number>());
  const ratios = useRef(new Map<number, number>());
  const say = useLatest(announce);

  const keepAround = useCallback(
    (inView: number) =>
      setKept((before) => {
        const candidates = [...new Set([...before, ...near.current])];
        const drawn = candidates.map((n) => {
          const size = sizes[n - 1] ?? { width: 1, height: 1 };
          const scale = scaleOf(n);
          const c = canvasSize(
            size.width * scale,
            size.height * scale,
            window.devicePixelRatio,
          );
          return { page: n, pixels: c.width * c.height };
        });
        const clear = new Set(pagesToClear(drawn, inView));
        return candidates.filter((n) => !clear.has(n)).sort((a, b) => a - b);
      }),
    [sizes, scaleOf],
  );

  useEffect(() => {
    const root = area.current;
    if (!root || pages === 0) return;
    const pageOf = (entry: IntersectionObserverEntry) =>
      Number((entry.target as HTMLElement).dataset.page);
    const nearby = new IntersectionObserver(
      (entries) => {
        for (const entry of entries)
          if (entry.isIntersecting) near.current.add(pageOf(entry));
          else near.current.delete(pageOf(entry));
        keepAround(mostVisiblePage(ratios.current));
      },
      { root, rootMargin: "100% 0px" },
    );
    const visible = new IntersectionObserver(
      (entries) => {
        for (const entry of entries)
          ratios.current.set(pageOf(entry), entry.intersectionRatio);
        setPage(mostVisiblePage(ratios.current));
      },
      { root, threshold: [0, 0.25, 0.5, 0.75, 1] },
    );
    for (const el of pageEls.current.values()) {
      nearby.observe(el);
      visible.observe(el);
    }
    return () => {
      nearby.disconnect();
      visible.disconnect();
    };
  }, [area, pages, keepAround]);

  const register = useCallback((n: number, el: HTMLElement | null) => {
    if (el) pageEls.current.set(n, el);
    else pageEls.current.delete(n);
  }, []);

  /** Turns to a page; a key, a button or the page box also says which (DV21). */
  const goTo = useCallback(
    (target: number, change: PageChange) => {
      if (!pages) return;
      const n = clampPage(target, pages);
      pageEls.current.get(n)?.scrollIntoView({ block: "start" });
      setPage(n);
      if (announcesPageChange(change)) say.current(viewerText.page(n, pages));
    },
    [pages, say],
  );

  /** Brings the page in view back to the top, after a zoom moved everything. */
  const pageRef = useLatest(page);
  const keepPlace = useCallback(() => {
    pageEls.current.get(pageRef.current)?.scrollIntoView({ block: "start" });
  }, [pageRef]);

  return { page, kept, register, goTo, keepPlace };
}
