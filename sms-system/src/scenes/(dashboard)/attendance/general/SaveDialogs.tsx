import DialogShell from '@/components/DialogShell';
import {
  DIALOG_ACTIONS_CLS,
  DIALOG_PRIMARY_CLS,
  DIALOG_PRIMARY_STYLE,
  DIALOG_SECONDARY_CLS,
  DIALOG_TEXT_CLS,
} from '@/components/dialogStyles';
import MissingStudentsList from '@/components/attendance/MissingStudentsList';
import { missingBySession, type SessionMissing } from '@/lib/attendanceMissing';
import type { AttendanceState } from '@/lib/attendanceStates';
import { formatDateLabel, type Session, type StudentRow } from '@/lib/generalAttendanceLogic';

// The two confirmations before saving registers that still have unmarked students: one session, and Save All.
// Both are shared dialogs (components/DialogShell.tsx): above everything, Escape and the X cancel, Cancel gets focus.
export function SaveDialogs({
  confirmDialogOpen,
  setConfirmDialogOpen,
  setSaveAttempted,
  setSaveError,
  commitSave,
  activeDate,
  activeSession,
  students,
  effectiveRecord,
  saveAllConfirmOpen,
  setSaveAllConfirmOpen,
  saveAllMissing,
  setSaveAllMissing,
  saveAllPending,
  setSaveAllPending,
  commitSaveAll,
}: {
  confirmDialogOpen: boolean;
  setConfirmDialogOpen: (open: boolean) => void;
  setSaveAttempted: (attempted: boolean) => void;
  setSaveError: (message: string | null) => void;
  commitSave: (dateISO: string, session: Session) => Promise<void>;
  activeDate: string;
  activeSession: Session;
  students: StudentRow[];
  effectiveRecord: (dateISO: string, session: Session, studentUid: string) => { state: AttendanceState; reason?: string } | undefined;
  saveAllConfirmOpen: boolean;
  setSaveAllConfirmOpen: (open: boolean) => void;
  saveAllMissing: SessionMissing[];
  setSaveAllMissing: (missing: SessionMissing[]) => void;
  saveAllPending: { dateISO: string; session: Session }[];
  setSaveAllPending: (pending: { dateISO: string; session: Session }[]) => void;
  commitSaveAll: (sessions: { dateISO: string; session: Session }[]) => Promise<void>;
}) {
  const cancelSave = () => { setConfirmDialogOpen(false); setSaveAttempted(false); setSaveError(null); };
  const cancelSaveAll = () => { setSaveAllConfirmOpen(false); setSaveAllPending([]); setSaveAllMissing([]); };
  return (
    <>
      {confirmDialogOpen && (
        <DialogShell title="Confirm Save" onClose={cancelSave}>
          <p className={DIALOG_TEXT_CLS}>
            Some students still have no attendance state. They will not be counted in any attendance total. Save anyway?
          </p>
          <MissingStudentsList
            groups={missingBySession(students, [
              {
                label: `${activeSession} ${formatDateLabel(activeDate)}`,
                hasRecord: (uid) => !!effectiveRecord(activeDate, activeSession, uid),
              },
            ])}
          />
          <div className={DIALOG_ACTIONS_CLS}>
            <button type="button" onClick={cancelSave} className={DIALOG_SECONDARY_CLS}>
              Cancel
            </button>
            <button
              type="button"
              onClick={() => { setConfirmDialogOpen(false); commitSave(activeDate, activeSession); }}
              className={DIALOG_PRIMARY_CLS}
              style={DIALOG_PRIMARY_STYLE}
            >
              Save anyway
            </button>
          </div>
        </DialogShell>
      )}

      {/* Save All lists every partially filled session, unlike the single-session dialog above. */}
      {saveAllConfirmOpen && (
        <DialogShell title="Confirm Save All" onClose={cancelSaveAll}>
          <p className={DIALOG_TEXT_CLS}>
            {saveAllMissing.length} session{saveAllMissing.length === 1 ? '' : 's'} still have
            some students with no attendance state — these students won&apos;t be counted in any attendance total:
          </p>
          <MissingStudentsList groups={saveAllMissing} />
          <p className={DIALOG_TEXT_CLS}>
            Save all {saveAllPending.length} populated session{saveAllPending.length === 1 ? '' : 's'} anyway?
          </p>
          <div className={DIALOG_ACTIONS_CLS}>
            <button type="button" onClick={cancelSaveAll} className={DIALOG_SECONDARY_CLS}>
              Cancel
            </button>
            <button
              type="button"
              onClick={() => { setSaveAllConfirmOpen(false); void commitSaveAll(saveAllPending); }}
              className={DIALOG_PRIMARY_CLS}
              style={DIALOG_PRIMARY_STYLE}
            >
              Save All Anyway
            </button>
          </div>
        </DialogShell>
      )}
    </>
  );
}
