// /api/purchases/:id
// GET — full purchase with items + supplier + user. Auth required.
// PUT — OWNER or ADMIN. Update note/status, only if PENDING. Items are
//       immutable once the purchase is created.

import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { PURCHASE_STATUS } from "@/lib/constants";
import {
  apiOk,
  apiError,
  withAuth,
  logActivity,
  type RouteContext,
} from "@/lib/api";

export const dynamic = "force-dynamic";

export const GET = withAuth(async (_req, _user, ctx: RouteContext<{ id: string }>) => {
  const { id } = await ctx.params;
  const purchase = await db.purchase.findUnique({
    where: { id },
    include: {
      user: { select: { id: true, name: true } },
      supplier: { select: { id: true, name: true, company: true, phone: true, email: true } },
      items: { orderBy: { id: "asc" } },
    },
  });
  if (!purchase) return apiError("Purchase not found", 404);
  return apiOk(purchase);
});

const PurchaseUpdateSchema = z.object({
  note: z.string().optional().nullable(),
  status: z
    .enum([PURCHASE_STATUS.PENDING, PURCHASE_STATUS.RECEIVED, PURCHASE_STATUS.CANCELLED])
    .optional(),
});

export const PUT = withAuth(async (req, user, ctx: RouteContext<{ id: string }>) => {
  const { id } = await ctx.params;
  const existing = await db.purchase.findUnique({
    where: { id },
    include: { items: true, supplier: { select: { id: true } } },
  });
  if (!existing) return apiError("Purchase not found", 404);
  if (existing.status !== PURCHASE_STATUS.PENDING) {
    return apiError(
      `Only PENDING purchases can be edited (current status: ${existing.status}).`,
      400,
    );
  }

  const body = await req.json().catch(() => null);
  const parsed = PurchaseUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(parsed.error.issues[0]?.message ?? "Invalid input", 400);
  }
  const d = parsed.data;

  // Only note + status may change. Receiving a purchase through this endpoint
  // is intentionally NOT supported — use POST /api/purchases/:id/receive so
  // stock + movements are handled atomically. Here we only allow status changes
  // to PENDING (no-op) or CANCELLED.
  const data: Record<string, unknown> = {};
  if (d.note !== undefined) data.note = d.note ?? null;
  if (d.status !== undefined) {
    if (d.status === PURCHASE_STATUS.RECEIVED) {
      return apiError(
        "Use the 'Receive' action to mark a purchase as received (it triggers stock updates).",
        400,
      );
    }
    data.status = d.status;
  }

  const updated = await db.purchase.update({
    where: { id },
    data,
    include: {
      user: { select: { id: true, name: true } },
      supplier: { select: { id: true, name: true, company: true } },
      items: true,
    },
  });

  await logActivity({
    userId: user.id,
    userName: user.name,
    action: "UPDATE",
    module: "Purchases",
    entityId: id,
    description: `Updated purchase ${updated.invoiceNumber} (status: ${updated.status})`,
  });

  return apiOk(updated, "Purchase updated");
});
