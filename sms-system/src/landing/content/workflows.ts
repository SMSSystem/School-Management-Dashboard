// The workflow cards (LANDING_REDESIGN_SPEC.md, 7.5, LR17 to LR19, LR40): how work flows through the app, from the
// lesson plan to the report card. Copy approved by the owner on 2026-12-30. Every claim was checked against the app
// (docs/guides/USER_GUIDE.md: lesson plans 3.4a, group assignments, grading with a rubric, exams in the Gradebook,
// the Gradebook 3.6a; src/lib/generateReportCard.ts; the report cards page's PDF). The mocks use invented data and the
// live register's students (content/register.ts), so the demo-seed check in landingContent.test.ts covers them.

export type WorkflowId =
  | "plan"
  | "assignments"
  | "exams"
  | "gradebook"
  | "reportCards";

type WorkflowCard = {
  id: WorkflowId;
  /** The short label on the card's button, and the name the previous card's "Feeds into" line uses. */
  label: string;
  title: string;
  body: string;
  /** A sentence about something the app does not do yet. It stops a production launch until it ships (7.8). */
  unshipped?: string;
  /** The next card's label, for the "Feeds into" line; the last card has its own closing line instead. */
  next?: string;
  last?: string;
  /** The mock's description, for its role="img". */
  description: string;
};

const cards: WorkflowCard[] = [
  {
    id: "plan",
    label: "Plan",
    title: "Plan the lesson",
    body: "Write the plan, link the lesson notes, rubrics, assignments and exams it uses, and set the homework as an assignment.",
    // UNSHIPPED: lesson-notes-to-assignments. The app cannot yet make an assignment from a lesson note or attach notes
    // to an assignment (LR19). Remove this marker when that feature ships; until then a production launch fails.
    unshipped:
      "Turn a lesson note into an assignment, or attach notes to any assignment.",
    next: "Assignments",
    description:
      "A lesson plan for Science, Grade 4B, linking a lesson note, a rubric and an exam, with the homework set as an assignment.",
  },
  {
    id: "assignments",
    label: "Assignments",
    title: "Set the work",
    body: "Fifteen types, from essays and labs to peer assessment, plus Other, for one student or a group. Attach a rubric, typed or uploaded, and score with it while you grade.",
    next: "Gradebook",
    description:
      "A lab assignment being graded with its rubric: a level picked for each of three criteria, for a score of 18 out of 20.",
  },
  {
    id: "exams",
    label: "Exams",
    title: "Run the exam",
    body: "Online exams mark themselves when Auto-Grade is on; for a paper exam, type the marks. Choose a Gradebook column on the exam, and the scores land there.",
    next: "Gradebook",
    description:
      "An online exam marked by Auto-Grade: four answers marked, for a score of 9 out of 10, sent to the Gradebook.",
  },
  {
    id: "gradebook",
    label: "Gradebook",
    title: "Every mark in one place",
    body: "One grid per subject, class and term: assignment and exam scores, and marks typed in. The column weights total 100%.",
    next: "Report cards",
    description:
      "A Science Gradebook for Grade 4B: three students' lab, quiz and exam scores, in columns weighted 20, 30 and 50 percent.",
  },
  {
    id: "reportCards",
    label: "Report cards",
    title: "The report card",
    body: "Grades worked out from the Gradebook, with attendance, merits and demerits, detentions and suspensions, activities and responsibilities.",
    last: "The end of the flow: download each report card as a PDF.",
    description:
      "A Term 2 report card: grades for Science, Mathematics and English, with attendance, merits, demerits and detentions.",
  },
];

/** What each mock shows. Labels in bold in the app keep the app's words (lessonPlanTemplate.ts, the assignment and
 *  exam pages, the Gradebook, ReportCardPDF.tsx). */
const mocks = {
  plan: {
    title: "Lesson plan",
    subtitle: "Science · Grade 4B · 3 Feb 2027",
    resources: "Resources",
    links: [
      "Lesson note: Plant cells",
      "Rubric: Leaf drawing",
      "Exam: Unit 2 quiz",
    ],
    homework: "Homework and follow-up",
    homeworkLink: "Assignment: Label a leaf",
  },
  assignment: {
    title: "Label a leaf",
    subtitle: "Amara Duncan · due 10 Feb 2027",
    type: "Lab",
    rubric: "Rubric",
    criteria: [
      { name: "Parts labelled", levels: [4, 6, 8], picked: 2 },
      { name: "Drawing", levels: [2, 4, 6], picked: 2 },
      { name: "Neatness", levels: [2, 4, 6], picked: 1 },
    ],
    score: "Score",
    outOf: 20,
  },
  exam: {
    title: "Unit 2 quiz",
    subtitle: "Amara Duncan · Science · Grade 4B",
    chips: ["Online exam", "Auto-Grade"],
    answers: [
      { question: "1. Which part of a leaf makes food?", got: 2, of: 2 },
      { question: "2. Name the gas leaves take in.", got: 3, of: 3 },
      { question: "3. Why are most leaves flat?", got: 1, of: 2 },
      { question: "4. Label the stem and the veins.", got: 3, of: 3 },
    ],
    score: "Score",
    sentTo: "Gradebook",
  },
  gradebook: {
    title: "Gradebook",
    subtitle: "Science · Grade 4B · Term 2",
    student: "Student",
    columns: [
      { label: "Lab", weight: 20, outOf: 20 },
      { label: "Quiz", weight: 30, outOf: 10 },
      { label: "Exam", weight: 50, outOf: 100 },
    ],
    rows: [
      { name: "Amara Duncan", scores: [18, 9, 85] },
      { name: "Chloe Wells", scores: [16, 8, 78] },
      { name: "Dwayne Ebanks", scores: [17, 7, 81] },
    ],
    status: "Column weights total 100%.",
  },
  reportCard: {
    title: "Report card",
    subtitle: "Amara Duncan · Grade 4B · Term 2",
    subject: "Subject",
    grade: "Grade",
    subjects: [
      { name: "Science", grade: "88%" },
      { name: "Mathematics", grade: "79%" },
      { name: "English", grade: "84%" },
    ],
    conduct: [
      { label: "Attendance", value: "96%" },
      { label: "Merits", value: "4" },
      { label: "Demerits", value: "0" },
      { label: "Detentions", value: "0" },
    ],
  },
};

export const workflows = {
  kicker: "Workflows",
  title: "From lesson plan to report card",
  body: "Plans, assignments and exams feed the Gradebook, and the Gradebook feeds the report card. Open a card to see each step.",
  feedsInto: "Feeds into",
  cards,
  mocks,
};
