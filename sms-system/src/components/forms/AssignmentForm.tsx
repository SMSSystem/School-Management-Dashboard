import { useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { useMissingRecordNotice } from "./MissingRecordNotice";
import NoDepartmentNotice from "../NoDepartmentNotice";
import { useMyDepartment } from "@/hooks/useMyDepartment";
import { largeUploadPolicy } from "@/lib/blobStore";
import { useAuth } from "@/lib/AuthContext";
import { useAssignmentFormLists } from "@/hooks/useAssignmentFormLists";
import { useFormScopeLinks, useSavedSubject } from "@/hooks/useFormScopeLinks";
import { useAssignmentFormOptions } from "@/hooks/useAssignmentFormOptions";
import { useLockedTeacher } from "@/hooks/useLockedTeacher";
import {
  assignmentDefaultValues,
  frozenRubricTitle,
  gradebookIdFor,
  schema,
  teacherOptionsFor,
  type AssignmentFormRecord,
} from "@/lib/assignmentFormLogic";
import { useAssignmentSubmit } from "@/hooks/useAssignmentSubmit";
import { useSubjectEnd } from "@/hooks/useSubjectEnd";
import { SubjectEndHint } from "./assignment/SubjectEndHint";
import { dueDateLimits } from "@/lib/assignmentDates";
import { usePickableTerms } from "@/hooks/usePickableTerms";
import { AssignmentScopeFields } from "./assignment/AssignmentScopeFields";
import { AssignmentTypeFields } from "./assignment/AssignmentTypeFields";
import { AssignmentGradingFields } from "./assignment/AssignmentGradingFields";
import { AttachmentField } from "./assignment/AttachmentField";
import { DescriptionField } from "./assignment/DescriptionField";
import { AssignmentFormFooter } from "./assignment/AssignmentFormFooter";
import { useAssignmentAttachment } from "./assignment/useAssignmentAttachment";
import { AssignmentGroupFields } from "./assignment/AssignmentGroupFields";
import { useAssignmentGroupWork } from "@/hooks/useAssignmentGroupWork";
import { useGroupActor } from "@/hooks/useStudentGroups";
import type { SubjectDoc } from "@/lib/gradebookLogic";

const AssignmentForm = ({
  type,
  data,
  onClose,
}: {
  type: "create" | "update";
  data?: AssignmentFormRecord;
  onClose?: () => void;
}) => {
  const { user, role, institutionId } = useAuth();
  const { departmentId: myDepartmentId } = useMyDepartment();
  const isTeacherRole = role === "senior_teacher" || role === "regular_teacher";
  // Teachers and institution admins may attach up to 5MB (kept in the Realtime
  // Database); every other role keeps the 500KB limit.
  const uploadPolicy = largeUploadPolicy(role);

  const { terms: allTerms, subjects, classes, loaded } = useAssignmentFormLists();
  const [submitError, setSubmitError] = useState<string | null>(null);

  // The attachment as stored, and whether it was changed here (useAssignmentAttachment.ts).
  const {
    attachment,
    setAttachment,
    attachmentChanged,
    setAttachmentChanged,
    uploading,
    setUploading,
    attachmentLoading,
    setAttachmentLoading,
    attachmentError,
    setAttachmentError,
  } = useAssignmentAttachment(data);

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(schema),
    // The record's own values, or a new homework draft graded in the gradebook (assignmentFormLogic.ts).
    defaultValues: assignmentDefaultValues(data),
  });

  const watchedSubjectId = watch("subjectId");
  const watchedClassId = watch("classId");
  const watchedTermId = watch("termId");
  const watchedType = watch("type");
  const watchedGradingMode = watch("gradingMode");
  // A teacher's own assignment keeps its subject even if they no longer teach it (useSavedSubject).
  const { savedSubject, find } = useSavedSubject(subjects, type, data, loaded);
  const selectedSubject = find(watchedSubjectId);
  // Finished terms are not offered, except the assignment's own when editing (SUBMISSION_FILES_SPEC.md S20) and an
  // ended time block whose subject still runs past its end for the class (SC7, usePickableTerms.ts).
  const terms = usePickableTerms(
    allTerms,
    { keepTermId: data?.termId as string | undefined, subjectId: watchedSubjectId, classId: watchedClassId, termId: watchedTermId },
    setValue,
  );
  // A subject whose sessions for the class run past a custom block's end may be due up to that subject end (SC7).
  const { terms: datedTerms, subjectEnd } = useSubjectEnd(terms, {
    subjectId: watchedSubjectId,
    classId: watchedClassId,
    termId: watchedTermId,
  });
  const selectedTerm = datedTerms.find((t) => t.id === watchedTermId);

  // The gradebook the chosen class, subject and term share (the same id list/gradebook/index.tsx uses).
  const gradebookId = gradebookIdFor(watchedClassId, watchedSubjectId, watchedTermId);
  const { rubrics, rubricsLoading, gradebookColumns, teacherMetaById } = useAssignmentFormOptions({
    institutionId,
    gradebookId,
    watchedGradingMode,
    keepColumnId: data?.gradebookColumnId as string | undefined,
  });

  // Locked teacher display: own name on create, whoever's already on the
  // document (not necessarily self) on update — never silently reassigns.
  const { lockedTeacherId, lockedTeacherName } = useLockedTeacher({
    user,
    isTeacherRole,
    type,
    data,
    setTeacherId: (id) => setValue("teacherId", id, { shouldValidate: true }),
  });

  // Group assignment (GROUP_WORK_SPEC.md section 8, PR W2b1), offered to staff since PR W3b2.
  const watchedGroupWork = !!watch("groupWork");
  const watchedGroupSetId = watch("groupSetId") ?? "";
  const group = useAssignmentGroupWork({
    assignmentId: data?.id as string | undefined,
    classId: watchedClassId,
    subject: selectedSubject as SubjectDoc | undefined,
    termId: watchedTermId,
    groupWork: watchedGroupWork,
    groupSetId: watchedGroupSetId,
    setValue,
  });
  const actor = useGroupActor();
  // A saved group assignment keeps its place: its set belongs to that class, subject and term (PR W2b1).
  const lockPlace = type === "update" && !!data?.groupWork;

  // The term narrows Subject and Class and the subject leads the class; a new assignment starts on the current term (TL23).
  const scope = useFormScopeLinks({
    lists: { classes, subjects, terms, loaded },
    values: { termId: watchedTermId, subjectId: watchedSubjectId, classId: watchedClassId },
    type,
    record: data,
    locked: lockPlace,
    set: setValue,
    keepTeacher: isTeacherRole,
    savedSubject,
  });

  const teacherOptions = teacherOptionsFor(selectedSubject);

  const missingId = useMissingRecordNotice();
  const onSubmit = handleSubmit(
    useAssignmentSubmit({
      institutionId,
      user,
      role,
      type,
      data,
      isTeacherRole,
      lockPlace,
      lockedTeacherId,
      lockedTeacherName,
      teacherOptions,
      teacherMetaById,
      myDepartmentId,
      terms: datedTerms,
      classes,
      selectedSubject,
      attachment,
      attachmentChanged,
      setUploading,
      setSubmitError,
      group: !group.locked && !group.lockLoading
        ? { actor, departmentId: (selectedSubject as SubjectDoc | undefined)?.departmentId ?? "" }
        : undefined,
      showMissingId: () => {
        missingId.show();
      },
      // Closes only after the save: upload, then add or update, then removing a replaced file (assignmentFormSave.ts).
      onSaved: () => {
        onClose?.();
      },
    }),
  );

  return (
    <form className="flex flex-col gap-8" onSubmit={onSubmit}>
      <h1 className="text-xl font-semibold">
        {type === "create" ? "Create a new assignment" : "Edit assignment"}
      </h1>
      <NoDepartmentNotice />
      <div className="flex justify-between flex-wrap gap-4">
        <AssignmentScopeFields
          register={register}
          errors={errors}
          setValue={setValue}
          terms={terms}
          subjects={scope.subjects}
          classOptions={scope.classes}
          teacherOptions={teacherOptions}
          isTeacherRole={isTeacherRole}
          lockedTeacherName={lockedTeacherName}
          values={{ termId: watchedTermId, subjectId: watchedSubjectId, classId: watchedClassId, teacherId: watch("teacherId") }}
          dueLimits={dueDateLimits(selectedTerm, data?.dueDate)}
          closing={{ dueDate: watch("dueDate"), closeOn: watch("submissionsCloseOn"), termEndDate: selectedTerm?.endDate }}
          lockPlace={lockPlace}
        />
        <SubjectEndHint subjectEnd={subjectEnd} />
        <AssignmentTypeFields
          register={register}
          errors={errors}
          watchedType={watchedType}
        />
        <AssignmentGradingFields
          register={register}
          errors={errors}
          type={type}
          watchedGradingMode={watchedGradingMode}
          gradebookId={gradebookId}
          gradebookColumns={gradebookColumns}
          rubrics={rubrics}
          rubricsLoading={rubricsLoading}
          currentRubricId={watch("rubricId")}
          frozenRubricTitle={frozenRubricTitle(data)}
          groupWork={watchedGroupWork}
        />
        <AssignmentGroupFields
          register={register}
          groupWork={watchedGroupWork}
          groupSetId={watchedGroupSetId}
          gradebookAllowed={type === "create" || data?.gradingMode === "gradebook"}
          options={group.options}
          setsLoading={group.setsLoading}
          scopeChosen={!!(watchedClassId && watchedSubjectId && watchedTermId)}
          locked={group.locked || group.lockLoading}
          error={errors.groupSetId?.message}
        />
        <AttachmentField
          attachment={attachment}
          setAttachment={setAttachment}
          setAttachmentChanged={setAttachmentChanged}
          attachmentLoading={attachmentLoading}
          setAttachmentLoading={setAttachmentLoading}
          attachmentError={attachmentError}
          setAttachmentError={setAttachmentError}
          uploadPolicy={uploadPolicy}
        />
        <DescriptionField
          register={register}
          errors={errors}
        />
      </div>

      <AssignmentFormFooter
        submitError={submitError}
        uploading={uploading}
        isSubmitting={isSubmitting}
        attachmentLoading={attachmentLoading}
        type={type}
        missingNotice={<>{missingId.notice}</>}
      />
    </form>
  );
};

export default AssignmentForm;
