import { REQUEST_TABS, type RequestTab } from "@/lib/passwordRequests";
import { ALL_ADMIN_ACCOUNTS } from "@/hooks/usePasswordRequests";
import type { Notice } from "./useRequestDecisions";

// The smaller pieces of the Password requests page: the super admin's institution picker, the tabs, the notice and
// the list's loading, error and empty lines.

export function InstitutionPicker({
  value,
  institutions,
  onChange,
}: {
  value: string;
  institutions: { id: string; name: string }[];
  onChange: (id: string) => void;
}) {
  return (
    <label className="block max-w-md text-sm">
      <span className="mb-1 block font-medium">Institution</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="min-h-11 w-full rounded-md border border-gray-300 bg-white px-3 text-sm dark:border-gray-600 dark:bg-gray-900 dark:text-gray-100"
      >
        <option value={ALL_ADMIN_ACCOUNTS}>
          Administrator accounts, all institutions
        </option>
        {institutions.map((i) => (
          <option key={i.id} value={i.id}>
            {i.name}
          </option>
        ))}
      </select>
    </label>
  );
}

export function RequestTabs({
  tab,
  onChange,
}: {
  tab: RequestTab;
  onChange: (tab: RequestTab) => void;
}) {
  return (
    <div
      id="tour-pwreq-tabs"
      role="group"
      aria-label="Show requests"
      className="flex flex-wrap gap-2"
    >
      {REQUEST_TABS.map((t) => (
        <button
          key={t.id}
          type="button"
          aria-pressed={tab === t.id}
          onClick={() => onChange(t.id)}
          className={`min-h-11 rounded-md px-4 text-sm ${
            tab === t.id
              ? "bg-sky-700 text-white"
              : "bg-gray-200 text-gray-800 hover:bg-gray-300 dark:bg-gray-700 dark:text-gray-200 dark:hover:bg-gray-600"
          }`}
        >
          {t.label}
        </button>
      ))}
    </div>
  );
}

export function NoticeLine({ notice }: { notice: Notice | null }) {
  if (!notice) return null;
  return (
    <p
      role="status"
      className={`rounded-md px-3 py-2 text-sm ${
        notice.tone === "ok"
          ? "bg-emerald-50 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-200"
          : "bg-amber-50 text-amber-900 dark:bg-amber-900/30 dark:text-amber-200"
      }`}
    >
      {notice.text}
    </p>
  );
}

function emptyText(tab: RequestTab, closed: boolean): string {
  if (tab !== "waiting") return "Nothing here.";
  return closed
    ? "Password requests are closed, so no new ones can arrive."
    : "No requests waiting.";
}

export function ListState({
  loading,
  failed,
  empty,
  tab,
  closed,
}: {
  loading: boolean;
  failed: boolean;
  empty: boolean;
  tab: RequestTab;
  closed: boolean;
}) {
  if (loading)
    return <p className="text-sm text-gray-500 dark:text-gray-400">Loading…</p>;
  if (failed)
    return (
      <p role="alert" className="text-sm text-red-700 dark:text-red-400">
        The requests could not be loaded. Check your connection and reload the
        page.
      </p>
    );
  if (!empty) return null;
  return (
    <p className="text-sm text-gray-500 dark:text-gray-400">
      {emptyText(tab, closed)}
    </p>
  );
}
