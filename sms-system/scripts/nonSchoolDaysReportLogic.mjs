// The pure part of non-school-days-report.mjs: checking one school's non-school-day documents against what the new
// firestore.rules accept (validNonSchoolDay, docs/miscellaneous-specs/PUBLIC_HOLIDAYS_SPEC.md 6.4). Kept apart from
// the Firestore calls so the tests can run it.

/** The fields the rules allow on a non-school day. Keep in step with validNonSchoolDay in firestore.rules. */
export const ALLOWED_FIELDS = [
  "institutionId",
  "academicYearId",
  "type",
  "date",
  "startDate",
  "endDate",
  "reason",
  "source",
  "isActive",
  "createdAt",
  "holidayKey",
  "statutoryDate",
  "editedByAdmin",
];

const ISO_DAY = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/;
const isIsoDay = (v) => typeof v === "string" && ISO_DAY.test(v);

/**
 * Why the rules would refuse an update to this document as it stands, or [] when they would accept it. An update
 * re-checks the whole document, so a document that fails here can't be turned off or edited after the deploy.
 */
export function ruleProblems(d) {
  const problems = [];
  const extra = Object.keys(d).filter((k) => !ALLOWED_FIELDS.includes(k));
  if (extra.length > 0)
    problems.push(`fields the rules don't allow: ${extra.sort().join(", ")}`);
  if (!["public_holiday", "institution_specific"].includes(d.source))
    problems.push("source");
  const datesOk =
    (d.type === "single" && isIsoDay(d.date)) ||
    (d.type === "range" && isIsoDay(d.startDate) && isIsoDay(d.endDate));
  if (!datesOk) problems.push("type and dates");
  if (
    typeof d.reason !== "string" ||
    d.reason.length < 1 ||
    d.reason.length > 100
  )
    problems.push("reason length");
  if (typeof d.isActive !== "boolean") problems.push("isActive");
  if (
    "holidayKey" in d &&
    (typeof d.holidayKey !== "string" || d.holidayKey.length > 32)
  )
    problems.push("holidayKey");
  if ("statutoryDate" in d && !isIsoDay(d.statutoryDate))
    problems.push("statutoryDate");
  if ("editedByAdmin" in d && typeof d.editedByAdmin !== "boolean")
    problems.push("editedByAdmin");
  return problems;
}

/**
 * Sums one school's documents. Each row is { id, data }. Returns counts, field names, the longest reason's length and
 * the ids of documents the rules would refuse, with why: no names or reasons, which can name a school's events.
 */
export function summariseNonSchoolDays(rows) {
  const fields = {};
  const refused = [];
  let longestReason = 0;
  let publicHolidays = 0;
  let withKey = 0;
  let turnedOff = 0;
  for (const { id, data } of rows) {
    for (const k of Object.keys(data)) fields[k] = (fields[k] ?? 0) + 1;
    if (typeof data.reason === "string")
      longestReason = Math.max(longestReason, data.reason.length);
    if (data.source === "public_holiday") publicHolidays += 1;
    if ("holidayKey" in data) withKey += 1;
    if (data.isActive === false) turnedOff += 1;
    const problems = ruleProblems(data);
    if (problems.length > 0) refused.push({ id, problems });
  }
  return {
    documents: rows.length,
    publicHolidays,
    // Older holidays have no key: Refresh matches them by date, and they stay deletable.
    withKey,
    turnedOff,
    longestReason,
    fields,
    refused,
  };
}
