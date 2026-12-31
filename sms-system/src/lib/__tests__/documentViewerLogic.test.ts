import { describe, expect, it } from "vitest";
import * as fc from "fast-check";
import {
  MAX_CANVAS_PIXELS,
  MAX_DRAWN_PAGES,
  MAX_DRAWN_PIXELS,
  MAX_VIEWER_PAGES,
  MAX_ZOOM,
  MIN_ZOOM,
  PROBLEM_MESSAGES,
  ZOOM_STEPS,
  announcesPageChange,
  canViewRecordedType,
  canvasSize,
  clampPage,
  fitScale,
  innerBox,
  offersTryAgain,
  pageCapNote,
  pagesToClear,
  safeWebUrl,
  shownPageCount,
  viewForType,
  viewerKeyAction,
  viewerText,
  zoomInFrom,
  zoomLabel,
  zoomOutFrom,
} from "../documentViewer/viewerLogic";
import { DOCX_MIME, PPTX_MIME, sniffDocumentType } from "../documentUpload";
import {
  VIEWER_SHORTCUTS,
  defaultZoom,
  mostVisiblePage,
  pinchedLevel,
  scaleFor,
  viewerFilesFrom,
} from "../documentViewer/viewerLogic";

// The document viewer's pure rules (DOCUMENT_VIEWER_SPEC.md sections 6, 7, 9, 10 and 12).

const key = (
  k: string,
  mods: Partial<{ ctrlKey: boolean; metaKey: boolean; altKey: boolean }> = {},
) => ({
  key: k,
  ctrlKey: false,
  metaKey: false,
  altKey: false,
  ...mods,
});

describe("which files the viewer shows", () => {
  it("offers View for PDFs and photos only, until the Word and PowerPoint text view ships (default A)", () => {
    for (const type of [
      "application/pdf",
      "image/jpeg",
      "image/png",
      "image/webp",
    ]) {
      expect(canViewRecordedType(type), type).toBe(true);
    }
    for (const type of [DOCX_MIME, PPTX_MIME, "image/heic", "text/plain", ""]) {
      expect(canViewRecordedType(type), type).toBe(false);
    }
  });

  it("picks the view from the type the bytes show", () => {
    expect(viewForType("application/pdf")).toBe("pdf");
    expect(viewForType("image/png")).toBe("photo");
    expect(viewForType(DOCX_MIME)).toBe("unsupported");
    expect(viewForType(null)).toBe("unsupported");
  });

  it("never throws on random bytes, and always lands on a view (property)", () => {
    fc.assert(
      fc.property(
        fc.uint8Array({ maxLength: 64 }),
        fc.string(),
        fc.string(),
        (bytes, type, name) => {
          expect(["pdf", "photo", "unsupported"]).toContain(
            viewForType(sniffDocumentType(bytes, type, name)),
          );
        },
      ),
    );
  });
});

describe("zoom", () => {
  it("steps from 50% to 300% and stops at the ends", () => {
    expect(ZOOM_STEPS).toEqual([0.5, 0.75, 1, 1.25, 1.5, 2, 3]);
    expect(zoomInFrom(1)).toBe(1.25);
    expect(zoomOutFrom(1)).toBe(0.75);
    expect(zoomInFrom(3)).toBeNull();
    expect(zoomOutFrom(0.5)).toBeNull();
  });

  it("goes from a fit to the next step past it", () => {
    expect(zoomInFrom(0.62)).toBe(0.75);
    expect(zoomOutFrom(0.62)).toBe(0.5);
    expect(zoomInFrom(4)).toBeNull();
    expect(zoomOutFrom(4)).toBe(3);
  });

  it("fits the width, or the whole page, and never gives 0", () => {
    const page = { width: 612, height: 792 };
    expect(fitScale("fit-width", page, { width: 306, height: 100 })).toBe(0.5);
    expect(fitScale("fit-page", page, { width: 612, height: 396 })).toBe(0.5);
    expect(fitScale("fit-width", page, { width: 0, height: 0 })).toBe(MIN_ZOOM);
    expect(
      fitScale("fit-page", { width: 0, height: 0 }, { width: 10, height: 10 }),
    ).toBe(MIN_ZOOM);
  });

  it("takes the padding it reads off the room a page fits into, so a larger text size can't make the fit too wide", () => {
    const client = { width: 400, height: 600 };
    // 2rem of padding at a 20px text size: 40px each side, not the 16px a fixed guess would take.
    const padding = { left: 40, right: 40, top: 40, bottom: 40 };
    expect(innerBox(client, padding)).toEqual({ width: 320, height: 520 });
    const page = { width: 612, height: 792 };
    expect(
      fitScale("fit-width", page, innerBox(client, padding)) * page.width,
    ).toBe(320);
    // A side that can't be read counts as 0, and the room is never under 1px.
    expect(
      innerBox(client, { left: Number.NaN, right: 0, top: -5, bottom: 0 }),
    ).toEqual(client);
    expect(innerBox({ width: 10, height: 10 }, padding)).toEqual({
      width: 1,
      height: 1,
    });
  });

  it("shows the level as a percentage", () => {
    expect(zoomLabel(1.25)).toBe("125%");
    expect(viewerText.zoomed(0.75)).toBe("Zoom 75%");
  });

  it("never leaves 50% to 300% when stepping (property)", () => {
    fc.assert(
      fc.property(fc.double({ min: 0.01, max: 10, noNaN: true }), (scale) => {
        for (const next of [zoomInFrom(scale), zoomOutFrom(scale)]) {
          if (next !== null) {
            expect(next).toBeGreaterThanOrEqual(MIN_ZOOM);
            expect(next).toBeLessThanOrEqual(MAX_ZOOM);
          }
        }
        const up = zoomInFrom(scale);
        if (up !== null) expect(up).toBeGreaterThan(scale);
        const down = zoomOutFrom(scale);
        if (down !== null) expect(down).toBeLessThan(scale);
      }),
    );
  });
});

