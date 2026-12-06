import { useEffect, useState } from "react";
import { NavLink, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "@/lib/AuthContext";
import { useConfirmLeave } from "@/hooks/useNavigationGuard";
import { getPersistedFilter, setPersistedFilter } from "@/lib/filterPersistence";
import { prefetchIntent } from "@/routes/lazyPages";
import AppVersionTag from "@/components/AppVersionTag";
import { useLessonPlanReviewCount } from "@/hooks/useLessonPlanReviewCount";
import { useNextStep } from "nextstepjs";
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Route,
} from "lucide-react";
import { menuSections, type MenuBadge } from "@/lib/sidebarNav";
import {
  findActiveSectionTitle,
  groupNeedsAttention,
  isGroupCollapsible,
  visibleItems,
} from "@/lib/sidebarNavHelpers";

interface MenuProps {
  collapsed?: boolean;
  onToggle?: () => void;
  // Rendered inside the mobile drawer: no collapse toggle, roomier tap targets.
  mobile?: boolean;
  // Called before an action that navigates on its own (Start Tour), so the layout
  // can close the drawer; it otherwise closes only when the pathname changes.
  onNavigate?: () => void;
}

// Collapsed/expanded state per group title, kept in sessionStorage (per tab,
// cleared on logout with the other persisted filters). "1" = open, "0" = closed.
const SIDEBAR_PERSIST_PAGE = "sidebar";

// Class strings the sidebar repeats. Kept whole, so Tailwind finds every class in this file.
// A sidebar row: the links and the Start Tour button.
const NAV_ROW =
  "group flex items-center gap-2.5 rounded-lg motion-safe:transition-colors motion-safe:duration-150 text-[13px] font-medium";
const NAV_ROW_IDLE =
  "text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100";
const NAV_ICON =
  "shrink-0 w-4 h-4 motion-safe:transition-transform motion-safe:duration-150 motion-safe:group-hover:scale-105";
// A group's heading text, with or without a collapse button.
const GROUP_HEADING_TEXT = "text-[10px] uppercase tracking-[0.12em] font-semibold text-slate-500 dark:text-slate-400";
// The amber "needs attention" dot.
const ATTENTION_DOT = "h-2 w-2 rounded-full bg-amber-400";

// The badges flagged now, whose collapsed group shows a dot: an incomplete institution profile, and plans waiting
// for review.
function flaggedBadges(profileIncomplete: boolean, reviewCount: number): ReadonlySet<MenuBadge> {
  const flagged = new Set<MenuBadge>();
  if (profileIncomplete) flagged.add("profileIncomplete");
  if (reviewCount > 0) flagged.add("lessonPlanReviews");
  return flagged;
}

// The count of plans waiting for review on the Lesson Plans item: a number beside the label, or a dot on the icon when
// the sidebar is collapsed. Screen readers hear it as words with the link's name. Nothing when none wait.
function ReviewBadge({ count, collapsed }: { count: number; collapsed: boolean }) {
  if (count <= 0) return null;
  return (
    <>
      <span className="sr-only">{` (${count} to review)`}</span>
      {collapsed ? (
        <span aria-hidden="true" className={`absolute ml-4 -mt-4 ${ATTENTION_DOT}`} />
      ) : (
        <span
          aria-hidden="true"
          className="ml-auto rounded-full bg-amber-100 px-1.5 text-[11px] font-semibold leading-5 text-amber-900 dark:bg-amber-900/50 dark:text-amber-100"
        >
          {count}
        </span>
      )}
    </>
  );
}

// A titled group's heading: a button that opens and closes the group when it has two or more items,
// otherwise plain text. A closed group's button carries the dot its hidden item would show.
function GroupHeading({
  title,
  collapsible,
  isOpen,
  attention,
  mobile,
  onToggle,
}: {
  title: string;
  collapsible: boolean;
  isOpen: boolean;
  attention: boolean;
  mobile: boolean;
  onToggle: () => void;
}) {
  if (!collapsible) {
    return <h2 className={`${GROUP_HEADING_TEXT} mt-4 mb-1 px-2.5`}>{title}</h2>;
  }
  return (
    <h2 className="mt-4 mb-1">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={isOpen}
        aria-controls={`sidebar-group-${title.toLowerCase()}`}
        className={`flex w-full items-center justify-between rounded-md px-2.5 ${GROUP_HEADING_TEXT} hover:text-slate-700 dark:hover:text-slate-300 ${mobile ? "min-h-11" : ""}`}
      >
        <span className="flex items-center gap-1.5">
          {title}
          {attention && <span role="img" aria-label="Needs attention" className={`${ATTENTION_DOT} shrink-0`} />}
        </span>
        <ChevronDown
          className={`w-3 h-3 shrink-0 motion-safe:transition-transform motion-safe:duration-150 ${isOpen ? "" : "-rotate-90"}`}
        />
      </button>
    </h2>
  );
}

