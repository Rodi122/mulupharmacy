// /api/inventory/:id/movements
// GET — paginated stock movement history for a medicine (newest first).

import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/db";
import {
  apiOk,
  apiError,
  paginate,
  parsePaginationParams,
  withAuth,
  type RouteContext,
} from "@/lib/api";

export const dynamic = "force-dynamic";

export const GET = withAuth(async (req, _user, ctx: RouteContext<{ id: string }>) => {
  const { id } = await ctx.params;

  const medicine = await db.medicine.findUnique({
    where: { id },
    select: { id: true, name: true, quantity: true, unit: true },
  });
  if (!medicine) return apiError("Medicine not found", 404);

  const { page, pageSize, skip } = parsePaginationParams(req);

  const [total, items] = await Promise.all([
    db.stockMovement.count({ where: { medicineId: id } }),
    db.stockMovement.findMany({
      where: { medicineId: id },
      orderBy: { createdAt: "desc" },
      skip,
      take: pageSize,
    }),
  ]);

  return apiOk({
    medicine,
    movements: paginate(items, total, page, pageSize),
  });
});
