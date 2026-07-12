// MULUADU PHARMACY — AI helpers.
// Server-only module. Gathers business context from the DB (with RBAC-aware
// filtering for OWNER vs ADMIN) and provides a thin wrapper around the
// z-ai-web-dev-sdk chat completions API.
//
// All AI routes share this module so they:
//   - reuse the same context-gathering logic
//   - apply the same RBAC filtering (ADMIN never sees profit / cost data)
//   - share the same JSON-extraction logic for LLM responses that wrap JSON
//     in ```json ... ``` markdown fences.

import { addDays, startOfDay, startOfMonth, subDays } from "date-fns";
import ZAI from "z-ai-web-dev-sdk";
import type { SafeUser } from "@/lib/auth";
import { db } from "@/lib/db";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface BusinessContext {
  asOf: string;
  role: "OWNER" | "ADMIN";
  pharmacy: {
    name: string;
    currency: string;
  };
  today: {
    salesCount: number;
    revenue: number;
    profit: number | null; // null for ADMIN
  };
  thisMonth: {
    salesCount: number;
    revenue: number;
    expenses: number;
    profit: number | null; // null for ADMIN
    returnsCount: number;
    returnsTotal: number;
  };
  inventory: {
    total: number;
    lowStock: number;
    outOfStock: number;
    expiringWithin30Days: number;
    expired: number;
    inventoryCostValue: number | null; // OWNER only
  };
  topSellers: {
    name: string;
    quantity: number;
    revenue: number;
  }[];
  lowStockMedicines: {
    name: string;
    quantity: number;
    reorderLevel: number;
    unit: string;
  }[];
  expiringMedicines: {
    name: string;
    expirationDate: string;
    daysLeft: number;
  }[];
  expenseBreakdown: {
    category: string;
    total: number;
    count: number;
  }[];
  medicinesWithSales: {
    name: string;
    quantity: number;
    reorderLevel: number;
    unit: string;
    purchasePrice: number | null; // OWNER only
    sellingPrice: number;
    last30DaysSold: number;
    daysUntilOut: number | null;
    dailyAvgSales: number;
  }[];
}

// ---------------------------------------------------------------------------
// Context gathering
// ---------------------------------------------------------------------------

/**
 * Builds a structured snapshot of the business for the AI. The OWNER vs ADMIN
 * distinction is enforced here so we never have to remember it in each route
 * handler — pass the user and the helper does the right thing.
 */
