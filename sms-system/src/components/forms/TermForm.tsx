import { useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "@/lib/zod";
import { addDoc, updateDoc } from "firebase/firestore";
import { useAuth } from "@/lib/AuthContext";
import { institutionCollection, institutionDoc } from "@/lib/paths";
import { DATA_MODE } from "@/lib/data";
import InputField from "../InputField";
import { validateTermDates } from "@/lib/assignmentDates";
import { useTermDateSave } from "@/hooks/useTermDateSave";
import { TermEditNotice } from "../terms/TermEditNotice";
import { useBlockTermSave } from "@/hooks/useBlockTermSave";
import { BlockDatesRefusals } from "../terms/BlockDatesRefusals";

const schema = z
  .object({
    name: z.string().min(1, "Name is required.").max(100),
    startDate: z.string().min(1, "Start date is required."),
    endDate: z.string().min(1, "End date is required."),
    status: z.enum(["upcoming", "active", "completed"]),
  })
  // The shared term-date check (SUBMISSION_FILES_SPEC.md S13); the rules enforce the same.
  .superRefine((val, ctx) => {
    const problem = validateTermDates(val.startDate, val.endDate);
    if (problem) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["endDate"], message: problem });
  });

type Inputs = z.infer<typeof schema>;
type FormData = Partial<Record<string, string | number | readonly string[] | undefined>>;

function submitLabel(saving: boolean, type: "create" | "update", confirming: boolean): string {
  if (saving) return "Saving…";
  if (type === "create") return "Create";
  return confirming ? "Confirm and save" : "Update";
}

/** The term's saved dates, from the row the form was opened with. */
function savedDates(data: FormData | undefined): { startDate?: string; endDate?: string } {
  return { startDate: data?.startDate as string | undefined, endDate: data?.endDate as string | undefined };
}

const TermForm = ({
  type,
  data,
  onClose,
}: {
  type: "create" | "update";
  data?: FormData;
  onClose?: () => void;
}) => {
  const { institutionId } = useAuth();
  const [submitError, setSubmitError] = useState<string | null>(null);
  // New dates move or strand the term's assignments only after a second Save (S24, S25): useTermDateSave.ts.
  const termSave = useTermDateSave(institutionId);
  // A custom time block's term saves with its year doc (SESSION_CHANGES_SPEC.md 6.1): useBlockTermSave.ts.
  const blockSave = useBlockTermSave(type === "update" ? (data?.id as string | undefined) : undefined);
  const saving = blockSave.block ? blockSave : termSave;

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<Inputs>({
    resolver: zodResolver(schema),
  });

  const onSubmit = handleSubmit(async (formData) => {
    setSubmitError(null);
    if (!institutionId) return;
    try {
      if (type === "create") {
        await addDoc(institutionCollection(institutionId, "terms"), {
          ...formData,
          institutionId,
        });
      } else {
        const id = data?.id;
        if (DATA_MODE !== "live") return;
        if (!id) return;
        // A block's status follows its dates (termStatusFor), as when it was made.
        const saved = blockSave.block
          ? await blockSave.save(formData)
          : await termSave.save({
              termId: String(id),
              original: savedDates(data),
              next: { startDate: formData.startDate, endDate: formData.endDate },
              saveTerm: () => updateDoc(institutionDoc(institutionId, "terms", String(id)), { ...formData }),
            });
        if (!saved) return;
      }
      onClose?.();
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : "Failed to save term.");
    }
  });

  return (
    <form className="flex flex-col gap-8" onSubmit={onSubmit}>
      <h1 className="text-xl font-semibold">
        {type === "create" ? "Create a new term" : "Edit term"}
      </h1>
      <div className="flex justify-between flex-wrap gap-4">
        <InputField
          label="Term Name"
          name="name"
          defaultValue={data?.name}
          register={register}
          error={errors.name}
        />
        <InputField
          label="Start Date"
          name="startDate"
          type="date"
          defaultValue={data?.startDate}
          register={register}
          error={errors.startDate}
        />
        <InputField
          label="End Date"
          name="endDate"
          type="date"
          defaultValue={data?.endDate}
          register={register}
          error={errors.endDate}
        />
        <div className="flex flex-col gap-2 w-full md:w-1/4">
          <label className="text-xs text-gray-500 dark:text-gray-300">Status</label>
          <select
            className="ring-[1.5px] ring-gray-300 p-2 rounded-md text-sm w-full dark:ring-gray-600 dark:bg-gray-900 dark:text-gray-100"
            {...register("status")}
            defaultValue={data?.status}
          >
            <option value="upcoming">Upcoming</option>
            <option value="active">Active</option>
            <option value="completed">Completed</option>
          </select>
          {errors.status?.message && (
            <p className="text-xs text-red-400">{errors.status.message.toString()}</p>
          )}
        </div>
      </div>
      <BlockDatesRefusals lines={blockSave.refusals} />
      {saving.notice && <TermEditNotice lines={saving.notice} />}
      {(submitError || saving.error) && (
        <p className="text-xs text-red-400">{submitError ?? saving.error}</p>
      )}
      <button
        className="bg-blue-400 text-white p-2 rounded-md disabled:opacity-50"
        disabled={isSubmitting}
      >
        {submitLabel(isSubmitting, type, saving.confirming)}
      </button>
    </form>
  );
};

export default TermForm;
