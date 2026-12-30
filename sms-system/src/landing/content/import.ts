// The Import section, "Bring your records with you" (LANDING_REDESIGN_SPEC.md 7.6, LR21, LR23, LR41). Copy approved by
// the owner on 2026-12-30.
//
// Keep it true. The claims come from the app's Import Data page:
// - the six targets and their labels: IMPLEMENTED_TARGETS in src/lib/importConfig.ts (a test compares them);
// - who may import: TARGET_ALLOWED_ROLES there. Teachers may import marks, results, records and registers, but only
//   administrators import students, so the copy says "your office or your teachers" and never that teachers add
//   students;
// - "checked before anything is saved": every row is checked, and an error blocks the import until the file is fixed
//   and uploaded again (scenes/(dashboard)/import). Never "all or nothing": the save runs in batches (LR23);
// - each tile's line: that target's template columns (src/lib/import*.ts).
// No promise of help with the move, and no time or volume figures (LR21).
//
// The mock is a Gradebook import, in the app's own wording (UploadStep.tsx, SummaryStep.tsx, DoneStep.tsx), with its
// plurals written out instead of "row(s)" (LR41). The score message comes from validateGradebookScores, and a test
// checks the rest against those three files. Its students and scores are the Gradebook mock's (Quiz, out of 10;
// content/workflows.ts), and the data is invented.

const rows = [
  { name: "Amara Duncan", score: 9 },
  { name: "Chloe Wells", score: 8 },
  /** Typed as 17 in the first upload, which the score check flags, then fixed to 7. */
  { name: "Dwayne Ebanks", score: 7, typed: 17 },
];

export const importData = {
  kicker: "Import",
  title: "Bring your records with you",
  body: "Coming from spreadsheets or another system? Copy what you have into the import templates and upload them. Every row is checked before anything is saved.",
  paper:
    "Coming from paper? Fill in the same templates, or type straight into the registers and Gradebook.",
  anyTime:
    "It isn't only for day one: your office or your teachers can upload a spreadsheet whenever that's quicker than typing.",
  tilesLabel: "What you can import",
  tiles: [
    {
      label: "Students",
      body: "Creates each student's account from their name and email, with a temporary password they change when they first sign in.",
    },
    {
      label: "General Attendance",
      body: "Daily registers, morning and afternoon, with each mark and its reason.",
    },
    {
      label: "Subject Attendance",
      body: "Registers from subject lessons, with each mark and its reason.",
    },
    {
      label: "Gradebook",
      body: "Scores for a Gradebook's columns, one class, subject and term at a time.",
    },
    {
      label: "Results",
      body: "Assessment scores with their type, weight and date.",
    },
    {
      label: "Disciplinary Actions",
      body: "Merits, demerits, detentions and suspensions, with their reasons and dates.",
    },
  ],
  /** The whole mock is one picture (`role="img"`); this is what it shows. */
  description:
    "A Gradebook import for Science, Grade 4B, Term 2: one score over the column's maximum is flagged before anything is saved, corrected, and the three scores are saved.",
  replay: "Replay",
  replayLabel: "Replay the import",
  mock: {
    title: "Import Data",
    subtitle: "Gradebook · Science · Grade 4B · Term 2",
    file: "science-4b-term-2.xlsx",
    headers: ["Student", "Column", "Score"],
    column: "Quiz",
    outOf: 10,
    rows,
    errorsLine: "1 row has errors — fix the file and re-upload:",
    error: 'Row 4: score (17) exceeds max score (10) for column "Quiz"',
    summary: "3 results will be created, 0 will be updated.",
    commit: "Commit import",
    done: "3 of 3 documents written successfully.",
  },
};
