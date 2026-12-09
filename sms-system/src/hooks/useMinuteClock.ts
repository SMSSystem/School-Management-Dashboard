import { useEffect, useState } from "react";
import { jamaicaWallClock } from "@/lib/isoDate";

/**
 * Jamaica's current time, moved on every minute: for "next class" and "on now", which change as lessons start and
 * end. Its local fields read Jamaica's wall clock on any device (isoDate.ts, jamaicaWallClock), so the Schedule's
 * today and the lesson times agree with the registers.
 */
export function useMinuteClock(): Date {
  const [now, setNow] = useState(() => jamaicaWallClock());
  useEffect(() => {
    const id = setInterval(() => setNow(jamaicaWallClock()), 60_000);
    return () => clearInterval(id);
  }, []);
  return now;
}
