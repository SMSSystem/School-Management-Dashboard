import { useEffect, useState } from "react";
import { collection, doc, getDoc, onSnapshot, query, where } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { useAuth } from "@/lib/AuthContext";
import { onLoadError } from "@/lib/reportError";
import { useLinkedStudentIds } from "@/lib/useLinkedStudentIds";
import { institutionSubcollection, institutionSubdoc } from "@/lib/paths";
import {
  buildRoster,
  canViewRoster,
  childrenInAssignment,
  type Assignment,
  type RosterStudent,
  type Submission,
} from "@/lib/assignmentDetailLogic";

/** A parent's child on this assignment, and their submission (null until loaded, or when there is none). */
export type ParentChild = { id: string; name: string; submission: Submission | null };

// What the assignment detail page (scenes/(dashboard)/list/assignments/[id]) reads about the people on it, by
// who is looking: the class roster and every student's submission for a teacher or spectator, a student's own
// submission, and for a parent each linked child on the assignment and that child's submission. Moved
// from the page as it was.
export function useAssignmentParticipants(id: string | undefined, assignment: Assignment | null) {
  const { role, institutionId, user } = useAuth();

  const [roster, setRoster] = useState<RosterStudent[]>([]);
  const [rosterLoading, setRosterLoading] = useState(false);
  const [submissionsByStudent, setSubmissionsByStudent] = useState<Record<string, Submission>>({});

  const [mySubmission, setMySubmission] = useState<Submission | null>(null);

  const { linkedStudentIds, loading: linkedLoading } = useLinkedStudentIds();
  const [kids, setKids] = useState<RosterStudent[]>([]);
  // Which lookup `kids` answers: until it matches the current one, the children aren't known yet, and the page says
  // "Loading…" rather than "No linked child found".
  const kidsKey = `${assignment?.classId ?? ""}|${assignment?.subjectId ?? ""}|${linkedStudentIds.join(",")}`;
  const [kidsFor, setKidsFor] = useState<string | null>(null);
  const [kidSubmissions, setKidSubmissions] = useState<Record<string, Submission | null>>({});

  // Class roster — teacher/admin roles only, so a student/parent viewer
  // never triggers a query their own read scope wouldn't need anyway.
  useEffect(() => {
    if (!institutionId || institutionId === "*" || !assignment?.classId || !canViewRoster(role)) {
      setRoster([]);
      return;
    }
    setRosterLoading(true);
    return onSnapshot(
      query(
        collection(db, "users"),
        where("institutionId", "==", institutionId),
        where("role", "==", "student"),
        // everyone in the class, home or additional (lib/studentClasses.ts)
        where("classIds", "array-contains", assignment.classId),
      ),
      (snap) => {
        setRoster(buildRoster(snap.docs.map((d) => ({ id: d.id, data: d.data() })), assignment.classId, assignment.subjectId));
        setRosterLoading(false);
      },
      () => setRosterLoading(false),
    );
  }, [institutionId, assignment?.classId, assignment?.subjectId, role]);

  // Every student's current submission state for this assignment — §6.2's
  // "unfiltered, path-scoped" teacher grading view (small collection,
  // bounded by class size, no composite index needed).
  useEffect(() => {
    if (!institutionId || institutionId === "*" || !id || !canViewRoster(role)) {
      setSubmissionsByStudent({});
      return;
    }
    return onSnapshot(
      institutionSubcollection(institutionId, "assignments", id, "submissions"),
      (snap) => {
        const map: Record<string, Submission> = {};
        snap.docs.forEach((d) => {
          map[d.id] = { id: d.id, ...d.data() } as Submission;
        });
        setSubmissionsByStudent(map);
      },
      () => setSubmissionsByStudent({}),
    );
  }, [institutionId, id, role]);

  // Student's own submission — a direct single-document read (§6.2), not a query.
  useEffect(() => {
    if (!institutionId || institutionId === "*" || !id || role !== "student" || !user) {
      setMySubmission(null);
      return;
    }
    return onSnapshot(
      institutionSubdoc(institutionId, "assignments", id, "submissions", user.uid),
      (snap) => setMySubmission(snap.exists() ? ({ id: snap.id, ...snap.data() } as Submission) : null),
      () => setMySubmission(null),
    );
  }, [institutionId, id, role, user]);

  // Parent: the linked children on this assignment, by the parents' Assignments list's own rule (in the class, at
  // home or as an extra class, and taking the subject there), so a child whose assignment is listed is found here
  // too. Before 2026-12-15 only the home class counted, hiding an extra-class child's work.
  useEffect(() => {
    if (role !== "parent" || !assignment?.classId || linkedStudentIds.length === 0) {
      setKids([]);
      setKidsFor(kidsKey);
      return;
    }
    let cancelled = false;
    Promise.all(linkedStudentIds.map((sid) => getDoc(doc(db, "users", sid))))
      .then((snaps) => {
        if (cancelled) return;
        const docs = snaps.filter((snap) => snap.exists()).map((snap) => ({ id: snap.id, data: snap.data() ?? {} }));
        setKids(childrenInAssignment(docs, assignment.classId, assignment.subjectId));
        setKidsFor(kidsKey);
      })
      .catch((err) => {
        if (cancelled) return;
        setKidsFor(kidsKey);
        onLoadError("your child's class", () => setKids([]))(err);
      });
    return () => {
      cancelled = true;
    };
  }, [role, assignment?.classId, assignment?.subjectId, linkedStudentIds, kidsKey]);

  // Each such child's submission: a single-document listener per child (usually one).
  const kidIdsKey = kids.map((k) => k.uid).join(",");
  useEffect(() => {
    setKidSubmissions({});
    if (!institutionId || institutionId === "*" || !id || role !== "parent" || !kidIdsKey) return;
    const unsubs = kidIdsKey.split(",").map((kid) =>
      onSnapshot(
        institutionSubdoc(institutionId, "assignments", id, "submissions", kid),
        (snap) =>
          setKidSubmissions((prev) => ({
            ...prev,
            [kid]: snap.exists() ? ({ id: snap.id, ...snap.data() } as Submission) : null,
          })),
        () => setKidSubmissions((prev) => ({ ...prev, [kid]: null })),
      ),
    );
    return () => unsubs.forEach((u) => u());
  }, [institutionId, id, role, kidIdsKey]);

  const children: ParentChild[] = kids.map((k) => ({
    id: k.uid,
    name: k.name,
    submission: kidSubmissions[k.uid] ?? null,
  }));
  // The rubric's scores belong to one child, so they show only when exactly one child is on the assignment.
  const childSubmission = children.length === 1 ? children[0].submission : null;
  const childrenLoading = role === "parent" && (linkedLoading || !assignment || kidsFor !== kidsKey);

  return { roster, rosterLoading, submissionsByStudent, mySubmission, children, childrenLoading, childSubmission };
}
