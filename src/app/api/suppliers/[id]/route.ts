// /api/suppliers/:id
// GET    — single supplier with medicines + recent purchases.
// PUT    — update. Auth required.
// DELETE — Auth required. Prevented if supplier has medicines or purchases.

import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import {
  apiOk,
  apiError,
  withAuth,
  logActivity,
  type RouteContext,
} from "@/lib/api";

export const dynamic = "force-dynamic";

// ---------------------------------------------------------------------------
// GET /api/suppliers/:id
// ---------------------------------------------------------------------------

export const GET = withAuth(async (_req, _user, ctx: RouteContext<{ id: string }>) => {
  const { id } = await ctx.params;
  const supplier = await db.supplier.findUnique({
    where: { id },
    include: {
      medicines: {
        select: {
          id: true,
          name: true,
          genericName: true,
          brand: true,
          quantity: true,
          status: true,
        },
        orderBy: { name: "asc" },
      },
      purchases: {
        orderBy: { createdAt: "desc" },
        take: 20,
        select: {
          id: true,
          invoiceNumber: true,
          total: true,
          status: true,
          createdAt: true,
        },
      },
      _count: { select: { medicines: true, purchases: true } },
    },
  });
  if (!supplier) return apiError("Supplier not found", 404);
  return apiOk(supplier);
});

// ---------------------------------------------------------------------------
// PUT /api/suppliers/:id
// ---------------------------------------------------------------------------

const SupplierUpdateSchema = z.object({
  name: z.string().min(1).optional(),
  company: z.string().optional().nullable(),
  phone: z.string().optional().nullable(),
  email: z
    .string()
    .email("Invalid email")
    .optional()
    .or(z.literal(""))
    .nullable(),
  address: z.string().optional().nullable(),
  notes: z.string().optional().nullable(),
});

export const PUT = withAuth(async (req, user, ctx: RouteContext<{ id: string }>) => {
  const { id } = await ctx.params;
  const existing = await db.supplier.findUnique({ where: { id } });
  if (!existing) return apiError("Supplier not found", 404);

  const body = await req.json().catch(() => null);
  const parsed = SupplierUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(parsed.error.issues[0]?.message ?? "Invalid input", 400);
  }
  const d = parsed.data;

  const data: Record<string, unknown> = {};
  if (d.name !== undefined) data.name = d.name;
  if (d.company !== undefined) data.company = d.company ?? null;
  if (d.phone !== undefined) data.phone = d.phone ?? null;
  if (d.email !== undefined) data.email = d.email || null;
  if (d.address !== undefined) data.address = d.address ?? null;
  if (d.notes !== undefined) data.notes = d.notes ?? null;

  const updated = await db.supplier.update({
    where: { id },
    data,
    include: { _count: { select: { medicines: true, purchases: true } } },
  });

  await logActivity({
    userId: user.id,
    userName: user.name,
    action: "UPDATE",
    module: "Supplier",
    entityId: updated.id,
    description: `Updated supplier "${updated.name}"`,
  });

  return apiOk(updated, "Supplier updated");
});

// ---------------------------------------------------------------------------
// DELETE /api/suppliers/:id
// ---------------------------------------------------------------------------

export const DELETE = withAuth(async (_req, user, ctx: RouteContext<{ id: string }>) => {
  const { id } = await ctx.params;
  const existing = await db.supplier.findUnique({
    where: { id },
    include: { _count: { select: { medicines: true, purchases: true } } },
  });
  if (!existing) return apiError("Supplier not found", 404);

  if (existing._count.medicines > 0 || existing._count.purchases > 0) {
    return apiError(
      `Cannot delete: supplier is referenced by ${existing._count.medicines} medicine(s) and ${existing._count.purchases} purchase(s).`,
      409,
    );
  }

  await db.supplier.delete({ where: { id } });

  await logActivity({
    userId: user.id,
    userName: user.name,
    action: "DELETE",
    module: "Supplier",
    entityId: id,
    description: `Deleted supplier "${existing.name}"`,
  });

  return apiOk({ id }, "Supplier deleted");
});
