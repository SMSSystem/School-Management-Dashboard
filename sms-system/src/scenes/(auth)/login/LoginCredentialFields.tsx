import type { ComponentProps } from "react";
import { Mail } from "lucide-react";
import { ForgotPasswordLink } from "@/components/ForgotPasswordLink";
import { PasswordField } from "@/components/PasswordField";
import { iconInputClass } from "@/components/iconInputClass";
import { PUBLIC_ERROR_CLS, PUBLIC_LABEL_CLS } from "@/components/PublicCard";

// The login form's Email Address and Password boxes. The labels are matched by the e2e login helper; keep them.
// First-login mode (linkMode) hides the password box: the role's default password is held in code, not the DOM.

type Errors = { email?: string; password?: string };

type Props = {
  email: string;
  onEmailChange: (value: string) => void;
  onEmailBlur: () => void;
  password: string;
  onPasswordChange: (value: string) => void;
  onPasswordBlur: () => void;
  errors: Errors;
  linkMode: boolean;
  forgotProps: ComponentProps<typeof ForgotPasswordLink>;
};

export default function LoginCredentialFields({
  email,
  onEmailChange,
  onEmailBlur,
  password,
  onPasswordChange,
  onPasswordBlur,
  errors,
  linkMode,
  forgotProps,
}: Props) {
  return (
    <>
      <div>
        <label className={PUBLIC_LABEL_CLS} htmlFor="email">
          Email Address
        </label>
        <div className="relative">
          <Mail
            className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-faint w-4 h-4 pointer-events-none"
            aria-hidden="true"
          />
          <input
            id="email"
            type="email"
            inputMode="email"
            autoCapitalize="none"
            spellCheck={false}
            className={iconInputClass(errors.email, { trailingButton: false })}
            placeholder="you@example.com"
            value={email}
            onChange={(e) => onEmailChange(e.target.value)}
            onBlur={onEmailBlur}
            autoComplete="username"
            aria-invalid={errors.email ? true : undefined}
            aria-describedby={errors.email ? "email-error" : undefined}
          />
        </div>
        {errors.email && (
          <p id="email-error" role="alert" className={PUBLIC_ERROR_CLS}>
            {errors.email}
          </p>
        )}
        {/* First-login mode hides the password box, so the link sits under the email. */}
        {linkMode && (
          <div className="mt-1.5 flex justify-end">
            <ForgotPasswordLink {...forgotProps} />
          </div>
        )}
      </div>

      {!linkMode && (
        <PasswordField
          id="password"
          label="Password"
          value={password}
          onChange={onPasswordChange}
          onBlur={onPasswordBlur}
          error={errors.password}
          autoComplete="current-password"
          labelAside={<ForgotPasswordLink {...forgotProps} />}
        />
      )}
    </>
  );
}