const Menu = ({ collapsed = false, onToggle, mobile = false, onNavigate }: MenuProps) => {
  const { role, institution } = useAuth();
  const { pathname } = useLocation();
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>(() => {
    const initial: Record<string, boolean> = {};
    for (const section of menuSections) {
      if (!section.title) continue;
      const persisted = getPersistedFilter(SIDEBAR_PERSIST_PAGE, section.title);
      initial[section.title] = persisted === "" ? true : persisted === "1"; // default: open
    }
    return initial;
  });

  const toggleGroup = (title: string) => {
    const next = !openGroups[title];
    setOpenGroups((prev) => ({ ...prev, [title]: next }));
    setPersistedFilter(SIDEBAR_PERSIST_PAGE, title, next ? "1" : "0");
  };

  // One-time nudge on navigation (or role change): open the group holding the
  // current route. Not a render-time override, so a user can still collapse it.
  useEffect(() => {
    const title = findActiveSectionTitle(pathname, role);
    if (!title) return;
    setOpenGroups((prev) => (prev[title] ? prev : { ...prev, [title]: true }));
    setPersistedFilter(SIDEBAR_PERSIST_PAGE, title, "1");
  }, [pathname, role]);

  const { startNextStep } = useNextStep();
  const navigate = useNavigate();
  const confirmLeave = useConfirmLeave();
  const profileIncomplete =
    role === "institution_admin" &&
    institution != null &&
    !institution.profileComplete;
  // Plans waiting for review (an admin's or a senior teacher's, else 0): a count on the item, and the collapsed group's dot.
  const reviewCount = useLessonPlanReviewCount();
  const flagged = flaggedBadges(profileIncomplete, reviewCount);

  return (
    <nav
      aria-label="Main navigation"
      className={`flex flex-col gap-0.5 py-3 ${collapsed ? "px-1.5" : "px-3"}`}
    >
      {/* Collapse toggle (desktop only — the mobile drawer is always open) */}
      <div className={`${mobile ? "hidden" : "flex"} mb-2 ${collapsed ? "justify-center" : "justify-end"}`}>
        <button
          id="tour-sidebar-collapse-toggle"
          onClick={onToggle}
          title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          className="w-7 h-7 flex items-center justify-center rounded-md text-slate-500 hover:text-slate-700 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-slate-200 dark:hover:bg-slate-800 motion-safe:transition-colors motion-safe:duration-150"
        >
          {collapsed ? (
            <ChevronRight className="w-4 h-4" />
          ) : (
            <ChevronLeft className="w-4 h-4" />
          )}
        </button>
      </div>

      {menuSections.map((section) => {
        const items = visibleItems(section, role);
        if (items.length === 0) return null;

        // A group with two or more visible items collapses; a one-item group (and
        // Home) keeps a plain heading and is always open. Icon-only mode ignores
        // group state so every icon stays reachable.
        const collapsible = isGroupCollapsible(section, role);
        const slug = section.title.toLowerCase();
        const isOpen = !collapsible || openGroups[section.title];
        const open = collapsed || isOpen;

        return (
          <div key={section.title || "home"} className="flex flex-col">
            {section.title && !collapsed && (
              <GroupHeading
                title={section.title}
                collapsible={collapsible}
                isOpen={isOpen}
                attention={!isOpen && groupNeedsAttention(section, role, flagged)}
                mobile={mobile}
                onToggle={() => toggleGroup(section.title)}
              />
            )}
            {section.title && collapsed && (
              <div className="my-2 border-t border-slate-200 dark:border-slate-800" />
            )}

            {/* Stays mounted so aria-controls always resolves; `hidden` wins over
                `flex` only because Tailwind v4's reset forces [hidden] to display:none. */}
            <div id={slug ? `sidebar-group-${slug}` : undefined} hidden={!open} className="flex flex-col">
              {items.map((item) => {
                const { Icon } = item;
                return (
                  <NavLink
                    to={item.href}
                    key={item.id}
                    id={item.id}
                    end={item.href === "/dashboard"}
                    title={collapsed ? item.label : undefined}
                    // Pages load on demand: start fetching this one when the pointer or focus
                    // rests on the link for a moment, before the click.
                    onMouseEnter={() => prefetchIntent.start(item.href)}
                    onMouseLeave={() => prefetchIntent.cancel(item.href)}
                    onFocus={() => prefetchIntent.start(item.href)}
                    onBlur={() => prefetchIntent.cancel(item.href)}
                    className={({ isActive }) =>
                      [
                        NAV_ROW,
                        mobile ? "min-h-11 py-2.5 text-sm" : "py-2",
                        collapsed ? "justify-center px-2" : "px-2.5",
                        isActive ? "nav-item-active" : NAV_ROW_IDLE,
                      ].join(" ")
                    }
                  >
                    <Icon className={NAV_ICON} />

                    {!collapsed && (
                      <span className="truncate leading-none">{item.label}</span>
                    )}

                    <ReviewBadge
                      count={item.badge === "lessonPlanReviews" ? reviewCount : 0}
                      collapsed={collapsed}
                    />

                    {item.badge === "profileIncomplete" &&
                      flagged.has("profileIncomplete") &&
                      !collapsed && (
                        <>
                          <span className="sr-only"> (needs attention)</span>
                          <span aria-hidden="true" className={`ml-auto ${ATTENTION_DOT} shrink-0`} />
                        </>
                      )}
                  </NavLink>
                );
              })}
            </div>
          </div>
        );
      })}

      {/* Start Tour button (temporarily hidden for students, UI-only) */}
      {role !== "student" && (
      <div className={`mt-auto pt-4 border-t border-slate-200 dark:border-slate-800 ${collapsed ? "flex justify-center" : ""}`}>
        <button
          id="tour-sidebar-start-tour"
          type="button"
          onClick={() => confirmLeave(() => { onNavigate?.(); navigate('/dashboard'); startNextStep(role ?? ''); })}
          title="Start Tour"
          aria-label="Start Tour"
          className={`${NAV_ROW} py-2 ${NAV_ROW_IDLE} ${mobile ? "min-h-11" : ""} ${collapsed ? "justify-center px-2" : "px-2.5 w-full"}`}
        >
          <Route className={NAV_ICON} />
          {!collapsed && <span className="truncate leading-none">Start Tour</span>}
        </button>
      </div>
      )}

      {/* The running version; with no Start Tour button above it, it is what goes to the bottom. */}
      <AppVersionTag className={`${role === "student" ? "mt-auto " : ""}pt-2 truncate ${collapsed ? "text-center" : "px-2.5"}`} />
    </nav>
  );
};

export default Menu;
