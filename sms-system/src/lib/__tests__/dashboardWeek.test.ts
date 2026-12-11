import { describe, expect, it } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { flat } from "./sourceText";
import weekRaw from "../../scenes/(dashboard)/schedule/DashboardWeek.tsx?raw";
import regularRaw from "../../scenes/(dashboard)/regular-teacher/index.tsx?raw";
import seniorRaw from "../../scenes/(dashboard)/senior-teacher/index.tsx?raw";
import parentRaw from "../../scenes/(dashboard)/parent/index.tsx?raw";
import teacherRaw from "../../scenes/(dashboard)/list/teachers/[id]/index.tsx?raw";

// PUBLIC_HOLIDAYS_SPEC H4 (PR D): the dashboards' week calendar is the Schedule page's week grid, which marks
// holidays, read once and cached; react-big-calendar, moment and their CSS are gone.

const appDir = resolve(__dirname, "../../..");
const read = (path: string) => readFileSync(resolve(appDir, path), "utf8");

describe("the dashboards week schedule", () => {
  const pages = { regularRaw, seniorRaw, parentRaw, teacherRaw };

  it.each(Object.entries(pages))(
    "%s shows the dashboard week, not the old calendar",
    (_, src) => {
      expect(flat(src)).toMatch(
        /import (DashboardWeek|\{ ?MyWeekCard ?\}) from "@\/scenes\/\(dashboard\)\/schedule\/DashboardWeek";/,
      );
      expect(src).not.toMatch(/BigCalend|EventCalendar/);
    },
  );

  it("reuses the Schedule grid and the cached timetable reads, with no listener", () => {
    const week = flat(weekRaw);
    expect(week).toContain("ScheduleWeekGrid");
    expect(week).toContain("useWeekTimetable(");
    expect(week).toContain("useClassTimetable(");
    // A child's week reads the terms covering it when no term is active (a break).
    expect(week).toContain("childTermOverride(termIds, activeIds)");
    expect(week).not.toContain("onSnapshot");
  });

  it("a teacher detail page links to that teacher on the Schedule page", () => {
    expect(flat(teacherRaw)).toContain(
      flat("`/dashboard/schedule?by=teacher&id=${encodeURIComponent(id)}`"),
    );
  });

  it("react-big-calendar, moment and their CSS are gone", () => {
    const pkg = JSON.parse(read("package.json")) as {
      dependencies?: Record<string, string>;
      devDependencies?: Record<string, string>;
    };
    const names = Object.keys({ ...pkg.dependencies, ...pkg.devDependencies });
    expect(names).not.toContain("react-big-calendar");
    expect(names).not.toContain("@types/react-big-calendar");
    expect(names).not.toContain("moment");
    expect(read("src/index.css")).not.toContain(".rbc-");
    expect(existsSync(resolve(appDir, "src/components/BigCalender.tsx"))).toBe(
      false,
    );
    expect(
      existsSync(resolve(appDir, "src/components/EventCalendar.tsx")),
    ).toBe(false);
  });
});
