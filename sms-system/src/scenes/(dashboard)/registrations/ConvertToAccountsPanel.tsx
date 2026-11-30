import { useRef, useState } from "react";
import { updateDoc } from "firebase/firestore";
import type { EnrollmentRegistrationDocument } from "@/lib/firebase";
import { useAuth } from "@/lib/AuthContext";
import { institutionDoc } from "@/lib/paths";
import { linkParent } from "@/lib/studentDetailSave";
import { formatPhone } from "@/lib/phone";
import AdminCreateUserForm from "@/components/forms/AdminCreateUserForm";
import DialogShell from "@/components/DialogShell";
import {
  DIALOG_ACTIONS_CLS,
  DIALOG_PRIMARY_CLS,
  DIALOG_PRIMARY_STYLE,
  DIALOG_SECONDARY_CLS,
  DIALOG_TEXT_CLS,
} from "@/components/dialogStyles";
import { logRegistrationAudit } from "./registrationAudit";

type Registration = EnrollmentRegistrationDocument & { id: string };
type StepKind = "student" | "mother" | "father";

const CONVERTED_FIELD: Record<StepKind, "convertedStudentUid" | "convertedMotherUid" | "convertedFatherUid"> = {
  student: "convertedStudentUid",
  mother: "convertedMotherUid",
  father: "convertedFatherUid",
};

