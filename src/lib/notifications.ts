// MULUADU PHARMACY — Auto-notification engine.
// Server-only module. Probes medicines / sales / expenses and creates
// Notification rows for any condition that triggers an alert. Idempotent per
// (type, entityId) within a 24h window so repeated calls do not spam duplicates.
//
// The single public entry point is `refreshNotifications()` which runs all
// checks. Individual check functions are also exported for callers that want
// to probe a single concern (e.g. after a sale completion).

import { addDays, startOfDay, subDays, subHours } from "date-fns";
import { db } from "@/lib/db";
import { NOTIFICATION_TYPES, NOTIFICATION_PRIORITIES } from "@/lib/constants";

export const LARGE_EXPENSE_THRESHOLD = 1000;
export const LOW_SALES_RATIO = 0.5; // today's revenue < 50% of 7-day average
const DEDUP_WINDOW_HOURS = 24;

// ---------------------------------------------------------------------------
// Internal helpers
// ---------------------------------------------------------------------------

interface CreateInput {
  type: string;
  title: string;
  message: string;
  priority: string;
  entityId?: string | null;
}

async function createIfFresh(input: CreateInput): Promise<void> {
  // Deduplicate by (type, entityId) within the last 24h.
  const since = subHours(new Date(), DEDUP_WINDOW_HOURS);
  const where = {
    type: input.type,
    createdAt: { gte: since },
    ...(input.entityId
      ? { entityId: input.entityId }
      : { entityId: null }),
  };
  const existing = await db.notification.findFirst({ where });
  if (existing) return;
  await db.notification.create({
    data: {
      type: input.type,
      title: input.title,
      message: input.message,
      priority: input.priority,
      entityId: input.entityId ?? null,
    },
  });
}

// ---------------------------------------------------------------------------
// Individual checks
// ---------------------------------------------------------------------------

/** Low stock: quantity <= reorderLevel and > 0. */
export async function checkLowStock(): Promise<number> {
  const meds = await db.medicine.findMany({
    where: { quantity: { gt: 0 } },
    select: {
      id: true,
      name: true,
      quantity: true,
      reorderLevel: true,
      unit: true,
    },
  });
  const low = meds.filter((m) => m.quantity <= m.reorderLevel);
  let created = 0;
  for (const m of low) {
    await createIfFresh({
      type: NOTIFICATION_TYPES.LOW_STOCK,
      title: "Low Stock Alert",
      message: `${m.name} is running low (${m.quantity} ${m.unit} left, reorder level ${m.reorderLevel}).`,
      priority: NOTIFICATION_PRIORITIES.MEDIUM,
      entityId: m.id,
    });
    created++;
  }
  return created;
}

/** Out of stock: quantity === 0. */
export async function checkOutOfStock(): Promise<number> {
  const meds = await db.medicine.findMany({
    where: { quantity: 0 },
    select: { id: true, name: true },
  });
  for (const m of meds) {
    await createIfFresh({
      type: NOTIFICATION_TYPES.OUT_OF_STOCK,
      title: "Out of Stock",
      message: `${m.name} is out of stock. Please reorder immediately.`,
      priority: NOTIFICATION_PRIORITIES.HIGH,
      entityId: m.id,
    });
  }
  return meds.length;
}

/** Expiring soon: expirationDate within next 30 days. */
export async function checkExpiringSoon(): Promise<number> {
  const now = new Date();
  const cutoff = addDays(now, 30);
  const meds = await db.medicine.findMany({
    where: {
      expirationDate: { gte: now, lte: cutoff },
    },
    select: { id: true, name: true, expirationDate: true },
  });
  for (const m of meds) {
    await createIfFresh({
      type: NOTIFICATION_TYPES.EXPIRING_SOON,
      title: "Expiring Soon",
      message: `${m.name} expires on ${m.expirationDate?.toISOString().slice(0, 10)}.`,
      priority: NOTIFICATION_PRIORITIES.MEDIUM,
      entityId: m.id,
    });
  }
  return meds.length;
}

/** Expired: expirationDate in the past. */
export async function checkExpired(): Promise<number> {
  const now = new Date();
  const meds = await db.medicine.findMany({
    where: { expirationDate: { lt: now } },
    select: { id: true, name: true, expirationDate: true },
  });
  for (const m of meds) {
    await createIfFresh({
      type: NOTIFICATION_TYPES.EXPIRED,
      title: "Expired Medicine",
      message: `${m.name} has expired. Please remove from inventory.`,
      priority: NOTIFICATION_PRIORITIES.HIGH,
      entityId: m.id,
    });
  }
  return meds.length;
}