export async function gatherBusinessContext(
  user: SafeUser,
): Promise<BusinessContext> {
  const isOwner = user.role === "OWNER";
  const now = new Date();
  const todayStart = startOfDay(now);
  const monthStart = startOfMonth(now);
  const thirtyDaysAgo = subDays(now, 30);
  const in30Days = addDays(now, 30);

  // --- Today's sales -------------------------------------------------------
  const todaySales = await db.sale.findMany({
    where: { createdAt: { gte: todayStart }, status: "COMPLETED" },
    include: { items: true },
  });
  const todayRevenue = todaySales.reduce((a, s) => a + s.total, 0);
  let todayProfit = 0;
  for (const s of todaySales) {
    for (const it of s.items) {
      todayProfit += (it.unitPrice - it.purchasePrice) * it.quantity;
    }
  }

  // --- This month ----------------------------------------------------------
  const [monthSales, monthReturns, monthExpenses] = await Promise.all([
    db.sale.findMany({
      where: { createdAt: { gte: monthStart }, status: "COMPLETED" },
      include: { items: true },
    }),
    db.sale.findMany({
      where: { createdAt: { gte: monthStart }, status: "RETURNED" },
    }),
    db.expense.findMany({ where: { date: { gte: monthStart } } }),
  ]);
  const monthRevenue = monthSales.reduce((a, s) => a + s.total, 0);
  const monthExpensesTotal = monthExpenses.reduce((a, e) => a + e.amount, 0);
  const monthReturnsTotal = monthReturns.reduce((a, s) => a + s.total, 0);
  let monthProfit = 0;
  for (const s of monthSales) {
    for (const it of s.items) {
      monthProfit += (it.unitPrice - it.purchasePrice) * it.quantity;
    }
  }
  monthProfit -= monthExpensesTotal;

  // --- Expense breakdown (this month) --------------------------------------
  const expenseMap = new Map<string, { total: number; count: number }>();
  for (const e of monthExpenses) {
    const cur = expenseMap.get(e.category) ?? { total: 0, count: 0 };
    cur.total += e.amount;
    cur.count += 1;
    expenseMap.set(e.category, cur);
  }
  const expenseBreakdown = Array.from(expenseMap.entries())
    .map(([category, v]) => ({
      category,
      total: Number(v.total.toFixed(2)),
      count: v.count,
    }))
    .sort((a, b) => b.total - a.total);

  // --- Inventory -----------------------------------------------------------
  const allMeds = await db.medicine.findMany({
    select: {
      id: true,
      name: true,
      quantity: true,
      reorderLevel: true,
      unit: true,
      purchasePrice: true,
      sellingPrice: true,
      expirationDate: true,
    },
  });
  const lowStock = allMeds.filter(
    (m) => m.quantity > 0 && m.quantity <= m.reorderLevel,
  );
  const outOfStock = allMeds.filter((m) => m.quantity === 0);
  const expiring = allMeds.filter(
    (m) =>
      m.expirationDate &&
      m.expirationDate >= now &&
      m.expirationDate <= in30Days,
  );
  const expired = allMeds.filter(
    (m) => m.expirationDate && m.expirationDate < now,
  );
  const inventoryCostValue = isOwner
    ? allMeds.reduce((a, m) => a + m.purchasePrice * m.quantity, 0)
    : null;

  // --- Top sellers (last 30 days) -----------------------------------------
  const recentSaleItems = await db.saleItem.findMany({
    where: {
      sale: {
        createdAt: { gte: thirtyDaysAgo },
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
  const topSellers = Array.from(topMap.entries())
    .map(([name, v]) => ({
      name,
      quantity: v.quantity,
      revenue: Number(v.revenue.toFixed(2)),
    }))
    .sort((a, b) => b.revenue - a.revenue)
    .slice(0, 10);

  // Per-medicine sales velocity (last 30 days) — used for demand forecast.
  const soldMap = new Map<string, number>();
  for (const it of recentSaleItems) {
    soldMap.set(
      it.medicineName,
      (soldMap.get(it.medicineName) ?? 0) + it.quantity,
    );
  }

  const medicinesWithSales: BusinessContext["medicinesWithSales"] = allMeds.map(
    (m) => {
      const last30DaysSold = soldMap.get(m.name) ?? 0;
      const dailyAvgSales = last30DaysSold / 30;
      const daysUntilOut =
        dailyAvgSales > 0
          ? Math.floor(m.quantity / dailyAvgSales)
          : null;
      return {
        name: m.name,
        quantity: m.quantity,
        reorderLevel: m.reorderLevel,
        unit: m.unit,
        purchasePrice: isOwner ? m.purchasePrice : null,
        sellingPrice: m.sellingPrice,
        last30DaysSold,
        daysUntilOut,
        dailyAvgSales: Number(dailyAvgSales.toFixed(2)),
      };
    },
  );

  return {
    asOf: now.toISOString(),
    role: user.role,
    pharmacy: { name: "MULUADU PHARMACY", currency: "ETB" },
    today: {
      salesCount: todaySales.length,
      revenue: Number(todayRevenue.toFixed(2)),
      profit: isOwner ? Number(todayProfit.toFixed(2)) : null,
    },
    thisMonth: {
      salesCount: monthSales.length,
      revenue: Number(monthRevenue.toFixed(2)),
      expenses: Number(monthExpensesTotal.toFixed(2)),
      profit: isOwner ? Number(monthProfit.toFixed(2)) : null,
      returnsCount: monthReturns.length,
      returnsTotal: Number(monthReturnsTotal.toFixed(2)),
    },
    inventory: {
      total: allMeds.length,
      lowStock: lowStock.length,
      outOfStock: outOfStock.length,
      expiringWithin30Days: expiring.length,
      expired: expired.length,
      inventoryCostValue:
        inventoryCostValue != null
          ? Number(inventoryCostValue.toFixed(2))
          : null,
    },
    topSellers,
    lowStockMedicines: lowStock.map((m) => ({
      name: m.name,
      quantity: m.quantity,
      reorderLevel: m.reorderLevel,
      unit: m.unit,
    })),
    expiringMedicines: expiring.map((m) => ({
      name: m.name,
      expirationDate: m.expirationDate!.toISOString().slice(0, 10),
      daysLeft: Math.ceil(
        (m.expirationDate!.getTime() - now.getTime()) / (1000 * 60 * 60 * 24),
      ),
    })),
    expenseBreakdown,
    medicinesWithSales,
  };
}

// ---------------------------------------------------------------------------
// LLM call
// ---------------------------------------------------------------------------

const AI_TIMEOUT_MS = 45_000;

export interface ChatParams {
  system: string;
  user: string;
  temperature?: number;
  maxTokens?: number;
}

/**
 * Calls the z-ai-web-dev-sdk chat completions endpoint. Enforces a timeout
 * (default 45s) and surfaces a typed error the caller can map to a 503.
 */
export async function callLLM({
  system,
  user,
  temperature = 0.7,
  maxTokens = 1500,
}: ChatParams): Promise<string> {
  const zai = await ZAI.create();
  const completion = await withTimeout(
    zai.chat.completions.create({
      messages: [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
      temperature,
      max_tokens: maxTokens,
    }),
    AI_TIMEOUT_MS,
  );
  const content = completion?.choices?.[0]?.message?.content;
  if (!content || typeof content !== "string") {
    throw new Error("AI returned an empty response");
  }
  return content;
}

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error("AI request timed out")),
      ms,
    );
    p.then(
      (v) => {
        clearTimeout(timer);
        resolve(v);
      },
      (e) => {
        clearTimeout(timer);
        reject(e);
      },
    );
  });
}

