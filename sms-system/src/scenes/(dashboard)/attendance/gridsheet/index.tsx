import { lazy, Suspense, useEffect, useMemo, useState } from "react";
import { collection, getDocs, query, where } from "firebase/firestore";
import {
  db,
  GeneralAttendanceDocument,
} from "@/lib/firebase";
import { useAuth } from "@/lib/AuthContext";
import { onLoadError } from "@/lib/reportError";
import { institutionCollection } from "@/lib/paths";
import { USE_MOCK } from "@/lib/data";
import { useSeniorTeacherProfile } from "@/hooks/useSeniorTeacherProfile";
import { useInstitutionTerms } from "@/hooks/useInstitutionTerms";
import { useInstitutionClasses } from "@/hooks/useInstitutionClasses";
import {
  computeGridsheet,
  DAY_OFF_KEY,
  DAY_OFF_MARK,
  GridsheetData,
  GridsheetStudent,
} from "@/lib/attendanceGridsheet";
import { DayOffIcon } from "@/components/DayOffIcon";
import { useTermDaysOff } from "@/hooks/useTermDaysOff";
import { useCurrentTerm } from "@/lib/CurrentTermContext";
import { useLinkedScope } from "@/hooks/useLinkedScope";
import { byName } from "@/lib/sortByName";

// The PDF preview modal pulls in the PDF engine (@react-pdf/renderer, roughly 1.5 MB), so it is
// loaded only when "Preview Gridsheet" is clicked, the same way the report-card PDF modal is.
const GridsheetPDFModal = lazy(() => import("./GridsheetPDFModal"));

// ─── Helpers ──────────────────────────────────────────────────────────────────

function formatMonthShort(mk: string): string {
  const [year, month] = mk.split("-").map(Number);
  return new Date(year, month - 1, 1).toLocaleDateString("en-US", {
    month: "short",
  });
}

function formatMonthFull(mk: string): string {
  const [year, month] = mk.split("-").map(Number);
  return new Date(year, month - 1, 1).toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
  });
}

// ─── Small components ─────────────────────────────────────────────────────────

function Spinner() {
  return (
    <div className="flex items-center justify-center h-40">
      <div className="h-8 w-8 rounded-full border-4 border-sky-500 border-t-transparent animate-spin" />
    </div>
  );
}

function InfoState({ message }: { message: string }) {
  return (
    <div className="p-6">
      <p className="text-sm text-gray-500 dark:text-gray-400">{message}</p>
    </div>
  );
}

// ─── Table A: Student Monthly Totals ─────────────────────────────────────────

