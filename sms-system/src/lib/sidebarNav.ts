import {
  LayoutDashboard,
  UserPlus,
  GraduationCap,
  BookOpen,
  Users,
  BookMarked,
  Building2,
  Home,
  LayoutGrid,
  CalendarRange,
  CalendarDays,
  Presentation,
  ClipboardList,
  FileText,
  Table2,
  BarChart2,
  MessageSquare,
  MessageSquarePlus,
  FileBarChart2,
  FileClock,
  KeyRound,
  SlidersHorizontal,
  ListChecks,
  ClipboardCheck,
  LayoutList,
  BookCheck,
  UserCheck,
  UserCog,
  RefreshCw,
  Database,
  CircleUser,
  Palette,
  Building,
  Info,
  Gavel,
  UserPlus2,
  Upload,
  Rows3,
  UsersRound,
  Eye,
  NotebookPen,
  type LucideIcon,
} from "lucide-react";

export type MenuBadge = "lessonPlanReviews" | "profileIncomplete";

export type MenuItem = {
  Icon: LucideIcon;
  label: string;
  href: string;
  visible: string[];
  /** Unique and stable: the DOM id (tours, e2e) and the key the hides and attention dots use. */
  id: string;
  /** What the item can flag: the lesson plans waiting for this person's review (a live count, O6), or an
   * incomplete institution profile (a dot). */
  badge?: MenuBadge;
};

export type MenuSection = {
  title: string;
  items: MenuItem[];
};

