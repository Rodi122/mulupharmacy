// /api/inventory
// GET — list medicines with stock info + computed status flags + summary
//      stats. Supports `filter` (low | out | expiring | expired) and pagination.
//      Auth required.

import { NextResponse, type NextRequest } from "next/server";
import { addDays, isAfter, isBefore } from "date-fns";
import { db } from "@/lib/db";
import {
  apiOk,
  apiError,
  paginate,
  parsePaginationParams,
  withAuth,
} from "@/lib/api";

export const dynamic = "force-dynamic";

type Filter = "low" | "out" | "expiring" | "expired" | undefined;

export const GET = withAuth(async (req) => {
  const url = new URL(req.url);
  const filter = url.searchParams.get("filter") as Filter;
  if (filter && !["low", "out", "expiring", "expired"].includes(filter)) {
    return apiError("Invalid filter", 400);
  }

  const { page, pageSize, skip } = parsePaginationParams(req);

  const now = new Date();
  const soonCutoff = addDays(now, 30);

  // Fetch all medicines (catalog sizes are modest in this system). Then compute
  // flags in JS so we can apply arbitrary filters on derived fields.
  const all = await db.medicine.findMany({
    include: {
      category: { select: { id: true, name: true } },
    },
    orderBy: { name: "asc" },
  });

  const enriched = all.map((m) => {
    const isOutOfStock = m.quantity === 0;
    const isLowStock = m.quantity > 0 && m.quantity <= m.reorderLevel;
    const isExpired = !!m.expirationDate && isBefore(m.expirationDate, now);
    const isExpiringSoon =
      !!m.expirationDate &&
      isAfter(m.expirationDate, now) &&
      isBefore(m.expirationDate, soonCutoff);
    const stockValue = Number((m.quantity * m.purchasePrice).toFixed(2));
    return {
      ...m,
      stockValue,
      isOutOfStock,
      isLowStock,
      isExpired,
      isExpiringSoon,
    };
  });

  const filtered = enriched.filter((m) => {
    switch (filter) {
      case "low":
        return m.isLowStock;
      case "out":
        return m.isOutOfStock;
      case "expiring":
        return m.isExpiringSoon;
      case "expired":
        return m.isExpired;
      default:
        return true;
    }
  });

  // Summary stats computed from the full (unfiltered) set.
  const totalStockValue = Number(
    enriched.reduce((sum, m) => sum + m.stockValue, 0).toFixed(2),
  );
  const totalUnits = enriched.reduce((sum, m) => sum + m.quantity, 0);
  const lowStockCount = enriched.filter((m) => m.isLowStock).length;
  const outOfStockCount = enriched.filter((m) => m.isOutOfStock).length;

  const total = filtered.length;
  const items = filtered.slice(skip, skip + pageSize);

  return apiOk({
    items: paginate(items, total, page, pageSize),
    summary: {
      totalStockValue,
      totalUnits,
      lowStockCount,
      outOfStockCount,
    },
  });
});
