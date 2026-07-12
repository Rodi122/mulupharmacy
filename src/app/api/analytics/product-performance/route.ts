// GET /api/analytics/product-performance?period=week|month|quarter|year
// Returns per-medicine performance for the selected period:
//   - topSelling:    top 10 by quantity sold
//   - leastSelling:  bottom 10 (medicines with sales but low quantity)
//   - fastMoving:    sold >= 20 units
//   - slowMoving:    sold <= 5 units (and > 0)
//   - highestProfit: top 10 by profit (OWNER only — empty array + flag for ADMIN)
//
// Auth required.

import { db } from "@/lib/db";
import { apiOk, withAuth } from "@/lib/api";
import { SALE_STATUS } from "@/lib/constants";
import { resolveAnalyticsPeriod } from "@/lib/analytics-period";

export const dynamic = "force-dynamic";

const FAST_MOVING_THRESHOLD = 20;
const SLOW_MOVING_THRESHOLD = 5;
const TOP_N = 10;

export const GET = withAuth(async (req, user) => {
  const url = new URL(req.url);
  const period = url.searchParams.get("period") || "month";
  const range = resolveAnalyticsPeriod(period);
  const { from, to } = range;
  const isOwner = user.role === "OWNER";

  const items = await db.saleItem.findMany({
    where: {
      sale: {
        createdAt: { gte: from, lte: to },
        status: SALE_STATUS.COMPLETED,
      },
    },
    select: {
      medicineName: true,
      quantity: true,
      total: true,
      unitPrice: true,
      purchasePrice: true,
    },
  });

  const map = new Map<
    string,
    { quantity: number; revenue: number; profit: number }
  >();
  for (const it of items) {
    const cur = map.get(it.medicineName) ?? { quantity: 0, revenue: 0, profit: 0 };
    cur.quantity += it.quantity;
    cur.revenue += it.total;
    cur.profit += (it.unitPrice - it.purchasePrice) * it.quantity;
    map.set(it.medicineName, cur);
  }

  const all = Array.from(map.entries()).map(([name, v]) => ({
    name,
    quantity: v.quantity,
    revenue: Number(v.revenue.toFixed(2)),
    profit: Number(v.profit.toFixed(2)),
  }));

  const topSelling = [...all]
    .sort((a, b) => b.quantity - a.quantity)
    .slice(0, TOP_N)
    .map(({ name, quantity, revenue }) => ({ name, quantity, revenue }));

  const leastSelling = [...all]
    .sort((a, b) => a.quantity - b.quantity)
    .slice(0, TOP_N)
    .map(({ name, quantity, revenue }) => ({ name, quantity, revenue }));

  const fastMoving = all
    .filter((m) => m.quantity >= FAST_MOVING_THRESHOLD)
    .sort((a, b) => b.quantity - a.quantity)
    .map(({ name, quantity }) => ({ name, quantity }));

  const slowMoving = all
    .filter((m) => m.quantity > 0 && m.quantity <= SLOW_MOVING_THRESHOLD)
    .sort((a, b) => a.quantity - b.quantity)
    .map(({ name, quantity }) => ({ name, quantity }));

  const highestProfit = isOwner
    ? [...all]
        .sort((a, b) => b.profit - a.profit)
        .slice(0, TOP_N)
        .map(({ name, profit, quantity }) => ({ name, profit, quantity }))
    : [];

  return apiOk({
    period: { label: range.label, from: from.toISOString(), to: to.toISOString() },
    topSelling,
    leastSelling,
    fastMoving,
    slowMoving,
    highestProfit,
    highestProfitVisible: isOwner,
    fastMovingThreshold: FAST_MOVING_THRESHOLD,
    slowMovingThreshold: SLOW_MOVING_THRESHOLD,
  });
});
