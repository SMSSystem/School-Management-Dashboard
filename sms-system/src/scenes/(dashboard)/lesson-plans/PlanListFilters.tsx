import FilterSelect from "@/components/FilterSelect";
import SearchBox from "@/components/SearchBox";
import { STATUS_LABEL } from "@/lib/lessonPlanStatus";
import type { LessonPlanStatus } from "@/types/lessonPlans";
import type { filterOptions, PlanFilters } from "./lessonPlansView";

const STATUS_OPTIONS = (Object.keys(STATUS_LABEL) as LessonPlanStatus[]).map(
  (s) => ({ value: s, label: STATUS_LABEL[s] }),
);

// The list's search box and filters (LESSON_PLANS_FEATURE_SPEC.md section 11.2). The term filter says "Time block" for a
// custom calendar.
export default function PlanListFilters({
  filters,
  options,
  termLabel,
  onChange,
}: {
  filters: PlanFilters;
  options: ReturnType<typeof filterOptions>;
  termLabel: string;
  onChange: (next: Partial<PlanFilters>) => void;
}) {
  return (
    <div id="tour-lesson-plans-filters" className="mt-4 flex flex-col gap-3">
      <SearchBox
        label="Search lesson plans"
        placeholder="Search by title, subject, class or teacher…"
        value={filters.search}
        onChange={(search) => onChange({ search })}
        className="w-full"
      />
      <div className="flex flex-wrap items-center gap-3">
        <FilterSelect
          label={termLabel}
          allLabel={`All ${termLabel.toLowerCase()}s`}
          options={options.terms}
          value={filters.termId}
          onChange={(termId) => onChange({ termId, week: "" })}
        />
        <FilterSelect
          label="Week"
          allLabel="All weeks"
          options={options.weeks}
          value={filters.week}
          onChange={(week) => onChange({ week })}
        />
        <FilterSelect
          label="Subject"
          allLabel="All subjects"
          options={options.subjects}
          value={filters.subjectId}
          onChange={(subjectId) => onChange({ subjectId })}
        />
        <FilterSelect
          label="Class"
          allLabel="All classes"
          options={options.classes}
          value={filters.classId}
          onChange={(classId) => onChange({ classId })}
        />
        <FilterSelect
          label="Status"
          allLabel="All statuses"
          options={STATUS_OPTIONS}
          value={filters.status}
          onChange={(status) =>
            onChange({ status: status as PlanFilters["status"] })
          }
        />
      </div>
    </div>
  );
}
