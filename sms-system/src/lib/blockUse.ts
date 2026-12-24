/**
 * What can still point to a custom time block (SESSION_CHANGES_SPEC.md SC27). A block's term is deleted with its year
 * doc and days off only when none of these records names the term or the year, so nothing is left pointing to a
 * deleted block. Each kind costs one count read. Pure: blockDelete.ts runs the reads.
 */
export type BlockUseKind = {
  /** The collection under institutions/{institutionId}. */
  collection: string;
  /** The field that names the block: its term, or its year. */
  field: "termId" | "academicYearId";
  one: string;
  many: string;
};

export const BLOCK_USE_KINDS: readonly BlockUseKind[] = [
  { collection: "classes", field: "termId", one: "class", many: "classes" },
  {
    collection: "timetable_slots",
    field: "termId",
    one: "timetable slot",
    many: "timetable slots",
  },
  {
    collection: "assignments",
    field: "termId",
    one: "assignment",
    many: "assignments",
  },
  { collection: "exams", field: "termId", one: "exam", many: "exams" },
  {
    collection: "lessonPlans",
    field: "termId",
    one: "lesson plan",
    many: "lesson plans",
  },
  { collection: "results", field: "termId", one: "result", many: "results" },
  {
    collection: "feedback_comments",
    field: "termId",
    one: "feedback comment",
    many: "feedback comments",
  },
  {
    collection: "gradebooks",
    field: "termId",
    one: "gradebook",
    many: "gradebooks",
  },
  {
    collection: "reportCards",
    field: "termId",
    one: "report card",
    many: "report cards",
  },
  {
    collection: "progressReports",
    field: "termId",
    one: "progress report",
    many: "progress reports",
  },
  {
    collection: "disciplinaryActions",
    field: "termId",
    one: "disciplinary record",
    many: "disciplinary records",
  },
  {
    collection: "generalAttendance",
    field: "academicYearId",
    one: "general register",
    many: "general registers",
  },
  {
    collection: "subjectAttendance",
    field: "academicYearId",
    one: "subject register",
    many: "subject registers",
  },
  {
    collection: "attendanceSummaries",
    field: "academicYearId",
    one: "attendance summary",
    many: "attendance summaries",
  },
  {
    collection: "studentActivities",
    field: "academicYearId",
    one: "student activity",
    many: "student activities",
  },
  {
    collection: "studentResponsibilities",
    field: "academicYearId",
    one: "student responsibility",
    many: "student responsibilities",
  },
  {
    collection: "reportCardComments",
    field: "academicYearId",
    one: "report card comment",
    many: "report card comments",
  },
  {
    collection: "enrollmentRegistrations",
    field: "academicYearId",
    one: "registration",
    many: "registrations",
  },
];

/** How many records of each kind point to the block, by collection. */
export type BlockUseCounts = Record<string, number>;

/** "2 classes", "1 subject register": one line per kind in use, in the table's order, with no names. */
export function blockUseLines(counts: BlockUseCounts): string[] {
  return BLOCK_USE_KINDS.flatMap((kind) => {
    const n = counts[kind.collection] ?? 0;
    if (n <= 0) return [];
    return [`${n} ${n === 1 ? kind.one : kind.many}`];
  });
}

/** The line shown and thrown when the block is in use, or null when nothing points to it. */
export function blockDeleteRefusal(lines: string[]): string | null {
  if (lines.length === 0) return null;
  return `This time block is still in use: ${lines.join(", ")}. Remove or move these first.`;
}