describe("pages", () => {
  it("shows at most 500 pages and says so above the first (DV6)", () => {
    expect(MAX_VIEWER_PAGES).toBe(500);
    expect(shownPageCount(12)).toBe(12);
    expect(shownPageCount(501)).toBe(500);
    expect(pageCapNote(500)).toBeNull();
    expect(pageCapNote(812)).toBe(
      "This file has 812 pages. The viewer shows the first 500. Download it to read the rest.",
    );
  });

  it("keeps a page number between the first and last shown page", () => {
    expect(clampPage(0, 12)).toBe(1);
    expect(clampPage(13, 12)).toBe(12);
    expect(clampPage(3.7, 12)).toBe(3);
    expect(clampPage(Number.NaN, 12)).toBe(1);
    expect(clampPage(4, 0)).toBe(1);
  });

  it("never leaves the shown pages (property)", () => {
    fc.assert(
      fc.property(
        fc.double({ noNaN: false }),
        fc.integer({ min: 0, max: 2000 }),
        (page, count) => {
          const shown = shownPageCount(count);
          const clamped = clampPage(page, shown);
          expect(clamped).toBeGreaterThanOrEqual(1);
          expect(clamped).toBeLessThanOrEqual(Math.max(1, shown));
          expect(Number.isInteger(clamped)).toBe(true);
        },
      ),
    );
  });
});

describe("canvas and memory limits", () => {
  it("draws at the device's pixel ratio, capped at 2", () => {
    expect(canvasSize(600, 800, 3)).toEqual({
      width: 1200,
      height: 1600,
      ratio: 2,
    });
    expect(canvasSize(600, 800, 1)).toEqual({
      width: 600,
      height: 800,
      ratio: 1,
    });
    expect(canvasSize(600, 800, Number.NaN).ratio).toBe(1);
  });

  it("draws a huge page smaller rather than pass 16 million pixels", () => {
    const { width, height, ratio } = canvasSize(4000, 5000, 2);
    expect(width * height).toBeLessThanOrEqual(MAX_CANVAS_PIXELS);
    expect(ratio).toBeLessThan(1);
  });

  it("never passes 16 million pixels (property)", () => {
    fc.assert(
      fc.property(
        fc.double({ min: 1, max: 20_000, noNaN: true }),
        fc.double({ min: 1, max: 20_000, noNaN: true }),
        fc.double({ min: 0.5, max: 4, noNaN: true }),
        (w, h, dpr) => {
          const size = canvasSize(w, h, dpr);
          expect(size.width * size.height).toBeLessThanOrEqual(
            MAX_CANVAS_PIXELS,
          );
          expect(size.ratio).toBeLessThanOrEqual(2);
        },
      ),
    );
  });

  it("keeps the 10 pages nearest the one in view, and clears the rest (default B)", () => {
    const drawn = Array.from({ length: 14 }, (_, i) => ({
      page: i + 1,
      pixels: 1_000_000,
    }));
    expect(pagesToClear(drawn, 1)).toEqual([11, 12, 13, 14]);
    expect(pagesToClear(drawn, 14)).toEqual([1, 2, 3, 4]);
  });

  it("clears by pixels when big pages pass 64 million first, but always keeps the nearest", () => {
    const drawn = [1, 2, 3].map((page) => ({ page, pixels: 30_000_000 }));
    expect(pagesToClear(drawn, 2)).toEqual([3]);
    expect(pagesToClear([{ page: 5, pixels: 90_000_000 }], 5)).toEqual([]);
  });

  it("never keeps more than the limits allow, beyond the nearest page (property)", () => {
    fc.assert(
      fc.property(
        fc.uniqueArray(fc.integer({ min: 1, max: 500 }), {
          minLength: 1,
          maxLength: 40,
        }),
        fc.integer({ min: 1, max: 16_000_000 }),
        fc.integer({ min: 1, max: 500 }),
        (pages, pixels, inView) => {
          const drawn = pages.map((page) => ({ page, pixels }));
          const cleared = new Set(pagesToClear(drawn, inView));
          const kept = drawn.filter((d) => !cleared.has(d.page));
          expect(kept.length).toBeGreaterThanOrEqual(1);
          expect(kept.length).toBeLessThanOrEqual(MAX_DRAWN_PAGES);
          if (kept.length > 1)
            expect(kept.length * pixels).toBeLessThanOrEqual(MAX_DRAWN_PIXELS);
        },
      ),
    );
  });
});