export default function ConvertToAccountsPanel({
  registration,
  institutionId,
  onClose,
  onConverted,
}: {
  registration: Registration;
  institutionId: string;
  onClose: () => void;
  onConverted: () => void;
}) {
  const { user, displayName } = useAuth();
  const [checked, setChecked] = useState<Record<StepKind, boolean>>({
    student: !registration.convertedStudentUid,
    mother: !!registration.mother && !registration.convertedMotherUid,
    father: !!registration.father && !registration.convertedFatherUid,
  });
  const [started, setStarted] = useState(false);
  // Only ever passed forward into the next step's closure, never rendered —
  // a ref avoids an extra render per step for a value nothing in JSX reads
  // (STUDENT_REGISTRATION_FORM_CODE_REVIEW_FINDINGS.md #22).
  const uidsRef = useRef<Partial<Record<StepKind, string>>>({});
  const [stepIndex, setStepIndex] = useState(0);
  const [saving, setSaving] = useState(false);
  // An account being created inside AdminCreateUserForm (it reports it), so the dialog can't close halfway through.
  const [formBusy, setFormBusy] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  // Kept so "Retry" can re-attempt the exact same step without going back
  // through AdminCreateUserForm — the Firebase Auth account for this step
  // was already created successfully by the time persistStep runs; retrying
  // AdminCreateUserForm itself would just fail with "email already in use."
  const [lastAttempt, setLastAttempt] = useState<{
    kind: StepKind;
    uid: string;
    nextUids: Partial<Record<StepKind, string>>;
  } | null>(null);

  const steps: StepKind[] = (["student", "mother", "father"] as StepKind[]).filter((k) => checked[k]);
  const currentStep = steps[stepIndex];
  const studentName = `${registration.student.firstName} ${registration.student.lastName}`;

  // Persists each step immediately, rather than batching every checked step
  // into a single write at the very end — so that cancelling partway through
  // a multi-account conversion doesn't strand an already-created Firebase
  // Auth/Firestore account with no record of it on the registration
  // document (which would otherwise make the checklist re-offer "Create
  // student account" on reopen, and fail with "email already in use").
  //
  // Every write here is safe to retry from scratch: the link uses a
  // deterministic doc ID (overwrite, not append), updateDoc sets fixed
  // values from closure state (not incrementing anything), and the audit
  // log write is last, so it's only ever attempted once the writes before
  // it have actually succeeded. The student_parents link and the
  // enrollmentRegistrations update have no ordering dependency on each
  // other, so they run concurrently — but the audit log deliberately stays
  // last and sequential (not folded into the same Promise.all), since
  // logging "converted" before confirming both writes actually landed would
  // risk a misleading — or, on retry, duplicate — audit entry
  // (STUDENT_REGISTRATION_FORM_CODE_REVIEW_FINDINGS.md #21).
  const persistStep = async (kind: StepKind, uid: string, nextUids: Partial<Record<StepKind, string>>) => {
    const studentUid = kind === "student" ? uid : (nextUids.student ?? registration.convertedStudentUid);

    await Promise.all([
      kind !== "student" && studentUid
        ? linkParent({ parentId: uid, studentId: studentUid, institutionId, relationship: kind, uid: user?.uid ?? "" })
        : Promise.resolve(),
      updateDoc(institutionDoc(institutionId, "enrollmentRegistrations", registration.id), {
        [CONVERTED_FIELD[kind]]: uid,
        ...(studentUid && { status: "converted" }),
      }),
    ]);

    if (user) {
      const detail =
        kind === "student"
          ? "Created student account during registration conversion"
          : `Created ${kind}'s account during registration conversion${studentUid ? " and linked as parent" : ""}`;
      await logRegistrationAudit(institutionId, registration.id, studentName, detail, user.uid, displayName ?? "");
    }
  };

  const attemptStep = async (kind: StepKind, uid: string, nextUids: Partial<Record<StepKind, string>>) => {
    setSaving(true);
    setSaveError(null);
    try {
      await persistStep(kind, uid, nextUids);
      if (stepIndex + 1 < steps.length) {
        setStepIndex((i) => i + 1);
      } else {
        onConverted();
      }
    } catch {
      setSaveError(
        "Something went wrong saving this step. The account was already created — retrying will not create it again.",
      );
    } finally {
      setSaving(false);
    }
  };

  const handleStepSuccess = (kind: StepKind) => (_name: string, uid: string) => {
    const nextUids = { ...uidsRef.current, [kind]: uid };
    uidsRef.current = nextUids;
    setLastAttempt({ kind, uid, nextUids });
    void attemptStep(kind, uid, nextUids);
  };

  const retry = () => {
    if (!lastAttempt) return;
    void attemptStep(lastAttempt.kind, lastAttempt.uid, lastAttempt.nextUids);
  };

  // One shared dialog (components/DialogShell.tsx) for every stage, so moving between them keeps the same dialog and
  // focus: choosing the accounts, a failed save, saving, and each account's form. It opens above the registration's
  // own dialog. Escape and the X cancel, except while an account is being created or a step is being saved.
  const stage = stageOf({ started, saveError, saving, currentStep });
  const title = {
    choose: "Convert to accounts",
    failed: "Couldn't save this step",
    saving: "Saving…",
    form: `Step ${stepIndex + 1} of ${steps.length}: create ${currentStep} account`,
  }[stage];

  return (
    <DialogShell title={title} onClose={onClose} busy={saving || formBusy} wide={stage === "form"}>
      {stage === "choose" && (
        <ChooseAccounts
          registration={registration}
          checked={checked}
          onToggle={(kind, on) => setChecked((c) => ({ ...c, [kind]: on }))}
          canContinue={steps.length > 0}
          onCancel={onClose}
          onContinue={() => setStarted(true)}
        />
      )}
      {stage === "failed" && <SaveFailed error={saveError ?? ""} onClose={onClose} onRetry={retry} />}
      {stage === "saving" && <p role="status" className={DIALOG_TEXT_CLS}>Saving…</p>}
      {stage === "form" && currentStep && (
        <AdminCreateUserForm
          key={currentStep}
          initialInstitutionId={institutionId}
          lockedRole={currentStep === "student" ? "student" : "parent"}
          initialValues={initialValuesFor(registration, currentStep)}
          initialPhotoDataUrl={currentStep === "student" ? registration.student.photoDataUrl : undefined}
          onSuccess={handleStepSuccess(currentStep)}
          onBusyChange={setFormBusy}
          hideHeading
        />
      )}
    </DialogShell>
  );
}

