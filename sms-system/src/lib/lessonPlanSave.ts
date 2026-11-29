import {
  deleteField,
  doc,
  serverTimestamp,
  writeBatch,
} from "firebase/firestore";
import { db } from "./firebase";
import { buildAuditEntry } from "./auditLog";
import {
  institutionCollection,
  institutionDoc,
  institutionSubdoc,
} from "./paths";
import { lessonPlanDetail } from "./teacherAudit";
import { recordFileDocs } from "./recordFiles/recordFileDocs";
import { deleteBlobs } from "./blobStore";
import {
  planBodyFields,
  planScopeFields,
  type PlanFormValues,
} from "./lessonPlanForm";
import type {
  LessonPlanAuthorRole,
  LessonPlanStatus,
} from "@/types/lessonPlans";

// Every write a lesson plan page makes (LESSON_PLANS_FEATURE_SPEC.md section 8), kept here so the pages make none and
// each write matches one branch of firestore.rules: create a draft with its body, edit, submit, mark Ready, withdraw and
// delete. Each writes an audit entry in the same batch. The review writes come in LP2.

export type PlanActor = {
  institutionId: string;
  uid: string;
  role: LessonPlanAuthorRole;
  name: string;
  departmentId: string | null;
};

export type PlanNames = Parameters<typeof planScopeFields>[1];

type Audited = { title: string; classNames: string[]; subjectName: string };

const auditFor = (
  actor: PlanActor,
  planId: string,
  plan: Audited,
  action: Parameters<typeof lessonPlanDetail>[0]["action"],
) =>
  buildAuditEntry({
    institutionId: actor.institutionId,
    eventType:
      action === "reviewed" || action === "returned"
        ? "lesson_plan_review"
        : "lesson_plan_edit",
    detail: lessonPlanDetail({ ...plan, action }),
    targetUid: planId,
    targetName: plan.title,
    performedBy: actor.uid,
    performedByName: actor.name,
  });

const planRef = (actor: PlanActor, planId: string) =>
  institutionDoc(actor.institutionId, "lessonPlans", planId);
const bodyRef = (actor: PlanActor, planId: string, docId = "current") =>
  institutionSubdoc(actor.institutionId, "lessonPlans", planId, "body", docId);

