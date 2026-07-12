// /api/medicines/:id
// GET    — single medicine with category, supplier, and recent stock movements.
// PUT    — update medicine (auth required). Quantity cannot be updated here;
//          it is managed by sales/purchases/inventory adjustments.
// DELETE — OWNER only. Prevented if the medicine is referenced by sale or
//          purchase items.

import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import {
  apiOk,
  apiError,
  withAuth,
  withOwner,
  logActivity,
  type RouteContext,
} from "@/lib/api";

export const dynamic = "force-dynamic";

// ---------------------------------------------------------------------------
// GET /api/medicines/:id
// ---------------------------------------------------------------------------

export const GET = withAuth(async (_req, _user, ctx: RouteContext<{ id: string }>) => {
  const { id } = await ctx.params;
  const medicine = await db.medicine.findUnique({
    where: { id },
    include: {
      category: true,
      supplier: true,
      stockMovements: {
        orderBy: { createdAt: "desc" },
        take: 20,
      },
    },
  });
  if (!medicine) return apiError("Medicine not found", 404);
  return apiOk(medicine);
});

// ---------------------------------------------------------------------------
// PUT /api/medicines/:id
// ---------------------------------------------------------------------------

const UNIT_OPTIONS = [
  "piece",
  "box",
  "bottle",
  "strip",
  "tube",
  "vial",
  "sachet",
] as const;

const MedicineUpdateSchema = z.object({
  name: z.string().min(1).optional(),
  genericName: z.string().optional().nullable(),
  brand: z.string().optional().nullable(),
  categoryId: z.string().optional().nullable(),
  supplierId: z.string().optional().nullable(),
  batchNumber: z.string().optional().nullable(),
  purchasePrice: z.coerce.number().positive().optional(),
  sellingPrice: z.coerce.number().positive().optional(),
  unit: z.enum(UNIT_OPTIONS).optional(),
  barcode: z.string().optional().nullable(),
  expirationDate: z.string().optional().nullable(),
  manufacturingDate: z.string().optional().nullable(),
  description: z.string().optional().nullable(),
  status: z.enum(["ACTIVE", "DISCONTINUED"]).optional(),
  imageUrl: z.string().optional().nullable(),
  reorderLevel: z.coerce.number().int().min(0).optional(),
});

export const PUT = withAuth(async (req, user, ctx: RouteContext<{ id: string }>) => {
  const { id } = await ctx.params;
  const existing = await db.medicine.findUnique({ where: { id } });
  if (!existing) return apiError("Medicine not found", 404);

  const body = await req.json().catch(() => null);
  const parsed = MedicineUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(
      parsed.error.issues[0]?.message ?? "Invalid input",
      400,
    );
  }
  const d = parsed.data;

  // Build update data — explicitly exclude `quantity`.
  const data: Record<string, unknown> = {};
  if (d.name !== undefined) data.name = d.name;
  if (d.genericName !== undefined) data.genericName = d.genericName ?? null;
  if (d.brand !== undefined) data.brand = d.brand ?? null;
  if (d.categoryId !== undefined) data.categoryId = d.categoryId || null;
  if (d.supplierId !== undefined) data.supplierId = d.supplierId || null;
  if (d.batchNumber !== undefined) data.batchNumber = d.batchNumber ?? null;
  if (d.purchasePrice !== undefined) data.purchasePrice = d.purchasePrice;
  if (d.sellingPrice !== undefined) data.sellingPrice = d.sellingPrice;
  if (d.unit !== undefined) data.unit = d.unit;
  if (d.barcode !== undefined) data.barcode = d.barcode ?? null;
  if (d.expirationDate !== undefined)
    data.expirationDate = d.expirationDate ? new Date(d.expirationDate) : null;
  if (d.manufacturingDate !== undefined)
    data.manufacturingDate = d.manufacturingDate
      ? new Date(d.manufacturingDate)
      : null;
  if (d.description !== undefined) data.description = d.description ?? null;
  if (d.status !== undefined) data.status = d.status;
  if (d.imageUrl !== undefined) data.imageUrl = d.imageUrl ?? null;
  if (d.reorderLevel !== undefined) data.reorderLevel = d.reorderLevel;

  const updated = await db.medicine.update({
    where: { id },
    data,
    include: {
      category: { select: { id: true, name: true } },
      supplier: { select: { id: true, name: true, company: true } },
    },
  });

  await logActivity({
    userId: user.id,
    userName: user.name,
    action: "UPDATE",
    module: "Medicine",
    entityId: updated.id,
    description: `Updated medicine "${updated.name}"`,
  });

  return apiOk(updated, "Medicine updated");
});

// ---------------------------------------------------------------------------
// DELETE /api/medicines/:id
// ---------------------------------------------------------------------------

export const DELETE = withOwner(async (_req, user, ctx: RouteContext<{ id: string }>) => {
  const { id } = await ctx.params;
  const existing = await db.medicine.findUnique({ where: { id } });
  if (!existing) return apiError("Medicine not found", 404);

  const [saleItems, purchaseItems] = await Promise.all([
    db.saleItem.count({ where: { medicineId: id } }),
    db.purchaseItem.count({ where: { medicineId: id } }),
  ]);
  if (saleItems > 0 || purchaseItems > 0) {
    return apiError(
      `Cannot delete: medicine is referenced by ${saleItems} sale item(s) and ${purchaseItems} purchase item(s).`,
      409,
    );
  }

  await db.medicine.delete({ where: { id } });

  await logActivity({
    userId: user.id,
    userName: user.name,
    action: "DELETE",
    module: "Medicine",
    entityId: id,
    description: `Deleted medicine "${existing.name}"`,
  });

  return apiOk({ id }, "Medicine deleted");
});