// ---------------------------------------------------------------------------
// JSON extraction
// ---------------------------------------------------------------------------

/**
 * LLMs often wrap JSON in ```json ... ``` markdown fences or include preamble
 * text. This helper extracts the first JSON object/array it can find.
 *
 * Returns { ok: true, value } on success, { ok: false, raw } if no JSON could
 * be parsed (caller can fall back to showing the raw text).
 */
export function extractJson<T = unknown>(text: string):
  | { ok: true; value: T }
  | { ok: false; raw: string } {
  if (!text) return { ok: false, raw: text };

  // 1. Direct parse — fastest path.
  try {
    return { ok: true, value: JSON.parse(text) as T };
  } catch {
    // fall through
  }

  // 2. Strip ```json ... ``` or ``` ... ``` fences.
  const fenceMatch = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenceMatch) {
    try {
      return { ok: true, value: JSON.parse(fenceMatch[1]) as T };
    } catch {
      // fall through
    }
  }

  // 3. Find the first { ... } or [ ... ] block and try to parse it.
  const firstObj = text.indexOf("{");
  const firstArr = text.indexOf("[");
  let start = -1;
  if (firstObj >= 0 && firstArr >= 0) {
    start = Math.min(firstObj, firstArr);
  } else if (firstObj >= 0) {
    start = firstObj;
  } else if (firstArr >= 0) {
    start = firstArr;
  }
  if (start >= 0) {
    const opener = text[start];
    const closer = opener === "{" ? "}" : "]";
    let depth = 0;
    let inString = false;
    let escape = false;
    for (let i = start; i < text.length; i++) {
      const ch = text[i];
      if (escape) {
        escape = false;
        continue;
      }
      if (ch === "\\") {
        escape = true;
        continue;
      }
      if (ch === '"') {
        inString = !inString;
        continue;
      }
      if (inString) continue;
      if (ch === opener) depth++;
      else if (ch === closer) {
        depth--;
        if (depth === 0) {
          const slice = text.slice(start, i + 1);
          try {
            return { ok: true, value: JSON.parse(slice) as T };
          } catch {
            // fall through
          }
          break;
        }
      }
    }
  }

  return { ok: false, raw: text };
}

// ---------------------------------------------------------------------------
// Error class for AI failures
// ---------------------------------------------------------------------------

export class AiServiceError extends Error {
  status: number;
  constructor(message: string, status = 503) {
    super(message);
    this.name = "AiServiceError";
    this.status = status;
  }
}
