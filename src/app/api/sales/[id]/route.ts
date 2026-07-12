// /api/sales/:id
// GET — full sale with items + user. Auth required.

import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/db";
import {
  apiOk,
  apiError,
  withAuth,
  type RouteContext,
} from "@/lib/api";

export const dynamic = "force-dynamic";

export const GET = withAuth(async (_req, _user, ctx: RouteContext<{ id: string }>) => {
  const { id } = await ctx.params;
  const sale = await db.sale.findUnique({
    where: { id },
    include: {
      user: { select: { id: true, name: true } },
      items: {
        orderBy: { id: "asc" },
      },
    },
  });
  if (!sale) return apiError("Sale not found", 404);
  return apiOk(sale);
});