describe("keys on the pages area", () => {
  it("zooms with + or =, − or -, and fits with 0 (DV30)", () => {
    expect(viewerKeyAction(key("+"))).toBe("zoom-in");
    expect(viewerKeyAction(key("="))).toBe("zoom-in");
    expect(viewerKeyAction(key("-"))).toBe("zoom-out");
    expect(viewerKeyAction(key("−"))).toBe("zoom-out");
    expect(viewerKeyAction(key("0"))).toBe("fit");
  });

  it("leaves every key with Ctrl or Cmd to the browser, so its own zoom keeps working (DV30)", () => {
    for (const k of ["+", "=", "-", "0", "ArrowLeft", "PageDown", "?"]) {
      expect(viewerKeyAction(key(k, { ctrlKey: true })), k).toBeNull();
      expect(viewerKeyAction(key(k, { metaKey: true })), k).toBeNull();
    }
  });

  it("turns pages and jumps, and leaves Alt with an arrow as Back and Forward (DV10)", () => {
    expect(viewerKeyAction(key("PageUp"))).toBe("previous-page");
    expect(viewerKeyAction(key("PageDown"))).toBe("next-page");
    expect(viewerKeyAction(key("Home"))).toBe("first-page");
    expect(viewerKeyAction(key("End"))).toBe("last-page");
    expect(viewerKeyAction(key("ArrowLeft"))).toBe("left");
    expect(viewerKeyAction(key("ArrowRight"))).toBe("right");
    expect(viewerKeyAction(key("ArrowLeft", { altKey: true }))).toBeNull();
    expect(viewerKeyAction(key("?"))).toBe("help");
    expect(viewerKeyAction(key("Enter"))).toBeNull();
    expect(viewerKeyAction(key("a"))).toBeNull();
  });
});

describe("the screen-reader line (DV21)", () => {
  it("announces a page change from a key, a button or the page box, never from scrolling", () => {
    expect(announcesPageChange("key")).toBe(true);
    expect(announcesPageChange("button")).toBe(true);
    expect(announcesPageChange("page-box")).toBe(true);
    expect(announcesPageChange("scroll")).toBe(false);
  });

  it("names the file, the page and the parts", () => {
    expect(viewerText.loading("Week 3.pdf")).toBe("Loading Week 3.pdf…");
    expect(viewerText.shown("Week 3.pdf", 1, 12)).toBe(
      "Week 3.pdf, page 1 of 12",
    );
    expect(viewerText.page(3, 12)).toBe("Page 3 of 12");
    expect(viewerText.pagesArea("Week 3.pdf")).toBe("Pages of Week 3.pdf");
    expect(viewerText.fileOf(2, 5)).toBe("File 2 of 5");
    expect(viewerText.noText).toBe(
      "This page is a picture and has no readable text.",
    );
    expect(viewerText.large).toBe(
      "This is a large file and may take a moment.",
    );
  });
});

describe("what went wrong", () => {
  it("words every problem as the spec does (sections 6.4 and 10)", () => {
    expect(PROBLEM_MESSAGES).toEqual({
      password: "This PDF is password-protected and can't be shown here.",
      damaged: "This file couldn't be opened. It may be damaged.",
      "no-pages": "This PDF has no pages.",
      "too-slow": "This file couldn't be opened.",
      "read-timeout": "This is taking too long.",
      removed: "This file couldn't be opened. It may have been removed.",
      unsupported: "This kind of file can't be shown here.",
      unexpected: "This file couldn't be opened.",
    });
  });

  it("offers Try again only where trying again could help", () => {
    expect(offersTryAgain("read-timeout")).toBe(true);
    expect(offersTryAgain("unexpected")).toBe(true);
    for (const problem of [
      "password",
      "damaged",
      "no-pages",
      "too-slow",
      "removed",
      "unsupported",
    ] as const) {
      expect(offersTryAgain(problem), problem).toBe(false);
    }
  });
});

