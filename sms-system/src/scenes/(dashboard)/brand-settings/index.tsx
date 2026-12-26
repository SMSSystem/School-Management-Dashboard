import { useEffect, useMemo, useState } from 'react';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useAuth } from '@/lib/AuthContext';
import { useAllInstitutions } from '@/hooks/useAllInstitutions';
import { schoolInstitutions } from '@/lib/systemInstitutions';
import BrandForm from '@/components/forms/BrandForm';
import type { InstitutionBrand } from '@/lib/AuthContext';

type BrandData = Partial<InstitutionBrand>;

/** The brand fields of an institution document. */
function brandOf(d: Record<string, unknown>): BrandData {
  return {
    name:       d.name       as string | undefined,
    motto:      d.motto      as string | undefined,
    phone:      d.phone      as string | undefined,
    email:      d.email      as string | undefined,
    address:    d.address    as string | undefined,
    brandColor: d.brandColor as string | undefined,
    logoUrl:    d.logoUrl    as string | undefined,
  };
}

/**
 * The selected school's saved brand data: undefined while it loads, and loadError when it is missing or cannot be
 * read. A reply for a school no longer selected is dropped, so a slow read cannot fill another school's form.
 */
function useSchoolBrand(selectedId: string): { initialData: BrandData | undefined; loadError: boolean } {
  const [initialData, setInitialData] = useState<BrandData | undefined>();
  const [loadError, setLoadError] = useState(false);
  useEffect(() => {
    setLoadError(false);
    setInitialData(undefined);
    if (!selectedId) return;
    let current = true;
    getDoc(doc(db, 'institutions', selectedId))
      .then((snap) => {
        if (!current) return;
        if (snap.exists()) setInitialData(brandOf(snap.data()));
        else setLoadError(true);
      })
      .catch(() => { if (current) setLoadError(true); });
    return () => { current = false; };
  }, [selectedId]);
  return { initialData, loadError };
}

/**
 * The selected school's brand form. BrandForm reads its fields only when it mounts, so it waits for the school's
 * saved details (a form mounted early would start blank, and saving it would wipe them). The page keys this by
 * school, so each school gets a fresh form.
 */
function SchoolBrandForm({ selectedId }: { selectedId: string }) {
  const { initialData, loadError } = useSchoolBrand(selectedId);
  if (loadError) return <p className="mt-4 text-sm text-red-600">Institution not found.</p>;
  if (!initialData) {
    return <p className="mt-4 text-sm text-gray-400 dark:text-gray-500">Loading brand settings…</p>;
  }
  return <BrandForm institutionId={selectedId} initialData={initialData} mode="full" onSuccess={() => {}} />;
}

const BrandSettingsPage = () => {
  const { role } = useAuth();

  // The picker's institutions come from the shared cached list (hooks/useAllInstitutions.ts): the schools only, in
  // natural order, without the system records (src/lib/systemInstitutions.ts).
  const allInstitutions = useAllInstitutions(role === 'super_admin');
  const institutions = useMemo(
    () => schoolInstitutions(allInstitutions.data ?? []),
    [allInstitutions.data],
  );
  const institutionsLoading = role === 'super_admin' && allInstitutions.isPending;
  const [selectedId, setSelectedId] = useState('');

  if (role !== 'super_admin') {
    return (
      <div className="p-4">
        <p className="text-sm text-red-600">
          Access restricted. This page is only available to platform administrators.
        </p>
      </div>
    );
  }

  return (
    <div className="p-4">
      <h1 className="text-2xl font-semibold text-gray-900 dark:text-gray-100">Brand Settings</h1>
      <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
        Manage brand settings for any institution on the platform.
      </p>

      {/* Institution picker */}
      <div className="mt-4 max-w-sm">
        <label className="block text-sm font-medium text-gray-700 dark:text-gray-200 mb-1">
          Select Institution
        </label>
        <select
          value={selectedId}
          onChange={(e) => setSelectedId(e.target.value)}
          className="w-full rounded-md border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-900 px-3 py-2 text-sm text-gray-900 dark:text-gray-100 outline-none focus:ring-2 focus:ring-sky-400"
        >
          <option value="">— Select an institution —</option>
          {institutions.map((inst) => (
            <option key={inst.id} value={inst.id}>{inst.name}</option>
          ))}
        </select>
        {institutionsLoading && (
          <p className="text-xs text-gray-400 mt-1">Loading institutions…</p>
        )}
      </div>

      {!selectedId && !institutionsLoading && (
        <p className="mt-4 text-sm text-gray-400 dark:text-gray-500">
          Select an institution above to manage its brand settings.
        </p>
      )}

      {selectedId && <SchoolBrandForm key={selectedId} selectedId={selectedId} />}
    </div>
  );
};

export default BrandSettingsPage;
