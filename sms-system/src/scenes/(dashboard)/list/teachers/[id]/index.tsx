import { useState, useEffect } from "react";
import { useParams, Link } from "react-router-dom";
import {
  doc,
  getDoc,
  query,
  where,
  onSnapshot,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import { fetchUserPhotoUrl } from "@/lib/userPhoto";
import { onLoadError } from "@/lib/reportError";
import { useAuth } from "@/lib/AuthContext";
import { institutionCollection, institutionDoc } from "@/lib/paths";
import { useInstitutionDepartments } from "@/hooks/useInstitutionDepartments";
import DashboardWeek from "@/scenes/(dashboard)/schedule/DashboardWeek";
import { Mail, Phone, Building2, LayoutGrid, User } from "lucide-react";
import { formatPhoneForDisplay } from "@/lib/phone";

type TeacherInfo = {
  name: string;
  email: string;
  phone?: string;
  teacherType?: string;
  gender?: string;
  departmentName?: string;
  assignedClassName?: string;
  homeroomRoom?: string;
  homeroomBuilding?: string;
};

// Admins and spectators can choose any teacher on the Schedule page, so the link opens this teacher's week there.
function teacherScheduleLink(id: string | undefined, role: string | null | undefined): string | null {
  if (!id || (role !== "institution_admin" && role !== "spectator")) return null;
  return `/dashboard/schedule?by=teacher&id=${encodeURIComponent(id)}`;
}

const SingleTeacherPage = () => {
  const { id } = useParams<{ id: string }>();
  const { institutionId, role } = useAuth();
  const { data: departments = [] } = useInstitutionDepartments();
  const institutionHasDepartments = departments.length > 0;

  const [loading, setLoading] = useState(true);
  const [teacher, setTeacher] = useState<TeacherInfo | null>(null);
  const [subjects, setSubjects] = useState<{ id: string; name: string }[]>([]);

  // Not part of the users/{uid} fetch below — photos live in their own
  // subcollection doc (PHOTO_UPLOAD_SPEC.md §Background). This page has no
  // edit action of its own (editing happens from the List Teachers table
  // row), so no onClose staleness concern here. A teacher with no photo has
  // no document, and a plain getDoc on a missing photo is refused for staff
  // (lib/userPhoto.ts), so this reads it with the institution-filtered query,
  // using the teacher's own institution once the profile below has loaded.
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [teacherInstitutionId, setTeacherInstitutionId] = useState<string | undefined>();
  useEffect(() => {
    if (!id || !teacherInstitutionId) return;
    fetchUserPhotoUrl(id, teacherInstitutionId).then(
      setPhotoUrl,
      onLoadError("the photo", undefined, { quiet: true }),
    );
  }, [id, teacherInstitutionId]);

  useEffect(() => {
    if (!id) return;
    let cancelled = false;

    getDoc(doc(db, "users", id))
      .then(async (userSnap) => {
        if (cancelled) return;
        if (!userSnap.exists()) {
          setLoading(false);
          return;
        }

        const u = userSnap.data();
        setTeacherInstitutionId(typeof u.institutionId === "string" ? u.institutionId : undefined);

        let assignedClassName: string | undefined;
        if (u.assignedClassId && typeof u.institutionId === "string") {
          const classSnap = await getDoc(
            institutionDoc(u.institutionId, "classes", u.assignedClassId as string),
          );
          if (classSnap.exists()) {
            assignedClassName = classSnap.data().name as string;
          }
        }

        let departmentName: string | undefined;
        if (u.departmentId && typeof u.institutionId === "string") {
          const deptSnap = await getDoc(
            institutionDoc(u.institutionId, "departments", u.departmentId as string),
          );
          if (deptSnap.exists()) departmentName = deptSnap.data().name as string;
        }

        if (!cancelled) {
          setTeacher({
            name: (u.name as string) ?? "—",
            email: (u.email as string) ?? "",
            phone: u.phone as string | undefined,
            teacherType: u.role === "senior_teacher" ? "senior" : "regular",
            gender: u.gender === "Male" || u.gender === "Female" ? u.gender : undefined,
            departmentName,
            assignedClassName,
            homeroomRoom: u.homeroomRoom as string | undefined,
            homeroomBuilding: u.homeroomBuilding as string | undefined,
          });
          setLoading(false);
        }
      })
      .catch((err) => {
        console.error("Failed to load teacher detail:", err);
        if (!cancelled) setLoading(false);
      });

    return () => { cancelled = true; };
  }, [id]);

  useEffect(() => {
    if (!id || !institutionId || institutionId === "*") return;
    return onSnapshot(
      query(
        institutionCollection(institutionId, "subjects"),
        where("teacherIds", "array-contains", id),
      ),
      (snap) =>
        setSubjects(snap.docs.map((d) => ({ id: d.id, name: d.data().name as string }))),
      () => setSubjects([]),
    );
  }, [id, institutionId]);

  if (loading) {
    return <div className="p-8 text-center text-sm text-gray-500">Loading…</div>;
  }

  if (!teacher) {
    return (
      <div className="p-8 text-center flex flex-col items-center gap-3">
        <p className="text-gray-500">Teacher not found.</p>
        <Link to="/dashboard/list/teachers" className="text-sky-600 underline text-sm">
          ← Back to Teachers
        </Link>
      </div>
    );
  }

  return (
    <div className="p-4 flex flex-col gap-4">
      <Link to="/dashboard/list/teachers" className="text-sm text-sky-600 hover:underline self-start">
        ← Back to Teachers
      </Link>

      {/* Info card */}
      <div className="bg-slate-700 dark:bg-slate-800 py-6 px-6 rounded-md flex flex-col gap-4 text-gray-100">
        <div className="flex items-start gap-4 flex-wrap">
          {photoUrl ? (
            <img
              src={photoUrl}
              alt=""
              className="w-16 h-16 rounded-full object-cover ring-2 ring-white/30 shrink-0"
            />
          ) : (
            <div className="w-16 h-16 rounded-full bg-sky-500 flex items-center justify-center text-white text-lg font-semibold shrink-0">
              {(teacher.name[0] ?? "?").toUpperCase()}
            </div>
          )}
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-3 flex-wrap">
              <h1 className="text-2xl font-semibold text-white">{teacher.name}</h1>
              <span className="text-xs px-2 py-0.5 rounded-full bg-white/20 text-gray-100 font-medium">
                {teacher.teacherType === "senior" ? "Senior Teacher" : "Regular Teacher"}
              </span>
            </div>

            <dl className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-2 text-sm">
              <div className="flex items-center gap-2">
                <Mail className="w-3.5 h-3.5 shrink-0 opacity-70" />
                <span className="truncate">{teacher.email || "—"}</span>
              </div>
              {teacher.phone && (
                <div className="flex items-center gap-2">
                  <Phone className="w-3.5 h-3.5 shrink-0 opacity-70" />
                  <span>{formatPhoneForDisplay(teacher.phone)}</span>
                </div>
              )}
              {/* Optional for teachers (PEOPLE_LIST_FILTERS_SPEC.md, section 8): blank reads "Not recorded". */}
              <div className="flex items-center gap-2">
                <User className="w-3.5 h-3.5 shrink-0 opacity-70" aria-hidden="true" />
                <span>Gender: {teacher.gender ?? "Not recorded"}</span>
              </div>
              {teacher.departmentName ? (
                <div className="flex items-center gap-2">
                  <Building2 className="w-3.5 h-3.5 shrink-0 opacity-70" />
                  <span>Department: {teacher.departmentName}</span>
                </div>
              ) : (
                institutionHasDepartments && (
                  <div className="flex items-center gap-2 text-amber-300">
                    <Building2 className="w-3.5 h-3.5 shrink-0" />
                    <span>No department — senior teachers can't see this teacher's notes or assignments.</span>
                  </div>
                )
              )}
              {teacher.assignedClassName && (
                <div className="flex items-center gap-2">
                  <LayoutGrid className="w-3.5 h-3.5 shrink-0 opacity-70" />
                  <span>
                    Homeroom: {teacher.assignedClassName}
                    {teacher.homeroomRoom
                      ? ` — Room ${teacher.homeroomRoom}${teacher.homeroomBuilding ? `, ${teacher.homeroomBuilding}` : ""}`
                      : ""}
                  </span>
                </div>
              )}
            </dl>
          </div>
        </div>
      </div>

      {/* Subjects */}
      <div className="bg-white dark:bg-gray-800 p-4 rounded-md">
        <h2 className="text-base font-semibold mb-3">Subjects Taught</h2>
        {subjects.length === 0 ? (
          <p className="text-sm text-gray-400 dark:text-gray-500">No subjects assigned.</p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {subjects.map((s) => (
              <span
                key={s.id}
                className="text-sm px-3 py-1 rounded-full bg-sky-100 text-sky-800 dark:bg-sky-900/30 dark:text-sky-300"
              >
                {s.name}
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Schedule */}
      <div className="bg-white dark:bg-gray-800 rounded-md p-4">
        <h2 className="text-base font-semibold mb-2">Schedule</h2>
        <DashboardWeek
          of={{ by: "teacher", id }}
          link={teacherScheduleLink(id, role)}
        />
      </div>
    </div>
  );
};

export default SingleTeacherPage;
