import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import {
  fetchAcceptingInstitutions,
  type DirectoryOption,
} from "@/lib/registrationDirectory";
import { onLoadError } from "@/lib/reportError";
import PublicCard from "@/components/PublicCard";
import { X } from "lucide-react";
import SearchBox from "@/components/SearchBox";

// The register page: pick the institution to register with. Only institutions accepting registrations are listed.
export default function RegistrationInstitutionPickerPage() {
  const location = useLocation();
  const [institutions, setInstitutions] = useState<DirectoryOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  // Set by the /register/:institutionId page's redirect-away effect when a
  // bookmarked/shared link no longer points at an institution accepting
  // registrations — dismissible so it doesn't linger across unrelated visits.
  const [redirectMessage, setRedirectMessage] = useState<string | null>(
    (location.state as { message?: string } | null)?.message ?? null,
  );

  useEffect(() => {
    fetchAcceptingInstitutions()
      .then(setInstitutions, onLoadError("the list of institutions"))
      .finally(() => setLoading(false));
  }, []);

  const filtered = institutions.filter((i) =>
    i.name.toLowerCase().includes(search.trim().toLowerCase()),
  );

  return (
    <PublicCard
      title="Register"
      intro="Select the institution you'd like to register for."
      media={
        <img
          src="/logo.png"
          alt="Platform logo"
          className="w-12 h-12 object-contain"
        />
      }
      width="wide"
      align="start"
      dotGrid={false}
    >
      {redirectMessage && (
        <div className="mb-4 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5">
          <p className="flex-1 text-sm text-amber-700">{redirectMessage}</p>
          <button
            type="button"
            onClick={() => setRedirectMessage(null)}
            className="-my-2 -mr-2 inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-md text-amber-700 hover:text-amber-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-700/50"
            aria-label="Dismiss"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      )}

      {institutions.length > 3 && (
        <SearchBox
          label="Search institutions"
          placeholder="Search institutions…"
          value={search}
          onChange={setSearch}
          tone="public"
          className="mb-4"
        />
      )}

      {loading ? (
        <p className="text-center text-sm text-slate-500 py-8">Loading…</p>
      ) : institutions.length === 0 ? (
        <p className="text-center text-sm text-slate-500 py-8">
          No institutions are currently accepting online registration — please
          contact your school directly.
        </p>
      ) : filtered.length === 0 ? (
        <p className="text-center text-sm text-slate-500 py-8">
          No institutions match "{search}".
        </p>
      ) : (
        <ul className="flex flex-col divide-y divide-slate-100">
          {filtered.map((i) => (
            <li key={i.id}>
              <Link
                to={`/register/${i.id}`}
                className="flex items-center gap-3 py-3 px-1 hover:bg-slate-50 rounded-lg transition-colors"
              >
                <div className="w-10 h-10 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center overflow-hidden shrink-0">
                  <img
                    src={i.logoUrl || "/logo.png"}
                    alt=""
                    className="w-7 h-7 object-contain"
                  />
                </div>
                <span className="text-sm font-medium text-slate-800">
                  {i.name}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}

      <div className="mt-6 text-center">
        <Link
          to="/login"
          className="inline-flex min-h-11 items-center rounded-sm px-1 text-xs text-slate-600 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900/40"
        >
          ← Back to Sign In
        </Link>
      </div>
    </PublicCard>
  );
}
