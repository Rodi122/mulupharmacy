// GET /api/analytics/sales-performance?period=week|month|quarter|year
// Returns high-level sales KPIs for the selected period:
//   - stats: totalSales / totalRevenue / avgSaleValue / totalItemsSold
//   - monthlyTrend: revenue + count for the last 6 months (always 6 buckets)
//   - dailyComparison: this-period vs previous-period revenue by day
//
// Auth required. Profit is not computed here (see product-performance).

import { db } from "@/lib/db";
import { apiOk, withAuth } from "@/lib/api";
import { SALE_STATUS } from "@/lib/constants";
import {
  resolveAnalyticsPeriod,
  dayBuckets,
  monthBuckets,
  startOfMonth,
  endOfMonth,
  subMonths,
} from "@/lib/analytics-period";
import { format as fnsFormat, isSameDay, isSameMonth } from "date-fns";

export const dynamic = "force-dynamic";

export const GET = withAuth(async (req) => {
  const url = new URL(req.url);
  const period = url.searchParams.get("period") || "month";
  const range = resolveAnalyticsPeriod(period);
  const { from, to, prevFrom, prevTo } = range;

  // --- Stats for the current period ----------------------------------------
  const [sales, prevSales, itemsSoldAgg] = await Promise.all([
    db.sale.findMany({
      where: {
        createdAt: { gte: from, lte: to },
        status: SALE_STATUS.COMPLETED,
      },
      include: { items: true },
    }),
    db.sale.findMany({
      where: {
        createdAt: { gte: prevFrom, lte: prevTo },
        status: SALE_STATUS.COMPLETED,
      },
      select: { total: true },
    }),
    db.saleItem.findMany({
      where: {
        sale: {
          createdAt: { gte: from, lte: to },
          status: SALE_STATUS.COMPLETED,
        },
      },
      select: { quantity: true, total: true },
    }),
  ]);

  const totalSales = sales.length;
  const totalRevenue = Number(
    sales.reduce((sum, s) => sum + s.total, 0).toFixed(2),
  );
  const totalItemsSold = itemsSoldAgg.reduce((sum, it) => sum + it.quantity, 0);
  const avgSaleValue =
    totalSales > 0 ? Number((totalRevenue / totalSales).toFixed(2)) : 0;
  const prevRevenue = Number(
    prevSales.reduce((sum, s) => sum + s.total, 0).toFixed(2),
  );

  // --- Monthly trend (last 6 months, always 6 buckets) ---------------------
  const now = new Date();
  const trendStart = startOfMonth(subMonths(now, 5));
  const trendEnd = endOfMonth(now);
  const trendSales = await db.sale.findMany({
    where: {
      createdAt: { gte: trendStart, lte: trendEnd },
      status: SALE_STATUS.COMPLETED,
    },
    select: { createdAt: true, total: true },
  });
  const trendBuckets = monthBuckets(trendStart, trendEnd);
  const monthlyTrend = trendBuckets.map((b) => {
    const dayItems = trendSales.filter((s) => isSameMonth(s.createdAt, b.start));
    return {
      month: fnsFormat(b.start, "MMM"),
      revenue: Number(dayItems.reduce((a, b2) => a + b2.total, 0).toFixed(2)),
      count: dayItems.length,
    };
  });

  // --- Daily comparison: this period vs previous period --------------------
  // For long periods (quarter / year) comparing day-by-day gets noisy, so we
  // bucket by month for those instead.
  const useMonthBuckets = period === "quarter" || period === "year";
  let dailyComparison: { date: string; thisPeriod: number; previousPeriod: number }[] = [];

  if (useMonthBuckets) {
    const thisBuckets = monthBuckets(from, to);
    const prevBuckets = monthBuckets(prevFrom, prevTo);
    const len = Math.min(thisBuckets.length, prevBuckets.length);
    for (let i = 0; i < len; i++) {
      const tb = thisBuckets[i];
      const pb = prevBuckets[i];
      const tRev = sales
        .filter((s) => isSameMonth(s.createdAt, tb.start))
        .reduce((a, b2) => a + b2.total, 0);
      const pRev = prevSales
        .filter((s) => isSameMonth(s.createdAt, pb.start))
        .reduce((a, b2) => a + b2.total, 0);
      dailyComparison.push({
        date: fnsFormat(tb.start, "MMM"),
        thisPeriod: Number(tRev.toFixed(2)),
        previousPeriod: Number(pRev.toFixed(2)),
      });
    }
  } else {
    const thisBuckets = dayBuckets(from, to);
    const prevBuckets = dayBuckets(prevFrom, prevTo);
    const len = Math.min(thisBuckets.length, prevBuckets.length);
    for (let i = 0; i < len; i++) {
      const tb = thisBuckets[i];
      const pb = prevBuckets[i];
      const tRev = sales
        .filter((s) => isSameDay(s.createdAt, tb.start))
        .reduce((a, b2) => a + b2.total, 0);
      const pRev = prevSales
        .filter((s) => isSameDay(s.createdAt, pb.start))
        .reduce((a, b2) => a + b2.total, 0);
      dailyComparison.push({
        date: fnsFormat(tb.start, "EEE"),
        thisPeriod: Number(tRev.toFixed(2)),
        previousPeriod: Number(pRev.toFixed(2)),
      });
    }
  }

  return apiOk({
    period: { label: range.label, from: from.toISOString(), to: to.toISOString() },
    stats: {
      totalSales,
      totalRevenue,
      avgSaleValue,
      totalItemsSold,
      previousRevenue: prevRevenue,
      revenueChangePct:
        prevRevenue > 0
          ? Number((((totalRevenue - prevRevenue) / prevRevenue) * 100).toFixed(1))
          : null,
    },
    monthlyTrend,
    dailyComparison,
  });
});
