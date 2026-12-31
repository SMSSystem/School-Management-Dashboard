import { useEffect, useState } from "react";
import { withTimeout } from "@/lib/blobStoreLogic";
import { sniffDocumentType } from "@/lib/documentUpload";
import { reportError } from "@/lib/reportError";
import { describeViewerFailure } from "@/lib/documentViewer/viewerFailure";
import {
  READ_TIMEOUT_MS,
  ViewerError,
  viewForType,
  type ViewerFile,
} from "@/lib/documentViewer/viewerLogic";

// Reads the file the viewer has open, through the place's own loader (DOCUMENT_VIEWER_SPEC.md section 5.3, steps 2
// and 3), and picks its view from its first bytes. The bytes decide, not the name or the type recorded at upload,
// because either can be wrong (a renamed file, a phone's odd type): the bytes are what pdf.js or the browser will
// actually read, so a file that isn't what it claims gets "can't be shown here" rather than a broken view. A read over
// 30 seconds stops waiting with Try again (DV13); the read itself can't be called back, and a late result still fills
// the device copy, so Try again usually finds it there. Moving to another file, or closing, drops a read that is still
// running.

export type ViewerRead =
  | { status: "loading" }
  | { status: "ready"; kind: "pdf" | "photo"; blob: Blob }
  | { status: "failed"; error: unknown };

/** How many first bytes tell a file's type (sniffDocumentType). */
const SNIFF_BYTES = 16;

export async function readForViewer(
  file: ViewerFile,
): Promise<{ kind: "pdf" | "photo"; blob: Blob }> {
  const blob = await withTimeout(
    file.load(),
    READ_TIMEOUT_MS,
    () => new ViewerError("read-timeout"),
  );
  const head = new Uint8Array(await blob.slice(0, SNIFF_BYTES).arrayBuffer());
  const kind = viewForType(sniffDocumentType(head, file.type, file.name));
  if (kind === "unsupported") throw new ViewerError("unsupported");
  return { kind, blob };
}

export function useViewerFile(file: ViewerFile, attempt: number): ViewerRead {
  const key = `${file.id}:${attempt}`;
  const [read, setRead] = useState<{ key: string; result: ViewerRead } | null>(
    null,
  );

  useEffect(() => {
    let live = true;
    readForViewer(file).then(
      (ready) => {
        if (live) setRead({ key, result: { status: "ready", ...ready } });
      },
      (error: unknown) => {
        if (!live) return;
        // Only a failure nobody named goes to the console, quietly: the dialog already says what happened (DV19).
        if (describeViewerFailure(error).report)
          reportError(error, { quiet: true, what: "a file" });
        setRead({ key, result: { status: "failed", error } });
      },
    );
    return () => {
      live = false;
    };
  }, [file, key]);

  return read && read.key === key ? read.result : { status: "loading" };
}
