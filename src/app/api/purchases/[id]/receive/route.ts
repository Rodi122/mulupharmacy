// /api/purchases/:id/receive
// POST — OWNER or ADMIN. Marks a PENDING purchase as RECEIVED: increments
//        medicine quantities, writes StockMovement rows (type PURCHASE),
//        updates supplier outstanding balance, and updates the purchase status.
//        All in a $transaction. Logs RECEIVE_PURCHASE activity.

import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/db";
import { PURCHASE_STATUS, STOCK_MOVEMENT_TYPES } from "@/lib/constants";
import {
  apiOk,
  apiError,
  withAuth,
  logActivity,
  type RouteContext,
} from "@/lib/api";

export const dynamic = "force-dynamic";

export const POST = withAuth(async (_req, user, ctx: RouteContext<{ id: string }>) => {
  const { id } = await ctx.params;
  const purchase = await db.purchase.findUnique({
    where: { id },
    include: { items: true, supplier: { select: { id: true } } },
  });
  if (!purchase) return apiError("Purchase not found", 404);
  if (purchase.status !== PURCHASE_STATUS.PENDING) {
    return apiError(
      `Only PENDING purchases can be received (current status: ${purchase.status}).`,
      400,
    );
  }

  const updated = await db.$transaction(async (tx) => {
    // Increment stock + write movement for every line item whose medicine still
    // exists (medicineId is null if the medicine was deleted in the meantime).
    for (const item of purchase.items) {
      if (!item.medicineId) continue;
      const medicine = await tx.medicine.findUnique({
        where: { id: item.medicineId },
        select: { id: true, quantity: true },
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
          type: STOCK_MOVEMENT_TYPES.PURCHASE,
          quantity: item.quantity,
          balance: newQty,
          reference: purchase.invoiceNumber,
          note: `Received ${item.quantity} unit(s) of "${item.medicineName}" — PO ${purchase.invoiceNumber}`,
        },
      });
    }

    // Update supplier outstanding balance.
    if (purchase.supplierId) {
      await tx.supplier.update({
        where: { id: purchase.supplierId },
        data: { outstandingBalance: { increment: purchase.total } },
      });
    }

    return tx.purchase.update({
      where: { id },
      data: { status: PURCHASE_STATUS.RECEIVED },
      include: {
        user: { select: { id: true, name: true } },
        supplier: { select: { id: true, name: true, company: true } },
        items: true,
      },
    });
  });

  await logActivity({
    userId: user.id,
    userName: user.name,
    action: "RECEIVE_PURCHASE",
    module: "Purchases",
    entityId: purchase.id,
    description: `Received purchase ${purchase.invoiceNumber} — stock updated, status set to RECEIVED`,
  });

  return apiOk(updated, "Purchase received — stock updated");
});
