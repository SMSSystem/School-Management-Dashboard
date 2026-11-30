import DialogShell from '@/components/DialogShell';
import {
  DIALOG_ACTIONS_CLS,
  DIALOG_PRIMARY_CLS,
  DIALOG_PRIMARY_STYLE,
  DIALOG_SECONDARY_CLS,
  DIALOG_TEXT_CLS,
} from '@/components/dialogStyles';
import MissingStudentsList from '@/components/attendance/MissingStudentsList';
import { missingBySession } from '@/lib/attendanceMissing';
import { formatDateLabel, type StudentRow } from '@/lib/generalAttendanceLogic';

// "Some students still have no attendance state. Save anyway?" for the date being saved, in the shared dialog
// (components/DialogShell.tsx): Escape and the X cancel, as Cancel does.
export function ConfirmSaveDialog({
  enrolledStudents,
  activeSaveDate,
  effectiveRecord,
  setConfirmDialogOpen,
  setSaveAttempted,
  setSaveError,
  commitSave,
}: {
  enrolledStudents: StudentRow[];
  activeSaveDate: string;
  effectiveRecord: (dateISO: string, studentUid: string) => { state: string; reason?: string } | undefined;
  setConfirmDialogOpen: (open: boolean) => void;
  setSaveAttempted: (attempted: boolean) => void;
  setSaveError: (error: string | null) => void;
  commitSave: (dateISO: string) => Promise<void>;
}) {
  const cancel = () => {
    setConfirmDialogOpen(false);
    setSaveAttempted(false);
    setSaveError(null);
  };
  return (
    <DialogShell title="Confirm Save" onClose={cancel}>
      <p className={DIALOG_TEXT_CLS}>
        Some students still have no attendance state. They will not be counted in any attendance total. Save anyway?
      </p>
      <MissingStudentsList
        groups={missingBySession(enrolledStudents, [
          {
            label: formatDateLabel(activeSaveDate),
            hasRecord: (uid) => !!effectiveRecord(activeSaveDate, uid),
          },
        ])}
      />
      <div className={DIALOG_ACTIONS_CLS}>
        <button type="button" onClick={cancel} className={DIALOG_SECONDARY_CLS}>
          Cancel
        </button>
        <button
          type="button"
          onClick={() => {
            setConfirmDialogOpen(false);
            commitSave(activeSaveDate);
          }}
          className={DIALOG_PRIMARY_CLS}
          style={DIALOG_PRIMARY_STYLE}
        >
          Save anyway
        </button>
      </div>
    </DialogShell>
  );
}
