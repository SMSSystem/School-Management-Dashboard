import { useQuery } from "@tanstack/react-query";
import { getDocs, query, where } from "firebase/firestore";
import DialogShell from "@/components/DialogShell";
import { institutionCollection } from "@/lib/paths";
import { loadExcused } from "@/lib/examExcused";
import { detailsRows, partLabel } from "@/lib/examsAverage";
import type { ResultDoc, StudentDoc } from "@/lib/gradebookLogic";

// Details of the Exams column (docs/miscellaneous-specs/EXAMS_IN_GRADEBOOK_SPEC.md 3.3, PR EG-B2): for each student,
// what each exam in the column counts: its percentage, 0 for a missed exam once finalized, Excused, or Not counted
// yet. It uses the results the Gradebook already loaded; opening it reads the exams in the column (one query) and each
// exam's Excused marks (one query each). Read-only, so a spectator sees it too.

type Scope = {
  institutionId: string;
  classId: string;
  subjectId: string;
  termId: string;
};

async function loadExams(s: Scope) {
  const snap = await getDocs(
    query(
      institutionCollection(s.institutionId, "exams"),
      where("classId", "==", s.classId),
      where("subjectId", "==", s.subjectId),
      where("termId", "==", s.termId),
      where("gradebookMode", "==", "exams_average"),
    ),
  );
  // A draft has no scores and isn't counted yet, so it isn't shown (filtered here, so the query needs no index).
  const exams = snap.docs
    .filter((d) => d.data().status !== "draft")
    .map((d) => ({
      id: d.id,
      title: (d.data().title as string | undefined) || "Untitled exam",
      date: (d.data().date as string | undefined) ?? "",
      finalized: d.data().status === "finalized",
    }))
    .sort((a, b) => a.date.localeCompare(b.date));
  const marks = await Promise.all(
    exams.map((e) => loadExcused(s.institutionId, e.id)),
  );
  return { exams, excused: new Map(exams.map((e, i) => [e.id, marks[i]])) };
}

export default function ExamsAverageDetails({
  scope,
  students,
  results,
  onClose,
}: {
  scope: Scope;
  students: readonly StudentDoc[];
  results: readonly ResultDoc[];
  onClose: () => void;
}) {
  const q = useQuery({
    queryKey: [
      "examsAverageDetails",
      scope.institutionId,
      scope.classId,
      scope.subjectId,
      scope.termId,
    ],
    queryFn: () => loadExams(scope),
  });
  const rows = q.data
    ? detailsRows({
        exams: q.data.exams,
        results,
        students,
        excused: q.data.excused,
      })
    : [];

  return (
    <DialogShell title="Exams column: details" onClose={onClose} wide>
      <p className="text-sm text-gray-600 dark:text-gray-300">
        Each student's mark is the average of the exams that count. A missed
        exam counts as 0 once the exam is finalized; an excused exam doesn't
        count.
      </p>
      {q.isLoading ? (
        <p className="text-sm text-gray-600 dark:text-gray-300">
          Loading the exams…
        </p>
      ) : q.isError ? (
        <p role="alert" className="text-sm text-red-700 dark:text-red-400">
          The exams could not be read. Try again.
        </p>
      ) : q.data && q.data.exams.length === 0 ? (
        <p className="text-sm text-gray-600 dark:text-gray-300">
          No exam uses the Exams column.
        </p>
      ) : (
        <div className="max-h-[60vh] overflow-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-200 dark:border-gray-700">
                <th scope="col" className="p-2 text-left font-semibold">
                  Student
                </th>
                {q.data?.exams.map((e) => (
                  <th
                    key={e.id}
                    scope="col"
                    className="p-2 text-center font-semibold whitespace-nowrap"
                  >
                    {e.title}
                  </th>
                ))}
                <th scope="col" className="p-2 text-center font-semibold">
                  Average
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr
                  key={r.studentId}
                  className="border-b border-gray-100 even:bg-slate-50 dark:border-gray-700 dark:even:bg-gray-800/60"
                >
                  <th scope="row" className="p-2 text-left font-medium">
                    {r.name}
                  </th>
                  {r.parts.map((part) => (
                    <td
                      key={part.examId}
                      className="p-2 text-center whitespace-nowrap"
                    >
                      {partLabel(part)}
                    </td>
                  ))}
                  <td className="p-2 text-center font-semibold">
                    {r.average === null ? "—" : r.average}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </DialogShell>
  );
}
