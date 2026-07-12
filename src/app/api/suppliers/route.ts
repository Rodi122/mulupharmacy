// /api/suppliers
// GET  — list (include _count of medicines + purchases, sum of outstandingBalance
//        is computed via a separate aggregate). Auth required.
// POST — create. Auth required.

import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import {
  apiOk,
  apiError,
  withAuth,
  logActivity,
} from "@/lib/api";

export const dynamic = "force-dynamic";

// ---------------------------------------------------------------------------
// GET /api/suppliers
// ---------------------------------------------------------------------------

export const GET = withAuth(async () => {
  const suppliers = await db.supplier.findMany({
    include: {
      _count: { select: { medicines: true, purchases: true } },
    },
    orderBy: { createdAt: "desc" },
  });

  return apiOk(suppliers);
});

// ---------------------------------------------------------------------------
// POST /api/suppliers
// ---------------------------------------------------------------------------

const SupplierCreateSchema = z.object({
  name: z.string().min(1, "Name is required"),
  company: z.string().optional().nullable(),
  phone: z.string().optional().nullable(),
  email: z.string().email("Invalid email").optional().or(z.literal("")).nullable(),
  address: z.string().optional().nullable(),
  notes: z.string().optional().nullable(),
});

export const POST = withAuth(async (req, user) => {
  const body = await req.json().catch(() => null);
  const parsed = SupplierCreateSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(parsed.error.issues[0]?.message ?? "Invalid input", 400);
  }
  const d = parsed.data;

  const supplier = await db.supplier.create({
    data: {
      name: d.name,
      company: d.company ?? null,
      phone: d.phone ?? null,
      email: d.email || null,
      address: d.address ?? null,
      notes: d.notes ?? null,
    },
    include: { _count: { select: { medicines: true, purchases: true } } },
  });

  await logActivity({
    userId: user.id,
    userName: user.name,
    action: "CREATE",
    module: "Supplier",
    entityId: supplier.id,
    description: `Created supplier "${supplier.name}"`,
  });

  return apiOk(supplier, "Supplier created");
});
