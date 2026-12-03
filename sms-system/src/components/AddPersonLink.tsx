import { Link } from "react-router-dom";
import { Plus } from "lucide-react";
import type { CreateUserLocationState } from "@/components/forms/AdminCreateUserForm";

// The round "+" on the people lists that opens Create Account with the role chosen. It is one link styled
// as a button: the lists used to put a <button> inside the <Link>, two interactive elements in one, which
// screen readers announce twice and keyboard users have to Tab through twice. 44 px, for a finger; the
// background is the brand button colour, which lib/brandContrast.ts keeps at 4.5:1 or more against white.
export default function AddPersonLink({
  state,
  label,
}: {
  state: CreateUserLocationState;
  /** The link's name, such as "Add new student". */
  label: string;
}) {
  return (
    <Link
      to="/dashboard/create-user"
      state={state}
      aria-label={label}
      className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-700 dark:focus-visible:outline-sky-300"
      style={{ backgroundColor: "var(--brand-button-bg, #0369a1)" }}
    >
      <Plus className="h-5 w-5 text-white" aria-hidden="true" />
    </Link>
  );
}
