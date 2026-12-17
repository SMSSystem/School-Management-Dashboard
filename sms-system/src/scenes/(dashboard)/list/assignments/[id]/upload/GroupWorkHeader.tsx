import {
  GROUP_UNAVAILABLE_MESSAGE,
  JOINED_AFTER_MESSAGE,
  type StudentGroupPanel,
} from "@/lib/groupWorkPanel";

// The top of a student's panel on a group assignment (GROUP_WORK_SPEC.md section 8, PR W2b2): their group and its
// members, or why they hand in on their own. Nothing for a student in no group (GW13), who hands in as before.
export function GroupWorkHeader({
  group,
}: {
  group: StudentGroupPanel | null;
}) {
  if (!group) return null;
  if (group.mode === "group") {
    return (
      <div className="flex flex-col gap-1 text-sm">
        <p className="font-medium">Your group: {group.name}</p>
        <ul
          aria-label={`Members of ${group.name}`}
          className="flex flex-wrap gap-x-3 gap-y-1 text-gray-700 dark:text-gray-300"
        >
          {group.memberNames.map((name, i) => (
            <li key={`${name}-${i}`}>{name}</li>
          ))}
        </ul>
      </div>
    );
  }
  if (group.mode === "joinedAfter") {
    return (
      <p className="text-sm text-gray-700 dark:text-gray-200">
        Your group: {group.name}. {JOINED_AFTER_MESSAGE}
      </p>
    );
  }
  if (group.mode === "unavailable") {
    return (
      <p role="alert" className="text-sm text-red-700 dark:text-red-300">
        {GROUP_UNAVAILABLE_MESSAGE}
      </p>
    );
  }
  return null;
}
