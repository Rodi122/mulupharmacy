// GET /api/dashboard
// Aggregated metrics for the dashboard: today's sales/revenue/profit, stock
// alerts, 7-day sales trend, top medicines, category distribution, recent
// sales & purchases. Auth required. Profit figures are only returned for
// OWNER users (ADMIN sees null).
//
// As a side effect, this route also runs refreshNotifications() (best-effort)
// so the topbar bell and notification center stay fresh whenever the dashboard
// is visited.

import { db } from "@/lib/db";
import { apiOk, withAuth } from "@/lib/api";
import { refreshNotifications } from "@/lib/notifications";
import {
  addDays,
  startOfDay,
  endOfDay,
  subDays,
  format,
  isAfter,
  isBefore,
} from "date-fns";

export const dynamic = "force-dynamic";

export const GET = withAuth(async (_req, user) => {
  // Best-effort: refresh auto-notifications when the dashboard loads.
  try {
    await refreshNotifications();
  } catch (err) {
    console.error("[dashboard] refreshNotifications failed:", err);
  }

  const now = new Date();
  const todayStart = startOfDay(now);
  const todayEnd = endOfDay(now);
  const sevenDaysAgo = subDays(now, 6);

  // --- Today's sales --------------------------------------------------------
  const todaySalesRaw = await db.sale.findMany({
    where: {
      createdAt: { gte: todayStart, lte: todayEnd },
      status: "COMPLETED",
    },
    include: { items: true },
  });

  const todaySalesCount = todaySalesRaw.length;
  const todayRevenue = Number(
    todaySalesRaw.reduce((sum, s) => sum + s.total, 0).toFixed(2),
  );

  // Profit = sum((unitPrice - purchasePrice) * quantity) across today's items
  let todayProfit = 0;
  for (const s of todaySalesRaw) {
    for (const it of s.items) {
      todayProfit += (it.unitPrice - it.purchasePrice) * it.quantity;
    }
  }
  todayProfit = Number(todayProfit.toFixed(2));

  // --- Total medicines ------------------------------------------------------
  const totalMedicines = await db.medicine.count();

  // --- Stock alerts ---------------------------------------------------------
  const allMeds = await db.medicine.findMany({
    select: { id: true, quantity: true, reorderLevel: true, expirationDate: true },
  });
  const lowStockCount = allMeds.filter(
    (m) => m.quantity > 0 && m.quantity <= m.reorderLevel,
  ).length;
  const outOfStockCount = allMeds.filter((m) => m.quantity === 0).length;
  const expiringSoonCount = allMeds.filter(
    (m) =>
      m.expirationDate &&
      isAfter(m.expirationDate, now) &&
      isBefore(m.expirationDate, addDays(now, 30)),
  ).length;

  // --- Sales trend (last 7 days) -------------------------------------------
  const trendSales = await db.sale.findMany({
    where: {
      createdAt: { gte: startOfDay(sevenDaysAgo), lte: todayEnd },
      status: "COMPLETED",
    },
    select: { createdAt: true, total: true },
  });
  const salesTrend: { date: string; total: number; count: number }[] = [];
  for (let i = 6; i >= 0; i--) {
    const day = subDays(now, i);
    const dayStart = startOfDay(day);
    const dayEnd = endOfDay(day);
    const dayItems = trendSales.filter(
      (s) => s.createdAt >= dayStart && s.createdAt <= dayEnd,
    );
    salesTrend.push({
      date: format(day, "yyyy-MM-dd"),
      total: Number(dayItems.reduce((a, b) => a + b.total, 0).toFixed(2)),
      count: dayItems.length,
    });
  }

  // --- Top medicines (by revenue, last 7 days) -----------------------------
  const recentSaleItems = await db.saleItem.findMany({
    where: {
      sale: {
        createdAt: { gte: startOfDay(sevenDaysAgo) },
        status: "COMPLETED",
      },
    },
    select: { medicineName: true, quantity: true, total: true },
  });
  const topMap = new Map<string, { quantity: number; revenue: number }>();
  for (const it of recentSaleItems) {
    const cur = topMap.get(it.medicineName) ?? { quantity: 0, revenue: 0 };
    cur.quantity += it.quantity;
    cur.revenue += it.total;
    topMap.set(it.medicineName, cur);
  }
  const topMedicines = Array.from(topMap.entries())
    .map(([name, v]) => ({
      name,
      quantity: v.quantity,
      revenue: Number(v.revenue.toFixed(2)),
    }))
    .sort((a, b) => b.revenue - a.revenue)
    .slice(0, 5);

  // --- Category distribution (count of medicines per category) -------------
  const categories = await db.category.findMany({
    include: { _count: { select: { medicines: true } } },
  });
  const categoryDistribution = categories
    .map((c) => ({ name: c.name, value: c._count.medicines }))
    .filter((c) => c.value > 0)
    .sort((a, b) => b.value - a.value);

  // --- Recent sales (last 5) -----------------------------------------------
  const recentSales = await db.sale.findMany({
    orderBy: { createdAt: "desc" },
    take: 5,
    select: {
      id: true,
      invoiceNumber: true,
      customerName: true,
      total: true,
      status: true,
      paymentMethod: true,
      createdAt: true,
    },
  });

  // --- Recent purchases (last 5) -------------------------------------------
  const recentPurchases = await db.purchase.findMany({
    orderBy: { createdAt: "desc" },
    take: 5,
    select: {
      id: true,
      invoiceNumber: true,
      total: true,
      status: true,
      createdAt: true,
      supplier: { select: { name: true } },
    },
  });

  const isOwner = user.role === "OWNER";

  return apiOk({
    todaySales: { count: todaySalesCount, total: todayRevenue },
    todayRevenue,
    todayProfit: isOwner ? todayProfit : null,
    totalMedicines,
    lowStockCount,
    expiringSoonCount,
    outOfStockCount,
    salesTrend,
    topMedicines,
    categoryDistribution,
    recentSales,
    recentPurchases,
    isOwner,
  });
});
