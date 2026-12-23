import { FormEvent, useState } from "react";
import { useNavigate } from "react-router-dom";
import { FirebaseError } from "firebase/app";
import {
  EmailAuthProvider,
  reauthenticateWithCredential,
  updatePassword,
} from "firebase/auth";
import { doc, updateDoc } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { useAuth } from "@/lib/AuthContext";
import { createVerifier } from "@/lib/offline/unlockVerifier";
import PublicCard, {
  PUBLIC_ALERT_CLS,
  PUBLIC_PRIMARY_CLS,
} from "@/components/PublicCard";
import { ButtonSpinner } from "@/components/ButtonSpinner";
import { PasswordField } from "@/components/PasswordField";
import { NewPasswordFields } from "@/components/NewPasswordFields";
import { passwordProblem } from "@/lib/passwordPolicy";

// Reached only via Protected.tsx's mustChangePassword redirect — see
// docs/miscellaneous-specs/SPREADSHEET_IMPORT_STUDENTS_SPEC.md Part B.
// Deliberately narrow: no "forgot password" link (a user here already
// knows their current, shared password by definition) and not reused as a
// general settings-page "change my password" entry point. A forgotten
// password is changed through the separate /password/* pages instead.

function getFirebaseMessage(error: unknown): string {
  if (!(error instanceof FirebaseError)) {
    return "Something went wrong while updating your password.";
  }
  const messages: Record<string, string> = {
    "auth/weak-password": "Password should be at least 8 characters.",
    "auth/wrong-password": "That current password isn't correct.",
    "auth/invalid-credential": "That current password isn't correct.",
    "auth/too-many-requests": "Too many attempts. Wait a moment and try again.",
    "auth/network-request-failed": "Network error. Check your connection and try again.",
  };
  return messages[error.code] ?? error.message;
}

// The shared rule (passwordPolicy.ts), which Create Account also uses; an empty field gets its own message here.
function validateNewPassword(value: string): string | undefined {
  if (!value) return "New password is required.";
  return passwordProblem(value) ?? undefined;
}

export default function ChangePasswordPage() {
  const { user, refreshProfile } = useAuth();
  const navigate = useNavigate();

  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  // Only asked for if a fresh updatePassword() attempt comes back
  // auth/requires-recent-login — unlikely immediately after first sign-in,
  // but the fallback per the spec's §Flow step 3.
  const [needsReauth, setNeedsReauth] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<{
    newPassword?: string;
    confirmPassword?: string;
    currentPassword?: string;
  }>({});
  const [globalError, setGlobalError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  if (!user) return null;

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();

    const newErr = validateNewPassword(newPassword);
    const confirmErr =
      newPassword !== confirmPassword ? "Passwords do not match." : undefined;
    const currentErr =
      needsReauth && !currentPassword ? "Enter your current password." : undefined;
    if (newErr || confirmErr || currentErr) {
      setFieldErrors({ newPassword: newErr, confirmPassword: confirmErr, currentPassword: currentErr });
      return;
    }
    setFieldErrors({});
    setGlobalError(null);
    setLoading(true);

    try {
      if (needsReauth) {
        if (!user.email) throw new Error("This account has no email on record.");
        const credential = EmailAuthProvider.credential(user.email, currentPassword);
        await reauthenticateWithCredential(user, credential);
      }
      await updatePassword(user, newPassword);
      // The offline idle lock now checks the new password; the old one must no longer unlock this tab.
      void createVerifier(user.uid, newPassword);
      await updateDoc(doc(db, "users", user.uid), { mustChangePassword: false });
      await refreshProfile();
      navigate("/dashboard", { replace: true });
    } catch (err) {
      const code = err instanceof FirebaseError ? err.code : undefined;
      if (code === "auth/requires-recent-login" && !needsReauth) {
        setNeedsReauth(true);
        setGlobalError("For your security, enter your current password to continue.");
      } else {
        setGlobalError(getFirebaseMessage(err));
      }
      setLoading(false);
      return;
    }
    setLoading(false);
  };

  return (
    <PublicCard
      title="Set a new password"
      intro="You're signing in for the first time. Choose a new password to continue."
    >
      <form onSubmit={onSubmit} className="space-y-5" noValidate>
        {needsReauth && (
          <PasswordField
            id="currentPassword"
            label="Current Password"
            value={currentPassword}
            onChange={(value) => {
              setCurrentPassword(value);
              if (fieldErrors.currentPassword)
                setFieldErrors((p) => ({ ...p, currentPassword: undefined }));
            }}
            error={fieldErrors.currentPassword}
            autoComplete="current-password"
          />
        )}

        <NewPasswordFields
          newPassword={newPassword}
          confirmPassword={confirmPassword}
          onNewPasswordChange={(value) => {
            setNewPassword(value);
            if (fieldErrors.newPassword) setFieldErrors((p) => ({ ...p, newPassword: undefined }));
          }}
          onConfirmPasswordChange={(value) => {
            setConfirmPassword(value);
            if (fieldErrors.confirmPassword)
              setFieldErrors((p) => ({ ...p, confirmPassword: undefined }));
          }}
          errors={fieldErrors}
        />

        {globalError && (
          <div role="alert" className={PUBLIC_ALERT_CLS}>
            <p className="text-sm text-alert-ink">{globalError}</p>
          </div>
        )}

        <button type="submit" disabled={loading} className={PUBLIC_PRIMARY_CLS}>
          {loading ? <ButtonSpinner label="Updating…" /> : "Set Password & Continue"}
        </button>
      </form>
    </PublicCard>
  );
}
