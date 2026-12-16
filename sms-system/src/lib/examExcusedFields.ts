import type { ExportColumn } from "./spreadsheetExport";

// The fields of an Excused mark (docs/miscellaneous-specs/EXAMS_IN_GRADEBOOK_SPEC.md 4.3, PR EG-B2). Pure, so the
// rules tests build marks with the function the results screen writes.

/** The fields of a mark (4.3): who, when and an optional reason of at most 200 characters. */
export function excusedFields(p: {
  institutionId: string;
  studentId: string;
  actor: { uid: string; name: string };
  reason?: string;
  serverTime: unknown;
}): Record<string, unknown> {
  const reason = p.reason?.trim().slice(0, 200);
  return {
    institutionId: p.institutionId,
    studentId: p.studentId,
    excusedBy: p.actor.uid,
    excusedByName: p.actor.name.slice(0, 200),
    excusedAt: p.serverTime,
    ...(reason ? { reason } : {}),
  };
}

/**
 * What a results row offers (EG16): "excused" for a student with a mark (Remove excused), "eligible" for a student with
 * no attempt and no score (Mark excused), otherwise nothing. A score always wins: a student with one is never excused.
 */
export function excusedState(
  row: { studentId: string; status: string; hasGrade: boolean },
  excused: ReadonlySet<string>,
): "excused" | "eligible" | null {
  if (row.hasGrade) return null;
  if (excused.has(row.studentId)) return "excused";
  return row.status === "Not started" ? "eligible" : null;
}

/**
 * The results CSV's columns, with "Excused" as the status of an excused student (EG16); the rest are unchanged. A score
 * always wins, as on the screen.
 */
export function csvColumnsWithExcused<
  R extends { studentId: string; status: string; hasGrade: boolean },
>(
  columns: readonly ExportColumn<R>[],
  excused: ReadonlySet<string>,
): ExportColumn<R>[] {
  return columns.map((c) =>
    c.header === "Status"
      ? {
          ...c,
          accessor: (r: R) =>
            excusedState(r, excused) === "excused" ? "Excused" : r.status,
        }
      : c,
  );
}
