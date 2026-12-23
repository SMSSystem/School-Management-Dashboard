import { useState } from "react";
import { useParams } from "react-router-dom";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { useRegistrationDirectory } from "@/hooks/useRegistrationDirectory";
import {
  buildRegistrationDocument,
  buildSchema,
  resolveProgramme,
  type RegistrationDirectory,
  type RegistrationFormValues,
} from "@/lib/registrationFormLogic";
import { submitRegistration } from "@/lib/registrationFormSave";
import PublicPageShell from "@/components/PublicPageShell";
import PublicCard, { PUBLIC_PRIMARY_CLS } from "@/components/PublicCard";
import FieldError from "./FieldError";
import GuardianSection from "./GuardianSection";
import ProgrammeField from "./ProgrammeField";
import RegistrationReceived from "./RegistrationReceived";
import StudentFields from "./StudentFields";

// The line under the school's name: the academic year the registration is for (none in custom mode).
function registrationIntro(directory: RegistrationDirectory, isCustomMode: boolean): string {
  if (isCustomMode) return "Student Registration";
  return `Student Registration — ${directory.activeAcademicYearName ?? ""}`;
}

export default function StudentRegistrationFormPage() {
  const { institutionId } = useParams<{ institutionId: string }>();
  const { directory, isCustomMode } = useRegistrationDirectory(institutionId);
  const [submitted, setSubmitted] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  // Optional student photo — student step only (PHOTO_UPLOAD_SPEC.md §Design
  // Decisions), carried over to the created account on conversion by
  // ConvertToAccountsPanel.tsx. Kept as local state rather than a
  // zod-validated form field, same pattern as the other 3 photo-upload
  // surfaces built so far.
  const [photoDataUrl, setPhotoDataUrl] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<RegistrationFormValues>({
    resolver: zodResolver(buildSchema(isCustomMode)),
    defaultValues: {
      academicYearId: "",
      student: {
        lastName: "",
        firstName: "",
        middleName: "",
        requestedClass: "",
        dateOfBirth: "",
        gender: undefined,
        email: "",
        lastSchoolAttended: "",
        phone: "",
        phone2: "",
        citizenId: "",
      },
      includeMother: false,
      includeFather: false,
    },
  });

  const includeMother = watch("includeMother");
  const includeFather = watch("includeFather");

  const onSubmit = handleSubmit(async (values) => {
    setSubmitError(null);
    if (!institutionId || !directory) return;

    const programme = resolveProgramme(directory, isCustomMode, values.academicYearId);
    if ("error" in programme) {
      setSubmitError(programme.error);
      return;
    }

    try {
      await submitRegistration(
        institutionId,
        buildRegistrationDocument({ institutionId, programme, values, photoDataUrl }),
      );
      setSubmitted(true);
    } catch {
      setSubmitError(
        "Something went wrong submitting your registration. Please try again.",
      );
    }
  });

  if (directory === undefined) {
    return (
      <PublicPageShell className="text-sm text-slate-500" dotGrid={false}>
        Loading…
      </PublicPageShell>
    );
  }
  if (!directory) return null; // redirect effect in useRegistrationDirectory handles navigation

  if (submitted) return <RegistrationReceived directory={directory} />;

  return (
    <PublicCard
      title={directory.name}
      intro={registrationIntro(directory, isCustomMode)}
      media={
        <img
          src={directory.logoUrl || "/logo.png"}
          alt=""
          className="w-12 h-12 object-contain"
        />
      }
      width="form"
      align="start"
      dotGrid={false}
    >
      <form onSubmit={onSubmit} className="flex flex-col gap-6" noValidate>
        {isCustomMode && (
          <ProgrammeField directory={directory} register={register} errors={errors} />
        )}

        <StudentFields
          register={register}
          errors={errors}
          photoDataUrl={photoDataUrl}
          onPhotoChange={setPhotoDataUrl}
        />

        <GuardianSection
          prefix="mother"
          title="Add mother's information"
          included={includeMother}
          register={register}
          errors={errors}
        />
        <GuardianSection
          prefix="father"
          title="Add father's information"
          included={includeFather}
          register={register}
          errors={errors}
        />

        <FieldError message={errors.includeMother?.message} />

        {submitError && (
          <p role="alert" className="text-sm text-red-600">
            {submitError}
          </p>
        )}

        <button type="submit" disabled={isSubmitting} className={PUBLIC_PRIMARY_CLS}>
          {isSubmitting ? "Submitting…" : "Submit Registration"}
        </button>
      </form>
    </PublicCard>
  );
}
