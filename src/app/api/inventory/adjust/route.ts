// /api/inventory/adjust
// POST — OWNER only. Adjusts a medicine's stock. Body:
//        { medicineId, adjustmentType: "set" | "add" | "subtract", value, note }.
//        Updates medicine.quantity, writes a StockMovement of type ADJUSTMENT
//        with quantity (delta) and balance (new qty), all in a transaction.

import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { STOCK_MOVEMENT_TYPES } from "@/lib/constants";
import {
  apiOk,
  apiError,
  withOwner,
  logActivity,
} from "@/lib/api";

export const dynamic = "force-dynamic";

const AdjustSchema = z.object({
  medicineId: z.string().min(1, "Medicine ID is required"),
  adjustmentType: z.enum(["set", "add", "subtract"]),
  value: z.coerce.number().int().min(0, "Value must be >= 0"),
  note: z.string().optional().nullable(),
});

export const POST = withOwner(async (req, user) => {
  const body = await req.json().catch(() => null);
  const parsed = AdjustSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(parsed.error.issues[0]?.message ?? "Invalid input", 400);
  }
  const { medicineId, adjustmentType, value, note } = parsed.data;

  const result = await db.$transaction(async (tx) => {
    const medicine = await tx.medicine.findUnique({ where: { id: medicineId } });
    if (!medicine) throw new Error("NOT_FOUND");

    let newQty: number;
    let delta: number;
    if (adjustmentType === "set") {
      newQty = value;
      delta = value - medicine.quantity;
    } else if (adjustmentType === "add") {
      newQty = medicine.quantity + value;
      delta = value;
    } else {
      newQty = Math.max(0, medicine.quantity - value);
      delta = newQty - medicine.quantity; // negative or zero
    }

    const updated = await tx.medicine.update({
      where: { id: medicineId },
      data: { quantity: newQty },
    });

    const movement = await tx.stockMovement.create({
      data: {
        medicineId,
        type: STOCK_MOVEMENT_TYPES.ADJUSTMENT,
        quantity: delta,
        balance: newQty,
        note:
          note ??
          `Manual adjustment (${adjustmentType} ${value}) by ${user.name}`,
      },
    });

    return { medicine: updated, movement };
  }).catch((err) => {
    if (err instanceof Error && err.message === "NOT_FOUND") return null;
    throw err;
  });

  if (!result) return apiError("Medicine not found", 404);

  await logActivity({
    userId: user.id,
    userName: user.name,
    action: "ADJUST_STOCK",
    module: "Inventory",
    entityId: medicineId,
    description: `Adjusted stock for "${result.medicine.name}" (${adjustmentType} ${value}) → ${result.medicine.quantity} units`,
  });

  return apiOk(result, "Stock adjusted");
});
