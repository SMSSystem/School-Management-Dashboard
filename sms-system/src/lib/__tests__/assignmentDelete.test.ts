import { describe, expect, it } from "vitest";
import { flat } from "./sourceText";
import { assignmentDeleteWarning } from "../assignmentDeleteLogic";
import { assignmentDeleteDetail } from "../teacherAudit";
import cascadeRaw from "../assignmentDelete.ts?raw";
import deleteRecordRaw from "../deleteRecord.ts?raw";
import cleanupRaw from "../submissionUpload/uploadCleanup.ts?raw";
import groupsRaw from "../assignmentDeleteGroups.ts?raw";
import { formModalSource } from "./formModalSource";

// Deleting an assignment takes its students' submissions, their attempts and the submission tombstones with it, and
// keeps the grades (results). The behaviour against the rules is in rules-tests/assignmentDeleteClient.rules.test.ts.

const norm = (s: string) => s.split("\r\n").join("\n");
const cascade = norm(cascadeRaw);
const deleteRecord = norm(deleteRecordRaw);
const cleanup = norm(cleanupRaw);

describe("the confirmation", () => {
  it("says how many submissions go and how many grades stay", () => {
    expect(assignmentDeleteWarning({ submissions: 3, results: 2 })).toBe(
      "3 students' submissions, with every attempt and file, will be deleted too. 2 grades already given stay in Results and the gradebook.",
    );
    expect(assignmentDeleteWarning({ submissions: 1, results: 1 })).toBe(
      "1 student's submission, with every attempt and file, will be deleted too. 1 grade already given stays in Results and the gradebook.",
    );
  });

  it("says when nothing was submitted, and is silent about grades when there are none", () => {
    expect(assignmentDeleteWarning({ submissions: 0, results: 0 })).toBe(
      "No student has submitted work for it.",
    );
  });
});

describe("the audit entry", () => {
  it("names the assignment, its class and subject and the number of submissions, never a student", () => {
    expect(
      assignmentDeleteDetail({
        title: "Essay",
        className: "Grade 7A",
        subjectName: "English",
        submissions: 2,
      }),
    ).toBe(
      "Deleted assignment Essay for Grade 7A, English, with 2 submissions",
    );
    expect(assignmentDeleteDetail({ title: "", submissions: 1 })).toBe(
      "Deleted assignment (untitled), with 1 submission",
    );
  });
});