function StudentTotalsTable({ data }: { data: GridsheetData }) {
  const { studentRows, monthKeys } = data;

  if (studentRows.length === 0) return null;

  return (
    <div className="overflow-x-auto rounded-lg border border-gray-200 dark:border-gray-700">
      <table className="text-sm border-collapse">
        <thead className="bg-gray-50 dark:bg-gray-800">
          <tr>
            <th className="sticky left-0 z-10 bg-gray-50 dark:bg-gray-800 px-3 py-2 text-left font-medium text-gray-700 dark:text-gray-200 min-w-[160px] whitespace-nowrap border-r border-gray-200 dark:border-gray-700">
              Student
            </th>
            {monthKeys.map((mk) => (
              <th
                key={mk}
                className="px-3 py-2 text-center font-medium text-gray-700 dark:text-gray-200 min-w-[56px]"
              >
                {formatMonthShort(mk)}
              </th>
            ))}
            <th className="px-3 py-2 text-center font-semibold text-gray-900 dark:text-gray-100 min-w-[64px] border-l border-gray-200 dark:border-gray-700">
              Total
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
          {studentRows.map((row) => (
            <tr
              key={row.studentId}
              className="bg-white dark:bg-gray-900 hover:bg-gray-50 dark:hover:bg-gray-800/50"
            >
              <td className="sticky left-0 z-10 bg-white dark:bg-gray-900 px-3 py-2 text-gray-900 dark:text-gray-100 whitespace-nowrap border-r border-gray-200 dark:border-gray-700">
                {row.studentName}
              </td>
              {monthKeys.map((mk) => (
                <td
                  key={mk}
                  className="px-3 py-2 text-center text-gray-700 dark:text-gray-300 tabular-nums"
                >
                  {row.monthlyPresent[mk] ?? 0}
                </td>
              ))}
              <td className="px-3 py-2 text-center font-semibold text-gray-900 dark:text-gray-100 tabular-nums border-l border-gray-200 dark:border-gray-700">
                {row.termTotal}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// ─── Table B: Class Session Summary ──────────────────────────────────────────

const MONTH_BAND_LIGHT = "bg-sky-50 dark:bg-sky-950/30";
const MONTH_BAND_MID = "bg-indigo-50 dark:bg-indigo-950/30";

function SessionSummaryTable({ data }: { data: GridsheetData }) {
  const { sessionEntries, monthKeys } = data;

  if (sessionEntries.length === 0) return null;

  const sessionsByMonth = monthKeys.map((mk) =>
    sessionEntries.filter((e) => e.monthKey === mk),
  );

  const rows: {
    label: string;
    getValue: (e: (typeof sessionEntries)[0]) => number;
  }[] = [
    { label: "Males", getValue: (e) => e.malesPresent },
    { label: "Females", getValue: (e) => e.femalesPresent },
    { label: "Total", getValue: (e) => e.totalPresent },
  ];

  return (
    <div className="overflow-x-auto rounded-lg border border-gray-200 dark:border-gray-700">
      <table className="text-xs border-collapse">
        <thead>
          {/* Month group headers */}
          <tr>
            <th className="sticky left-0 z-10 bg-gray-50 dark:bg-gray-800 px-3 py-2 min-w-[56px] border-r border-b border-gray-200 dark:border-gray-700" />
            {sessionsByMonth.map((sessions, i) => {
              const mk = monthKeys[i];
              const band = i % 2 === 0 ? MONTH_BAND_LIGHT : MONTH_BAND_MID;
              return (
                <th
                  key={mk}
                  colSpan={sessions.length}
                  className={`px-2 py-1.5 text-center font-semibold text-gray-700 dark:text-gray-200 border-b border-r border-gray-200 dark:border-gray-700 whitespace-nowrap ${band}`}
                >
                  {formatMonthFull(mk)}
                </th>
              );
            })}
          </tr>
          {/* Session labels: "1A" "1P" "2A" "2P" … */}
          <tr className="bg-gray-50 dark:bg-gray-800">
            <th className="sticky left-0 z-10 bg-gray-50 dark:bg-gray-800 px-3 py-1.5 border-r border-gray-200 dark:border-gray-700" />
            {sessionsByMonth.map((sessions, i) => {
              const band = i % 2 === 0 ? MONTH_BAND_LIGHT : MONTH_BAND_MID;
              return sessions.map((se) => (
                <th
                  key={`${se.date}_${se.session}`}
                  className={`w-8 px-0.5 py-1 text-center font-medium text-gray-600 dark:text-gray-400 last:border-r border-gray-200 dark:border-gray-700 ${
                    se.session === "PM" || se.dayOff
                      ? "border-r border-gray-200 dark:border-gray-700"
                      : ""
                  } ${band}`}
                  title={se.dayOff ? `${se.date} ${se.dayOff.label}` : `${se.date} ${se.session}`}
                >
                  {se.dayOff ? (
                    <>
                      <DayOffIcon kind={se.dayOff.kind} className="mx-auto h-3.5 w-3.5" />
                      <span className="sr-only">{`${se.date}, ${se.dayOff.label}: registers not counted`}</span>
                    </>
                  ) : (
                    <>
                      {se.dayIndex}
                      {se.session === "AM" ? "A" : "P"}
                    </>
                  )}
                </th>
              ));
            })}
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
          {rows.map((row, ri) => (
            <tr
              key={row.label}
              className={
                ri === rows.length - 1
                  ? "bg-gray-50 dark:bg-gray-800 font-semibold"
                  : "bg-white dark:bg-gray-900"
              }
            >
              <td className="sticky left-0 z-10 px-3 py-1.5 text-gray-700 dark:text-gray-300 whitespace-nowrap border-r border-gray-200 dark:border-gray-700 bg-inherit font-medium">
                {row.label}
              </td>
              {sessionsByMonth.map((sessions, i) => {
                const band = i % 2 === 0 ? MONTH_BAND_LIGHT : MONTH_BAND_MID;
                return sessions.map((se) => (
                  <td
                    key={`${se.date}_${se.session}`}
                    className={`w-8 px-0.5 py-1.5 text-center tabular-nums text-gray-700 dark:text-gray-300 ${
                      se.session === "PM" || se.dayOff
                        ? "border-r border-gray-200 dark:border-gray-700"
                        : ""
                    } ${band}`}
                  >
                    {se.dayOff ? DAY_OFF_MARK : row.getValue(se)}
                  </td>
                ));
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────

export default function AttendanceGridsheetPage() {
  const { role, institutionId } = useAuth();
  const {
    assignedClassId,
    assignedClassName,
    loading: profileLoading,
  } = useSeniorTeacherProfile();

  const { data: classes = [], isSuccess: classesLoaded } =
    useInstitutionClasses();
  const [selectedClassId, setSelectedClassId] = useState("");

  // Every term, past ones included so they can still be reported, in the calendar's order (useInstitutionTerms).
  const { data: terms = [], isSuccess: termsLoaded } = useInstitutionTerms();
  // Starts on the app-wide current term (DEV_NOTES Item 6.2) and never writes it: a term picked here changes only
  // this page (TERM_SUBJECT_CLASS_LINKING_SPEC.md TL11).
  const { currentTermId } = useCurrentTerm();
  const [pickedTermId, setSelectedTermId] = useState("");
  const selectedTermId = pickedTermId || currentTermId;

  // The Class list follows the term; a class that no longer fits is dropped, or replaced by the only one left.
  const { classOptions } = useLinkedScope({
    classes,
    termId: selectedTermId,
    classId: selectedClassId,
    setClassId: setSelectedClassId,
    ready: role !== "senior_teacher" && classesLoaded && termsLoaded,
  });

  const [gridLoading, setGridLoading] = useState(false);
  const [rawGrid, setRawGrid] = useState<{
    students: GridsheetStudent[];
    docs: (GeneralAttendanceDocument & { id: string })[];
  } | null>(null);
  const [pdfOpen, setPdfOpen] = useState(false);

  const selectedTerm = terms.find((t) => t.id === selectedTermId) ?? null;
  // Registers saved on a day that is now off count for nothing (PUBLIC_HOLIDAYS_SPEC.md 8, H6, V-5).
  const daysOff = useTermDaysOff(selectedTerm?.academicYearId);
  const gridData: GridsheetData | null = useMemo(
    () =>
      rawGrid && !daysOff.loading && !daysOff.failed
        ? computeGridsheet(rawGrid.students, rawGrid.docs, daysOff.days)
        : null,
    [rawGrid, daysOff.loading, daysOff.failed, daysOff.days],
  );

  const effectiveClassId =
    role === "senior_teacher" ? (assignedClassId ?? "") : selectedClassId;
  const effectiveClassName =
    role === "senior_teacher"
      ? (assignedClassName ?? "")
      : (classes.find((c) => c.id === selectedClassId)?.name ?? "");

  // Load students + attendance docs when class + term are both selected
  useEffect(() => {
    if (!effectiveClassId || !selectedTermId || !institutionId) {
      setRawGrid(null);
      return;
    }
    const term = terms.find((t) => t.id === selectedTermId);
    if (!term) return;

    setGridLoading(true);
    setRawGrid(null);

    Promise.all([
      // Students in class (with gender)
      getDocs(
        query(
          collection(db, "users"),
          where("institutionId", "==", institutionId),
          where("role", "==", "student"),
          where("classId", "==", effectiveClassId),
        ),
      ),
      // All generalAttendance docs for the class within the term date range
      getDocs(
        query(
          institutionCollection(institutionId, "generalAttendance"),
          where("classId", "==", effectiveClassId),
          where("date", ">=", term.startDate),
          where("date", "<=", term.endDate),
        ),
      ),
    ])
      .then(([studentSnap, attendanceSnap]) => {
        const students: GridsheetStudent[] = studentSnap.docs
          .map((d) => {
            const data = d.data();
            return {
              uid: d.id,
              name: (data.name as string) ?? d.id,
              gender: (data.gender as "Male" | "Female" | null) ?? null,
            };
          })
          .sort(byName((s: GridsheetStudent) => s.name));

        const attendanceDocs = attendanceSnap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as GeneralAttendanceDocument),
        }));

        setRawGrid({ students, docs: attendanceDocs });
      }, onLoadError("the attendance summary"))
      .finally(() => setGridLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [effectiveClassId, selectedTermId, institutionId]);

  // ── Guard conditions ──
  if (USE_MOCK) {
    return (
      <InfoState message="Attendance Summary Register is not available in demo mode." />
    );
  }
  if (profileLoading) return <Spinner />;
  if (role === "senior_teacher" && !assignedClassId) {
    return (
      <InfoState message="You have no homeroom class assigned. Please contact your institution's administrator." />
    );
  }

  const hasNoData =
    !gridLoading && gridData !== null && gridData.studentRows.length === 0;

  return (
    <div className="p-4 sm:p-6 space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-gray-900 dark:text-gray-100">
            Attendance Summary Register
          </h1>
          {effectiveClassName && (
            <p className="text-sm text-gray-500 dark:text-gray-400 mt-0.5">
              {effectiveClassName}
            </p>
          )}
        </div>

        {/* Selectors + PDF button */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Class selector — admin / super_admin only */}
          {role !== "senior_teacher" && (
            <select
              value={selectedClassId}
              onChange={(e) => setSelectedClassId(e.target.value)}
              className="rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 outline-none focus:ring-2 focus:ring-sky-400 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-100"
            >
              <option value="">Select a class…</option>
              {classOptions.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          )}

          {/* Term selector */}
          <select
            value={selectedTermId}
            onChange={(e) => setSelectedTermId(e.target.value)}
            className="rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 outline-none focus:ring-2 focus:ring-sky-400 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-100"
          >
            <option value="">Select a term…</option>
            {terms.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>

          {/* Preview Gridsheet */}
          <button
            type="button"
            disabled={!gridData || gridLoading}
            onClick={() => setPdfOpen(true)}
            className="rounded-md border border-sky-500 bg-sky-500 px-3 py-2 text-sm font-medium text-white hover:bg-sky-600 focus:outline-none focus:ring-2 focus:ring-sky-400 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            Preview Gridsheet
          </button>
        </div>
      </div>

      {/* States */}
      {!effectiveClassId && (
        <InfoState message="Select a class to view the register." />
      )}
      {effectiveClassId && !selectedTermId && (
        <InfoState message="Select a term to view the register." />
      )}
      {(gridLoading || (rawGrid && daysOff.loading)) && <Spinner />}
      {rawGrid && daysOff.failed && (
        <InfoState message="The school's days off couldn't be loaded, so the summary isn't shown. Reload the page to try again." />
      )}
      {hasNoData && (
        <InfoState message="No attendance records found for this class and term." />
      )}

      {/* PDF preview modal (loaded on demand: it carries the PDF engine) */}
      {pdfOpen && gridData && selectedTerm && (
        <Suspense
          fallback={
            <div role="status" className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 text-white text-sm">
              Loading PDF renderer…
            </div>
          }
        >
          <GridsheetPDFModal
            gridData={gridData}
            selectedTerm={selectedTerm}
            effectiveClassName={effectiveClassName}
            onClose={() => setPdfOpen(false)}
          />
        </Suspense>
      )}

      {/* Tables */}
      {gridData && gridData.studentRows.length > 0 && (
        <>
          <section>
            <h2 className="text-sm font-semibold text-gray-700 dark:text-gray-300 mb-2">
              Student Monthly Totals
            </h2>
            <p className="text-xs text-gray-500 dark:text-gray-400 mb-3">
              Sessions where the student was marked Present (P) or Late (L).
            </p>
            <StudentTotalsTable data={gridData} />
          </section>

          <section>
            <h2 className="text-sm font-semibold text-gray-700 dark:text-gray-300 mb-2">
              Class Session Summary
            </h2>
            <p className="text-xs text-gray-500 dark:text-gray-400 mb-3">
              Number of students present per session. Column labels: day index
              within month + A (AM) or P (PM). Students with no gender recorded
              are included in the Total row only. {DAY_OFF_KEY}: registers saved
              on a day that is now off are not counted.
            </p>
            <SessionSummaryTable data={gridData} />
          </section>
        </>
      )}
    </div>
  );
}
