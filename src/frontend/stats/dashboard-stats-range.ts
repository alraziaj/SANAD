import {
  endOfDay,
  endOfMonth,
  endOfWeek,
  endOfYear,
  startOfDay,
  startOfMonth,
  startOfWeek,
  startOfYear,
} from "date-fns";

export type StatsPeriodPreset = "day" | "week" | "month" | "year" | "custom";

/** Saturday as first day of week (common in many Arab locales). */
const WEEK_STARTS_ON = 6 as const;

export function parseYmdToLocalStart(ymd: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd.trim());
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  const dt = new Date(y, mo - 1, d, 0, 0, 0, 0);
  if (dt.getFullYear() !== y || dt.getMonth() !== mo - 1 || dt.getDate() !== d) return null;
  return dt;
}

export function parseYmdToLocalEnd(ymd: string): Date | null {
  const start = parseYmdToLocalStart(ymd);
  if (!start) return null;
  return endOfDay(start);
}

export function resolveStatsRange(
  preset: StatsPeriodPreset,
  now: Date,
  customFrom?: string,
  customTo?: string,
): { start: Date; end: Date } | { error: string } {
  if (preset === "custom") {
    if (!customFrom?.trim() || !customTo?.trim()) {
      return { error: "حدّد تاريخ البداية والنهاية." };
    }
    const start = parseYmdToLocalStart(customFrom.trim());
    const end = parseYmdToLocalEnd(customTo.trim());
    if (!start || !end) {
      return { error: "صيغة التاريخ غير صالحة (استخدم YYYY-MM-DD)." };
    }
    if (start > end) {
      return { error: "تاريخ البداية يجب أن يكون قبل أو يساوي تاريخ النهاية." };
    }
    return { start, end };
  }

  switch (preset) {
    case "day":
      return { start: startOfDay(now), end: endOfDay(now) };
    case "week":
      return {
        start: startOfWeek(now, { weekStartsOn: WEEK_STARTS_ON }),
        end: endOfWeek(now, { weekStartsOn: WEEK_STARTS_ON }),
      };
    case "month":
      return { start: startOfMonth(now), end: endOfMonth(now) };
    case "year":
      return { start: startOfYear(now), end: endOfYear(now) };
    default:
      return { error: "فترة غير معروفة." };
  }
}
