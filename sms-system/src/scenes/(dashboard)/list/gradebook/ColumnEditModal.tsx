import { useState } from 'react';
import DialogShell from '@/components/DialogShell';
import {
  DIALOG_PRIMARY_CLS,
  DIALOG_PRIMARY_STYLE,
  DIALOG_SECONDARY_CLS,
} from '@/components/dialogStyles';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { columnSchema, type ColumnFormData } from './columnSchema';
import type { GradebookColumnDocument } from '@/lib/firebase';
import { useDialogWrite } from '@/hooks/useDialogWrite';
import { ColumnOfflineNote } from './ColumnOfflineNote';

type PendingWarning = {
  field: 'assessmentType' | 'maxScore' | 'columnWeight';
  label: string;
  affectedCount: number;
};

type Props = {
  column: GradebookColumnDocument & { id: string };
  otherColumnsWeightTotal: number;
  affectedStudentCount: number;
  onSave: (colId: string, updates: Partial<GradebookColumnDocument>) => void;
  onClose: () => void;
  canDelete: boolean;
  onDelete: (colId: string) => Promise<void>;
  /** An online exam's column (EXAMS_IN_GRADEBOOK_SPEC.md EG15, EG19): no Delete, and its type and out-of are locked. */
  examColumn?: boolean;
  /** The column's exam was deleted (EG12): Delete is offered again; the type and out-of stay locked. */
  examDeleted?: boolean;
};

