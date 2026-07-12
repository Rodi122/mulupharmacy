// /api/purchases
// GET  — paginated list with filters (dateFrom, dateTo, supplierId, status,
//        search by invoice number). Includes items count + user + supplier name.
//        Returns summary stats (totalPurchases, monthTotal, pendingCount,
//        allTimeCost) alongside paginated data. Auth required.
// POST — create a purchase. Generates invoice "PO-YYYYMMDD-XXXX", snapshots
//        medicineName/unitPrice. If status RECEIVED: increments medicine
//        quantity + writes StockMovement (type PURCHASE). If PENDING: no stock
//        change. All in a $transaction. Logs PURCHASE activity.

import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import {
  startOfDay,
  endOfDay,
  startOfMonth,
  format,
} from "date-fns";
import { db } from "@/lib/db";
import {
  PURCHASE_STATUS,
  STOCK_MOVEMENT_TYPES,
} from "@/lib/constants";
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
// Helpers
// ---------------------------------------------------------------------------

/** Build an invoice like "PO-20250115-0003" (per-day sequence). */
async function generatePurchaseInvoiceNumber(
  tx: typeof db,
): Promise<string> {
  const today = new Date();
  const prefix = `PO-${format(today, "yyyyMMdd")}-`;
  const last = await tx.purchase.findFirst({
    where: { invoiceNumber: { startsWith: prefix } },
    orderBy: { invoiceNumber: "desc" },
    select: { invoiceNumber: true },
  });
  let seq = 1;
  if (last) {
    const parts = last.invoiceNumber.split("-");
    const n = Number(parts[parts.length - 1]);
    if (!Number.isNaN(n)) seq = n + 1;
  }
  return `${prefix}${String(seq).padStart(4, "0")}`;
}

// ---------------------------------------------------------------------------
// GET /api/purchases
// ---------------------------------------------------------------------------

export const GET = withAuth(async (req) => {
  const url = new URL(req.url);
  const search = url.searchParams.get("search")?.trim() || "";
  const dateFrom = url.searchParams.get("dateFrom") || undefined;
  const dateTo = url.searchParams.get("dateTo") || undefined;
  const supplierId = url.searchParams.get("supplierId") || undefined;
  const status = url.searchParams.get("status") || undefined;
  const { page, pageSize, skip } = parsePaginationParams(req);

  const where: Record<string, unknown> = {};
  if (search) {
    where.invoiceNumber = { contains: search, mode: "insensitive" };
  }
  if (supplierId) where.supplierId = supplierId;
  if (status) where.status = status;
  if (dateFrom || dateTo) {
    const gte = dateFrom ? startOfDay(new Date(dateFrom)) : undefined;
    const lte = dateTo ? endOfDay(new Date(dateTo)) : undefined;
    where.createdAt = {};
    if (gte) (where.createdAt as { gte?: Date }).gte = gte;
    if (lte) (where.createdAt as { lte?: Date }).lte = lte;
  }

  const [total, items, pendingCount, monthAgg, allTimeAgg] = await Promise.all([
    db.purchase.count({ where }),
    db.purchase.findMany({
      where,
      include: {
        user: { select: { id: true, name: true } },
        supplier: { select: { id: true, name: true, company: true } },
        _count: { select: { items: true } },
      },
      orderBy: { createdAt: "desc" },
      skip,
      take: pageSize,
    }),
    db.purchase.count({ where: { status: PURCHASE_STATUS.PENDING } }),
    db.purchase.aggregate({
      where: {
        createdAt: { gte: startOfMonth(new Date()) },
        status: { in: [PURCHASE_STATUS.RECEIVED, PURCHASE_STATUS.PENDING] },
      },
      _sum: { total: true },
    }),
    db.purchase.aggregate({
      where: { status: PURCHASE_STATUS.RECEIVED },
      _sum: { total: true },
    }),
  ]);

  return apiOk({
    items: paginate(items, total, page, pageSize),
    summary: {
      totalPurchases: total,
      monthTotal: Number(monthAgg._sum.total?.toFixed(2) ?? 0),
      pendingCount,
      allTimeCost: Number(allTimeAgg._sum.total?.toFixed(2) ?? 0),
    },
  });
});

