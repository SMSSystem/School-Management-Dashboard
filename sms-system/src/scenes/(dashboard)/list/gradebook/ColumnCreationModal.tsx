import { useState } from 'react';
import DialogShell from '@/components/DialogShell';
import {
  DIALOG_ACTIONS_CLS,
  DIALOG_PRIMARY_CLS,
  DIALOG_PRIMARY_STYLE,
  DIALOG_SECONDARY_CLS,
} from '@/components/dialogStyles';
import { GRADEBOOK_COLUMN_TOUR_HOST } from '@/lib/useTourSteps';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { columnSchema, type ColumnFormData } from './columnSchema';
import { addDoc, serverTimestamp } from 'firebase/firestore';
import type { GradebookColumnDocument } from '@/lib/firebase';
import { institutionSubcollection } from '@/lib/paths';

type Props = {
  gradebookId: string;
  institutionId: string;
  subjectId: string;
  userId: string;
  existingWeightTotal: number;
  existingColumnCount: number;
  onCreated: (col: GradebookColumnDocument & { id: string }) => void;
  onClose: () => void;
};

const ColumnCreationModal = ({
  gradebookId,
  institutionId,
  subjectId,
  userId,
  existingWeightTotal,
  existingColumnCount,
  onCreated,
  onClose,
}: Props) => {
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    watch,
    formState: { errors },
  } = useForm<ColumnFormData>({ resolver: zodResolver(columnSchema) });

  const watchedWeight = Number(watch('columnWeight') ?? 0);
  const remaining = 100 - existingWeightTotal;
  const wouldExceed = watchedWeight + existingWeightTotal > 100;

  const onSubmit = handleSubmit(async (data) => {
    if (submitting) return;
    setSubmitting(true);
    setSubmitError(null);
    try {
      const colPayload = {
        label: data.label,
        assessmentType: data.assessmentType,
        maxScore: data.maxScore,
        columnWeight: data.columnWeight,
        order: existingColumnCount + 1,
        ...(data.date ? { date: data.date } : {}),
        institutionId,
        subjectId,
        createdBy: userId,
        createdAt: serverTimestamp(),
      };
      const ref = await addDoc(
        institutionSubcollection(institutionId, 'gradebooks', gradebookId, 'columns'),
        colPayload,
      );
      onCreated({ id: ref.id, ...colPayload } as GradebookColumnDocument & { id: string });
      onClose();
    } catch (err) {
      console.error('ColumnCreationModal error:', err);
      setSubmitError('Failed to create column. Please try again.');
    } finally {
      setSubmitting(false);
    }
  });

  // The shared dialog (components/DialogShell.tsx): Escape and the X cancel, except while the column is created, and
  // the focus starts on Label. The gradebook tour draws its card for these fields into the dialog's tour layer
  // (lib/useTourSteps.ts GRADEBOOK_COLUMN_TOUR_HOST), so the card sits above the dialog.
  return (
    <DialogShell
      title="Add column"
      onClose={onClose}
      busy={submitting}
      tourHostId={GRADEBOOK_COLUMN_TOUR_HOST}
    >
        <form className="flex flex-col gap-4" onSubmit={onSubmit}>

          {/* Label */}
          <div id="tour-columnmodal-label" className="flex flex-col gap-1">
            <label htmlFor="column-label" className="text-xs text-gray-600 dark:text-gray-300">Label</label>
            <input
              id="column-label"
              type="text"
              autoComplete="off"
              {...register('label')}
              placeholder="e.g. Week 3 Test"
              className="ring-[1.5px] ring-gray-300 p-2 rounded-md text-sm dark:ring-gray-600 dark:bg-gray-900 dark:text-gray-100"
            />
            {errors.label && <p className="text-xs text-red-700 dark:text-red-400">{errors.label.message}</p>}
          </div>

          {/* Type */}
          <div id="tour-columnmodal-type" className="flex flex-col gap-1">
            <label htmlFor="column-type" className="text-xs text-gray-600 dark:text-gray-300">Type</label>
            <select
              id="column-type"
              {...register('assessmentType')}
              className="ring-[1.5px] ring-gray-300 p-2 rounded-md text-sm dark:ring-gray-600 dark:bg-gray-900 dark:text-gray-100 cursor-pointer"
            >
              <option value="">Select type</option>
              <option value="coursework">Coursework</option>
              <option value="exam">Exam</option>
            </select>
            {errors.assessmentType && (
              <p className="text-xs text-red-700 dark:text-red-400">{errors.assessmentType.message}</p>
            )}
          </div>

          {/* Max Score */}
          <div id="tour-columnmodal-maxscore" className="flex flex-col gap-1">
            <label htmlFor="column-maxscore" className="text-xs text-gray-600 dark:text-gray-300">Max Score</label>
            <input
              id="column-maxscore"
              type="number"
              {...register('maxScore', { valueAsNumber: true })}
              min={1}
              className="ring-[1.5px] ring-gray-300 p-2 rounded-md text-sm dark:ring-gray-600 dark:bg-gray-900 dark:text-gray-100"
            />
            {errors.maxScore && <p className="text-xs text-red-700 dark:text-red-400">{errors.maxScore.message}</p>}
          </div>

          {/* Weight */}
          <div id="tour-columnmodal-weight" className="flex flex-col gap-1">
            <label htmlFor="column-weight" className="text-xs text-gray-600 dark:text-gray-300">Weight (%)</label>
            <input
              id="column-weight"
              type="number"
              {...register('columnWeight', { valueAsNumber: true })}
              min={0}
              max={100}
              className="ring-[1.5px] ring-gray-300 p-2 rounded-md text-sm dark:ring-gray-600 dark:bg-gray-900 dark:text-gray-100"
            />
            {errors.columnWeight && (
              <p className="text-xs text-red-700 dark:text-red-400">{errors.columnWeight.message}</p>
            )}
            <p className={`text-xs ${wouldExceed ? 'text-red-700 dark:text-red-400' : 'text-gray-600 dark:text-gray-400'}`}>
              Remaining: {remaining}%
              {wouldExceed ? ' — weight total would exceed 100%' : ''}
            </p>
          </div>

          {/* Date (optional) */}
          <div id="tour-columnmodal-date" className="flex flex-col gap-1">
            <label htmlFor="column-date" className="text-xs text-gray-600 dark:text-gray-300">Date (optional)</label>
            <input
              id="column-date"
              type="date"
              {...register('date')}
              className="ring-[1.5px] ring-gray-300 p-2 rounded-md text-sm dark:ring-gray-600 dark:bg-gray-900 dark:text-gray-100"
            />
          </div>

          {submitError && <p role="alert" className="text-xs text-red-700 dark:text-red-400">{submitError}</p>}

          <div className={DIALOG_ACTIONS_CLS}>
            <button type="button" onClick={onClose} disabled={submitting} className={DIALOG_SECONDARY_CLS}>
              Cancel
            </button>
            <button type="submit" disabled={submitting} className={DIALOG_PRIMARY_CLS} style={DIALOG_PRIMARY_STYLE}>
              {submitting ? 'Creating…' : 'Add Column'}
            </button>
          </div>
        </form>
    </DialogShell>
  );
};

export default ColumnCreationModal;
