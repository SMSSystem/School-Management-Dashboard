import { useEffect, useMemo, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "@/lib/zod";
import {
  deleteField,
  doc,
  getDoc,
  serverTimestamp,
  writeBatch,
} from "firebase/firestore";
import InputField from "../InputField";
import NoDepartmentNotice from "../NoDepartmentNotice";
import DownloadProgress from "../DownloadProgress";
import NameCheckList from "./NameCheckList";
import { useNoteTargets } from "./lessonNote/useNoteTargets";
import { db, type LessonNoteFile, type LessonNoteLink } from "@/lib/firebase";
import { DocumentValidationError, needsBlobStore, processDocumentUpload, uploadLimitLabel, uploadSizeProblem, type ProcessedDocument } from "@/lib/documentUpload";
import { formatBytes } from "@/lib/fileLimits";
import { BlobBudgetError, commitWithBlobs, deleteBlobs, largeUploadPolicy, readBudgetWarning } from "@/lib/blobStore";
import { attachmentData, existingBlobKeys } from "@/lib/lessonNoteFile";
import {
  MAX_LESSON_NOTE_FILES,
  MAX_LESSON_NOTE_TOTAL_BYTES,
  MAX_LESSON_NOTE_TOTAL_MB,
  SAVE_REMOVAL_FIRST_HINT,
  addedFilesMessage,
  blobLookupIds,
  fileMeterLabel,
  newLessonNoteFileId,
  noteFiles,
  planFileChanges,
  uploadProgressLabel,
  validateAddedFile,
  type SkippedFile,
} from "@/lib/lessonNoteFiles";
import { useAuth } from "@/lib/AuthContext";
import { actorName, buildAuditEntry, staffFallback } from "@/lib/auditLog";
import { lessonNoteDetail } from "@/lib/teacherAudit";
import { institutionCollection, institutionDoc } from "@/lib/paths";
import { useInstitutionClasses } from "@/hooks/useInstitutionClasses";
import { useInstitutionSubjects } from "@/hooks/useInstitutionSubjects";
import { useActiveClasses, useActiveSubjects } from "@/hooks/useActiveClasses";
import {
  MAX_LESSON_NOTE_LINKS,
  validateLessonNoteLinks,
  cleanLessonNoteLinks,
} from "@/lib/lessonNoteLinks";
import { MAX_LESSON_NOTE_CLASSES, classFieldsFor, classLabel, noteClassIds } from "@/lib/lessonNoteClasses";
import { MAX_LESSON_NOTE_SUBJECTS, noteSubjectIds, subjectFieldsFor } from "@/lib/lessonNoteSubjects";

const schema = z.object({
  name: z.string().trim().min(1, "Name is required.").max(150, "Name must be 150 characters or less."),
});

type FormData = Partial<Record<string, string | number | readonly string[] | undefined>>;
type LinkRow = { url: string; label: string };

const LABEL_CLS = "text-xs text-gray-500 dark:text-gray-300";
const BUTTON_CLS =
  "text-xs font-medium px-3 py-1.5 rounded-md border border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-700";

// LESSON_NOTES_FEATURE_SPEC.md §6/§7. The note and its file are two
// documents, written in ONE batch so they can't half-apply (firestore.rules
// reads the parent note via getAfter() for exactly this reason).
// One attached file in the list: its name and size, and a Remove button.
function FileRow({ file, onRemove }: { file: { fileName: string; size: number }; onRemove: () => void }) {
  return (
    <li className="flex items-center gap-3 flex-wrap">
      <span className="text-xs text-gray-500 dark:text-gray-300 break-all">
        {file.fileName} ({formatBytes(file.size)})
      </span>
      <button
        type="button"
        onClick={onRemove}
        className={`${BUTTON_CLS} text-red-600! dark:text-red-400!`}
        aria-label={`Remove ${file.fileName}`}
      >
        Remove
      </button>
    </li>
  );
}

const LessonNoteForm = ({
  type,
  data,
  onClose,
}: {
  type: "create" | "update";
  data?: FormData;
  onClose?: () => void;
}) => {
  const { user, role, institutionId, displayName } = useAuth();
  const isTeacherRole = role === "senior_teacher" || role === "regular_teacher";
  // Teachers and institution admins may attach up to 5MB (kept in the Realtime
  // Database); every other role keeps the 500KB limit.
  const uploadPolicy = largeUploadPolicy(role);

  const { data: institutionSubjects = [] } = useInstitutionSubjects();
  const { data: institutionClasses = [] } = useInstitutionClasses();
  // The classes running now and their subjects (TL9, TL27); a note's own subjects and classes stay listed (TL12).
  const activeOf = useActiveClasses();
  const subjectsOf = useActiveSubjects();
  const allClasses = useMemo(
    () => activeOf(institutionClasses, noteClassIds(data ?? {})),
    [activeOf, institutionClasses, data],
  );
  const rawSubjects = useMemo(
    () => subjectsOf(institutionSubjects, institutionClasses, noteSubjectIds(data ?? {})),
    [subjectsOf, institutionSubjects, institutionClasses, data],
  );

  const {
    subjectChoices,
    classChoices,
    selectedSubjectIds,
    selectedClassIds,
    toggleSubject,
    toggleClass,
    pickedSubjects,
    pickedClasses,
    subjectsAtLimit,
  } = useNoteTargets({ note: data, rawSubjects, allClasses, uid: user?.uid, isTeacherRole });

  // Own departmentId — denormalized onto the note at creation because the
  // narrow senior_teacher rule keys off it. Not on AuthContext (that field is
  // a display name), so read from the user's own profile.
  const [ownDepartmentId, setOwnDepartmentId] = useState<string | undefined>(undefined);
  useEffect(() => {
    if (!isTeacherRole || !user || type === "update") return;
    getDoc(doc(db, "users", user.uid))
      .then((snap) => setOwnDepartmentId(snap.data()?.departmentId as string | undefined))
      .catch(() => setOwnDepartmentId(undefined));
  }, [isTeacherRole, user, type]);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(schema),
    defaultValues: { name: (data?.name as string | undefined) ?? "" },
  });

  const existingLinks = (data?.resourceLinks as unknown as LessonNoteLink[] | undefined) ?? [];
  const [links, setLinks] = useState<LinkRow[]>(
    existingLinks.length
      ? existingLinks.map((l) => ({ url: l.url, label: l.label ?? "" }))
      : [{ url: "", label: "" }],
  );

  // A note's files: each file's body lives in its own sub-document and is
  // deliberately NOT loaded for editing — only the metadata on the note is shown.
  // Existing files stay unless removed; chosen files are added; Remove drops one.
  // The page passes the whole note object (see FormModal's loose FormRecord
  // type), so the file fields are read via a cast.
  const existingFiles = useMemo(
    () => (type === "update" && data ? noteFiles(data as unknown as Parameters<typeof noteFiles>[0]) : []),
    [type, data],
  );
  const [keptIds, setKeptIds] = useState<string[]>(() => existingFiles.map((f) => f.id));
  const [added, setAdded] = useState<(ProcessedDocument & { id: string })[]>([]);
  const [attachmentLoading, setAttachmentLoading] = useState(false);
  const [attachmentError, setAttachmentError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState({ done: 0, total: 0 });
  const [budgetWarning, setBudgetWarning] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const keptExisting = existingFiles.filter((f) => keptIds.includes(f.id));
  const fileCount = keptExisting.length + added.length;
  const usedBytes = [...keptExisting, ...added].reduce((sum, f) => sum + f.size, 0);

  const onSubmit = handleSubmit(async (formData) => {
    setSubmitError(null);
    setUploadProgress({ done: 0, total: 0 });
    if (!institutionId || !user) return;

    const linkError = validateLessonNoteLinks(links);
    if (linkError) {
      setSubmitError(linkError);
      return;
    }
    const resourceLinks = cleanLessonNoteLinks(links);

    if (selectedClassIds.length > MAX_LESSON_NOTE_CLASSES) {
      setSubmitError(`A lesson note can be for at most ${MAX_LESSON_NOTE_CLASSES} classes.`);
      return;
    }
    if (selectedSubjectIds.length > MAX_LESSON_NOTE_SUBJECTS) {
      setSubmitError(`A lesson note can be for at most ${MAX_LESSON_NOTE_SUBJECTS} subjects.`);
      return;
    }

    try {
      // The chosen classes and subjects in the order the lists show them, the first of each becoming the note's
      // classId / subjectId.
      const classFields = classFieldsFor(pickedClasses);
      const subjectFields = subjectFieldsFor(pickedSubjects);
      const updateId = type === "update" ? data?.id : undefined;
      if (type === "update" && typeof updateId !== "string") return;

      // Which file documents this save writes and deletes, and the note's new id
      // list. The removed files' Realtime Database keys are read BEFORE the write
      // below deletes the records that hold them; those files are removed only
      // after the write succeeds.
      const plan = planFileChanges({
        existingIds: existingFiles.map((f) => f.id),
        keptIds,
        addedIds: added.map((f) => f.id),
      });
      const lookupIds = blobLookupIds(existingFiles, plan.deleteIds);
      const oldBlobKeys =
        type === "update" && lookupIds.length > 0
          ? await existingBlobKeys(institutionId, updateId as string, lookupIds)
          : {};
      // Each file's metadata on the note: the kept ones (in their order), then the new.
      const attachments: LessonNoteFile[] = plan.attachmentIds.map((id) => {
        const file = keptExisting.find((f) => f.id === id) ?? added.find((f) => f.id === id);
        return { id, fileName: file!.fileName, mimeType: file!.mimeType, size: file!.size };
      });

      // A file over 500KB is uploaded first and the note then points at it; if
      // the save fails every upload is taken back out (see commitWithBlobs).
      await commitWithBlobs(
        institutionId,
        added,
        user.uid,
        async (blobKeys) => {
          const batch = writeBatch(db);
          let noteId: string;
          let noteRef;

          if (type === "create") {
            noteRef = doc(institutionCollection(institutionId, "lessonNotes"));
            noteId = noteRef.id;
            batch.set(noteRef, {
              institutionId,
              name: formData.name,
              ...(classFields ?? {}),
              ...(subjectFields ?? {}),
              teacherId: user.uid,
              teacherName: displayName ?? "",
              teacherRole: role as "regular_teacher" | "senior_teacher" | "institution_admin",
              ...(ownDepartmentId && { departmentId: ownDepartmentId }),
              hasAttachment: attachments.length > 0,
              attachments,
              attachmentIds: plan.attachmentIds,
              resourceLinks,
              createdBy: user.uid,
              createdByRole: role ?? "",
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          } else {
            const id = updateId as string;
            noteId = id;
            noteRef = institutionDoc(institutionId, "lessonNotes", id);
            // Ownership fields (teacherId, teacherRole, departmentId, createdBy,
            // createdAt) are deliberately never sent — firestore.rules freezes them.
            // The single-file fields of an older note are dropped as it is saved.
            batch.update(noteRef, {
              name: formData.name,
              classId: classFields ? classFields.classId : deleteField(),
              className: classFields ? classFields.className : deleteField(),
              classIds: classFields ? classFields.classIds : deleteField(),
              classNames: classFields ? classFields.classNames : deleteField(),
              subjectId: subjectFields ? subjectFields.subjectId : deleteField(),
              subjectName: subjectFields ? subjectFields.subjectName : deleteField(),
              subjectIds: subjectFields ? subjectFields.subjectIds : deleteField(),
              subjectNames: subjectFields ? subjectFields.subjectNames : deleteField(),
              resourceLinks,
              hasAttachment: attachments.length > 0,
              attachments,
              attachmentIds: plan.attachmentIds,
              attachmentFileName: deleteField(),
              attachmentMimeType: deleteField(),
              attachmentSize: deleteField(),
              updatedAt: serverTimestamp(),
            });
          }
          added.forEach((file, i) => {
            batch.set(doc(noteRef, "attachment", file.id), attachmentData(file, blobKeys[i]));
          });
          plan.deleteIds.forEach((fileId) => batch.delete(doc(noteRef, "attachment", fileId)));

          // The note and its audit entry in ONE batch. The target is the note's first class
          // when it has one, else the note itself (a note's classes are optional).
          if (institutionId !== "*") {
            batch.set(
              doc(institutionCollection(institutionId, "audit_log")),
              buildAuditEntry({
                institutionId,
                eventType: "lesson_note_edit",
                detail: lessonNoteDetail({
                  noteName: formData.name,
                  classNames: classFields?.classNames,
                  subjectNames: subjectFields?.subjectNames,
                  created: type === "create",
                }),
                targetUid: classFields?.classId || noteId,
                targetName: (classFields && classLabel(classFields).slice(0, 200)) || formData.name,
                performedBy: user.uid,
                performedByName: actorName(displayName, user.email, staffFallback(role)),
              }),
            );
          }

          await batch.commit();
        },
        setUploading,
        (done, total) => setUploadProgress({ done, total }),
      );
      void deleteBlobs(institutionId, Object.values(oldBlobKeys));
      onClose?.();
    } catch (err) {
      // Only removing a large file frees large-file storage.
      const removedIds = existingFiles.map((f) => f.id).filter((id) => !keptIds.includes(id));
      const freesStorage = blobLookupIds(existingFiles, removedIds).length > 0;
      setSubmitError(
        err instanceof BlobBudgetError && freesStorage
          ? `${err.message} ${SAVE_REMOVAL_FIRST_HINT}`
          : err instanceof Error
            ? err.message
            : "Failed to save lesson note.",
      );
    }
  });

  return (
    <form className="flex flex-col gap-8" onSubmit={onSubmit}>
      <h1 className="text-xl font-semibold">
        {type === "create" ? "Create a new lesson note" : "Edit lesson note"}
      </h1>
      <NoDepartmentNotice />
      <div className="flex justify-between flex-wrap gap-4">
        <InputField label="Name" name="name" register={register} error={errors.name} />

        <div className="flex flex-col gap-2 w-full md:w-5/12">
          <label className={LABEL_CLS}>Subjects (optional, up to {MAX_LESSON_NOTE_SUBJECTS})</label>
          <NameCheckList
            label="Subjects"
            items={subjectChoices}
            selectedIds={selectedSubjectIds}
            onToggle={toggleSubject}
            emptyText="No subjects to choose from."
          />
          <p className="text-xs text-gray-400">
            {subjectsAtLimit
              ? `A note can have at most ${MAX_LESSON_NOTE_SUBJECTS} subjects.`
              : "A student sees the note if they take any of the subjects."}
          </p>
        </div>

        <div className="flex flex-col gap-2 w-full md:w-5/12">
          <label className={LABEL_CLS}>Classes (optional, up to {MAX_LESSON_NOTE_CLASSES})</label>
          <NameCheckList
            label="Classes"
            items={classChoices}
            selectedIds={selectedClassIds}
            onToggle={toggleClass}
            emptyText="No classes to choose from."
          />
          <p className="text-xs text-gray-400">
            Students and parents in the selected classes can see this note. A note with no class is seen by staff only.
          </p>
        </div>

        <div className="flex flex-col gap-2 w-full">
          <label className={LABEL_CLS}>Files (optional, up to {MAX_LESSON_NOTE_FILES})</label>
          {fileCount > 0 && (
            <DownloadProgress
              value={Math.min(usedBytes, MAX_LESSON_NOTE_TOTAL_BYTES)}
              max={MAX_LESSON_NOTE_TOTAL_BYTES}
              label={fileMeterLabel(fileCount, usedBytes)}
              ariaLabel="Share of this note's file allowance used"
            />
          )}
          {fileCount > 0 && (
            <ul className="flex flex-col gap-2">
              {keptExisting.map((f) => (
                <FileRow key={f.id} file={f} onRemove={() => setKeptIds((prev) => prev.filter((id) => id !== f.id))} />
              ))}
              {added.map((f) => (
                <FileRow key={f.id} file={f} onRemove={() => setAdded((prev) => prev.filter((x) => x.id !== f.id))} />
              ))}
            </ul>
          )}
          {fileCount < MAX_LESSON_NOTE_FILES && (
            <label className={`cursor-pointer self-start ${BUTTON_CLS} ${attachmentLoading ? "opacity-50 pointer-events-none" : ""}`}>
              {fileCount > 0 ? "Add another file" : "Upload file"}
              <input
                type="file"
                multiple
                disabled={attachmentLoading}
                accept="application/pdf,.pdf,.docx,.pptx,.jpg,.jpeg,.png,.webp"
                className="hidden"
                onChange={async (e) => {
                  const chosen = Array.from(e.target.files ?? []);
                  e.target.value = "";
                  if (chosen.length === 0) return;
                  setAttachmentError(null);
                  setAttachmentLoading(true);
                  const accepted: (ProcessedDocument & { id: string })[] = [];
                  const skipped: SkippedFile[] = [];
                  for (const file of chosen) {
                    // Checked from its size first, so a file over a limit is never read. The per-file
                    // limit comes first: no removal could make such a file fit. A refused file does
                    // not stop the rest: a smaller one after it may still fit.
                    const problem =
                      uploadSizeProblem(file.size, uploadPolicy) ??
                      validateAddedFile([...keptExisting, ...added, ...accepted], file);
                    if (problem) {
                      skipped.push({ fileName: file.name, reason: problem });
                      continue;
                    }
                    try {
                      const processed = await processDocumentUpload(file, { large: uploadPolicy });
                      accepted.push({ ...processed, id: newLessonNoteFileId() });
                    } catch (err) {
                      const reason =
                        err instanceof DocumentValidationError ? err.message : "Could not process this file.";
                      skipped.push({ fileName: file.name, reason });
                    }
                  }
                  if (accepted.length > 0) setAdded((prev) => [...prev, ...accepted]);
                  setAttachmentError(addedFilesMessage(accepted.length, skipped));
                  setAttachmentLoading(false);
                  if (institutionId && accepted.some((f) => needsBlobStore(f.size))) {
                    void readBudgetWarning(institutionId).then(setBudgetWarning);
                  }
                }}
              />
            </label>
          )}
          <p className="text-xs text-gray-400">
            PDF, Word (.docx), PowerPoint (.pptx), JPEG, PNG, or WEBP — {uploadLimitLabel(uploadPolicy)} max each,
            up to {MAX_LESSON_NOTE_FILES} files, {MAX_LESSON_NOTE_TOTAL_MB}MB in total.
          </p>
          {attachmentLoading && <p className="text-xs text-gray-400">Processing file…</p>}
          {attachmentError && <p className="text-xs text-red-400">{attachmentError}</p>}
          {budgetWarning && added.some((f) => needsBlobStore(f.size)) && (
            <p className="text-xs text-amber-600 dark:text-amber-400">{budgetWarning}</p>
          )}
        </div>

        <div className="flex flex-col gap-2 w-full">
          <label className={LABEL_CLS}>
            Links (optional, up to {MAX_LESSON_NOTE_LINKS}) — YouTube, articles, etc.
          </label>
          {links.map((row, i) => (
            <div key={i} className="flex gap-2 items-center flex-wrap md:flex-nowrap">
              <input
                type="url"
                inputMode="url"
                placeholder="https://…"
                value={row.url}
                aria-label={`Link ${i + 1} URL`}
                onChange={(e) =>
                  setLinks((prev) => prev.map((r, j) => (j === i ? { ...r, url: e.target.value } : r)))
                }
                className="ring-[1.5px] ring-gray-300 p-2 rounded-md text-sm w-full md:w-3/5 dark:ring-gray-600 dark:bg-gray-900 dark:text-gray-100"
              />
              <input
                type="text"
                placeholder="Label (optional)"
                value={row.label}
                aria-label={`Link ${i + 1} label`}
                maxLength={100}
                onChange={(e) =>
                  setLinks((prev) => prev.map((r, j) => (j === i ? { ...r, label: e.target.value } : r)))
                }
                className="ring-[1.5px] ring-gray-300 p-2 rounded-md text-sm w-full md:w-2/5 dark:ring-gray-600 dark:bg-gray-900 dark:text-gray-100"
              />
              <button
                type="button"
                aria-label={`Remove link ${i + 1}`}
                onClick={() =>
                  setLinks((prev) => (prev.length === 1 ? [{ url: "", label: "" }] : prev.filter((_, j) => j !== i)))
                }
                className={`${BUTTON_CLS} text-red-600! dark:text-red-400!`}
              >
                Remove
              </button>
            </div>
          ))}
          {links.length < MAX_LESSON_NOTE_LINKS && (
            <button
              type="button"
              onClick={() => setLinks((prev) => [...prev, { url: "", label: "" }])}
              className={`${BUTTON_CLS} self-start`}
            >
              Add link
            </button>
          )}
        </div>
      </div>

      {submitError && <p className="text-xs text-red-400">{submitError}</p>}
      {uploading && (
        <div className="flex flex-col gap-2">
          {uploadProgress.total > 0 && (
            <DownloadProgress
              value={uploadProgress.done}
              max={uploadProgress.total}
              label={uploadProgressLabel(uploadProgress.done, uploadProgress.total)}
              ariaLabel="Files uploaded"
            />
          )}
          <p className="text-xs text-gray-500 dark:text-gray-300">
            Uploading the files… keep this window open until it finishes.
          </p>
        </div>
      )}

      <button
        className="bg-blue-400 text-white p-2 rounded-md disabled:opacity-50"
        disabled={isSubmitting || attachmentLoading}
      >
        {uploading ? "Uploading files…" : isSubmitting ? "Saving…" : type === "create" ? "Create" : "Update"}
      </button>
    </form>
  );
};

export default LessonNoteForm;
