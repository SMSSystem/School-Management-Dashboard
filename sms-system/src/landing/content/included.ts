// Everything included (LANDING_REDESIGN_SPEC.md 7.7, LR20, LR24, LR42): every page in the app's sidebar, grouped as
// the sidebar groups them, with one line each. Copy approved by the owner on 2026-12-30.
//
// Keep it true. The groups and names follow src/lib/sidebarNav.ts, and landingFeatureIndex.test.ts fails when a
// sidebar page is neither listed here nor left out on purpose, so a new page cannot be forgotten. Each line is true
// for every role that has the page (its `visible` list there), and never says a role sees a page hidden from it for
// now (STUDENT_TEMPORARILY_HIDDEN, TEACHER_TEMPORARILY_HIDDEN); the test looks for words such as "students see", which
// catches the plain cases, so re-read the lines when those lists change. Sources for the lines:
// docs/guides/USER_GUIDE.md, the README's feature list, PROGRESS_REPORT_SPEC.md and STUDENT_REGISTRATION_FORM_SPEC.md.
// No numbers, limits or features still to come.

type IncludedItem = {
  name: string;
  line: string;
  /** The sidebar labels this item stands for: its own name, unless it is folded or renamed (LR24). */
  from: string[];
  /** A section of this page to link to. */
  href?: string;
};

const item = (
  name: string,
  line: string,
  extra: Partial<IncludedItem> = {},
): IncludedItem => ({ name, line, from: [name], ...extra });

export const included = {
  kicker: "Everything included",
  title: "Every page, for every role",
  body: "Here is everything in the app today, grouped as it is in the menu. Each person sees the pages their role needs.",
  groups: [
    {
      name: "People",
      items: [
        item(
          "Create Account",
          "Administrators set up accounts for teachers, students and parents, and link each parent to their child.",
        ),
        item(
          "Teachers",
          "Every teacher, with search and filters for subject and gender.",
        ),
        item(
          "Students",
          "Every student, with search and filters for class and gender.",
        ),
        item(
          "Parents",
          "Every parent, with search and filters, each linked to their children.",
        ),
      ],
    },
    {
      name: "Attendance",
      items: [
        item(
          "General Register",
          "Morning and afternoon registers for each class.",
        ),
        item(
          "Summary Register",
          "A month of a class's attendance on one sheet, to print as a PDF or export to a spreadsheet.",
        ),
        item(
          "Subject Register",
          "Attendance for each subject lesson, taken by its teacher.",
        ),
        item(
          "Attendance at home",
          "Students see their own attendance record. Parents see the record of each of their children.",
          { from: ["My Attendance", "Child Attendance"] },
        ),
      ],
    },
    {
      name: "Timetable",
      items: [
        item(
          "Schedule",
          "A class's, a teacher's or a student's own week on real dates, with holidays and changed lessons marked.",
        ),
      ],
    },
    {
      name: "Teaching",
      items: [
        item(
          "Subjects",
          "Each subject's teachers, classes, and coursework and exam weights.",
        ),
        item(
          "Lesson Plans",
          "Teachers write plans with objectives, activities and timings, and submit them for review.",
        ),
        item(
          "Lesson Notes",
          "Notes and files for one or more classes, which their students and parents can open.",
        ),
      ],
    },
    {
      name: "Assessment",
      items: [
        item(
          "Exams",
          "Multiple-choice exams that students sit in the app, with scores the teacher releases.",
        ),
        item(
          "Assignments",
          "Work set with files and a rubric, handed in from a phone or computer, and graded in the app.",
        ),
        item(
          "Student Groups",
          "Groups within a class for a subject, made by hand or at random, for group work.",
        ),
        item(
          "Rubrics",
          "A shared library of rubrics, typed or uploaded, to grade work against.",
        ),
      ],
    },
    {
      name: "Outcomes",
      items: [
        item(
          "Gradebook",
          "A mark book for each class, subject and term, with weighted columns.",
        ),
        item(
          "Results",
          "Each assessment score; students see their own, and parents their children's.",
        ),
        item(
          "Grade Tracking",
          "How far each teacher has got with entering marks for the term, and who is behind.",
        ),
      ],
    },
    {
      name: "Conduct",
      items: [
        item(
          "Feedback",
          "A conduct grade and comment for each student in each subject, printed on the report card.",
        ),
        item(
          "Disciplinary Action",
          "Merits, demerits, detentions and suspensions, which parents see for their children.",
        ),
      ],
    },
    {
      name: "Reports",
      items: [
        item(
          "Report Card Comments",
          "Comments from supervisors and the principal on each student's report card.",
        ),
        item(
          "Report Cards",
          "Report cards made from the term's marks, as PDFs that staff and parents can download.",
        ),
        item(
          "Progress Reports",
          "A student's grades partway through a term, as a PDF, for example when they move school.",
        ),
        item(
          "Report Builder",
          "Lists of students, or percentages, found from report card results by class, house or year.",
        ),
      ],
    },
    {
      name: "Collectives",
      items: [
        item(
          "Departments",
          "Subjects and teachers grouped under a head of department.",
        ),
        item(
          "Classes",
          "Each class's teacher and students, and how full it is.",
        ),
        item("Houses", "Houses for students, shown on their report cards."),
      ],
    },
    {
      name: "Admissions",
      items: [
        item(
          "Registrations",
          "Families register online, and the office turns each registration into accounts.",
        ),
      ],
    },
    {
      name: "Administration",
      items: [
        item(
          "Academic Calendar",
          "The school year and its terms, with public holidays and closures marked.",
        ),
        item(
          "Terms",
          "The terms that attendance, marks and report cards are kept by.",
        ),
        item("Audit Log", "A permanent record of who changed what, and when."),
        item(
          "Import Data",
          "Students, registers, marks, results and disciplinary records, brought in from spreadsheets.",
          { href: "#import" },
        ),
        item(
          "School profile",
          "Your school's details, logo, grading and signatures, used on report cards.",
          { from: ["Institution Profile"] },
        ),
      ],
    },
  ],
};