const ColumnEditModal = ({
  column,
  otherColumnsWeightTotal,
  affectedStudentCount,
  onSave,
  onClose,
  canDelete,
  onDelete,
  examColumn = false,
  examDeleted = false,
}: Props) => {
  const [pendingWarning, setPendingWarning] = useState<PendingWarning | null>(null);
  const [prevFieldValue, setPrevFieldValue] = useState<number | string | null>(null);
  const [deleteConfirming, setDeleteConfirming] = useState(false);
  const { saving: deleting, offline, locked, run } = useDialogWrite({
    pending: "The column's deletion isn't confirmed yet. Check the gradebook before trying again.",
    done: 'Column deleted.',
    failed: 'Failed to delete column. Please try again.',
  });
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors },
  } = useForm<ColumnFormData>({
    resolver: zodResolver(columnSchema),
    defaultValues: {
      label: column.label,
      assessmentType: column.assessmentType,
      maxScore: column.maxScore,
      columnWeight: column.columnWeight,
      date: column.date ?? '',
    },
  });

  const watchedWeight = Number(watch('columnWeight') ?? column.columnWeight);
  const totalWeight = otherColumnsWeightTotal + watchedWeight;
  const weightIsOff = Math.abs(totalWeight - 100) > 0.01;

  const handleTypeChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const newVal = e.target.value as 'coursework' | 'exam';
    if (newVal !== column.assessmentType && affectedStudentCount > 0) {
      setPrevFieldValue(watch('assessmentType'));
      setValue('assessmentType', newVal);
      setPendingWarning({ field: 'assessmentType', label: 'Type', affectedCount: affectedStudentCount });
    } else {
      setValue('assessmentType', newVal);
    }
  };

  const handleWeightChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const newVal = Number(e.target.value);
    if (newVal !== column.columnWeight && affectedStudentCount > 0 && pendingWarning === null) {
      setPrevFieldValue(watch('columnWeight'));
      setValue('columnWeight', newVal);
      setPendingWarning({ field: 'columnWeight', label: 'Weight', affectedCount: affectedStudentCount });
    } else {
      setValue('columnWeight', newVal);
    }
  };

  const handleMaxScoreBlur = (e: React.FocusEvent<HTMLInputElement>) => {
    const newVal = Number(e.target.value);
    if (newVal !== column.maxScore && affectedStudentCount > 0 && pendingWarning === null) {
      setPrevFieldValue(watch('maxScore'));
      setValue('maxScore', newVal);
      setPendingWarning({
        field: 'maxScore',
        label: 'Max Score',
        affectedCount: affectedStudentCount,
      });
    }
  };

  const confirmWarning = () => {
    setPendingWarning(null);
    setPrevFieldValue(null);
  };

  const cancelWarning = () => {
    if (pendingWarning && prevFieldValue !== null) {
      setValue(pendingWarning.field, prevFieldValue as never);
    }
    setPendingWarning(null);
    setPrevFieldValue(null);
  };

  const onSubmit = handleSubmit((data) => {
    onSave(column.id, {
      label: data.label,
      assessmentType: data.assessmentType,
      maxScore: data.maxScore,
      columnWeight: data.columnWeight,
      ...(data.date ? { date: data.date } : { date: undefined }),
    });
    onClose();
  });

  const handleConfirmDelete = async () => {
    if (offline) return;
    setDeleteError(null);
    const result = await run(() => onDelete(column.id));
    if (result === 'done') onClose();
    else if (result === 'failed') setDeleteError('Failed to delete column. Please try again.');
  };

  // The shared dialog (components/DialogShell.tsx): Escape and the X cancel, except while the column is deleted
  // with a connection (hooks/useDialogWrite.ts).
  return (
    <DialogShell title="Edit column" onClose={onClose} busy={locked}>
        <form className="flex flex-col gap-4" onSubmit={onSubmit}>

          {/* Edit warning panel */}
          {pendingWarning && (
            <div className="bg-amber-50 border border-amber-300 rounded-md p-3 dark:bg-amber-900/30 dark:border-amber-600">
              <p className="text-sm text-amber-800 dark:text-amber-300 mb-2">
                {pendingWarning.field === 'maxScore'
                  ? `Changing Max Score will update ${pendingWarning.affectedCount} existing score record(s). Existing scores will be proportionally scaled. Continue?`
                  : `Changing ${pendingWarning.label} will update ${pendingWarning.affectedCount} existing score record(s). Continue?`}
              </p>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={confirmWarning}
                  className="px-3 py-1 text-xs bg-amber-700 text-white rounded hover:bg-amber-800 cursor-pointer"
                >
                  Continue
                </button>
                <button
                  type="button"
                  onClick={cancelWarning}
                  className="px-3 py-1 text-xs bg-gray-200 rounded hover:bg-gray-300 dark:bg-gray-700 dark:hover:bg-gray-600 dark:text-gray-200 cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          {/* Delete confirmation panel */}
          {deleteConfirming && (
            <div className="bg-red-50 border border-red-300 rounded-md p-3 dark:bg-red-900/30 dark:border-red-600">
              <p className="text-sm text-red-800 dark:text-red-300 mb-2">
                Delete "{column.label}"?{' '}
                {affectedStudentCount > 0
                  ? `This will permanently delete ${affectedStudentCount} student score(s). `
                  : ''}
                This cannot be undone.
              </p>
              {deleteError && (
                <p role="alert" className="text-xs text-red-700 dark:text-red-400 mb-2">{deleteError}</p>
              )}
              <div className="mb-2 empty:hidden">
                <ColumnOfflineNote
                  offline={offline}
                  saving={deleting}
                  waiting="You're offline. Delete the column when you're back online."
                />
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={deleting || offline}
                  onClick={handleConfirmDelete}
                  className="px-3 py-1 text-xs bg-red-600 text-white rounded hover:bg-red-700 disabled:opacity-50 cursor-pointer"
                >
                  {deleting ? 'Deleting…' : 'Confirm Delete'}
                </button>
                <button
                  type="button"
                  disabled={deleting}
                  onClick={() => { setDeleteConfirming(false); setDeleteError(null); }}
                  className="px-3 py-1 text-xs bg-gray-200 rounded hover:bg-gray-300 dark:bg-gray-700 dark:hover:bg-gray-600 dark:text-gray-200 cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          {/* Label */}
          <div className="flex flex-col gap-1">
            <label htmlFor="edit-column-label" className="text-xs text-gray-600 dark:text-gray-300">Label</label>
            <input
              id="edit-column-label"
              type="text"
              autoComplete="off"
              {...register('label')}
              className="ring-[1.5px] ring-gray-300 p-2 rounded-md text-sm dark:ring-gray-600 dark:bg-gray-900 dark:text-gray-100"
            />
            {errors.label && <p className="text-xs text-red-700 dark:text-red-400">{errors.label.message}</p>}
          </div>

          {/* Type */}
          <div className="flex flex-col gap-1">
            <label htmlFor="edit-column-type" className="text-xs text-gray-600 dark:text-gray-300">Type</label>
            <select
              id="edit-column-type"
              value={watch('assessmentType')}
              onChange={handleTypeChange}
              disabled={examColumn}
              className="ring-[1.5px] ring-gray-300 p-2 rounded-md text-sm dark:ring-gray-600 dark:bg-gray-900 dark:text-gray-100 cursor-pointer"
            >
              <option value="coursework">Coursework</option>
              <option value="exam">Exam</option>
            </select>
            {errors.assessmentType && (
              <p className="text-xs text-red-700 dark:text-red-400">{errors.assessmentType.message}</p>
            )}
          </div>

          {/* Max Score */}
          <div className="flex flex-col gap-1">
            <label htmlFor="edit-column-maxscore" className="text-xs text-gray-600 dark:text-gray-300">Max Score</label>
            <input
              id="edit-column-maxscore"
              type="number"
              {...register('maxScore', { valueAsNumber: true })}
              min={1}
              readOnly={examColumn}
              aria-describedby={examColumn ? 'edit-column-exam-note' : undefined}
              onBlur={handleMaxScoreBlur}
              className="ring-[1.5px] ring-gray-300 p-2 rounded-md text-sm dark:ring-gray-600 dark:bg-gray-900 dark:text-gray-100"
            />
            {errors.maxScore && <p className="text-xs text-red-700 dark:text-red-400">{errors.maxScore.message}</p>}
            {examColumn && (
              <p id="edit-column-exam-note" className="text-xs text-gray-600 dark:text-gray-400">
                An online exam's scores fill this column, so its type and max score follow the exam.
              </p>
            )}
          </div>

          {/* Weight */}
          <div className="flex flex-col gap-1">
            <label htmlFor="edit-column-weight" className="text-xs text-gray-600 dark:text-gray-300">Weight (%)</label>
            <input
              id="edit-column-weight"
              type="number"
              min={0}
              max={100}
              value={watch('columnWeight') ?? column.columnWeight}
              onChange={handleWeightChange}
              className="ring-[1.5px] ring-gray-300 p-2 rounded-md text-sm dark:ring-gray-600 dark:bg-gray-900 dark:text-gray-100"
            />
            {errors.columnWeight && (
              <p className="text-xs text-red-700 dark:text-red-400">{errors.columnWeight.message}</p>
            )}
            <p className={`text-xs ${weightIsOff ? 'text-red-700 dark:text-red-400' : 'text-gray-600 dark:text-gray-400'}`}>
              Total: {totalWeight}%{weightIsOff ? ' — weight total is not 100%' : ''}
            </p>
          </div>

          {/* Date (optional) */}
          <div className="flex flex-col gap-1">
            <label htmlFor="edit-column-date" className="text-xs text-gray-600 dark:text-gray-300">Date (optional)</label>
            <input
              id="edit-column-date"
              type="date"
              {...register('date')}
              className="ring-[1.5px] ring-gray-300 p-2 rounded-md text-sm dark:ring-gray-600 dark:bg-gray-900 dark:text-gray-100"
            />
          </div>

          <div className="flex items-center justify-between mt-2">
            <DeleteSlot
              note={deleteNote(examColumn, examDeleted, canDelete)}
              disabled={pendingWarning !== null || deleteConfirming || deleting}
              onDelete={() => { setDeleteConfirming(true); setDeleteError(null); }}
            />
            <div className="flex gap-2">
              <button type="button" onClick={onClose} disabled={locked} className={DIALOG_SECONDARY_CLS}>
                Cancel
              </button>
              <button
                type="submit"
                disabled={pendingWarning !== null || deleteConfirming || deleting}
                className={DIALOG_PRIMARY_CLS}
                style={DIALOG_PRIMARY_STYLE}
              >
                Update
              </button>
            </div>
          </div>
        </form>
    </DialogShell>
  );
};

/**
 * What takes Delete's place (EXAMS_IN_GRADEBOOK_SPEC.md EG12, EG15): '' offers Delete, null leaves the slot empty, and
 * any other text explains why there is no Delete.
 */
function deleteNote(examColumn: boolean, examDeleted: boolean, canDelete: boolean): string | null {
  if (examColumn && !examDeleted) return "To remove this column, change the exam's Gradebook choice.";
  if (canDelete) return "";
  return examDeleted ? "Its exam was deleted. Ask an administrator to delete this column." : null;
}

function DeleteSlot({ note, disabled, onDelete }: { note: string | null; disabled: boolean; onDelete: () => void }) {
  if (note === null) return <div />;
  if (note) return <p className="text-xs text-gray-600 dark:text-gray-400 max-w-56">{note}</p>;
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onDelete}
      className="px-3 py-2 text-sm text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-900/20 rounded-md disabled:opacity-40 cursor-pointer"
    >
      Delete column
    </button>
  );
}

export default ColumnEditModal;
