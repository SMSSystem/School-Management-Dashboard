import { describe, expect, it, vi } from "vitest";
import path from "node:path";
import * as pdfjs from "pdfjs-dist/legacy/build/pdf.mjs";
import { ViewerError } from "../documentViewer/viewerLogic";
import {
  drawPage,
  isDrawingCancelled,
  openPdfWith,
  pageHasText,
  pdfOpenOptions,
} from "../documentViewer/pdfDocument";
import { makePdf } from "../pdfWriter";
import type { PdfLib, PdfPageProxy, PdfPageViewport } from "../pdfLib";

// Opening PDFs for the document viewer (DOCUMENT_VIEWER_SPEC.md section 6), with the real pdf.js legacy build under
// Node and PDFs written here. A password and a stall are shown with a stand-in for pdf.js, since neither can be made
// to happen on demand with a real file.

// Under Node pdf.js reads its font and character-map files from disk, so point it at the package itself.
const base = `${path.join(process.cwd(), "node_modules/pdfjs-dist").split(path.sep).join("/")}/`;
const open = (bytes: Uint8Array) => openPdfWith(pdfjs, bytes, { base });

/** A PDF from its objects, numbered from 1 in order, with a correct cross-reference table. Object 1 is the catalog. */
function pdfFrom(objects: string[]): Uint8Array {
  let out = "%PDF-1.4\n";
  const offsets: number[] = [];
  objects.forEach((body, i) => {
    offsets.push(out.length);
    out += `${i + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xref = out.length;
  const entries = offsets
    .map((o) => `${String(o).padStart(10, "0")} 00000 n \n`)
    .join("");
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${entries}`;
  out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return new TextEncoder().encode(out);
}

const link = (rect: string, action: string) =>
  `<< /Type /Annot /Subtype /Link /Rect [${rect}] /Border [0 0 0] ${action} >>`;

/** Two pages; the first holds five links: a web page, `javascript:`, `file:`, a JavaScript action and page 2. */
const linksPdf = () =>
  pdfFrom([
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R 4 0 R] /Count 2 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Annots [5 0 R 6 0 R 7 0 R 8 0 R 9 0 R] >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] >>",
    link("72 700 172 720", "/A << /S /URI /URI (https://example.org/notes) >>"),
    link("72 670 172 690", "/A << /S /URI /URI (javascript:alert\\(1\\)) >>"),
    link("72 640 172 660", "/A << /S /URI /URI (file:///C:/secret.txt) >>"),
    link("72 610 172 630", "/A << /S /JavaScript /JS (app.alert\\(1\\)) >>"),
    link("72 580 172 600", "/Dest [4 0 R /Fit]"),
  ]);

describe("the settings every PDF opens with (section 6.1)", () => {
  it("turns XFA off and takes fonts, character maps, colour profiles and decoders from the app", () => {
    expect(pdfOpenOptions("/assets/pdfjs-6.4.299/")).toEqual({
      enableXfa: false,
      standardFontDataUrl: "/assets/pdfjs-6.4.299/standard_fonts/",
      cMapUrl: "/assets/pdfjs-6.4.299/cmaps/",
      cMapPacked: true,
      iccUrl: "/assets/pdfjs-6.4.299/iccs/",
      wasmUrl: "/assets/pdfjs-6.4.299/wasm/",
      verbosity: 0,
    });
  });
});

describe("opening a PDF with the real pdf.js", () => {
  it("opens a file, counts its pages and finds its text", async () => {
    const file = await open(makePdf([["Week 3 notes"], ["Page two"]]));
    expect(file.pageCount).toBe(2);
    expect(file.shownCount).toBe(2);
    expect(await pageHasText(await file.page(1))).toBe(true);
    await file.close();
  });

  it("knows a page with no text, as a scan has none", async () => {
    const file = await open(makePdf([[]]));
    expect(await pageHasText(await file.page(1))).toBe(false);
    await file.close();
  });

  it("calls a file that isn't really a PDF damaged", async () => {
    const error = await open(
      new TextEncoder().encode("%PDF-1.4\nthis is not a pdf"),
    ).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ViewerError);
    expect((error as ViewerError).problem).toBe("damaged");
  });

  it("says a PDF with no pages has none", async () => {
    const error = await open(
      pdfFrom([
        "<< /Type /Catalog /Pages 2 0 R >>",
        "<< /Type /Pages /Kids [] /Count 0 >>",
      ]),
    ).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ViewerError);
    expect((error as ViewerError).problem).toBe("no-pages");
  });

  it("shows only the first 500 pages of a longer file (DV6)", async () => {
    const file = await open(
      makePdf(Array.from({ length: 501 }, (_, i) => [`Page ${i + 1}`])),
    );
    expect(file.pageCount).toBe(501);
    expect(file.shownCount).toBe(500);
    await file.close();
  });

  it("keeps web links and links to another page, and drops javascript:, file: and script actions", async () => {
    const file = await open(linksPdf());
    const page = await file.page(1);
    const links = await file.links(page, page.getViewport({ scale: 1 }));
    expect(links).toEqual([
      {
        kind: "web",
        url: "https://example.org/notes",
        box: { left: 72, top: 72, width: 100, height: 20 },
      },
      {
        kind: "page",
        pageNumber: 2,
        box: { left: 72, top: 192, width: 100, height: 20 },
      },
    ]);
    await file.close();
  });
});