// Groups by task, daily work first (SIDEBAR_REGROUP_BY_TASK_SPEC.md): PEOPLE accounts and lists;
// ATTENDANCE registers; TIMETABLE when classes meet; TEACHING what is taught and its material;
// ASSESSMENT setting and marking work; OUTCOMES marks; CONDUCT behaviour; REPORTS what goes
// home; COLLECTIVES the school's groups; ADMISSIONS joining; ADMINISTRATION the school year
// and oversight; SYSTEM data tools; OTHER profiles. Titles are single words: they also key
// each group's saved open/closed state and its DOM id (sidebar-group-<lowercase title>).
// No link may be a segment-prefix of a link in another group (findActiveSectionTitle).
export const menuSections: MenuSection[] = [
  {
    title: "",
    items: [
      {
        Icon: LayoutDashboard,
        label: "Home",
        href: "/dashboard",
        visible: [
          "super_admin",
          "institution_admin",
          "spectator",
          "senior_teacher",
          "regular_teacher",
          "student",
          "parent",
        ],
        id: "tour-sidebar-nav-home",
      },
    ],
  },
  {
    title: "PEOPLE",
    items: [
      {
        Icon: UserPlus,
        label: "Create Account",
        href: "/dashboard/create-user",
        visible: ["super_admin", "institution_admin"],
        id: "tour-sidebar-nav-create-user",
      },
      {
        Icon: GraduationCap,
        label: "Teachers",
        href: "/dashboard/list/teachers",
        visible: [
          "super_admin",
          "institution_admin",
          "spectator",
          "senior_teacher",
          "regular_teacher",
        ],
        id: "tour-sidebar-nav-teachers",
      },
      {
        Icon: BookOpen,
        label: "Students",
        href: "/dashboard/list/students",
        visible: [
          "super_admin",
          "institution_admin",
          "spectator",
          "senior_teacher",
          "regular_teacher",
        ],
        id: "tour-sidebar-nav-students",
      },
      {
        Icon: Users,
        label: "Parents",
        href: "/dashboard/list/parents",
        visible: [
          "super_admin",
          "institution_admin",
          "spectator",
          "senior_teacher",
          "regular_teacher",
        ],
        id: "tour-sidebar-nav-parents",
      },
      {
        Icon: Eye,
        label: "Spectators",
        href: "/dashboard/list/spectators",
        visible: ["super_admin", "institution_admin"],
        id: "tour-sidebar-nav-spectators",
      },
    ],
  },
  {
    title: "ATTENDANCE",
    items: [
      {
        Icon: ClipboardCheck,
        label: "General Register",
        href: "/dashboard/attendance/general",
        visible: [
          "super_admin",
          "institution_admin",
          "spectator",
          "senior_teacher",
        ],
        id: "tour-sidebar-nav-general-register",
      },
      {
        Icon: LayoutList,
        label: "Summary Register",
        href: "/dashboard/attendance/gridsheet",
        visible: [
          "super_admin",
          "institution_admin",
          "spectator",
          "senior_teacher",
        ],
        id: "tour-sidebar-nav-summary-register",
      },
      {
        Icon: BookCheck,
        label: "Subject Register",
        href: "/dashboard/attendance/subject",
        visible: [
          "super_admin",
          "institution_admin",
          "spectator",
          "senior_teacher",
          "regular_teacher",
        ],
        id: "tour-sidebar-nav-subject-register",
      },
      {
        Icon: UserCheck,
        label: "My Attendance",
        href: "/dashboard/attendance/my",
        visible: ["student"],
        id: "tour-sidebar-nav-my-attendance",
      },
      {
        Icon: UserCog,
        label: "Child Attendance",
        href: "/dashboard/attendance/child",
        visible: ["parent"],
        id: "tour-sidebar-nav-child-attendance",
      },
    ],
  },
  {
    title: "TIMETABLE",
    items: [
      {
        Icon: CalendarDays,
        label: "Schedule",
        href: "/dashboard/schedule",
        visible: [
          "super_admin",
          "institution_admin",
          "spectator",
          "senior_teacher",
          "regular_teacher",
          "student",
          "parent",
        ],
        id: "tour-sidebar-nav-schedule",
      },
    ],
  },
  {
    title: "TEACHING",
    items: [
      {
        Icon: BookMarked,
        label: "Subjects",
        href: "/dashboard/list/subjects",
        visible: ["super_admin", "institution_admin", "spectator"],
        id: "tour-sidebar-nav-subjects",
      },
      {
        // Lesson plans (LESSON_PLANS_FEATURE_SPEC.md L11).
        Icon: NotebookPen,
        label: "Lesson Plans",
        href: "/dashboard/lesson-plans",
        badge: "lessonPlanReviews",
        visible: [
          "institution_admin",
          "spectator",
          "senior_teacher",
          "regular_teacher",
        ],
        id: "tour-sidebar-nav-lesson-plans",
      },
      {
        Icon: Presentation,
        label: "Lesson Notes",
        href: "/dashboard/list/lesson-notes",
        visible: [
          "institution_admin",
          "spectator",
          "senior_teacher",
          "regular_teacher",
          "student",
          "parent",
        ],
        id: "tour-sidebar-nav-lesson-notes",
      },
    ],
  },
  {
    title: "ASSESSMENT",
    items: [
      {
        Icon: ClipboardList,
        label: "Exams",
        href: "/dashboard/list/exams",
        visible: [
          "super_admin",
          "institution_admin",
          "spectator",
          "senior_teacher",
          "regular_teacher",
          "student",
          "parent",
        ],
        id: "tour-sidebar-nav-exams",
      },
      {
        Icon: FileText,
        label: "Assignments",
        href: "/dashboard/list/assignments",
        visible: [
          "super_admin",
          "institution_admin",
          "spectator",
          "senior_teacher",
          "regular_teacher",
          "student",
          "parent",
        ],
        id: "tour-sidebar-nav-assignments",
      },
      {
        Icon: UsersRound,
        label: "Student Groups",
        href: "/dashboard/list/student-groups",
        // GROUP_WORK_SPEC.md GW1 and GW15: staff and the spectator; not super_admin, who has no institution picker.
        visible: ["institution_admin", "spectator", "senior_teacher", "regular_teacher"],
        id: "tour-sidebar-nav-student-groups",
      },
      {
        Icon: Rows3,
        label: "Rubrics",
        href: "/dashboard/list/rubrics",
        // Not super_admin: there is no institution picker yet, so the page would have nothing to load.
        visible: [
          "institution_admin",
          "spectator",
          "senior_teacher",
          "regular_teacher",
        ],
        id: "tour-sidebar-nav-rubrics",
      },
    ],
  },
  {
    title: "OUTCOMES",
    items: [
      {
        Icon: Table2,
        label: "Gradebook",
        href: "/dashboard/list/gradebook",
        visible: [
          "super_admin",
          "institution_admin",
          "spectator",
          "senior_teacher",
          "regular_teacher",
        ],
        id: "tour-sidebar-nav-gradebook",
      },
      {
        Icon: BarChart2,
        label: "Results",
        href: "/dashboard/list/results",
        visible: [
          "super_admin",
          "institution_admin",
          "spectator",
          "senior_teacher",
          "regular_teacher",
          "student",
          "parent",
        ],
        id: "tour-sidebar-nav-results",
      },
      {
        Icon: ListChecks,
        label: "Grade Tracking",
        href: "/dashboard/admin/grade-entry-tracking",
        visible: ["super_admin", "institution_admin", "spectator"],
        id: "tour-sidebar-nav-grade-tracking",
      },
    ],
  },
  {
    title: "CONDUCT",
    items: [
      {
        Icon: MessageSquare,
        label: "Feedback",
        href: "/dashboard/list/feedback",
        visible: [
          "super_admin",
          "institution_admin",
          "spectator",
          "senior_teacher",
          "regular_teacher",
        ],
        id: "tour-sidebar-nav-feedback",
      },
      {
        Icon: Gavel,
        label: "Disciplinary Action",
        href: "/dashboard/disciplinary-actions",
        visible: [
          "super_admin",
          "institution_admin",
          "spectator",
          "senior_teacher",
          "regular_teacher",
          "student",
          "parent",
        ],
        id: "tour-sidebar-nav-disciplinary-actions",
      },
    ],
  },
  {
    title: "REPORTS",
    items: [
      {
        Icon: MessageSquarePlus,
        label: "Report Card Comments",
        href: "/dashboard/report-card-comments",
        visible: ["institution_admin", "spectator"],
        id: "tour-sidebar-nav-report-card-comments",
      },
      {
        Icon: FileBarChart2,
        label: "Report Cards",
        href: "/dashboard/report-cards",
        visible: [
          "super_admin",
          "institution_admin",
          "spectator",
          "senior_teacher",
          "regular_teacher",
          "student",
          "parent",
        ],
        id: "tour-sidebar-nav-report-cards",
      },
      {
        Icon: FileClock,
        label: "Progress Reports",
        href: "/dashboard/progress-reports",
        visible: [
          "super_admin",
          "institution_admin",
          "spectator",
          "senior_teacher",
          "regular_teacher",
          "student",
          "parent",
        ],
        id: "tour-sidebar-nav-progress-reports",
      },
      {
        Icon: SlidersHorizontal,
        label: "Report Builder",
        href: "/dashboard/reports/builder",
        visible: [
          "super_admin",
          "institution_admin",
          "spectator",
          "senior_teacher",
        ],
        id: "tour-sidebar-nav-report-builder",
      },
    ],
  },
  {
    title: "COLLECTIVES",
    items: [
      {
        Icon: Building2,
        label: "Departments",
        href: "/dashboard/list/departments",
        visible: ["super_admin", "institution_admin", "spectator"],
        id: "tour-sidebar-nav-departments",
      },
      {
        Icon: LayoutGrid,
        label: "Classes",
        href: "/dashboard/list/classes",
        visible: [
          "super_admin",
          "institution_admin",
          "spectator",
          "senior_teacher",
          "regular_teacher",
        ],
        id: "tour-sidebar-nav-classes",
      },
      {
        Icon: Home,
        label: "Houses",
        href: "/dashboard/list/houses",
        visible: ["institution_admin", "spectator"],
        id: "tour-sidebar-nav-houses",
      },
    ],
  },
  {
    title: "ADMISSIONS",
    items: [
      {
        Icon: UserPlus2,
        label: "Registrations",
        href: "/dashboard/registrations",
        visible: ["super_admin", "institution_admin", "spectator"],
        id: "tour-sidebar-nav-registrations",
      },
    ],
  },
  {
    title: "ADMINISTRATION",
    items: [
      {
        Icon: CalendarDays,
        label: "Academic Calendar",
        href: "/dashboard/academic-calendar",
        visible: ["institution_admin", "spectator"],
        id: "tour-sidebar-nav-academic-calendar",
      },
      {
        Icon: CalendarRange,
        label: "Terms",
        href: "/dashboard/list/terms",
        visible: ["super_admin", "institution_admin", "spectator"],
        id: "tour-sidebar-nav-terms",
      },
      {
        Icon: RefreshCw,
        label: "Backfill Classes",
        href: "/dashboard/admin/backfill-student-classes",
        visible: ["super_admin", "institution_admin"],
        id: "tour-sidebar-nav-backfill-classes",
      },
      {
        Icon: FileClock,
        label: "Audit Log",
        href: "/dashboard/admin/audit-log",
        visible: ["super_admin", "institution_admin", "spectator"],
        id: "tour-sidebar-nav-audit-log",
      },
      {
        Icon: KeyRound,
        label: "Password Requests",
        href: "/dashboard/admin/password-requests",
        visible: ["super_admin", "institution_admin", "spectator"],
        id: "tour-sidebar-nav-password-requests",
      },
    ],
  },
  {
    title: "SYSTEM",
    items: [
      {
        Icon: Upload,
        label: "Import Data",
        href: "/dashboard/import",
        visible: [
          "super_admin",
          "institution_admin",
          "senior_teacher",
          "regular_teacher",
        ],
        id: "tour-sidebar-nav-import",
      },
      {
        Icon: Database,
        label: "Rebuild Summaries",
        href: "/dashboard/admin/rebuild-attendance-summaries",
        visible: ["institution_admin"],
        id: "tour-sidebar-nav-rebuild-summaries",
      },
    ],
  },
  {
    title: "OTHER",
    items: [
      {
        Icon: CircleUser,
        label: "User Profile",
        href: "/dashboard/profile",
        visible: [
          "super_admin",
          "institution_admin",
          "spectator",
          "senior_teacher",
          "regular_teacher",
          "student",
          "parent",
        ],
        id: "tour-sidebar-nav-profile",
      },
      {
        Icon: Palette,
        label: "Brand Settings",
        href: "/dashboard/brand-settings",
        visible: ["super_admin"],
        id: "tour-sidebar-nav-brand-settings",
      },
      {
        Icon: Building,
        label: "Institution Profile",
        href: "/dashboard/institution-profile",
        badge: "profileIncomplete",
        visible: ["institution_admin"],
        id: "tour-sidebar-nav-institution-profile",
      },
      {
        Icon: Info,
        label: "Institution Info",
        href: "/dashboard/institution-profile",
        visible: [
          "spectator",
          "senior_teacher",
          "regular_teacher",
          "student",
          "parent",
        ],
        id: "tour-sidebar-nav-institution-info",
      },
    ],
  },
];

// TEMPORARY, UI-ONLY: sidebar items students should not see for now (Report Cards, Progress
// Reports, Disciplinary Action), by item id. The routes and firestore.rules are untouched (the
// pages still load by URL); this only stops the links rendering. Delete an entry to bring it back.
export const STUDENT_TEMPORARILY_HIDDEN = new Set([
  "tour-sidebar-nav-report-cards",
  "tour-sidebar-nav-progress-reports",
  "tour-sidebar-nav-disciplinary-actions",
]);

// TEMPORARY, UI-ONLY: sidebar items the teacher roles should not see (Teachers, Parents), by item
// id. The rules let a teacher read students only, so those lists stay empty for them. The routes
// and firestore.rules are untouched; this only stops the links rendering. Delete an entry to
// bring it back.
export const TEACHER_TEMPORARILY_HIDDEN = new Set([
  "tour-sidebar-nav-teachers",
  "tour-sidebar-nav-parents",
]);

// The helpers that read menuSections live in sidebarNavHelpers.ts.
