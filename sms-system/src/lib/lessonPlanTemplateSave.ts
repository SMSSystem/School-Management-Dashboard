import { serverTimestamp, setDoc } from "firebase/firestore";
import { institutionDoc } from "./paths";
import { templateSections, type PlanTemplate } from "./lessonPlanTemplate";

// Saving the school's lesson plan template (LESSON_PLANS_FEATURE_SPEC.md section 6.1). The rules accept a save only when
// it raises the version by exactly one (or starts it at 1), so two admins saving at once can't both win: the second is
// refused and reloads. A plan written with an older version shows as possibly outdated (lessonPlanOutdated.ts).

export async function saveLessonPlanTemplate(
  institutionId: string,
  uid: string,
  edited: PlanTemplate,
): Promise<number> {
  const version = edited.version + 1;
  await setDoc(
    institutionDoc(institutionId, "lessonPlanSettings", "template"),
    {
      version,
      sections: templateSections(edited),
      updatedBy: uid,
      updatedAt: serverTimestamp(),
    },
  );
  return version;
}
