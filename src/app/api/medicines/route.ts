// /api/medicines
// GET  — paginated list with search + filters (category, supplier, status).
//        Includes category + supplier relations. Auth required.
// POST — create a medicine. Auth required. If initial quantity > 0, a
//        StockMovement of type ADJUSTMENT ("Initial stock") is recorded.

import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { STOCK_MOVEMENT_TYPES } from "@/lib/constants";
import {
  apiOk,
  apiError,
  paginate,
  parsePaginationParams,
  withAuth,
  logActivity,
} from "@/lib/api";

export const dynamic = "force-dynamic";

// ---------------------------------------------------------------------------
// GET /api/medicines
// ---------------------------------------------------------------------------

export const GET = withAuth(async (req) => {
  const url = new URL(req.url);
  const search = url.searchParams.get("search")?.trim() || "";
  const categoryId = url.searchParams.get("categoryId") || undefined;
  const supplierId = url.searchParams.get("supplierId") || undefined;
  const status = url.searchParams.get("status") || undefined;
  const { page, pageSize, skip } = parsePaginationParams(req);

  const where: Record<string, unknown> = {};
  if (search) {
    where.OR = [
      { name: { contains: search, mode: "insensitive" } },
      { genericName: { contains: search, mode: "insensitive" } },
      { brand: { contains: search, mode: "insensitive" } },
      { batchNumber: { contains: search, mode: "insensitive" } },
    ];
  }
  if (categoryId) where.categoryId = categoryId;
  if (supplierId) where.supplierId = supplierId;
  if (status) where.status = status;

  const [total, items] = await Promise.all([
    db.medicine.count({ where }),
    db.medicine.findMany({
      where,
      include: {
        category: { select: { id: true, name: true } },
        supplier: { select: { id: true, name: true, company: true } },
      },
      orderBy: { createdAt: "desc" },
      skip,
      take: pageSize,
    }),
  ]);

  return apiOk(paginate(items, total, page, pageSize));
});

// ---------------------------------------------------------------------------
// POST /api/medicines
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

const MedicineCreateSchema = z.object({
  name: z.string().min(1, "Name is required"),
  genericName: z.string().optional().nullable(),
  brand: z.string().optional().nullable(),
  categoryId: z.string().optional().nullable(),
  supplierId: z.string().optional().nullable(),
  batchNumber: z.string().optional().nullable(),
  purchasePrice: z.coerce.number().positive("Purchase price must be > 0"),
  sellingPrice: z.coerce.number().positive("Selling price must be > 0"),
  quantity: z.coerce.number().int().min(0).default(0),
  unit: z.enum(UNIT_OPTIONS).default("piece"),
  barcode: z.string().optional().nullable(),
  expirationDate: z.string().optional().nullable(),
  manufacturingDate: z.string().optional().nullable(),
  description: z.string().optional().nullable(),
  status: z.enum(["ACTIVE", "DISCONTINUED"]).default("ACTIVE"),
  imageUrl: z.string().optional().nullable(),
  reorderLevel: z.coerce.number().int().min(0).default(10),
});

export const POST = withAuth(async (req, user) => {
  const body = await req.json().catch(() => null);
  const parsed = MedicineCreateSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(
      parsed.error.issues[0]?.message ?? "Invalid input",
      400,
    );
  }
  const d = parsed.data;

  // Parse date strings (YYYY-MM-DD) into Date objects if provided.
  const expirationDate = d.expirationDate ? new Date(d.expirationDate) : null;
  const manufacturingDate = d.manufacturingDate
    ? new Date(d.manufacturingDate)
    : null;

  const medicine = await db.medicine.create({
    data: {
      name: d.name,
      genericName: d.genericName ?? null,
      brand: d.brand ?? null,
      categoryId: d.categoryId || null,
      supplierId: d.supplierId || null,
      batchNumber: d.batchNumber ?? null,
      purchasePrice: d.purchasePrice,
      sellingPrice: d.sellingPrice,
      quantity: d.quantity,
      unit: d.unit,
      barcode: d.barcode ?? null,
      expirationDate,
      manufacturingDate,
      description: d.description ?? null,
      status: d.status,
      imageUrl: d.imageUrl ?? null,
      reorderLevel: d.reorderLevel,
    },
    include: {
      category: { select: { id: true, name: true } },
      supplier: { select: { id: true, name: true, company: true } },
    },
  });

  // Initial stock movement if quantity > 0.
  if (medicine.quantity > 0) {
    await db.stockMovement.create({
      data: {
        medicineId: medicine.id,
        type: STOCK_MOVEMENT_TYPES.ADJUSTMENT,
        quantity: medicine.quantity,
        balance: medicine.quantity,
        note: "Initial stock",
      },
    });
  }

  await logActivity({
    userId: user.id,
    userName: user.name,
    action: "CREATE",
    module: "Medicine",
    entityId: medicine.id,
    description: `Created medicine "${medicine.name}"`,
  });

  return apiOk(medicine, "Medicine created");
});