/** Large expense: scan recent expenses for any above the threshold. */
export async function checkLargeExpense(amount?: number): Promise<number> {
  // Explicit-amount mode (called inline by the expenses API right after a
  // POST). Skips the DB scan and just probes the supplied value.
  if (typeof amount === "number") {
    if (amount < LARGE_EXPENSE_THRESHOLD) return 0;
    await createIfFresh({
      type: NOTIFICATION_TYPES.LARGE_EXPENSE,
      title: "Large Expense Recorded",
      message: `An expense of ETB ${amount.toFixed(2)} was just recorded — above the ETB ${LARGE_EXPENSE_THRESHOLD} threshold.`,
      priority: NOTIFICATION_PRIORITIES.MEDIUM,
    });
    return 1;
  }

  // Scan mode (called by refreshNotifications). Find expenses above the
  // threshold in the last 24h that don't yet have a matching notification.
  const since = subHours(new Date(), DEDUP_WINDOW_HOURS);
  const recent = await db.expense.findMany({
    where: { amount: { gte: LARGE_EXPENSE_THRESHOLD }, createdAt: { gte: since } },
    select: { amount: true, description: true, category: true, id: true },
  });
  let created = 0;
  for (const e of recent) {
    // We don't have an entityId on the LARGE_EXPENSE notification type, but
    // we use the expense id as a dedup key by storing it in `entityId`.
    await createIfFresh({
      type: NOTIFICATION_TYPES.LARGE_EXPENSE,
      title: "Large Expense Recorded",
      message: `An expense of ETB ${e.amount.toFixed(2)} (${e.category.toLowerCase()}) was recorded — above the ETB ${LARGE_EXPENSE_THRESHOLD} threshold.`,
      priority: NOTIFICATION_PRIORITIES.MEDIUM,
      entityId: e.id,
    });
    created++;
  }
  return created;
}

/** Low sales: today's revenue < LOW_SALES_RATIO * 7-day average revenue. */
export async function checkLowSales(): Promise<number> {
  const now = new Date();
  const todayStart = startOfDay(now);
  const weekAgoStart = startOfDay(subDays(now, 7));

  const todaySales = await db.sale.findMany({
    where: { createdAt: { gte: todayStart }, status: "COMPLETED" },
    select: { total: true },
  });
  const todayRevenue = todaySales.reduce((a, s) => a + s.total, 0);

  // Only fire if at least one sale has happened today AND we have history
  // (avoids firing on a brand-new install or first thing in the morning).
  const weekSales = await db.sale.findMany({
    where: {
      createdAt: { gte: weekAgoStart, lt: todayStart },
      status: "COMPLETED",
    },
    select: { total: true },
  });
  if (weekSales.length === 0) return 0;

  const weekRevenue = weekSales.reduce((a, s) => a + s.total, 0);
  const weekAvg = weekRevenue / 7;
  if (weekAvg <= 0) return 0;

  // Only consider "low" if at least one sale has happened today AND the day
  // is at least partially underway (after 6pm) so early-morning hours don't
  // trigger spurious alerts.
  if (todaySales.length === 0) return 0;
  if (now.getHours() < 18) return 0;

  if (todayRevenue < weekAvg * LOW_SALES_RATIO) {
    await createIfFresh({
      type: NOTIFICATION_TYPES.LOW_SALES,
      title: "Low Sales Today",
      message: `Today's revenue (ETB ${todayRevenue.toFixed(2)}) is below ${Math.round(
        LOW_SALES_RATIO * 100,
      )}% of the 7-day average (ETB ${weekAvg.toFixed(2)}).`,
      priority: NOTIFICATION_PRIORITIES.LOW,
    });
    return 1;
  }
  return 0;
}

// ---------------------------------------------------------------------------
// Orchestrator
// ---------------------------------------------------------------------------

export interface RefreshResult {
  totalCreated: number;
  breakdown: {
    lowStock: number;
    outOfStock: number;
    expiringSoon: number;
    expired: number;
    largeExpense: number;
    lowSales: number;
  };
  ranAt: string;
}

/**
 * Run all notification checks. Best-effort: each check is wrapped so a failure
 * in one probe never blocks the others. Returns a summary of how many
 * notifications were *considered* (not necessarily created — dedup may apply).
 */
export async function refreshNotifications(): Promise<RefreshResult> {
  const safe = async <T>(fn: () => Promise<T>, fallback: T): Promise<T> => {
    try {
      return await fn();
    } catch (err) {
      console.error("[notifications] check failed:", err);
      return fallback;
    }
  };

  const [lowStock, outOfStock, expiringSoon, expired, largeExpense, lowSales] =
    await Promise.all([
      safe(checkLowStock, 0),
      safe(checkOutOfStock, 0),
      safe(checkExpiringSoon, 0),
      safe(checkExpired, 0),
      safe(checkLargeExpense, 0),
      safe(checkLowSales, 0),
    ]);

  return {
    totalCreated:
      lowStock + outOfStock + expiringSoon + expired + largeExpense + lowSales,
    breakdown: {
      lowStock,
      outOfStock,
      expiringSoon,
      expired,
      largeExpense,
      lowSales,
    },
    ranAt: new Date().toISOString(),
  };
}