/** Creates a new plan as a draft, with its body, and returns its id. */
async function createLessonPlan(
  actor: PlanActor,
  values: PlanFormValues,
  names: PlanNames,
  copiedFrom: string | undefined,
): Promise<string> {
  const ref = doc(institutionCollection(actor.institutionId, "lessonPlans"));
  const scope = planScopeFields(values, names);
  const batch = writeBatch(db);
  batch.set(ref, {
    institutionId: actor.institutionId,
    ...scope,
    status: "draft",
    teacherId: actor.uid,
    teacherName: actor.name,
    teacherRole: actor.role,
    ...(actor.departmentId && actor.role !== "institution_admin"
      ? { departmentId: actor.departmentId }
      : {}),
    attachments: [],
    attachmentIds: [],
    hasReflection: false,
    ...(copiedFrom ? { copiedFrom } : {}),
    createdBy: actor.uid,
    createdByRole: actor.role,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  batch.set(bodyRef(actor, ref.id), {
    ...planBodyFields(values),
    updatedAt: serverTimestamp(),
  });
  batch.set(
    doc(institutionCollection(actor.institutionId, "audit_log")),
    auditFor(actor, ref.id, scope, "created"),
  );
  await batch.commit();
  return ref.id;
}

/**
 * Saves an edit to a draft or returned plan, and optionally moves it on: Submitted (a teacher) or Ready (an admin).
 * The owner and review fields are never sent, so the rules' frozen fields stay as they are.
 */
async function updateLessonPlan(
  actor: PlanActor,
  planId: string,
  values: PlanFormValues,
  names: PlanNames,
  next: Extract<LessonPlanStatus, "submitted" | "ready"> | null,
): Promise<void> {
  const scope = planScopeFields(values, names);
  const batch = writeBatch(db);
  batch.update(planRef(actor, planId), {
    ...scope,
    updatedAt: serverTimestamp(),
    ...(next === "submitted"
      ? { status: "submitted", submittedAt: serverTimestamp() }
      : {}),
    ...(next === "ready" ? { status: "ready" } : {}),
  });
  batch.set(bodyRef(actor, planId), {
    ...planBodyFields(values),
    updatedAt: serverTimestamp(),
  });
  const action =
    next === "submitted"
      ? "submitted"
      : next === "ready"
        ? "marked ready"
        : "updated";
  batch.set(
    doc(institutionCollection(actor.institutionId, "audit_log")),
    auditFor(actor, planId, scope, action),
  );
  await batch.commit();
}

/** Moves a saved draft or returned plan on without other changes: Submitted (a teacher) or Ready (an admin). */
export async function advanceLessonPlan(
  actor: PlanActor,
  planId: string,
  plan: Audited,
  next: Extract<LessonPlanStatus, "submitted" | "ready">,
): Promise<void> {
  const batch = writeBatch(db);
  batch.update(planRef(actor, planId), {
    status: next,
    updatedAt: serverTimestamp(),
    ...(next === "submitted" ? { submittedAt: serverTimestamp() } : {}),
  });
  batch.set(
    doc(institutionCollection(actor.institutionId, "audit_log")),
    auditFor(
      actor,
      planId,
      plan,
      next === "submitted" ? "submitted" : "marked ready",
    ),
  );
  await batch.commit();
}

/**
 * The editor's save: a new plan is created as a draft and then moved on if asked, an existing one is updated (and moved
 * on in the same write). Returns the plan's id.
 */
export async function saveLessonPlan(
  actor: PlanActor,
  planId: string | undefined,
  values: PlanFormValues,
  names: PlanNames,
  next: Extract<LessonPlanStatus, "submitted" | "ready"> | null,
  copiedFrom?: string,
): Promise<string> {
  if (planId) {
    await updateLessonPlan(actor, planId, values, names, next);
    return planId;
  }
  const id = await createLessonPlan(actor, values, names, copiedFrom);
  if (next) {
    const plan = {
      title: values.title.trim(),
      classNames: Object.values(names.classNames),
      subjectName: names.subjectName,
    };
    await advanceLessonPlan(actor, id, plan, next);
  }
  return id;
}

/**
 * A reviewer's decision on a submitted plan: Reviewed, with an optional note, or Returned, with the comment the author
 * needs to fix it (the rules refuse a return without one). An empty note clears an earlier return's comment.
 */
export async function reviewLessonPlan(
  actor: PlanActor,
  planId: string,
  plan: Audited,
  decision: "reviewed" | "returned",
  comment: string,
): Promise<void> {
  const note = comment.trim();
  const batch = writeBatch(db);
  batch.update(planRef(actor, planId), {
    status: decision,
    reviewComment: note || deleteField(),
    reviewedBy: actor.uid,
    reviewedByName: actor.name,
    reviewedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  batch.set(
    doc(institutionCollection(actor.institutionId, "audit_log")),
    auditFor(actor, planId, plan, decision),
  );
  await batch.commit();
}

/** Firestore's batch limit, less one write for the audit entry. */
const CONFIRM_BATCH = 499;

/**
 * An admin confirms that possibly outdated plans are still current (O5): only the three confirmation fields change, so
 * content, status and updatedAt stay. One write per plan, in batches, each with one audit entry. Returns how many
 * were confirmed.
 */
export async function confirmLessonPlansCurrent(
  actor: PlanActor,
  planIds: readonly string[],
): Promise<number> {
  for (let i = 0; i < planIds.length; i += CONFIRM_BATCH) {
    const ids = planIds.slice(i, i + CONFIRM_BATCH);
    const batch = writeBatch(db);
    for (const id of ids)
      batch.update(planRef(actor, id), {
        confirmedCurrentBy: actor.uid,
        confirmedCurrentByName: actor.name,
        confirmedCurrentAt: serverTimestamp(),
      });
    batch.set(
      doc(institutionCollection(actor.institutionId, "audit_log")),
      buildAuditEntry({
        institutionId: actor.institutionId,
        eventType: "lesson_plan_edit",
        detail: `Confirmed ${ids.length} lesson plan${ids.length === 1 ? "" : "s"} still current`,
        targetUid: ids[0],
        targetName: `${ids.length} lesson plans`,
        performedBy: actor.uid,
        performedByName: actor.name,
      }),
    );
    await batch.commit();
  }
  return planIds.length;
}

/** Takes a submitted plan back to Draft before it is reviewed. */
export async function withdrawLessonPlan(
  actor: PlanActor,
  planId: string,
  plan: Audited,
): Promise<void> {
  const batch = writeBatch(db);
  batch.update(planRef(actor, planId), {
    status: "draft",
    submittedAt: deleteField(),
    updatedAt: serverTimestamp(),
  });
  batch.set(
    doc(institutionCollection(actor.institutionId, "audit_log")),
    auditFor(actor, planId, plan, "withdrawn"),
  );
  await batch.commit();
}

/**
 * Deletes a plan with its body, reflection and file documents in one batch, then any large files it held. A plan with
 * no files skips listing them, saving a read.
 */
export async function deleteLessonPlan(
  actor: PlanActor,
  planId: string,
  plan: Audited & { attachmentIds: readonly string[] },
): Promise<void> {
  const files =
    plan.attachmentIds.length > 0
      ? await recordFileDocs(actor.institutionId, "lessonPlans", planId)
      : [];
  const batch = writeBatch(db);
  for (const docId of ["current", "reflection"])
    batch.delete(bodyRef(actor, planId, docId));
  for (const f of files)
    batch.delete(
      institutionSubdoc(
        actor.institutionId,
        "lessonPlans",
        planId,
        "attachment",
        f.id,
      ),
    );
  batch.delete(planRef(actor, planId));
  batch.set(
    doc(institutionCollection(actor.institutionId, "audit_log")),
    auditFor(actor, planId, plan, "deleted"),
  );
  await batch.commit();
  void deleteBlobs(
    actor.institutionId,
    files.flatMap((f) => (f.blobKey ? [f.blobKey] : [])),
  );
}
