import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import hostRaw from "../../components/documentViewer/DocumentViewerHost.tsx?raw";
import { flat } from "./sourceText";

// The document viewer's dialog as HTML, and how it reads a file (DOCUMENT_VIEWER_SPEC.md sections 5.3, 9.1, 10 and
// 12.3): the repo has no DOM test library, so the dialog is rendered on the server and its names and states checked.
// The Firebase-backed modules the failure wording imports are stood in for, as viewerFailure.test.ts does.

vi.mock("firebase/firestore", () => ({ getDoc: vi.fn() }));
vi.mock("../paths", () => ({ institutionSubdoc: () => ({}) }));
vi.mock("../blobStore", () => {
  class BlobStoreError extends Error {}
  class BlobMissingError extends BlobStoreError {}
  return { BlobStoreError, BlobMissingError, getBlobDataUrl: vi.fn() };
});
vi.mock("../../components/LeavingDialog", () => ({ default: () => null }));

const { default: DocumentViewerDialog } =
  await import("../../components/documentViewer/DocumentViewerDialog");
const { readForViewer } =
  await import("../../components/documentViewer/useViewerFile");
const { default: DocumentViewerHost } =
  await import("../../components/documentViewer/DocumentViewerHost");
const { ViewerError } = await import("../documentViewer/viewerLogic");
const { makePdf } = await import("../pdfWriter");

afterEach(() => {
  vi.useRealTimers();
});

const file = (over: Record<string, unknown> = {}) => ({
  id: "f1",
  name: "week3-notes.pdf",
  size: 1000,
  type: "application/pdf",
  load: async () => new Blob([]),
  ...over,
});

describe("the frame while the viewer's own code loads (section 5.3, step 1)", () => {
  it("answers View at once: full screen, the file's name as the focused heading, and the loading skeleton", () => {
    // The dialog is loaded with React.lazy, so the first render is the frame shown until its code arrives.
    const html = renderToStaticMarkup(
      createElement(DocumentViewerHost, {
        files: [file({ size: 5_000_000 })],
        index: 0,
        onClose: () => {},
      }),
    );
    expect(html).toContain("data-fullscreen");
    expect(html).toMatch(
      /<h2[^>]*tabindex="-1"[^>]*data-autofocus=""[^>]*>week3-notes\.pdf<\/h2>/,
    );
    expect(html).toContain(
      '<p role="status" class="sr-only">Loading week3-notes.pdf…</p>',
    );
    expect(html).toContain("dv-skeleton");
    expect(html).toContain("This is a large file and may take a moment.");
  });

  it("fetches the code again on the next View after a failure, since React.lazy keeps one (DV15)", () => {
    const src = flat(hostRaw);
    expect(src).toContain(flat("let DocumentViewerDialog = lazy(loadDialog);"));
    expect(src).toContain(
      flat(
        "function retryDialogLoad() { DocumentViewerDialog = lazy(loadDialog); }",
      ),
    );
    expect(src).toContain(
      flat(
        "componentDidCatch(error: unknown, info: ErrorInfo) { retryDialogLoad();",
      ),
    );
  });
});

describe("the dialog while a file loads (sections 9.1, 10 and 12.3)", () => {
  const render = (files: ReturnType<typeof file>[], startAt = 0) =>
    renderToStaticMarkup(
      createElement(DocumentViewerDialog, {
        files,
        startAt,
        onClose: () => {},
      }),
    );

  it("fills the screen, with the file's name as its heading taking the first focus", () => {
    const html = render([file()]);
    expect(html).toContain("data-fullscreen");
    expect(html).toMatch(
      /<h2[^>]*tabindex="-1"[^>]*data-autofocus=""[^>]*>week3-notes\.pdf<\/h2>/,
    );
  });

  it("tells screen readers it is loading, over a page-shaped skeleton", () => {
    const html = render([file()]);
    expect(html).toContain(
      '<p role="status" class="sr-only">Loading week3-notes.pdf…</p>',
    );
    expect(html).toContain("dv-skeleton");
  });

  it("says a large file may take a moment", () => {
    expect(render([file({ size: 5_000_000 })])).toContain(
      "This is a large file and may take a moment.",
    );
    expect(render([file()])).not.toContain("may take a moment");
  });

  it("offers Previous and Next only when there is more than one file, and says why one can't be pressed", () => {
    expect(render([file()])).not.toContain("Next file");
    const html = render([file(), file({ id: "f2", name: "b.pdf" })]);
    expect(html).toContain("File 1 of 2");
    expect(html).toContain(
      'title="This is the first file" aria-disabled="true"',
    );
    expect(html).toContain('title="Next file"');
  });

  it("offers Download only when the place allows it", () => {
    expect(render([file()])).not.toContain('title="Download"');
    expect(render([file({ download: async () => {} })])).toContain(
      'title="Download"',
    );
  });

  it("opens the shortcut list as a dialog from the header", () => {
    expect(render([file()])).toContain(
      'title="Keyboard shortcuts" aria-haspopup="dialog"',
    );
  });
});

describe("reading a file for the viewer (section 5.3, DV13)", () => {
  it("picks the view from the first bytes, not the name", async () => {
    const pdf = new Uint8Array(makePdf([["Hello"]]));
    await expect(
      readForViewer(file({ load: async () => new Blob([pdf]) })),
    ).resolves.toMatchObject({
      kind: "pdf",
    });
    const png = new Uint8Array([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0, 0, 0, 0, 0,
    ]);
    await expect(
      readForViewer(
        file({ name: "scan.pdf", load: async () => new Blob([png.buffer]) }),
      ),
    ).resolves.toMatchObject({ kind: "photo" });
  });

  it("turns away bytes it can't show, whatever the name says", async () => {
    const error = await readForViewer(
      file({
        load: async () =>
          new Blob([new TextEncoder().encode("just some text, honestly")]),
      }),
    ).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ViewerError);
    expect((error as InstanceType<typeof ViewerError>).problem).toBe(
      "unsupported",
    );
  });

  it("stops waiting after 30 seconds and offers Try again", async () => {
    vi.useFakeTimers();
    const reading = readForViewer(
      file({ load: () => new Promise<Blob>(() => {}) }),
    ).catch((e: unknown) => e);
    await vi.advanceTimersByTimeAsync(30_000);
    expect(((await reading) as InstanceType<typeof ViewerError>).problem).toBe(
      "read-timeout",
    );
  });

  it("passes the place's own failure on, so the viewer says what Download says", async () => {
    const refused = new Error("This file is for another class.");
    await expect(
      readForViewer(file({ load: async () => Promise.reject(refused) })),
    ).rejects.toBe(refused);
  });
});
