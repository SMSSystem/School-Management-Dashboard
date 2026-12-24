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
import { TermStatusField } from "../terms/TermStatusField";

const schema = z
  .object({
    name: z.string().min(1, "Name is required.").max(100),
    startDate: z.string().min(1, "Start date is required."),
    endDate: z.string().min(1, "End date is required."),
    // Absent for a time block's term, whose status follows its dates (TermStatusField).
    status: z.enum(["upcoming", "active", "completed"]).optional(),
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
        <TermStatusField
          followsDates={!!blockSave.block}
          field={register("status")}
          defaultValue={data?.status as string | undefined}
          error={errors.status?.message?.toString()}
        />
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