// ---------------------------------------------------------------------------
// POST /api/purchases
// ---------------------------------------------------------------------------

const PurchaseItemSchema = z.object({
  medicineId: z.string().min(1, "Medicine ID is required"),
  quantity: z.coerce.number().int().min(1, "Quantity must be >= 1"),
  unitPrice: z.coerce.number().positive("Unit price must be > 0"),
});

const PurchaseCreateSchema = z.object({
  supplierId: z.string().optional().nullable(),
  items: z.array(PurchaseItemSchema).min(1, "At least one item is required"),
  note: z.string().optional().nullable(),
  status: z
    .enum([PURCHASE_STATUS.PENDING, PURCHASE_STATUS.RECEIVED])
    .default(PURCHASE_STATUS.RECEIVED),
});

export const POST = withAuth(async (req, user) => {
  const body = await req.json().catch(() => null);
  const parsed = PurchaseCreateSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(parsed.error.issues[0]?.message ?? "Invalid input", 400);
  }
  const d = parsed.data;

  if (d.supplierId) {
    const supplier = await db.supplier.findUnique({
      where: { id: d.supplierId },
      select: { id: true },
    });
    if (!supplier) return apiError("Supplier not found", 404);
  }

  type Plan = {
    medicineId: string;
    medicineName: string;
    quantity: number;
    unitPrice: number;
    total: number;
    currentQty: number;
  };
  const plans: Plan[] = [];

  for (const it of d.items) {
    const medicine = await db.medicine.findUnique({
      where: { id: it.medicineId },
      select: { id: true, name: true, quantity: true },
    });
    if (!medicine) {
      return apiError(`Medicine not found (id: ${it.medicineId})`, 404);
    }
    const lineTotal = Number((it.unitPrice * it.quantity).toFixed(2));
    plans.push({
      medicineId: medicine.id,
      medicineName: medicine.name,
      quantity: it.quantity,
      unitPrice: it.unitPrice,
      total: lineTotal,
      currentQty: medicine.quantity,
    });
  }

  const total = Number(
    plans.reduce((sum, p) => sum + p.total, 0).toFixed(2),
  );

  const purchase = await db.$transaction(async (tx) => {
    const invoiceNumber = await generatePurchaseInvoiceNumber(tx);

    const created = await tx.purchase.create({
      data: {
        invoiceNumber,
        supplierId: d.supplierId || null,
        userId: user.id,
        total,
        status: d.status,
        note: d.note ?? null,
        items: {
          createMany: {
            data: plans.map((p) => ({
              medicineId: p.medicineId,
              medicineName: p.medicineName,
              quantity: p.quantity,
              unitPrice: p.unitPrice,
              total: p.total,
            })),
          },
        },
      },
      include: {
        items: true,
        user: { select: { id: true, name: true } },
        supplier: { select: { id: true, name: true, company: true } },
      },
    });

    // Only RECEIVED purchases affect stock + write movements.
    if (d.status === PURCHASE_STATUS.RECEIVED) {
      for (const p of plans) {
        const newQty = p.currentQty + p.quantity;
        await tx.medicine.update({
          where: { id: p.medicineId },
          data: { quantity: newQty },
        });
        await tx.stockMovement.create({
          data: {
            medicineId: p.medicineId,
            type: STOCK_MOVEMENT_TYPES.PURCHASE,
            quantity: p.quantity, // positive — stock added
            balance: newQty,
            reference: invoiceNumber,
            note: `Purchased ${p.quantity} unit(s) — PO ${invoiceNumber}`,
          },
        });
      }

      // Update supplier outstanding balance.
      if (d.supplierId) {
        await tx.supplier.update({
          where: { id: d.supplierId },
          data: { outstandingBalance: { increment: total } },
        });
      }
    }

    return created;
  });

  await logActivity({
    userId: user.id,
    userName: user.name,
    action: "PURCHASE",
    module: "Purchases",
    entityId: purchase.id,
    description: `Purchase ${purchase.invoiceNumber} created (status ${purchase.status}, total ETB ${purchase.total.toFixed(2)})`,
  });

  return apiOk(purchase, "Purchase created");
});
