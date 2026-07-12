// /api/reports/summary
// GET — OWNER only. Computes a comprehensive financial summary for the given
//       period. Returns totals, trends (grouped by day or month), expense
//       breakdown by category, revenue breakdown per day, and cash flow.
//
// Query params:
//   period  — "today" | "week" | "month" | "year" | "custom"  (default: month)
//   from    — YYYY-MM-DD (required when period=custom)
//   to      — YYYY-MM-DD (required when period=custom)
//
// Definitions:
//   totalRevenue    = (sum of COMPLETED sale totals) - (sum of RETURNED sale totals)
//   totalExpenses   = sum of expenses in period
//   totalPurchases  = sum of RECEIVED purchase totals in period
//   grossProfit     = sum over sale items of (unitPrice - purchasePrice) * qty
//                     for COMPLETED sales, minus same for RETURNED sales
//   netProfit       = grossProfit - totalExpenses

import {
  startOfDay,
  endOfDay,
  startOfWeek,
  endOfWeek,
  startOfMonth,
  endOfMonth,
  startOfYear,
  endOfYear,
  format,
  eachDayOfInterval,
  eachMonthOfInterval,
  eachHourOfInterval,
  isSameDay,
  isSameMonth,
  isSameHour,
} from "date-fns";
import { db } from "@/lib/db";
import { SALE_STATUS, PURCHASE_STATUS } from "@/lib/constants";
import { apiOk, apiError, withOwner } from "@/lib/api";

export const dynamic = "force-dynamic";

// ---------------------------------------------------------------------------
// Period helpers
// ---------------------------------------------------------------------------

type Period = "today" | "week" | "month" | "year" | "custom";

interface PeriodRange {
  from: Date;
  to: Date;
  label: string;
  bucket: "hour" | "day" | "month";
}

function resolvePeriod(period: Period, fromStr?: string, toStr?: string): PeriodRange {
  const now = new Date();
  switch (period) {
    case "today":
      return {
        from: startOfDay(now),
        to: endOfDay(now),
        label: "Today",
        bucket: "hour",
      };
    case "week":
      return {
        from: startOfWeek(now, { weekStartsOn: 1 }),
        to: endOfWeek(now, { weekStartsOn: 1 }),
        label: "This Week",
        bucket: "day",
      };
    case "year":
      return {
        from: startOfYear(now),
        to: endOfYear(now),
        label: "This Year",
        bucket: "month",
      };
    case "custom": {
      if (!fromStr || !toStr) {
        throw new Error("Custom range requires 'from' and 'to' query params");
      }
      const from = startOfDay(new Date(fromStr));
      const to = endOfDay(new Date(toStr));
      if (from > to) throw new Error("'from' must be before 'to'");
      // For long custom ranges, group by month to keep the chart readable.
      const days = Math.round((to.getTime() - from.getTime()) / (1000 * 60 * 60 * 24));
      return {
        from,
        to,
        label: `${format(from, "MMM d, yyyy")} – ${format(to, "MMM d, yyyy")}`,
        bucket: days > 90 ? "month" : "day",
      };
    }
    case "month":
    default:
      return {
        from: startOfMonth(now),
        to: endOfMonth(now),
        label: "This Month",
        bucket: "day",
      };
  }
}

// ---------------------------------------------------------------------------
// Bucket helpers
// ---------------------------------------------------------------------------

function bucketKey(date: Date, bucket: "hour" | "day" | "month"): string {
  if (bucket === "hour") return format(date, "yyyy-MM-dd'T'HH:00");
  if (bucket === "month") return format(date, "yyyy-MM");
  return format(date, "yyyy-MM-dd");
}

function bucketLabel(date: Date, bucket: "hour" | "day" | "month"): string {
  if (bucket === "hour") return format(date, "h a");
  if (bucket === "month") return format(date, "MMM yyyy");
  return format(date, "MMM d");
}

interface BucketRange {
  start: Date;
  end: Date;
  key: string;
  label: string;
}

function buildBuckets(range: PeriodRange): BucketRange[] {
  const { from, to, bucket } = range;
  if (bucket === "hour") {
    return eachHourOfInterval({ start: from, end: to }).map((d) => ({
      start: d,
      end: new Date(d.getTime() + 60 * 60 * 1000),
      key: bucketKey(d, bucket),
      label: bucketLabel(d, bucket),
    }));
  }
  if (bucket === "month") {
    return eachMonthOfInterval({ start: from, end: to }).map((d) => ({
      start: startOfMonth(d),
      end: endOfMonth(d),
      key: bucketKey(d, bucket),
      label: bucketLabel(d, bucket),
    }));
  }
  return eachDayOfInterval({ start: from, end: to }).map((d) => ({
    start: startOfDay(d),
    end: endOfDay(d),
    key: bucketKey(d, bucket),
    label: bucketLabel(d, bucket),
  }));
}

function inBucket(date: Date, b: BucketRange, bucket: "hour" | "day" | "month"): boolean {
  if (bucket === "hour") return isSameHour(date, b.start);
  if (bucket === "month") return isSameMonth(date, b.start);
  return isSameDay(date, b.start);
}

// ---------------------------------------------------------------------------
// GET /api/reports/summary
// ---------------------------------------------------------------------------

