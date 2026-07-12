// /api/sales/:id/return
// POST — OWNER only. Processes a return for a sale: restores stock for each
//        item (increments medicine quantity, writes StockMovement type RETURN
//        with positive quantity), and marks sale status as RETURNED. Atomic
//        via $transaction. Logs RETURN_SALE activity.

import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/db";
import { SALE_STATUS, STOCK_MOVEMENT_TYPES } from "@/lib/constants";
import {
  apiOk,
  apiError,
  withOwner,
  logActivity,
  type RouteContext,
} from "@/lib/api";

export const dynamic = "force-dynamic";

export const POST = withOwner(async (_req, user, ctx: RouteContext<{ id: string }>) => {
  const { id } = await ctx.params;
  const sale = await db.sale.findUnique({
    where: { id },
    include: { items: true },
  });
  if (!sale) return apiError("Sale not found", 404);
  if (sale.status !== SALE_STATUS.COMPLETED) {
    return apiError(
      `Only completed sales can be returned (current status: ${sale.status}).`,
      400,
    );
  }

  const updated = await db.$transaction(async (tx) => {
    // Restore stock for each item. Skip items whose medicine has been deleted
    // (medicineId is null) — those simply can't have their stock restored.
    for (const item of sale.items) {
      if (!item.medicineId) continue;
      const medicine = await tx.medicine.findUnique({
        where: { id: item.medicineId },
        select: { id: true, quantity: true, name: true },
      });
      if (!medicine) continue;
      const newQty = medicine.quantity + item.quantity;
      await tx.medicine.update({
        where: { id: item.medicineId },
        data: { quantity: newQty },
      });
      await tx.stockMovement.create({
        data: {
          medicineId: item.medicineId,
          type: STOCK_MOVEMENT_TYPES.RETURN,
          quantity: item.quantity, // positive — stock restored
          balance: newQty,
          reference: sale.invoiceNumber,
          note: `Returned ${item.quantity} unit(s) of "${item.medicineName}" — invoice ${sale.invoiceNumber}`,
        },
      });
    }

    return tx.sale.update({
      where: { id },
      data: { status: SALE_STATUS.RETURNED },
      include: {
        user: { select: { id: true, name: true } },
        items: true,
      },
    });
  });

  await logActivity({
    userId: user.id,
    userName: user.name,
    action: "RETURN_SALE",
    module: "Sales",
    entityId: sale.id,
    description: `Returned sale ${sale.invoiceNumber} — stock restored, status set to RETURNED`,
  });

  return apiOk(updated, "Sale returned — stock restored");
});
