import { AttendanceStateButton, STATE_CLASS } from '@/components/attendance/AttendanceStateButton';
import { ExcusedReasonPopover } from '@/components/attendance/ExcusedReasonPopover';
import type { DraftRecord } from '@/lib/attendanceDraft';
import type { AttendanceState } from '@/lib/attendanceStates';
import type { StudentRow } from '@/lib/generalAttendanceLogic';
import type { RegisterColumn, SessionRef } from '@/lib/sessions';
import type { SubjectAttendanceDoc } from '@/lib/subjectAttendanceLogic';
import { RegisterColumnHeader } from './RegisterColumnHeader';

/** A mark shown, not edited: for a viewer who can't write, and on a postponed or cancelled date. */
function SavedMark({ state }: { state: AttendanceState | null }) {
  return state ? (
    <span className={`inline-flex items-center justify-center w-8 h-8 rounded text-xs font-bold ${STATE_CLASS[state]}`}>
      {state}
    </span>
  ) : (
    <div className="w-8 h-8 rounded bg-gray-100 dark:bg-gray-800 mx-auto" />
  );
}

/**
 * A postponed or cancelled date: no cells, only the marks of a register saved after the change. The page passes no
 * state when another session now falls on the date, as the register is that session's.
 */
function AwayCell({ state }: { state: AttendanceState | null }) {
  return (
    <td className="px-1 py-2 text-center bg-gray-50 dark:bg-gray-800/40">
      {state && <SavedMark state={state} />}
    </td>
  );
}

// The register: one row per enrolled student, one column per date (RegisterColumnHeader.tsx), and a cell button (or
// just the saved mark when the viewer cannot write). A postponed or cancelled date has no cells; a register saved
// for it after the change (sent from the offline outbox) shows its marks read-only.
export function RegisterGrid({
  columns,
  enrolledStudents,
  today,
  savedDates,
  savedDocs,
  draft,
  viewOnly,
  fillPickerDate,
  setFillPickerDate,
  handleFillPick,
  saveAttempted,
  activeSaveDate,
  excusedPopover,
  setExcusedPopover,
  handleCellChange,
  handleReasonChange,
  onChangeSession,
}: {
  columns: RegisterColumn[];
  enrolledStudents: StudentRow[];
  today: string;
  savedDates: Set<string>;
  savedDocs: SubjectAttendanceDoc[];
  draft: Record<string, Record<string, DraftRecord>>;
  viewOnly: boolean;
  fillPickerDate: string | null;
  setFillPickerDate: (updater: string | null | ((prev: string | null) => string | null)) => void;
  handleFillPick: (dateISO: string, state: AttendanceState) => void;
  saveAttempted: boolean;
  activeSaveDate: string;
  excusedPopover: string | null;
  setExcusedPopover: (key: string | null) => void;
  handleCellChange: (dateISO: string, studentId: string, state: AttendanceState) => void;
  handleReasonChange: (dateISO: string, studentId: string, reason: string) => void;
  onChangeSession?: (ref: SessionRef) => void;
}) {
  return (
    <div className="overflow-x-auto rounded-lg border border-gray-200 dark:border-gray-700">
      <table className="w-full text-sm border-collapse">
        <thead className="bg-gray-50 dark:bg-gray-800">
          <tr>
            <th className="sticky left-0 bg-gray-50 dark:bg-gray-800 px-3 py-2 text-left font-medium text-gray-700 dark:text-gray-200 min-w-[140px]">
              Student
            </th>
            {columns.map((column) => (
              <RegisterColumnHeader
                key={`${column.kind}-${column.date}`}
                column={column}
                today={today}
                savedDates={savedDates}
                viewOnly={viewOnly}
                fillOpen={fillPickerDate === column.date}
                onToggleFill={() => setFillPickerDate((prev) => (prev === column.date ? null : column.date))}
                onFillPick={(state) => handleFillPick(column.date, state)}
                onCloseFill={() => setFillPickerDate(null)}
                onChangeSession={onChangeSession}
              />
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
          {enrolledStudents.map((student) => (
            <tr key={student.uid} className="bg-white dark:bg-gray-900 hover:bg-gray-50 dark:hover:bg-gray-800/50">
              <td className="sticky left-0 bg-white dark:bg-gray-900 px-3 py-2 text-gray-900 dark:text-gray-100 whitespace-nowrap">
                {student.name}
              </td>
              {columns.map((column) => {
                const dateISO = column.date;
                const savedDoc = savedDocs.find((d) => d.sessionDate === dateISO);
                const savedState = (savedDoc?.records[student.uid]?.state ?? null) as AttendanceState | null;
                if (column.kind === 'away')
                  return <AwayCell key={`away-${dateISO}`} state={column.shared ? null : savedState} />;
                const isFuture = dateISO > today;
                const cellDraft = draft[dateISO]?.[student.uid];
                const displayState = (cellDraft?.state ?? savedState) as AttendanceState | null;
                const popoverKey = `${student.uid}_${dateISO}`;
                const hasSaveError = saveAttempted && activeSaveDate === dateISO && !cellDraft && !savedState;

                return (
                  <td key={`session-${dateISO}`} className="px-1 py-2 text-center relative">
                    {viewOnly ? (
                      <SavedMark state={displayState} />
                    ) : (
                      <div className="relative inline-block">
                        <AttendanceStateButton
                          value={displayState}
                          onChange={(s) => handleCellChange(dateISO, student.uid, s)}
                          disabled={isFuture}
                          hasSaveError={hasSaveError}
                        />
                        {excusedPopover === popoverKey && (
                          <ExcusedReasonPopover
                            studentName={student.name}
                            reason={cellDraft?.reason ?? ''}
                            onReasonChange={(r) => handleReasonChange(dateISO, student.uid, r)}
                            onClose={() => setExcusedPopover(null)}
                          />
                        )}
                      </div>
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