export const GET = withOwner(async (req) => {
  const url = new URL(req.url);
  const periodParam = (url.searchParams.get("period") || "month") as Period;
  const period: Period = (["today", "week", "month", "year", "custom"].includes(
    periodParam,
  )
    ? periodParam
    : "month") as Period;

  let range: PeriodRange;
  try {
    range = resolvePeriod(
      period,
      url.searchParams.get("from") || undefined,
      url.searchParams.get("to") || undefined,
    );
  } catch (e) {
    return apiError(e instanceof Error ? e.message : "Invalid period", 400);
  }

  const { from, to, bucket } = range;

  // Fetch raw data in parallel.
  const [sales, expenses, purchases] = await Promise.all([
    db.sale.findMany({
      where: { createdAt: { gte: from, lte: to } },
      include: { items: true },
    }),
    db.expense.findMany({
      where: { date: { gte: from, lte: to } },
    }),
    db.purchase.findMany({
      where: {
        createdAt: { gte: from, lte: to },
        status: PURCHASE_STATUS.RECEIVED,
      },
    }),
  ]);

  const completedSales = sales.filter((s) => s.status === SALE_STATUS.COMPLETED);
  const returnedSales = sales.filter((s) => s.status === SALE_STATUS.RETURNED);

  // ----- Summary --------------------------------------------------------
  const sumTotal = (arr: { total: number }[]) =>
    arr.reduce((acc, s) => acc + s.total, 0);

  const salesTotal = sumTotal(completedSales);
  const returnsTotal = sumTotal(returnedSales);
  const totalRevenue = salesTotal - returnsTotal;
  const totalExpenses = expenses.reduce((acc, e) => acc + e.amount, 0);
  const totalPurchases = sumTotal(purchases);

  let grossProfit = 0;
  for (const s of completedSales) {
    for (const it of s.items) {
      grossProfit += (it.unitPrice - it.purchasePrice) * it.quantity;
    }
  }
  for (const s of returnedSales) {
    for (const it of s.items) {
      grossProfit -= (it.unitPrice - it.purchasePrice) * it.quantity;
    }
  }
  const netProfit = grossProfit - totalExpenses;

  const summary = {
    totalRevenue: Number(totalRevenue.toFixed(2)),
    totalExpenses: Number(totalExpenses.toFixed(2)),
    totalPurchases: Number(totalPurchases.toFixed(2)),
    grossProfit: Number(grossProfit.toFixed(2)),
    netProfit: Number(netProfit.toFixed(2)),
    salesCount: completedSales.length,
    returnsCount: returnedSales.length,
    returnsTotal: Number(returnsTotal.toFixed(2)),
  };

  // ----- Trend (revenue vs expenses vs profit per bucket) ---------------
  const buckets = buildBuckets(range);

  const revenueTrend = buckets.map((b) => {
    const dayCompleted = completedSales.filter((s) => inBucket(s.createdAt, b, bucket));
    const dayReturned = returnedSales.filter((s) => inBucket(s.createdAt, b, bucket));
    const dayExpenses = expenses.filter((e) => inBucket(e.date, b, bucket));

    const rev = sumTotal(dayCompleted) - sumTotal(dayReturned);
    const exp = dayExpenses.reduce((acc, e) => acc + e.amount, 0);

    let dayGrossProfit = 0;
    for (const s of dayCompleted) {
      for (const it of s.items) {
        dayGrossProfit += (it.unitPrice - it.purchasePrice) * it.quantity;
      }
    }
    for (const s of dayReturned) {
      for (const it of s.items) {
        dayGrossProfit -= (it.unitPrice - it.purchasePrice) * it.quantity;
      }
    }
    const profit = dayGrossProfit - exp;

    return {
      date: b.key,
      label: b.label,
      revenue: Number(rev.toFixed(2)),
      expenses: Number(exp.toFixed(2)),
      profit: Number(profit.toFixed(2)),
    };
  });

  // ----- Expense breakdown by category ----------------------------------
  const expByCat = new Map<string, { total: number; count: number }>();
  for (const e of expenses) {
    const entry = expByCat.get(e.category) ?? { total: 0, count: 0 };
    entry.total += e.amount;
    entry.count += 1;
    expByCat.set(e.category, entry);
  }
  const expenseBreakdown = Array.from(expByCat.entries())
    .map(([category, v]) => ({
      category,
      total: Number(v.total.toFixed(2)),
      count: v.count,
    }))
    .sort((a, b) => b.total - a.total);

  // ----- Revenue breakdown per bucket -----------------------------------
  const revenueBreakdown = buckets.map((b) => {
    const dayCompleted = completedSales.filter((s) => inBucket(s.createdAt, b, bucket));
    const dayReturned = returnedSales.filter((s) => inBucket(s.createdAt, b, bucket));
    const daySalesTotal = sumTotal(dayCompleted);
    const dayReturnsTotal = sumTotal(dayReturned);
    return {
      date: b.key,
      label: b.label,
      salesCount: dayCompleted.length,
      salesTotal: Number(daySalesTotal.toFixed(2)),
      returnsTotal: Number(dayReturnsTotal.toFixed(2)),
      netRevenue: Number((daySalesTotal - dayReturnsTotal).toFixed(2)),
    };
  });

  // ----- Cash flow ------------------------------------------------------
  const inflows = totalRevenue;
  const outflows = totalExpenses + totalPurchases;
  const cashFlow = {
    inflows: Number(inflows.toFixed(2)),
    outflows: Number(outflows.toFixed(2)),
    net: Number((inflows - outflows).toFixed(2)),
    details: {
      sales: Number(totalRevenue.toFixed(2)),
      expenses: Number(totalExpenses.toFixed(2)),
      purchases: Number(totalPurchases.toFixed(2)),
    },
  };

  return apiOk({
    period: {
      from: from.toISOString(),
      to: to.toISOString(),
      label: range.label,
      bucket,
    },
    summary,
    revenueTrend,
    expenseBreakdown,
    revenueBreakdown,
    cashFlow,
  });
});
