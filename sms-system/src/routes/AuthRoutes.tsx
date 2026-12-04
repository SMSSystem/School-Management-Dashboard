import { Routes, Route, useLocation, Navigate } from "react-router-dom";
import { Suspense } from "react";
import PageErrorBoundary from "@/components/PageErrorBoundary";
import RouteFallback from "@/components/RouteFallback";
import PostLoginInstitutionGate from "@/components/PostLoginInstitutionGate";
import { useAuth } from "@/lib/AuthContext";
import {
  ForgotPasswordPage,
  PasswordChangeLinkPage,
  RegistrationInstitutionPickerPage,
  StudentRegistrationFormPage,
} from "@/routes/lazyPages";

/** The sign-in and student-registration screens, shown outside the dashboard shell. */
export default function AuthRoutes() {
  const location = useLocation();
  const { user, loading } = useAuth();
  // The register pages are loaded on demand: if their code cannot be fetched, show the error
  // card with a Reload button instead of a blank screen.
  return (
    <PageErrorBoundary resetKey={location.key}>
      <Suspense fallback={<RouteFallback fullScreen />}>
        <Routes>
          <Route path="/login" element={<PostLoginInstitutionGate />} />
          {/* Sign-in with the institution already picked (the forgot-password pages return here). */}
          <Route
            path="/login/:institutionId"
            element={<PostLoginInstitutionGate />}
          />
          {/* First-login email link: institution + role code as path segments. */}
          <Route
            path="/login/:institutionId/:role"
            element={<PostLoginInstitutionGate />}
          />
          <Route
            path="/register"
            element={
              !loading && user ? (
                <Navigate to="/dashboard" replace />
              ) : (
                <RegistrationInstitutionPickerPage />
              )
            }
          />
          <Route
            path="/register/:institutionId"
            element={
              !loading && user ? (
                <Navigate to="/dashboard" replace />
              ) : (
                <StudentRegistrationFormPage />
              )
            }
          />
          {/* Forgot password: ask the school for a change link (signed-in visitors already have a session). */}
          <Route
            path="/password/forgot"
            element={
              !loading && user ? (
                <Navigate to="/dashboard" replace />
              ) : (
                <ForgotPasswordPage />
              )
            }
          />
          <Route
            path="/password/forgot/:institutionId"
            element={
              !loading && user ? (
                <Navigate to="/dashboard" replace />
              ) : (
                <ForgotPasswordPage />
              )
            }
          />
          {/* Firebase's change link (the console's action URL). Open to everyone: on a shared computer the person
              signed in may be opening someone else's link. */}
          <Route path="/password/change" element={<PasswordChangeLinkPage />} />
        </Routes>
      </Suspense>
    </PageErrorBoundary>
  );
}
