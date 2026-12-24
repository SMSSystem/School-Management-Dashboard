import { test, expect } from "@playwright/test";
import { dismissTourIfPresent, forceLiveData, login, logout } from "./helpers";
import {
  HAS_ADMIN_SDK,
  db,
  institutionId,
  snapshotUser,
  userByEmail,
} from "./lesson-notes-support";

// Session changes on the Schedule page (SESSION_CHANGES_SPEC.md section 7, PR SC-C3a), against the QA institution. A
// subject of its own with one weekday slot for the QA student's class is seeded through the Admin SDK, with two
// changes in one week of the class's term: Wednesday cancelled, and Tuesday moved to Saturday. The admin opens that
// class's week and sees Wednesday's lesson muted with the reason and the moved lesson in a Saturday column. Everything
// seeded is removed afterwards. Run it on its own, only on the owner's word: it reads and writes production Firestore.

const INSTITUTION_NAME = process.env.QA_INSTITUTION_NAME;
const SUBJECT_NAME = "QA Schedule Changes Subject";
const REASON = "QA schedule change";
const BY = "qa-schedule-changes";
const fx = { iid: "", subjectId: "", classId: "", slotId: "", monday: "" };

const col = (name: string) =>
  db().collection("institutions").doc(fx.iid).collection(name);

const addDays = (iso: string, n: number) => {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

/** The Monday of the week holding `iso`. */
const mondayOf = (iso: string) =>
  addDays(iso, -((new Date(`${iso}T12:00:00Z`).getUTCDay() + 6) % 7));

/** This week in Jamaica, or the term's first full week when today is outside the term. */
function weekIn(start: string, end: string): string {
  const today = new Date(Date.now() - 5 * 3_600_000).toISOString().slice(0, 10);
  const monday = mondayOf(today >= start && today <= end ? today : start);
  return monday < start ? addDays(monday, 7) : monday;
}

test.describe.configure({ mode: "serial" });

test.beforeAll(async () => {
  test.skip(!HAS_ADMIN_SDK, "scripts/service-account.json is required");
  test.skip(!INSTITUTION_NAME, "QA_INSTITUTION_NAME missing from .env.qa");
  fx.iid = await institutionId();
  const student = await userByEmail(process.env.QA_ASSIGNMENTS_STUDENT_EMAIL!);
  fx.classId = (await snapshotUser(student.uid)).classId as string;
  const cls = (await col("classes").doc(fx.classId).get()).data() ?? {};
  const termId = cls.termId as string;
  const term = (await col("terms").doc(termId).get()).data() ?? {};
  fx.monday = weekIn(term.startDate as string, term.endDate as string);
  test.skip(
    addDays(fx.monday, 4) > (term.endDate as string),
    "no full week left in the class's term",
  );

  const now = new Date();
  const subject = col("subjects").doc();
  fx.subjectId = subject.id;
  await subject.set({
    name: SUBJECT_NAME,
    description: "QA fixture",
    institutionId: fx.iid,
    classScope: "class",
    classIds: [fx.classId],
    classNames: [cls.name ?? ""],
    teacherIds: [],
    teacherNames: [],
    cwWeight: 40,
    examWeight: 60,
    frequency: "daily",
    sessionDayOfWeek: [1, 2, 3, 4, 5],
    createdAt: now,
    createdBy: BY,
    updatedAt: now,
    updatedBy: BY,
  });
  const slot = col("timetable_slots").doc();
  fx.slotId = slot.id;
  await slot.set({
    institutionId: fx.iid,
    termId,
    termName: term.name ?? "",
    subjectId: fx.subjectId,
    subjectName: SUBJECT_NAME,
    teacherId: "",
    teacherName: "QA Teacher",
    classId: fx.classId,
    className: cls.name ?? "",
    days: ["mon", "tue", "wed", "thu", "fri"],
    startTime: "06:15",
    duration: 30,
    createdBy: BY,
    createdByRole: "institution_admin",
    createdAt: now,
  });
  const change = (originalDate: string, extra: Record<string, unknown>) =>
    col("sessionChanges")
      .doc(`sc_${fx.subjectId}_${fx.classId}_${originalDate}`)
      .set({
        institutionId: fx.iid,
        subjectId: fx.subjectId,
        classId: fx.classId,
        termId,
        originalDate,
        reason: REASON,
        createdBy: BY,
        createdByName: "QA",
        createdAt: now,
        updatedBy: BY,
        updatedAt: now,
        ...extra,
      });
  await change(addDays(fx.monday, 2), { kind: "cancelled", newDate: null });
  await change(addDays(fx.monday, 1), {
    kind: "postponed",
    newDate: addDays(fx.monday, 5),
  });
});

test.afterAll(async () => {
  if (!HAS_ADMIN_SDK || !fx.iid || !fx.subjectId) return;
  const changes = await col("sessionChanges")
    .where("subjectId", "==", fx.subjectId)
    .get();
  await Promise.all(changes.docs.map((d) => d.ref.delete()));
  if (fx.slotId)
    await col("timetable_slots")
      .doc(fx.slotId)
      .delete()
      .catch(() => undefined);
  await col("subjects")
    .doc(fx.subjectId)
    .delete()
    .catch(() => undefined);
});

test("a class's week shows a cancelled lesson muted and a moved one on Saturday", async ({
  page,
  context,
}) => {
  await forceLiveData(context);
  await login(page, {
    institutionLabel: INSTITUTION_NAME!,
    email: process.env.QA_ADMIN_EMAIL!,
    password: process.env.QA_ADMIN_PASSWORD!,
  });
  await dismissTourIfPresent(page);
  await page.goto(
    `/dashboard/schedule?by=class&id=${fx.classId}&week=${fx.monday}&view=week`,
  );
  await dismissTourIfPresent(page);

  const cancelled = page.getByRole("group", {
    name: new RegExp(`^${SUBJECT_NAME}, cancelled, reason: ${REASON}`),
  });
  // A holiday on that Wednesday would hide the lesson: check the week in the Academic Calendar before reading a failure.
  await expect(cancelled).toBeVisible({ timeout: 20_000 });
  await expect(cancelled.getByText(REASON, { exact: true })).toHaveAttribute(
    "title",
    REASON,
  );
  await expect(
    page.getByRole("group", {
      name: new RegExp(`^${SUBJECT_NAME}, moved from `),
    }),
  ).toBeVisible();
  await expect(page.getByRole("columnheader", { name: /^Sat / })).toBeVisible();
  await logout(page).catch(() => undefined);
});