/** A stand-in for pdf.js: getDocument answers with `result`, and the workers it makes are counted. */
function fakeLib(result: Promise<unknown>) {
  const workers: { destroyed: boolean; destroy: ReturnType<typeof vi.fn> }[] =
    [];
  class PDFWorker {
    destroyed = false;
    destroy = vi.fn(() => {
      this.destroyed = true;
    });
    constructor() {
      workers.push(this);
    }
  }
  const destroyTask = vi.fn(async () => undefined);
  const lib = {
    version: "0.0.0",
    PDFWorker,
    getDocument: vi.fn((params: { worker: unknown }) => ({
      promise: result,
      destroy: destroyTask,
      worker: params.worker,
    })),
  } as unknown as PdfLib;
  return { lib, workers, destroyTask };
}

describe("what can't be made to happen with a real file", () => {
  it("says a password-protected PDF can't be shown, and tidies the task away", async () => {
    const { lib, destroyTask } = fakeLib(
      Promise.reject(
        Object.assign(new Error("No password given"), {
          name: "PasswordException",
        }),
      ),
    );
    const error = await openPdfWith(lib, new Uint8Array(), {
      base: "/x/",
    }).catch((e: unknown) => e);
    expect((error as ViewerError).problem).toBe("password");
    expect(destroyTask).toHaveBeenCalled();
  });

  it("passes on a failure that isn't the file's, such as the worker failing to load", async () => {
    const failure = new Error("Setting up fake worker failed");
    const { lib } = fakeLib(Promise.reject(failure));
    await expect(
      openPdfWith(lib, new Uint8Array(), { base: "/x/" }),
    ).rejects.toBe(failure);
  });

  it("gives up on a file that takes over the limit to open, and replaces the worker (DV18)", async () => {
    const { lib, workers } = fakeLib(new Promise(() => undefined));
    const error = await openPdfWith(lib, new Uint8Array(), {
      base: "/x/",
      timeoutMs: 5,
    }).catch((e: unknown) => e);
    expect((error as ViewerError).problem).toBe("too-slow");
    // The worker may be one an earlier test opened with the real pdf.js: the tab's one worker serves every file.
    const used = (lib.getDocument as unknown as ReturnType<typeof vi.fn>).mock
      .calls[0][0].worker as { destroyed: boolean };
    expect(used.destroyed).toBe(true);
    const before = workers.length;
    await openPdfWith(lib, new Uint8Array(), {
      base: "/x/",
      timeoutMs: 5,
    }).catch(() => undefined);
    expect(workers.length).toBe(before + 1);
  });

  it("cancels a page that takes over the limit to draw (DV18)", async () => {
    const cancel = vi.fn();
    const page = {
      render: () => ({ promise: new Promise(() => undefined), cancel }),
    } as unknown as PdfPageProxy;
    const { done } = drawPage(
      page,
      {} as HTMLCanvasElement,
      {} as PdfPageViewport,
      5,
    );
    const error = await done.catch((e: unknown) => e);
    expect((error as ViewerError).problem).toBe("too-slow");
    expect(cancel).toHaveBeenCalled();
  });

  it("tells a drawing the viewer cancelled from a failure", () => {
    expect(
      isDrawingCancelled(
        Object.assign(new Error("x"), { name: "RenderingCancelledException" }),
      ),
    ).toBe(true);
    expect(isDrawingCancelled(new Error("x"))).toBe(false);
    expect(isDrawingCancelled(null)).toBe(false);
  });
});
