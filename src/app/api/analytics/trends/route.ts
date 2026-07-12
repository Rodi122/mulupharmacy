// GET /api/analytics/trends?period=week|month|quarter|year
// Returns trend + comparison analytics for the selected period:
//   - weeklyComparison: this week vs last week, revenue by day (7 buckets)
//   - monthlyComparison: this-month vs last-month summary + % changes
//     (profit omitted for ADMIN users)
//   - yearlyTrend: monthly revenue for the last 12 months
//
// Auth required.

import {
  startOfWeek,
  endOfWeek,
  subWeeks,
  startOfMonth,
  endOfMonth,
  subMonths,
  startOfYear,
  eachDayOfInterval,
  eachMonthOfInterval,
  format,
  isSameDay,
  isSameMonth,
} from "date-fns";
import { db } from "@/lib/db";
import { apiOk, withAuth } from "@/lib/api";
import { SALE_STATUS } from "@/lib/constants";
import { resolveAnalyticsPeriod } from "@/lib/analytics-period";

export const dynamic = "force-dynamic";

export const GET = withAuth(async (req, user) => {
  const url = new URL(req.url);
  const period = url.searchParams.get("period") || "month";
  const range = resolveAnalyticsPeriod(period);
  const isOwner = user.role === "OWNER";

  // --- Weekly comparison: this week vs last week by day -------------------
  const now = new Date();
  const thisWeekStart = startOfWeek(now, { weekStartsOn: 1 });
  const thisWeekEnd = endOfWeek(now, { weekStartsOn: 1 });
  const lastWeekStart = subWeeks(thisWeekStart, 1);
  const lastWeekEnd = subWeeks(thisWeekEnd, 1);

  const [thisWeekSales, lastWeekSales] = await Promise.all([
    db.sale.findMany({
      where: {
        createdAt: { gte: thisWeekStart, lte: thisWeekEnd },
        status: SALE_STATUS.COMPLETED,
      },
      select: { createdAt: true, total: true },
    }),
    db.sale.findMany({
      where: {
        createdAt: { gte: lastWeekStart, lte: lastWeekEnd },
        status: SALE_STATUS.COMPLETED,
      },
      select: { createdAt: true, total: true },
    }),
  ]);

  const weekDays = eachDayOfInterval({ start: thisWeekStart, end: thisWeekEnd });
  const weeklyComparison = weekDays.map((day, i) => {
    const tw = thisWeekSales.filter((s) => isSameDay(s.createdAt, day));
    const lastDay = new Date(lastWeekStart.getTime() + i * 24 * 60 * 60 * 1000);
    const lw = lastWeekSales.filter((s) => isSameDay(s.createdAt, lastDay));
    return {
      day: format(day, "EEE"),
      thisWeek: Number(tw.reduce((a, b) => a + b.total, 0).toFixed(2)),
      lastWeek: Number(lw.reduce((a, b) => a + b.total, 0).toFixed(2)),
    };
  });

  // --- Monthly comparison: this month vs last month -----------------------
  const monthStart = startOfMonth(now);
  const monthEnd = endOfMonth(now);
  const prevMonthStart = startOfMonth(subMonths(now, 1));
  const prevMonthEnd = endOfMonth(subMonths(now, 1));

  const [
    thisMonthSales,
    lastMonthSales,
    thisMonthExpenses,
    lastMonthExpenses,
  ] = await Promise.all([
    db.sale.findMany({
      where: {
        createdAt: { gte: monthStart, lte: monthEnd },
        status: SALE_STATUS.COMPLETED,
      },
      include: { items: true },
    }),
    db.sale.findMany({
      where: {
        createdAt: { gte: prevMonthStart, lte: prevMonthEnd },
        status: SALE_STATUS.COMPLETED,
      },
      include: { items: true },
    }),
    db.expense.findMany({
      where: { date: { gte: monthStart, lte: monthEnd } },
      select: { amount: true },
    }),
    db.expense.findMany({
      where: { date: { gte: prevMonthStart, lte: prevMonthEnd } },
      select: { amount: true },
    }),
  ]);

  const computeProfit = (sales: { items: { unitPrice: number; purchasePrice: number; quantity: number }[] }[]) => {
    let p = 0;
    for (const s of sales) {
      for (const it of s.items) {
        p += (it.unitPrice - it.purchasePrice) * it.quantity;
      }
    }
    return Number(p.toFixed(2));
  };

  const thisRevenue = Number(
    thisMonthSales.reduce((a, b) => a + b.total, 0).toFixed(2),
  );
  const lastRevenue = Number(
    lastMonthSales.reduce((a, b) => a + b.total, 0).toFixed(2),
  );
  const thisExpenses = Number(
    thisMonthExpenses.reduce((a, b) => a + b.amount, 0).toFixed(2),
  );
  const lastExpenses = Number(
    lastMonthExpenses.reduce((a, b) => a + b.amount, 0).toFixed(2),
  );
  const thisProfit = computeProfit(thisMonthSales);
  const lastProfit = computeProfit(lastMonthSales);
  const thisCount = thisMonthSales.length;
  const lastCount = lastMonthSales.length;

  const pct = (a: number, b: number): number => {
    if (b === 0) return a === 0 ? 0 : 100;
    return Number((((a - b) / b) * 100).toFixed(1));
  };

  const monthlyComparison = {
    thisMonth: {
      revenue: thisRevenue,
      expenses: thisExpenses,
      profit: isOwner ? thisProfit : null,
      salesCount: thisCount,
    },
    lastMonth: {
      revenue: lastRevenue,
      expenses: lastExpenses,
      profit: isOwner ? lastProfit : null,
      salesCount: lastCount,
    },
    changes: {
      revenue: pct(thisRevenue, lastRevenue),
      expenses: pct(thisExpenses, lastExpenses),
      profit: isOwner ? pct(thisProfit, lastProfit) : null,
      salesCount: pct(thisCount, lastCount),
    },
  };

  // --- Yearly trend: last 12 months of revenue ---------------------------
  const yearStart = startOfYear(subMonths(now, 11));
  const yearStartMonth = new Date(now.getFullYear(), now.getMonth() - 11, 1);
  const trendEnd = endOfMonth(now);
  const trendStart = startOfMonth(yearStartMonth);
  const trendSales = await db.sale.findMany({
    where: {
      createdAt: { gte: trendStart, lte: trendEnd },
      status: SALE_STATUS.COMPLETED,
    },
    select: { createdAt: true, total: true },
  });
  const months = eachMonthOfInterval({ start: trendStart, end: trendEnd });
  const yearlyTrend = months.map((m) => {
    const ms = trendSales.filter((s) => isSameMonth(s.createdAt, m));
    return {
      month: format(m, "MMM"),
      revenue: Number(ms.reduce((a, b) => a + b.total, 0).toFixed(2)),
    };
  });

  // PURCHASE_STATUS not needed here — kept the analytics period module shared.

  return apiOk({
    period: { label: range.label, from: range.from.toISOString(), to: range.to.toISOString() },
    weeklyComparison,
    monthlyComparison,
    yearlyTrend,
  });
});
