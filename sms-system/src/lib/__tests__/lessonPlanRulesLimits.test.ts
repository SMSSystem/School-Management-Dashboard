import { describe, expect, it } from "vitest";
import rulesRaw from "../../../firestore.rules?raw";
import { LESSON_PLAN_LIMITS as L } from "../lessonPlanLimits";

// The editor's limits (lessonPlanLimits.ts) and firestore.rules' lesson-plan checks must agree, or a plan the editor
// accepts would be refused on save (LESSON_PLANS_FEATURE_SPEC.md section 8).

const rules = rulesRaw.replace(/\s+/g, " ");

describe("lesson plan limits match the rules", () => {
  it.each([
    ["title", `d.title.size() <= ${L.title}`],
    ["classes", `d.classIds.size() <= ${L.classes}`],
    ["lesson dates", `d.lessonDates.size() <= ${L.lessonDates}`],
    ["slots", `d.slotIds.size() <= ${L.slots}`],
    ["files", `d.attachments.size() <= ${L.files}`],
    ["review comment", `d.reviewComment.size() <= ${L.reviewComment}`],
    ["objectives", `b.objectives.size() <= ${L.objectives}`],
    ["key concepts", `b.keyConcepts.size() <= ${L.keyConcepts}`],
    ["activities", `b.activities.size() <= ${L.activities}`],
    ["materials", `b.materials.size() <= ${L.materials}`],
    ["links", `b.links.size() <= ${L.links}`],
    ["linked records", `b.linked.size() <= ${L.linked}`],
    ["assessment", `b.assessment.size() <= ${L.assessment}`],
    ["long text", `b.priorKnowledge.size() <= ${L.longText}`],
  ])("%s", (_name, check) => {
    expect(rules).toContain(check);
  });

  it("chooses one kind of plan update per write", () => {
    expect(rules).toContain("&& lessonPlanUpdateAllowed();");
    expect(rules).toContain(
      "changed.hasOnly(['hasReflection']) ? lessonPlanReflectionFlag()",
    );
  });
});