describe("links inside a file", () => {
  it("keeps web pages and drops everything else", () => {
    expect(safeWebUrl("https://example.org/a?b=1")).toBe(
      "https://example.org/a?b=1",
    );
    expect(safeWebUrl("http://example.org")).toBe("http://example.org/");
    for (const bad of [
      "javascript:alert(1)",
      "JavaScript:alert(1)",
      "file:///etc/passwd",
      "data:text/html,x",
      "mailto:a@b.c",
      "/relative",
      "",
      42,
      null,
    ]) {
      expect(safeWebUrl(bad), String(bad)).toBeNull();
    }
  });

  it("never returns anything but an http or https address (property)", () => {
    fc.assert(
      fc.property(
        fc.oneof(
          fc.string(),
          fc.webUrl(),
          fc.constantFrom("javascript:x", "file:///x", " https://x"),
        ),
        (url) => {
          const safe = safeWebUrl(url);
          if (safe !== null) expect(safe).toMatch(/^https?:\/\//);
        },
      ),
    );
  });
});

describe("the zoom a page is drawn at (section 6.3)", () => {
  it("fits width on phones and tablets and the whole page from 1024px wide", () => {
    expect(defaultZoom(375)).toEqual({ mode: "fit-width" });
    expect(defaultZoom(1023)).toEqual({ mode: "fit-width" });
    expect(defaultZoom(1024)).toEqual({ mode: "fit-page" });
  });

  it("draws at the level chosen, or at the scale that fits", () => {
    const page = { width: 600, height: 800 };
    const box = { width: 300, height: 200 };
    expect(scaleFor({ mode: "level", level: 1.5 }, page, box)).toBe(1.5);
    expect(scaleFor({ mode: "fit-width" }, page, box)).toBe(0.5);
    expect(scaleFor({ mode: "fit-page" }, page, box)).toBe(0.25);
  });

  it("keeps a pinch between 50% and 300%, whatever the fingers do (property)", () => {
    fc.assert(
      fc.property(
        fc.double({ min: 0.05, max: 10, noNaN: true }),
        fc.double({ noNaN: false }),
        (scale, factor) => {
          const level = pinchedLevel(scale, factor);
          expect(Number.isFinite(level)).toBe(true);
          if (Number.isFinite(scale * factor))
            expect(level >= MIN_ZOOM && level <= MAX_ZOOM).toBe(true);
        },
      ),
    );
    expect(pinchedLevel(1, 2)).toBe(2);
    expect(pinchedLevel(2, 4)).toBe(MAX_ZOOM);
  });
});

describe("the page in view (the counter, DV21)", () => {
  it("is the page most of which shows, the lower one on a tie, and page 1 when none shows", () => {
    expect(
      mostVisiblePage(
        new Map([
          [1, 0.2],
          [2, 0.8],
          [3, 0],
        ]),
      ),
    ).toBe(2);
    expect(
      mostVisiblePage(
        new Map([
          [4, 0.5],
          [3, 0.5],
        ]),
      ),
    ).toBe(3);
    expect(mostVisiblePage(new Map([[7, 0]]))).toBe(1);
    expect(mostVisiblePage(new Map())).toBe(1);
  });
});

describe('the "?" list (sections 9.3 and DV30)', () => {
  it("names every key the viewer takes, = and - included", () => {
    const keys = VIEWER_SHORTCUTS.map((row) => row.keys).join(" | ");
    for (const key of [
      "Escape",
      "←",
      "→",
      "Page Up",
      "Page Down",
      "Home",
      "End",
      "+ or =",
      "− or -",
      "0",
      "?",
    ])
      expect(keys).toContain(key);
  });
});

describe("the files a place hands the viewer (default A)", () => {
  const file = (id: string, mimeType: string) => ({
    id,
    fileName: `${id}.bin`,
    size: 10,
    mimeType,
  });
  const files = [
    file("a", "application/pdf"),
    file("b", DOCX_MIME),
    file("c", "image/png"),
  ];

  it("lists only the files this build can show, in their order", () => {
    const listed = viewerFilesFrom(files, () => ({
      load: async () => new Blob(),
    }));
    expect(listed.map((f) => f.id)).toEqual(["a", "c"]);
    expect(listed[1]).toMatchObject({
      name: "c.bin",
      size: 10,
      type: "image/png",
    });
  });

  it("reads each file through the place's own loader", async () => {
    const read: string[] = [];
    const listed = viewerFilesFrom(files, (f) => ({
      load: async () => {
        read.push(f.id);
        return new Blob();
      },
    }));
    await listed[1].load();
    expect(read).toEqual(["c"]);
  });
});
