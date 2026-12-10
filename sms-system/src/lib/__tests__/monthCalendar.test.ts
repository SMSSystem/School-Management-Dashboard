// The one month calendar (PUBLIC_HOLIDAYS_SPEC.md 8 and 10, PR C1): days off are named, not shown by colour alone,
// the key explains every mark, the next days off are listed, and every dashboard passes the cached days.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import calendarSrc from "../../components/MonthCalendar.tsx?raw";
import iconSrc from "../../components/DayOffIcon.tsx?raw";
import adminSrc from "../../scenes/(dashboard)/admin/index.tsx?raw";
import spectatorSrc from "../../scenes/(dashboard)/spectator/index.tsx?raw";
import studentSrc from "../../scenes/(dashboard)/student/index.tsx?raw";
import parentSrc from "../../scenes/(dashboard)/parent/index.tsx?raw";
import seniorSrc from "../../scenes/(dashboard)/senior-teacher/index.tsx?raw";
import { flat } from "./sourceText";

// CSS is read from disk: a `?raw` CSS import is empty under the test runner.
const cssSrc = readFileSync(
  new URL("../../components/monthCalendar.css", import.meta.url),
  "utf8",
);
const indexCss = readFileSync(
  new URL("../../index.css", import.meta.url),
  "utf8",
);

describe("the month calendar", () => {
  const src = flat(calendarSrc);

  it("names a day off for screen readers, with the icon hidden beside it", () => {
    expect(src).toContain(
      flat('<span className="sr-only">, {nonSchoolLabelInline(off)}</span>'),
    );
    expect(flat(iconSrc)).toContain(flat('aria-hidden="true"'));
    expect(flat(iconSrc)).toContain("PartyPopper");
    expect(flat(iconSrc)).toContain("DoorClosed");
  });

  it("explains every mark in its key and lists the next days off", () => {
    for (const words of [
      "Today",
      "Class day",
      '"Public holiday"',
      '"School closed"',
      "Upcoming days off",
      "No days off coming up.",
    ])
      expect(src).toContain(words);
    expect(src).toContain(
      flat("upcomingDaysOff(daysOff, todayIso(), UPCOMING_COUNT)"),
    );
  });

  it("marks a day off with a bar as well as a tint, in both themes", () => {
    for (const rule of [
      ".day-off--public",
      ".day-off--closure",
      "box-shadow: inset 0 -3px 0",
      ".dark .react-calendar__tile.day-off--public",
    ])
      expect(cssSrc).toContain(rule);
  });

  // C1 review fixes. Selectors are compared with whitespace removed, as Prettier wraps them.
  const css = cssSrc.replace(/\s+/g, "");

  it("gives today dark text in dark mode only while it is yellow, never when selected, hovered or focused", () => {
    expect(css).toContain(
      ".dark.react-calendar__tile--now:not(.react-calendar__tile--active):not(:hover):not(:focus){color:#111827!important;}",
    );
    expect(css).not.toMatch(/\.dark\.react-calendar__tile--now\{color/);
    expect(css).not.toMatch(/tile--active\{color:#111827/);
  });

  it("never forces a day off's text colour, and leaves other months' dates grey and untinted", () => {
    const dayOffRules = css.split("}").filter((r) => r.includes("day-off--"));
    expect(
      dayOffRules.some((r) => /[{;]color:#[0-9a-f]+!important/.test(r)),
    ).toBe(false);
    for (const r of dayOffRules.filter((r) => r.includes("background-color")))
      expect(r).toContain(
        ":not(.react-calendar__month-view__days__day--neighboringMonth)",
      );
  });

  it("puts the icon in the corner, so a week with a day off is no taller", () => {
    expect(css).toMatch(
      /\.react-calendar__tile\.day-off-icon\{position:absolute;top:2px;right:2px;/,
    );
  });

  it("brings its styles with it, so the first page load carries none of them", () => {
    expect(calendarSrc).toContain('import "./monthCalendar.css";');
    expect(indexCss).not.toContain(".react-calendar");
  });
});

describe("every dashboard calendar", () => {
  it("is the month calendar with the school's days off", () => {
    for (const page of [
      adminSrc,
      spectatorSrc,
      studentSrc,
      parentSrc,
      seniorSrc,
    ]) {
      expect(page).toContain(
        'import MonthCalendar from "@/components/MonthCalendar";',
      );
      expect(page).toContain("const daysOff = useDaysOff();");
      expect(page).not.toMatch(/MiniCalendar|CalendarCard/);
    }
  });

  it("keeps the Home calendar's tour id for admins, and none on the spectator's Home", () => {
    expect(adminSrc).toContain(
      '<MonthCalendar id="tour-home-calendar-card" daysOff={daysOff} />',
    );
    expect(spectatorSrc).toContain("<MonthCalendar daysOff={daysOff} />");
  });
});
