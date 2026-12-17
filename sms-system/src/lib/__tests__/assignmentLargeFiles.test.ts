import { describe, expect, it } from "vitest";
import { assignmentFormSource as formRaw } from "./assignmentFormSource";
import attachmentRaw from "../../components/AssignmentAttachment.tsx?raw";
import { assignmentDetailSource as detailRaw } from "./assignmentDetailSource";
import submissionsRaw from "../submissionUpload/uploadWrites.ts?raw";
import assignmentDeleteRaw from "../assignmentDelete.ts?raw";

// Phase 5 of docs/miscellaneous-specs/LARGE_ATTACHMENTS_RTDB_SPEC.md: the
// assignment form, the delete flow and the attachment on the assignment page use
// the large-file store; student submissions do not (they go to Firestore chunks, SUBMISSION_FILES_SPEC.md PR C1).
// There is no component test
// harness here, so this reads the sources as text and pins the order of
// operations the design depends on. It cannot prove a real upload.

const lf = (s: string) => s.split("\r\n").join("\n");
const form = lf(formRaw);
const attachment = lf(attachmentRaw);
const detail = lf(detailRaw);
const submissions = lf(submissionsRaw);

const at = (src: string, needle: string): number => {
  const i = src.indexOf(needle);
  expect(i, `${needle} not found`).toBeGreaterThan(-1);
  return i;
};

describe("AssignmentForm", () => {
  it("lets only teacher and admin roles go past 500KB (policy from the role)", () => {
    expect(form).toContain("const uploadPolicy = largeUploadPolicy(role);");
    expect(form).toContain(
      "processDocumentUpload(file, { large: uploadPolicy })",
    );
  });

  it("shows the real limit and readable sizes", () => {
    expect(form).toContain("{uploadLimitLabel(uploadPolicy)} max.");
    expect(form).toContain("formatBytes(attachment.size)");
    expect(form).not.toContain("Math.round(attachment.size / 1024)");
  });

  it("knows whether the file was changed here, so a kept large file is never re-uploaded", () => {
    expect(form).toContain(
      "const [attachmentChanged, setAttachmentChanged] = useState(false);",
    );
    expect((form.match(/setAttachmentChanged\(true\)/g) ?? []).length).toBe(2); // chosen + removed
    expect(form).toContain("attachmentChanged ? attachment : null,");
  });

  it("reads an existing large file as its key, not a body", () => {
    expect(form).toContain(
      "const blobKey = data?.attachmentBlobKey as string | undefined;",
    );
    expect(form).toContain(
      'if (blobKey) return { dataUrl: "", blobKey, ...meta };',
    );
  });

  it("writes the attachment fields only at save time, through assignmentAttachmentFields", () => {
    expect(form).toContain(
      'assignmentAttachmentFields(attachment, blobKey, type === "update")',
    );
    expect(form).not.toContain("optionalFields.attachmentDataUrl");
    expect(form).not.toContain("optionalFields.attachmentSize");
  });

  it("uploads before the save and removes the old file only after it", () => {
    // One batch since PR W2b1: the assignment, with its group set's list or a new set for it alone.
    const save = at(form, "await commitWithBlob(");
    const createAt = at(form, "batch.set(ref, {");
    const updateAt = at(form, "batch.update(ref, {");
    const commitAt = at(form, "await batch.commit();");
    const removeOld = at(form, "void deleteBlob(institutionId, oldBlobKey)");
    expect(save).toBeLessThan(createAt);
    expect(save).toBeLessThan(updateAt);
    expect(updateAt).toBeLessThan(commitAt);
    expect(commitAt).toBeLessThan(removeOld);
    expect(removeOld).toBeLessThan(at(form, "onClose?.();"));
    // the old key is taken from the assignment's own data (no extra read), and only when the file changed
    expect(form).toContain('type === "update" && attachmentChanged');
    expect(form).toContain("data?.attachmentBlobKey as string | undefined");
  });

  it("tells the user to wait while the file is sent", () => {
    expect(form).toContain(
      "Uploading the file… keep this window open until it finishes.",
    );
    expect(form).toContain('{uploading ? "Uploading file…"');
  });
});

describe("deleting an assignment (assignmentDelete.ts)", () => {
  it("reads the assignment first, deletes it, then removes the large file", () => {
    const cascade = lf(assignmentDeleteRaw);
    const read = cascade.indexOf("const snap = await getDoc(assignmentRef);");
    const del = cascade.indexOf("last.delete(assignmentRef);");
    const commit = cascade.indexOf("await last.commit();");
    const remove = cascade.indexOf("void deleteBlob(");
    expect(read).toBeGreaterThan(-1);
    expect(read).toBeLessThan(del);
    expect(del).toBeLessThan(commit);
    expect(commit).toBeLessThan(remove);
  });
});

describe("the attachment on the assignment page", () => {
  it("the page uses the shared component and no longer links the body directly", () => {
    expect(detail).toMatch(
      /<AssignmentAttachment\s+assignment=\{assignment\}\s+institutionId=\{institutionId\}\s*\/>/,
    );
    expect(detail).not.toContain("href={assignment.attachmentDataUrl}");
  });

  it("a large file is fetched by key only when Download is clicked", () => {
    expect(attachment).toContain("assignment.attachmentBlobKey ? (");
    expect(attachment).toContain("onClick={downloadLarge}");
    expect(attachment).toContain(
      "getBlobDataUrl(institutionId, assignment.attachmentBlobKey, size ?? 0)",
    );
    expect(attachment).not.toMatch(/useEffect|useQuery/);
  });

  it("a small file still downloads straight from the embedded body", () => {
    expect(attachment).toContain(
      "<a href={assignment.attachmentDataUrl} download={fileName}",
    );
  });
});

describe("student submissions never use the Realtime Database (SUBMISSION_FILES_SPEC.md S2)", () => {
  it("uploadWrites.ts sends chunks to Firestore and never the blob store", () => {
    expect(submissions).toContain("addChunk(batch, db, r, chunk.id, bytes)");
    expect(submissions).not.toMatch(
      /from "\.\.\/blobStore"|putBlob|commitWithBlob|BlobKey|firebase\/database/,
    );
  });
});
