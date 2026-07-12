// GET /api/analytics/category-supplier?period=week|month|quarter|year
// Returns category and supplier performance for the selected period:
//   - categoryPerformance: revenue + medicine count + items sold + % of total
//   - supplierPerformance: products supplied + total purchase amount + balance
//
// Auth required.

import { db } from "@/lib/db";
import { apiOk, withAuth } from "@/lib/api";
import { SALE_STATUS, PURCHASE_STATUS } from "@/lib/constants";
import { resolveAnalyticsPeriod } from "@/lib/analytics-period";

export const dynamic = "force-dynamic";

export const GET = withAuth(async (req) => {
  const url = new URL(req.url);
  const period = url.searchParams.get("period") || "month";
  const range = resolveAnalyticsPeriod(period);
  const { from, to } = range;

  // ---- Category performance ---------------------------------------------
  const [categories, salesItems] = await Promise.all([
    db.category.findMany({
      include: {
        _count: { select: { medicines: true } },
        medicines: {
          select: { id: true, name: true },
        },
      },
    }),
    db.saleItem.findMany({
      where: {
        sale: {
          createdAt: { gte: from, lte: to },
          status: SALE_STATUS.COMPLETED,
        },
        medicine: { isNot: null },
      },
      select: {
        quantity: true,
        total: true,
        medicine: { select: { categoryId: true } },
      },
    }),
  ]);

  const catRevenue = new Map<string, { itemsSold: number; revenue: number }>();
  for (const it of salesItems) {
    const catId = it.medicine?.categoryId;
    if (!catId) continue;
    const cur = catRevenue.get(catId) ?? { itemsSold: 0, revenue: 0 };
    cur.itemsSold += it.quantity;
    cur.revenue += it.total;
    catRevenue.set(catId, cur);
  }

  const totalRevenue = Array.from(catRevenue.values()).reduce(
    (a, c) => a + c.revenue,
    0,
  );

  const categoryPerformance = categories
    .map((c) => {
      const stats = catRevenue.get(c.id) ?? { itemsSold: 0, revenue: 0 };
      return {
        name: c.name,
        medicineCount: c._count.medicines,
        itemsSold: stats.itemsSold,
        revenue: Number(stats.revenue.toFixed(2)),
        percentage:
          totalRevenue > 0
            ? Number(((stats.revenue / totalRevenue) * 100).toFixed(1))
            : 0,
      };
    })
    .sort((a, b) => b.revenue - a.revenue);

  // ---- Supplier performance ---------------------------------------------
  const [suppliers, purchases] = await Promise.all([
    db.supplier.findMany({
      include: {
        _count: { select: { medicines: true, purchases: true } },
      },
    }),
    db.purchase.findMany({
      where: {
        createdAt: { gte: from, lte: to },
        status: PURCHASE_STATUS.RECEIVED,
      },
      select: { supplierId: true, total: true },
    }),
  ]);

  const purchaseBySupplier = new Map<string, number>();
  for (const p of purchases) {
    if (!p.supplierId) continue;
    purchaseBySupplier.set(
      p.supplierId,
      (purchaseBySupplier.get(p.supplierId) ?? 0) + p.total,
    );
  }

  const supplierPerformance = suppliers
    .map((s) => ({
      name: s.name,
      company: s.company,
      productCount: s._count.medicines,
      purchaseCount: s._count.purchases,
      purchaseAmount: Number((purchaseBySupplier.get(s.id) ?? 0).toFixed(2)),
      outstandingBalance: Number(s.outstandingBalance.toFixed(2)),
    }))
    .sort((a, b) => b.purchaseAmount - a.purchaseAmount);

  return apiOk({
    period: { label: range.label, from: from.toISOString(), to: to.toISOString() },
    categoryPerformance,
    supplierPerformance,
  });
});
