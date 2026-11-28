import SearchBox from "@/components/SearchBox";
import FilterSelect from "@/components/FilterSelect";
import ResultCount from "@/components/ResultCount";
import { RUBRIC_TYPE_OPTIONS } from "@/lib/rubricList";

// The Rubrics page's search box, Type filter and count (docs/miscellaneous-specs/RUBRICS_UPLOAD_SPEC.md item 2.11), in the same
// style as the Lesson Notes page. The page filters the list it already holds, so this costs no reads.
export default function RubricListFilters({
  search,
  type,
  matching,
  total,
  page,
  loading,
  onSearch,
  onType,
}: {
  search: string;
  type: string;
  matching: number;
  total: number;
  page: number;
  loading: boolean;
  onSearch: (search: string) => void;
  onType: (type: string) => void;
}) {
  return (
    <div className="mt-4 flex flex-col gap-3">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <SearchBox
          label="Search rubrics"
          placeholder="Search rubrics…"
          value={search}
          onChange={onSearch}
          className="flex-1"
        />
        <FilterSelect
          label="Type"
          allLabel="All types"
          options={RUBRIC_TYPE_OPTIONS}
          value={type}
          onChange={onType}
        />
      </div>
      <ResultCount
        matching={matching}
        total={total}
        page={page}
        singular="rubric"
        plural="rubrics"
        loading={loading}
      />
    </div>
  );
}
