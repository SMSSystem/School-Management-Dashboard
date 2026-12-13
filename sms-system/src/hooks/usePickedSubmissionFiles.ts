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

let nextId = 0;
const newId = () => `picked-${++nextId}`;

export type PickedFilesState = {
  list: PickedFile[];
  /** Why some files weren't added (more than 12), until the next change. */
  notice: string | null;
  add: (files: File[]) => void;
  remove: (id: string) => void;
  clear: () => void;
};

/**
 * The files a student has picked and not yet handed in (SUBMISSION_FILES_SPEC.md sections 3 and 5.1, PR D1). Each
 * file's type is checked from its first bytes when it is added; a photo is made smaller then, so its row shows
 * "compressed from …" before Submit. The compression code is loaded only when a photo needs it.
 */
export function usePickedSubmissionFiles(): PickedFilesState {
  const [list, setList] = useState<PickedFile[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  // The list's length as last added to, so two quick picks can't pass 12 between renders.
  const length = useRef(0);
  useEffect(() => {
    length.current = list.length;
  }, [list]);

  const update = useCallback((id: string, change: Partial<PickedFile>) => {
    setList((current) =>
      current.map((f) => (f.id === id ? { ...f, ...change } : f)),
    );
  }, []);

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
      const { compressPhoto } =
        await import("@/lib/submissionUpload/photoCompression");
      const result = await compressPhoto(file);
      update(picked.id, {
        file: result.file,
        compressedFrom: result.compressedFrom,
        preparing: false,
        problem: fileSizeProblem(result.file.size) ?? undefined,
      });
    },
    [update],
  );

  const add = useCallback(
    (files: File[]) => {
      const { take, problem } = roomFor(length.current, files.length);
      setNotice(problem);
      const picked = files
        .slice(0, take)
        .map((file) => ({ id: newId(), file, preparing: true }));
      if (picked.length === 0) return;
      length.current += picked.length;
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

  const remove = useCallback((id: string) => {
    setNotice(null);
    setList((current) => current.filter((f) => f.id !== id));
  }, []);

  const clear = useCallback(() => {
    setNotice(null);
    length.current = 0;
    setList([]);
  }, []);

  return { list, notice, add, remove, clear };
}
