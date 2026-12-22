import { PASSWORD_HINT } from "@/lib/passwordPolicy";
import { PasswordField } from "@/components/PasswordField";

// The "New Password" and "Confirm New Password" pair, shared by the first-sign-in Set a new password page and the
// forgot-password change page. The labels and ids are matched by the e2e helpers; keep them.

type Props = {
  newPassword: string;
  confirmPassword: string;
  onNewPasswordChange: (value: string) => void;
  onConfirmPasswordChange: (value: string) => void;
  errors: { newPassword?: string; confirmPassword?: string };
};

export function NewPasswordFields({
  newPassword,
  confirmPassword,
  onNewPasswordChange,
  onConfirmPasswordChange,
  errors,
}: Props) {
  return (
    <>
      <PasswordField
        id="newPassword"
        label="New Password"
        value={newPassword}
        onChange={onNewPasswordChange}
        error={errors.newPassword}
        hint={PASSWORD_HINT}
        autoComplete="new-password"
      />
      <PasswordField
        id="confirmPassword"
        label="Confirm New Password"
        value={confirmPassword}
        onChange={onConfirmPasswordChange}
        error={errors.confirmPassword}
        autoComplete="new-password"
      />
    </>
  );
}