type Stage = "choose" | "failed" | "saving" | "form";

// Which stage the dialog shows: before Continue, the choice; then a failed save, a save in flight, or the next form.
function stageOf({
  started,
  saveError,
  saving,
  currentStep,
}: {
  started: boolean;
  saveError: string | null;
  saving: boolean;
  currentStep: StepKind | undefined;
}): Stage {
  if (!started) return "choose";
  if (saveError) return "failed";
  return saving || !currentStep ? "saving" : "form";
}

// The account form's prefill for a step: the student's own details, or the guardian's (phone masked like the
// dashboard forms; AdminCreateUserForm canonicalises it on save).
function initialValuesFor(registration: Registration, step: StepKind) {
  if (step === "student") {
    const { firstName, lastName, email, dateOfBirth, gender } = registration.student;
    return { firstName, lastName, email, dateOfBirth, gender };
  }
  const guardian = step === "mother" ? registration.mother : registration.father;
  if (!guardian) return undefined;
  return {
    firstName: guardian.firstName,
    lastName: guardian.lastName,
    email: guardian.email,
    phone: formatPhone(guardian.contact),
  };
}

const CHOICE_LABEL: Record<StepKind, string> = {
  student: "Create student account",
  mother: "Create mother's account",
  father: "Create father's account",
};

// The first stage: a checkbox for each account the registration can make (the student always; a parent when the
// registration names one), with the ones already made shown checked off and locked.
function ChooseAccounts({
  registration,
  checked,
  onToggle,
  canContinue,
  onCancel,
  onContinue,
}: {
  registration: Registration;
  checked: Record<StepKind, boolean>;
  onToggle: (kind: StepKind, on: boolean) => void;
  canContinue: boolean;
  onCancel: () => void;
  onContinue: () => void;
}) {
  const kinds = (["student", "mother", "father"] as StepKind[]).filter(
    (k) => k === "student" || !!registration[k],
  );
  return (
    <>
      <p className={DIALOG_TEXT_CLS}>Choose which accounts to create for this registration.</p>
      {kinds.map((kind) => {
        const done = !!registration[CONVERTED_FIELD[kind]];
        return (
          <label key={kind} className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={checked[kind]}
              disabled={done}
              onChange={(e) => onToggle(kind, e.target.checked)}
              className="accent-sky-700"
            />
            <span className="text-sm">
              {CHOICE_LABEL[kind]}
              {done && <span className="text-gray-600 dark:text-gray-400"> (already created)</span>}
            </span>
          </label>
        );
      })}
      <div className={`${DIALOG_ACTIONS_CLS} pt-2 border-t border-gray-100 dark:border-gray-700`}>
        <button type="button" onClick={onCancel} className={DIALOG_SECONDARY_CLS}>
          Cancel
        </button>
        <button
          type="button"
          onClick={onContinue}
          disabled={!canContinue}
          className={DIALOG_PRIMARY_CLS}
          style={DIALOG_PRIMARY_STYLE}
        >
          Continue
        </button>
      </div>
    </>
  );
}

// A step's save failed after its account was created: Retry saves the same step again (see attemptStep).
function SaveFailed({ error, onClose, onRetry }: { error: string; onClose: () => void; onRetry: () => void }) {
  return (
    <>
      <p role="alert" className="text-[0.875em] text-red-700 dark:text-red-400">{error}</p>
      <div className={`${DIALOG_ACTIONS_CLS} pt-2 border-t border-gray-100 dark:border-gray-700`}>
        <button type="button" onClick={onClose} className={DIALOG_SECONDARY_CLS}>
          Close
        </button>
        <button type="button" onClick={onRetry} className={DIALOG_PRIMARY_CLS} style={DIALOG_PRIMARY_STYLE}>
          Retry
        </button>
      </div>
    </>
  );
}