describe("deleteAssignmentCascade", () => {
  const body = cascade.slice(
    cascade.indexOf("export async function deleteAssignmentCascade"),
  );

  it("deletes the attempts, submissions and tombstones in batches first, then the assignment with its audit entry, then the large file", () => {
    const batches = body.indexOf("for (const group of chunkOperations(refs))");
    const last = body.indexOf("last.delete(assignmentRef);");
    const audit = body.indexOf('eventType: "assignment_delete"');
    const commit = body.indexOf("await last.commit();");
    const blob = body.indexOf("void deleteBlob(");
    expect(batches).toBeGreaterThan(-1);
    expect(last).toBeGreaterThan(batches);
    expect(audit).toBeGreaterThan(last);
    expect(commit).toBeGreaterThan(audit);
    expect(blob).toBeGreaterThan(commit);
  });

  it("clears leftovers even when the assignment is already gone, so a failed delete can be finished", () => {
    expect(body.indexOf("if (!snap.exists()) return;")).toBeGreaterThan(
      body.indexOf("await batch.commit();"),
    );
  });

  it("removes the students' uploads one at a time before any batch, and never frees the gate it deletes (PR C2)", () => {
    const uploads = body.indexOf("await removeSubmissionUploads(db, {");
    expect(uploads).toBeGreaterThan(-1);
    expect(uploads).toBeLessThan(
      body.indexOf("for (const group of chunkOperations(refs))"),
    );
    expect(body).toContain(
      "for (const studentId of [...submitted, ...unsubmitted]) {",
    );
    expect(cleanup).toContain(
      "addUploadRemoval(batch, db, r, totalBytes, false);",
    );
    expect(cleanup).toContain("gate.delete(doc(db, uploadGatePath(base)));");
  });

  it("also checks the class's students with no submission, who may have an unfinished first upload", () => {
    const roster = cascade.slice(
      cascade.indexOf("async function studentsWithoutSubmission("),
      cascade.indexOf("const submissionsOf ="),
    );
    expect(roster).toContain('where("role", "==", "student")');
    expect(roster).toContain('where("classIds", "array-contains", classId)');
    expect(roster).toContain(".filter((id) => !submitted.has(id))");
    // Only while the assignment exists: a re-press after it is gone leaves the rest to the orphan clean-up script.
    expect(body).toContain("const unsubmitted = snap.exists()");
  });

  it("reads every attempt of every submission, and the tombstones", () => {
    expect(body).toContain('getDocs(collection(s.ref, "attempts"))');
    expect(cascade).toContain('"submissionTombstones"');
  });

  it("removes the groups' uploads and documents, and a set made for this assignment only (PR W2a)", () => {
    const groups = flat(groupsRaw);
    const flatBody = flat(body);
    const remove = flatBody.indexOf(flat("const groups = await removeGroupWork({"));
    expect(remove).toBeGreaterThan(-1);
    expect(remove).toBeLessThan(
      flatBody.indexOf(flat("for (const group of chunkOperations(refs))")),
    );
    expect(flatBody).toContain(flat("...groups.refs,"));
    // Since PR W2b1 the set made for this assignment alone goes once the assignment is gone (the rules refuse it
    // before), and a reusable set's list loses the assignment in the assignment's own batch.
    const set = flatBody.indexOf(flat("await removeAssignmentOnlySet({"));
    // The set read with the groups' work is passed on, not read again.
    expect(flatBody.indexOf(flat("const follow = setFollowUp(p.assignmentId, groups.set);"))).toBeGreaterThan(
      flatBody.indexOf(flat("if (!snap.exists()) return;")),
    );
    expect(set).toBeGreaterThan(flatBody.indexOf(flat("await last.commit();")));
    // The Delete dialog has closed with the assignment's row by then, so a failed set clean-up is reported in a toast
    // that says the set is left and where to delete it, rather than lost (PR W2b2).
    expect(flatBody).toContain(
      flat('reportError(err, { what: "the assignment\'s group set", message: LEFT_OVER_SET_MESSAGE })'),
    );
    expect(groups).toContain(
      flat('"The assignment was deleted, but its group set wasn\'t. Delete the set on the Student Groups page."'),
    );
    expect(flatBody).toContain(
      flat("if (follow.unlist) addSetUse(last, p.institutionId, follow.unlist, p.assignmentId, false);"),
    );
    // Every group of the set is checked, since a group's first upload has no submission until it commits.
    expect(groups).toContain(flat("...(set?.groups ?? []).map((g) => g.id)"));
    expect(groups).toContain(flat('getDocs(collection(s.ref, "attempts"))'));
    expect(groups).toContain(flat('"groupSubmissionTombstones"'));
    // A reusable set stays; only this assignment's own set goes.
    expect(groups).toContain(
      flat('return { unlist: null, ownSet: set.assignmentId === assignmentId ? set : null };'),
    );
    expect(groups).not.toMatch(/results/);
  });

  it("never touches the grades: results are only counted for the confirmation", () => {
    expect(body).not.toMatch(/results/);
    const preflight = cascade.slice(
      cascade.indexOf("export async function loadAssignmentDeletePreflight"),
      cascade.indexOf("export async function deleteAssignmentCascade"),
    );
    // Compared with whitespace removed, so formatting can't hide or fake it.
    expect(preflight.replace(/\s+/g, "")).toContain(
      'getCountFromServer(query(institutionCollection(institutionId,"results"),where("assignmentId","==",assignmentId),),)',
    );
  });
});

describe("the delete path and the dialog", () => {
  it("sends the assignment to the cascade, with the person deleting it", () => {
    expect(deleteRecord).toContain(
      "await deleteAssignmentCascade({ institutionId, assignmentId: id, actor });",
    );
    expect(deleteRecord).not.toContain("existingAssignmentBlobKey");
  });

  it("shows the counts in the delete dialog", () => {
    expect(flat(formModalSource)).toContain(
      flat(
        "<AssignmentDeleteNotice table={table} institutionId={institutionId} assignmentId={String(id)} groupSetId={(data?.groupWork as { setId?: string } | undefined)?.setId} />",
      ),
    );
  });
});

describe("the frozen rubric grid", () => {
  it("is deleted with the assignment's other documents, before the assignment", () => {
    const body = cascade.slice(
      cascade.indexOf("export async function deleteAssignmentCascade"),
    );
    const frozen = body.indexOf('"rubric",');
    expect(frozen).toBeGreaterThan(-1);
    expect(frozen).toBeLessThan(
      body.indexOf("for (const group of chunkOperations(refs))"),
    );
  });
});
