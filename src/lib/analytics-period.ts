// Shared analytics period resolver used by all analytics endpoints.
// Mirrors the report period helper but exposes additional windows
// (this-week, this-quarter) and gives back the previous-period range
// for delta comparisons.

import {
  startOfDay,
  endOfDay,
  startOfWeek,
  endOfWeek,
  startOfMonth,
  endOfMonth,
  startOfYear,
  endOfYear,
  addDays,
  subDays,
  subWeeks,
  subMonths,
  format,
  eachDayOfInterval,
  eachMonthOfInterval,
  type Interval,
} from "date-fns";

export type AnalyticsPeriod = "week" | "month" | "quarter" | "year";

export const ANALYTICS_PERIOD_VALUES: AnalyticsPeriod[] = [
  "week",
  "month",
  "quarter",
  "year",
];

export const ANALYTICS_PERIOD_LABELS: Record<AnalyticsPeriod, string> = {
  week: "This Week",
  month: "This Month",
  quarter: "This Quarter",
  year: "This Year",
};

export interface PeriodRange {
  from: Date;
  to: Date;
  /** Same length window immediately preceding `from`. */
  prevFrom: Date;
  prevTo: Date;
  label: string;
}

/**
 * Resolves a period string into the {from,to} window plus the equivalent
 * previous period window for delta comparisons. Defaults to "month".
 */
export function resolveAnalyticsPeriod(
  period: string | null | undefined,
): PeriodRange {
  const now = new Date();
  switch (period) {
    case "week": {
      const from = startOfWeek(now, { weekStartsOn: 1 });
      const to = endOfWeek(now, { weekStartsOn: 1 });
      return {
        from,
        to,
        prevFrom: subWeeks(from, 1),
        prevTo: subWeeks(to, 1),
        label: "This Week",
      };
    }
    case "quarter": {
      const month = now.getMonth();
      const qStartMonth = month - (month % 3);
      const from = new Date(now.getFullYear(), qStartMonth, 1);
      const to = new Date(now.getFullYear(), qStartMonth + 3, 0, 23, 59, 59, 999);
      return {
        from,
        to,
        prevFrom: subMonths(from, 3),
        prevTo: subMonths(to, 3),
        label: "This Quarter",
      };
    }
    case "year": {
      const from = startOfYear(now);
      const to = endOfYear(now);
      return {
        from,
        to,
        prevFrom: subDays(from, 365),
        prevTo: subDays(to, 365),
        label: "This Year",
      };
    }
    case "month":
    default: {
      const from = startOfMonth(now);
      const to = endOfMonth(now);
      return {
        from,
        to,
        prevFrom: subMonths(from, 1),
        prevTo: subMonths(to, 1),
        label: "This Month",
      };
    }
  }
}

/** Number of days between two dates (inclusive). */
export function daysIn(from: Date, to: Date): number {
  return Math.round(
    (endOfDay(to).getTime() - startOfDay(from).getTime()) /
      (1000 * 60 * 60 * 24),
  ) + 1;
}

/** Builds an array of {start,end} day buckets for the supplied range. */
export function dayBuckets(
  from: Date,
  to: Date,
): { start: Date; end: Date; key: string; label: string }[] {
  const interval: Interval = { start: startOfDay(from), end: endOfDay(to) };
  return eachDayOfInterval(interval).map((d) => ({
    start: startOfDay(d),
    end: endOfDay(d),
    key: format(d, "yyyy-MM-dd"),
    label: format(d, "MMM d"),
  }));
}

/** Builds an array of month buckets for the supplied range. */
export function monthBuckets(
  from: Date,
  to: Date,
): { start: Date; end: Date; key: string; label: string }[] {
  const interval: Interval = { start: startOfMonth(from), end: endOfMonth(to) };
  return eachMonthOfInterval(interval).map((d) => ({
    start: startOfMonth(d),
    end: endOfMonth(d),
    key: format(d, "yyyy-MM"),
    label: format(d, "MMM"),
  }));
}

/** Aligns a Date to the start of its day. */
export function startDay(d: Date): Date {
  return startOfDay(d);
}

export {
  addDays,
  startOfDay,
  endOfDay,
  startOfMonth,
  endOfMonth,
  subDays,
  subMonths,
  format,
};
