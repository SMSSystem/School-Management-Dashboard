import { useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  parseInstitutionLink,
  parseLoginLink,
} from "@/lib/loginEmail/loginLink";
import ChoiceView from "./ChoiceView";
import LoginFormView from "./LoginFormView";

// The login page: the choice screen (ChoiceView), then the sign-in form (LoginFormView). An emailed first-login link
// or a /login/:institutionId address opens the form directly. See docs/login/LOGIN_ARCHITECTURE.md.
export default function LoginPage() {
  const [view, setView] = useState<"choice" | "login">("choice");
  const [failedAttempts, setFailedAttempts] = useState(0);
  const navigate = useNavigate();
  // /login/:institutionId/:role (a first-login email link) opens the form
  // directly; an unknown institution id or role code is the normal login.
  const params = useParams<{ institutionId: string; role: string }>();
  const { institutionId: linkInstitutionId, role: linkRole } = params;
  const link = useMemo(
    () => parseLoginLink({ institutionId: linkInstitutionId, role: linkRole }),
    [linkInstitutionId, linkRole],
  );
  // /login/:institutionId (no role) opens the form with that institution picked.
  const preselect =
    link || linkRole
      ? null
      : parseInstitutionLink({ institutionId: linkInstitutionId });

  if (view === "login" || link || preselect) {
    return (
      <LoginFormView
        onBack={() =>
          link || preselect ? navigate("/login") : setView("choice")
        }
        failedAttempts={failedAttempts}
        setFailedAttempts={setFailedAttempts}
        link={link}
        initialInstitutionId={preselect}
      />
    );
  }
  return (
    <ChoiceView
      onChooseLogin={() => setView("login")}
      onChooseRegister={() => navigate("/register")}
    />
  );
}
