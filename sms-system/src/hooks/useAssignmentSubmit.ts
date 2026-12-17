import type { User } from "firebase/auth";
import type { AssignmentFile } from "@/lib/assignmentFile";
import {
  assignmentDatesMissing,
  assignmentNames,
  buildAssignmentPayload,
  resolveTeacher,
  saveErrorMessage,
  updateIdFor,
  type AssignmentFormOutput,
  type AssignmentFormRecord,
  type TeacherMeta,
} from "@/lib/assignmentFormLogic";
import { saveAssignment } from "@/lib/assignmentFormSave";
import { keepLockedPlace } from "@/lib/examFormLogic";
import { groupWorkProblem } from "@/lib/assignmentGroupWork";
import type { Actor } from "@/lib/groupSets/saveGroupSet";
import type { GroupWorkSave } from "@/lib/assignmentFormSave";

/** The form's Group assignment choice and where its set belongs, when the form offers it (PR W2b1). */
function groupSaveFor(
  formData: AssignmentFormOutput,
  group: { actor: Actor; departmentId: string } | undefined,
): GroupWorkSave | undefined {
  if (!group) return undefined;
  return {
    choice: { on: !!formData.groupWork, setId: formData.groupSetId ?? "", gradeMode: formData.gradeMode ?? "shared" },
    actor: group.actor,
    scope: {
      classId: formData.classId,
      subjectId: formData.subjectId,
      termId: formData.termId,
      departmentId: group.departmentId,
    },
  };
}
import { dueChoiceProblem } from "@/lib/assignmentDates";
import { todayIso } from "@/lib/isoDate";

type Named = { id: string; name: string };
type NamedTerm = Named & { startDate?: string; endDate?: string };

/**
 * What the assignment form (components/forms/AssignmentForm.tsx) does on Save, moved from the form as it was: work
 * out the teacher, build the document, then save it with its attachment. The form passes what it already holds.
 */
export function useAssignmentSubmit(p: {
  institutionId: string | null;
  user: User | null;
  role: string | null;
  type: "create" | "update";
  data: AssignmentFormRecord | undefined;
  isTeacherRole: boolean;
  /** A saved group assignment: its stored class, subject and term are saved, whatever the locked fields hold. */
  lockPlace?: boolean;
  lockedTeacherId: string;
  lockedTeacherName: string;
  teacherOptions: { id: string; name: string }[];
  teacherMetaById: Record<string, TeacherMeta>;
  myDepartmentId: string | null | undefined;
  terms: readonly NamedTerm[];
  classes: readonly Named[];
  selectedSubject: { name?: string } | undefined;
  attachment: AssignmentFile | null;
  attachmentChanged: boolean;
  setUploading: (uploading: boolean) => void;
  setSubmitError: (message: string | null) => void;
  showMissingId: () => void;
  onSaved: () => void;
  /** Set when the form offers Group assignment and its settings aren't locked (PR W2b1). */
  group?: { actor: Actor; departmentId: string };
}): (formData: AssignmentFormOutput) => Promise<void> {
  return async (formInput) => {
    // A saved group assignment keeps its class, subject and term (PR W2b1); its locked fields send nothing.
    const formData = keepLockedPlace(formInput, p.data, !!p.lockPlace);
    p.setSubmitError(null);
    if (!p.institutionId) return;
    // The due date must be inside the term, the closing date from the due day to the term's end, and neither can
    // change once the term has ended (SUBMISSION_FILES_SPEC.md S20, S23). The rules need the term's end (PR B2).
    const term = p.terms.find((t) => t.id === formData.termId);
    const dueProblem =
      dueChoiceProblem(
        { dueDate: formData.dueDate, dueTime: formData.dueTime, closeOn: formData.submissionsCloseOn },
        term,
        todayIso(),
        p.type === "update"
          ? { dueDate: p.data?.dueDate, dueTime: p.data?.dueTime, closeOn: p.data?.submissionsCloseOn }
          : undefined,
      ) ?? assignmentDatesMissing(formData, term?.endDate);
    if (dueProblem) {
      p.setSubmitError(dueProblem);
      return;
    }
    const { teacherId, teacherName, departmentId, teacherRole } =
      resolveTeacher({
        isTeacherRole: p.isTeacherRole,
        role: p.role,
        lockedTeacherId: p.lockedTeacherId,
        lockedTeacherName: p.lockedTeacherName,
        formTeacherId: formData.teacherId,
        teacherOptions: p.teacherOptions,
        teacherMetaById: p.teacherMetaById,
        userUid: p.user?.uid,
        myDepartmentId: p.myDepartmentId,
        type: p.type,
        data: p.data,
      });
    if (!teacherRole) {
      p.setSubmitError(
        "Could not determine the selected teacher's role — try again.",
      );
      return;
    }
    const payload = buildAssignmentPayload({
      institutionId: p.institutionId,
      formData,
      type: p.type,
      data: p.data,
      ...assignmentNames(formData, p.terms, p.classes, p.selectedSubject),
      termEndDate: term?.endDate,
      teacher: { teacherId, teacherName, departmentId, teacherRole },
    });
    const group = groupSaveFor(formData, p.group);
    const groupProblem = group ? groupWorkProblem(group.choice, payload.gradingMode) : null;
    if (groupProblem) {
      p.setSubmitError(groupProblem);
      return;
    }
    const updateId = updateIdFor(p.type, p.data);
    if (updateId === null) return p.showMissingId();
    try {
      await saveAssignment({
        institutionId: p.institutionId,
        uid: p.user?.uid ?? "",
        role: p.role,
        type: p.type,
        data: p.data,
        updateId,
        payload,
        attachment: p.attachment,
        attachmentChanged: p.attachmentChanged,
        setUploading: p.setUploading,
        group,
      });
      p.onSaved();
    } catch (err) {
      p.setSubmitError(saveErrorMessage(err, "Failed to save assignment."));
    }
  };
}
