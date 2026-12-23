import { useEffect, useRef } from "react";
import { Link } from "react-router-dom";
import PublicCard, { PUBLIC_PRIMARY_CLS } from "@/components/PublicCard";
import type { RegistrationDirectory } from "@/lib/registrationFormLogic";

// The screen shown once the registration has been submitted. Focus moves to its heading, so a screen reader announces
// the result in place of the form that was just sent.
export default function RegistrationReceived({
  directory,
}: {
  directory: RegistrationDirectory;
}) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => headingRef.current?.focus(), []);
  return (
    <PublicCard
      ref={headingRef}
      title="Registration received"
      media={
        <img
          src={directory.logoUrl || "/logo.png"}
          alt=""
          className="w-12 h-12 object-contain"
        />
      }
      dotGrid={false}
    >
      <p className="text-center text-base leading-relaxed text-ink-muted">
        Thank you — {directory.name} has received your registration and will be
        in touch.
      </p>
      <Link
        to="/login"
        className={`mt-6 inline-flex items-center justify-center ${PUBLIC_PRIMARY_CLS}`}
      >
        Return to Sign In
      </Link>
    </PublicCard>
  );
}
