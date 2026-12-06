// Pure helpers over menuSections: which items a role sees, which item and group are
// active, and which groups collapse or need attention. The data is in sidebarNav.ts.
import { matchPath } from "react-router-dom";
import {
  menuSections,
  STUDENT_TEMPORARILY_HIDDEN,
  TEACHER_TEMPORARILY_HIDDEN,
  type MenuBadge,
  type MenuItem,
  type MenuSection,
} from "./sidebarNav";

const TEACHER_ROLES = new Set(["senior_teacher", "regular_teacher"]);

// Same rule NavLink uses: segment-aware prefix match, with "/dashboard" exact.
export function isItemActive(href: string, pathname: string): boolean {
  return (
    matchPath({ path: href, end: href === "/dashboard" }, pathname) !== null
  );
}

// Items this role actually sees: role-gated, minus the student and teacher temporary hides.
export function visibleItems(
  section: MenuSection,
  role: string | null,
): MenuItem[] {
  return section.items.filter(
    (item) =>
      role &&
      item.visible.includes(role) &&
      !(role === "student" && STUDENT_TEMPORARILY_HIDDEN.has(item.id)) &&
      !(TEACHER_ROLES.has(role) && TEACHER_TEMPORARILY_HIDDEN.has(item.id)),
  );
}

// The titled group containing the current route, among items this role can see.
export function findActiveSectionTitle(
  pathname: string,
  role: string | null,
): string | null {
  const section = menuSections.find(
    (s) =>
      s.title &&
      visibleItems(s, role).some((i) => isItemActive(i.href, pathname)),
  );
  return section?.title ?? null;
}

// A group collapses only when this role sees two or more of its items: toggling a
// single link saves nothing. The untitled Home section never collapses.
export function isGroupCollapsible(
  section: MenuSection,
  role: string | null,
): boolean {
  return !!section.title && visibleItems(section, role).length >= 2;
}

// True when one of the group's visible items carries a badge that is flagged now (Institution Profile
// while the profile is incomplete, Lesson Plans while plans wait for review). Lets a collapsed
// group's header carry the indicator its hidden item would have shown.
export function groupNeedsAttention(
  section: MenuSection,
  role: string | null,
  flagged: ReadonlySet<MenuBadge>,
): boolean {
  return visibleItems(section, role).some(
    (item) => item.badge !== undefined && flagged.has(item.badge),
  );
}
