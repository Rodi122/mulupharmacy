// GET /api/analytics/inventory
// Returns inventory-focused analytics. Period-independent (uses live data).
//   - status: { inStock, lowStock, outOfStock, expired }
//   - expirationAnalysis: medicines expiring within 90 days (grouped output)
//   - inventoryValueByCategory: stock value per category
//   - stockMovementTrend: 30-day stock-in vs stock-out
//
// Auth required.

import { addDays, isAfter, isBefore, subDays, isSameDay, format } from "date-fns";
import { db } from "@/lib/db";
import { apiOk, withAuth } from "@/lib/api";
import { STOCK_MOVEMENT_TYPES } from "@/lib/constants";

export const dynamic = "force-dynamic";

const DAY_RANGE = 90;
const MOVEMENT_DAYS = 30;

export const GET = withAuth(async () => {
  const now = new Date();
  const soonCutoff = addDays(now, DAY_RANGE);

  const [medicines, movements] = await Promise.all([
    db.medicine.findMany({
      include: {
        category: { select: { id: true, name: true } },
      },
    }),
    db.stockMovement.findMany({
      where: { createdAt: { gte: subDays(now, MOVEMENT_DAYS - 1) } },
      select: { type: true, quantity: true, createdAt: true },
    }),
  ]);

  // --- Status counts ------------------------------------------------------
  let inStock = 0;
  let lowStock = 0;
  let outOfStock = 0;
  let expired = 0;
  for (const m of medicines) {
    if (m.quantity === 0) {
      outOfStock++;
    } else if (m.expirationDate && isBefore(m.expirationDate, now)) {
      expired++;
    } else if (m.quantity > 0 && m.quantity <= m.reorderLevel) {
      lowStock++;
    } else {
      inStock++;
    }
  }

  // --- Expiration analysis: items expiring within 90 days -----------------
  const expirationAnalysis = medicines
    .filter(
      (m) =>
        m.expirationDate &&
        isAfter(m.expirationDate, now) &&
        isBefore(m.expirationDate, soonCutoff),
    )
    .map((m) => {
      const daysLeft = Math.ceil(
        (m.expirationDate!.getTime() - now.getTime()) / (1000 * 60 * 60 * 24),
      );
      return {
        id: m.id,
        medicine: m.name,
        expirationDate: m.expirationDate!.toISOString(),
        daysLeft,
        category: m.category?.name ?? "Uncategorized",
      };
    })
    .sort((a, b) => a.daysLeft - b.daysLeft);

  // --- Inventory value by category ---------------------------------------
  const valueMap = new Map<string, { value: number; count: number }>();
  for (const m of medicines) {
    const cat = m.category?.name ?? "Uncategorized";
    const cur = valueMap.get(cat) ?? { value: 0, count: 0 };
    cur.value += m.quantity * m.purchasePrice;
    cur.count += 1;
    valueMap.set(cat, cur);
  }
  const inventoryValueByCategory = Array.from(valueMap.entries())
    .map(([category, v]) => ({
      category,
      value: Number(v.value.toFixed(2)),
      count: v.count,
    }))
    .sort((a, b) => b.value - a.value);

  // --- Stock movement trend (last 30 days) -------------------------------
  const days: { date: string; stockIn: number; stockOut: number }[] = [];
  for (let i = MOVEMENT_DAYS - 1; i >= 0; i--) {
    const day = subDays(now, i);
    const dayMovs = movements.filter((m) => isSameDay(m.createdAt, day));
    let stockIn = 0;
    let stockOut = 0;
    for (const m of dayMovs) {
      // PURCHASE returns are positive (stock added). SALE/RETURN: SALE is
      // negative stock (stored as negative in `quantity`), RETURN is positive.
      if (m.type === STOCK_MOVEMENT_TYPES.PURCHASE) {
        stockIn += m.quantity;
      } else if (m.type === STOCK_MOVEMENT_TYPES.SALE) {
        // quantity is negative for SALE movements per Phase 2b convention.
        stockOut += Math.abs(m.quantity);
      } else if (m.type === STOCK_MOVEMENT_TYPES.RETURN) {
        stockIn += m.quantity;
      }
    }
    days.push({
      date: format(day, "yyyy-MM-dd"),
      stockIn,
      stockOut,
    });
  }

  return apiOk({
    status: { inStock, lowStock, outOfStock, expired, total: medicines.length },
    expirationAnalysis,
    expirationBuckets: {
      within30: expirationAnalysis.filter((e) => e.daysLeft <= 30).length,
      within60: expirationAnalysis.filter(
        (e) => e.daysLeft > 30 && e.daysLeft <= 60,
      ).length,
      within90: expirationAnalysis.filter(
        (e) => e.daysLeft > 60 && e.daysLeft <= 90,
      ).length,
    },
    inventoryValueByCategory,
    stockMovementTrend: days,
    generatedAt: now.toISOString(),
  });
});
