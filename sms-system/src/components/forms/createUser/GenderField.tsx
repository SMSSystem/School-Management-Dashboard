import type { Role } from "@/types/people";
import { ROLES_WITH_GENDER } from "@/lib/createUserSchema";
import { FieldError } from "./FieldError";
import type { CreateUserErrors, CreateUserRegister } from "./formTypes";
import { inputClass, labelClass, optionalClass } from "./styles";

// Gender on Create Account (docs/miscellaneous-specs/PEOPLE_LIST_FILTERS_SPEC.md, section 8): required for a
// student, optional for a teacher, parent or spectator (left blank, it is stored as null and shows as "Not
// recorded"), and not asked for administrators, who are not listed on the people pages. The blank choice is
// sent as undefined, so the schema's student-only rule ("Gender is required.") decides whether it is allowed.
// Only students are counted in class head-counts and the dashboard chart; a staff gender never touches them.

export function GenderField({
  register,
  errors,
  selectedRole,
}: {
  register: CreateUserRegister;
  errors: CreateUserErrors;
  selectedRole: Role;
}) {
  if (!ROLES_WITH_GENDER.includes(selectedRole)) return null;
  const required = selectedRole === "student";
  return (
    <label className={labelClass}>
      <span className="flex items-center gap-1">
        Gender
        {!required && <span className={optionalClass}>(optional)</span>}
      </span>
      <select
        id="tour-create-user-gender"
        {...register("gender", { setValueAs: (v) => v || undefined })}
        aria-invalid={Boolean(errors.gender)}
        className={inputClass}
      >
        <option value="">{required ? "Select gender" : "Not recorded"}</option>
        <option value="Male">Male</option>
        <option value="Female">Female</option>
      </select>
      <FieldError message={errors.gender?.message} />
    </label>
  );
}
