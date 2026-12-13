import { useCallback, useEffect, useRef, useState } from "react";
import {
  HEIC_MESSAGE,
  isHeicPhoto,
  sniffDocumentType,
} from "@/lib/documentUpload";
import {
  fileSizeProblem,
  roomFor,
  type PickedFile,
} from "@/lib/submissionUpload/pickedFiles";
import { wrongTypeMessage } from "@/lib/submissionUpload/uploadPlan";

/** The first bytes read to tell a file's type, as documentUpload.ts and uploadWrites.ts read them. */
const SNIFF_BYTES = 16;
const PHOTO_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
/** How long a removed row takes to fade out (section 11.4), matching the rows' duration-150. */
const LEAVE_MS = 150;

let nextId = 0;
const newId = () => `picked-${++nextId}`;

const reducedMotion = (): boolean =>
  typeof window !== "undefined" &&
  window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true;

export type PickedFilesState = {
  /** Every row, including one fading out after Remove; activeFiles() gives the files that count. */
  list: PickedFile[];
  /** Why some files weren't added (more than 12), until the next change. */
  notice: string | null;
  add: (files: File[]) => void;
  remove: (id: string) => void;
  clear: () => void;
};

/**
 * The files a student has picked and not yet handed in (SUBMISSION_FILES_SPEC.md sections 3 and 5.1, PR D1). Each
 * file's type is checked from its first bytes when it is added. Photos are then made smaller one at a time, on a
 * queue: a phone decoding twelve 12-megapixel photos at once could run out of memory and close the tab. The
 * compression code is loaded only when a photo needs it, and a photo removed before its turn is skipped.
 */
export function usePickedSubmissionFiles(): PickedFilesState {
  const [list, setList] = useState<PickedFile[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  // The ids still in the list, kept now rather than at the next render, so two quick picks can't pass 12, and a
  // photo removed while waiting for the queue isn't compressed.
  const live = useRef(new Set<string>());
  const queue = useRef<Promise<void>>(Promise.resolve());
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>());
  useEffect(() => {
    const pending = timers.current;
    return () => pending.forEach(clearTimeout);
  }, []);

  const update = useCallback((id: string, change: Partial<PickedFile>) => {
    setList((current) =>
      current.map((f) => (f.id === id ? { ...f, ...change } : f)),
    );
  }, []);

  const compress = useCallback(
    async (picked: PickedFile) => {
      if (!live.current.has(picked.id)) return;
      const { compressPhoto } =
        await import("@/lib/submissionUpload/photoCompression");
      const result = await compressPhoto(picked.file);
      update(picked.id, {
        file: result.file,
        compressedFrom: result.compressedFrom,
        preparing: false,
        problem: fileSizeProblem(result.file.size) ?? undefined,
      });
    },
    [update],
  );

  const check = useCallback(
    async (picked: PickedFile) => {
      const { file } = picked;
      const head = new Uint8Array(
        await file.slice(0, SNIFF_BYTES).arrayBuffer(),
      );
      const type = sniffDocumentType(head, file.type, file.name);
      if (!type) {
        update(picked.id, {
          preparing: false,
          problem: isHeicPhoto(head)
            ? HEIC_MESSAGE
            : wrongTypeMessage(file.name),
        });
        return;
      }
      if (!PHOTO_TYPES.has(type)) {
        update(picked.id, {
          preparing: false,
          problem: fileSizeProblem(file.size) ?? undefined,
        });
        return;
      }
      // One photo at a time; a failed load keeps the photo as picked, checked again when it is sent.
      queue.current = queue.current.then(() =>
        compress(picked).catch(() =>
          update(picked.id, {
            preparing: false,
            problem: fileSizeProblem(file.size) ?? undefined,
          }),
        ),
      );
    },
    [compress, update],
  );

  const add = useCallback(
    (files: File[]) => {
      const { take, problem } = roomFor(live.current.size, files.length);
      setNotice(problem);
      const picked = files
        .slice(0, take)
        .map((file) => ({ id: newId(), file, preparing: true }));
      if (picked.length === 0) return;
      for (const p of picked) live.current.add(p.id);
      setList((current) => [...current, ...picked]);
      for (const p of picked) {
        void check(p).catch(() =>
          update(p.id, {
            preparing: false,
            problem: wrongTypeMessage(p.file.name),
          }),
        );
      }
    },
    [check, update],
  );

  const remove = useCallback(
    (id: string) => {
      setNotice(null);
      live.current.delete(id);
      const drop = () =>
        setList((current) => current.filter((f) => f.id !== id));
      if (reducedMotion()) {
        drop();
        return;
      }
      // The row fades out first (section 11.4); it stops counting at once.
      update(id, { leaving: true });
      const timer = setTimeout(() => {
        timers.current.delete(timer);
        drop();
      }, LEAVE_MS);
      timers.current.add(timer);
    },
    [update],
  );

  const clear = useCallback(() => {
    setNotice(null);
    live.current.clear();
    setList([]);
  }, []);

  return { list, notice, add, remove, clear };
}
