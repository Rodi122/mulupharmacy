// /api/sales
// GET  — paginated list with filters (dateFrom, dateTo, paymentMethod, status,
//        search by invoice number / customer name). Includes items count + user
//        name. Returns summary stats (todayCount, todayTotal, weekTotal,
//        monthTotal, allTimeTotal) alongside paginated data. Auth required.
// POST — create a sale. Generates invoice "INV-YYYYMMDD-XXXX", snapshots
//        medicineName/unitPrice/purchasePrice, decrements medicine quantity,
//        writes StockMovement rows (type SALE, negative), all in a transaction.
//        Auth required. Logs SALE activity.

import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import {
  startOfDay,
  endOfDay,
  startOfWeek,
  startOfMonth,
  format,
} from "date-fns";
import { db } from "@/lib/db";
import {
  SALE_STATUS,
  STOCK_MOVEMENT_TYPES,
  PAYMENT_METHODS,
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

/** Build an invoice like "INV-20250115-0007" (per-day sequence). */
async function generateInvoiceNumber(tx: typeof db): Promise<string> {
  const today = new Date();
  const prefix = `INV-${format(today, "yyyyMMdd")}-`;
  // Find the highest existing sequence for today.
  const last = await tx.sale.findFirst({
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
// GET /api/sales
// ---------------------------------------------------------------------------

export const GET = withAuth(async (req) => {
  const url = new URL(req.url);
  const search = url.searchParams.get("search")?.trim() || "";
  const dateFrom = url.searchParams.get("dateFrom") || undefined;
  const dateTo = url.searchParams.get("dateTo") || undefined;
  const paymentMethod = url.searchParams.get("paymentMethod") || undefined;
  const status = url.searchParams.get("status") || undefined;
  const { page, pageSize, skip } = parsePaginationParams(req);

  const where: Record<string, unknown> = {};
  if (search) {
    where.OR = [
      { invoiceNumber: { contains: search, mode: "insensitive" } },
      { customerName: { contains: search, mode: "insensitive" } },
    ];
  }
  if (paymentMethod) where.paymentMethod = paymentMethod;
  if (status) where.status = status;
  if (dateFrom || dateTo) {
    const gte = dateFrom ? startOfDay(new Date(dateFrom)) : undefined;
    const lte = dateTo ? endOfDay(new Date(dateTo)) : undefined;
    where.createdAt = {};
    if (gte) (where.createdAt as { gte?: Date }).gte = gte;
    if (lte) (where.createdAt as { lte?: Date }).lte = lte;
  }

  const [total, items, todayCount, todayTotal, weekTotal, monthTotal, allTimeAgg] =
    await Promise.all([
      db.sale.count({ where }),
      db.sale.findMany({
        where,
        include: {
          user: { select: { id: true, name: true } },
          _count: { select: { items: true } },
        },
        orderBy: { createdAt: "desc" },
        skip,
        take: pageSize,
      }),
      db.sale.count({
        where: {
          createdAt: { gte: startOfDay(new Date()), lte: endOfDay(new Date()) },
          status: SALE_STATUS.COMPLETED,
        },
      }),
      db.sale.aggregate({
        where: {
          createdAt: { gte: startOfDay(new Date()), lte: endOfDay(new Date()) },
          status: SALE_STATUS.COMPLETED,
        },
        _sum: { total: true },
      }),
      db.sale.aggregate({
        where: {
          createdAt: { gte: startOfWeek(new Date(), { weekStartsOn: 1 }) },
          status: SALE_STATUS.COMPLETED,
        },
        _sum: { total: true },
      }),
      db.sale.aggregate({
        where: {
          createdAt: { gte: startOfMonth(new Date()) },
          status: SALE_STATUS.COMPLETED,
        },
        _sum: { total: true },
      }),
      db.sale.aggregate({
        where: { status: SALE_STATUS.COMPLETED },
        _sum: { total: true },
      }),
    ]);

  return apiOk({
    items: paginate(items, total, page, pageSize),
    summary: {
      todayCount,
      todayTotal: Number(todayTotal._sum.total?.toFixed(2) ?? 0),
      weekTotal: Number(weekTotal._sum.total?.toFixed(2) ?? 0),
      monthTotal: Number(monthTotal._sum.total?.toFixed(2) ?? 0),
      allTimeTotal: Number(allTimeAgg._sum.total?.toFixed(2) ?? 0),
      allTimeCount: total,
    },
  });
});

// ---------------------------------------------------------------------------
// POST /api/sales
// ---------------------------------------------------------------------------

const SaleItemSchema = z.object({
  medicineId: z.string().min(1, "Medicine ID is required"),
  quantity: z.coerce.number().int().min(1, "Quantity must be >= 1"),
  unitPrice: z.coerce.number().min(0, "Unit price must be >= 0").optional(),
  discount: z.coerce.number().min(0, "Item discount must be >= 0").optional(),
});

const SaleCreateSchema = z.object({
  items: z.array(SaleItemSchema).min(1, "At least one item is required"),
  customerName: z.string().optional().nullable(),
  discount: z.coerce.number().min(0, "Discount must be >= 0").default(0),
  tax: z.coerce.number().min(0, "Tax must be >= 0").default(0),
  paymentMethod: z
    .enum([PAYMENT_METHODS.CASH, PAYMENT_METHODS.CARD, PAYMENT_METHODS.MOBILE])
    .default(PAYMENT_METHODS.CASH),
  note: z.string().optional().nullable(),
});

export const POST = withAuth(async (req, user) => {
  const body = await req.json().catch(() => null);
  const parsed = SaleCreateSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(parsed.error.issues[0]?.message ?? "Invalid input", 400);
  }
  const d = parsed.data;

  type Plan = {
    medicineId: string;
    medicineName: string;
    quantity: number;
    unitPrice: number;
    purchasePrice: number;
    discount: number;
    total: number;
    availableQty: number;
  };
  const plans: Plan[] = [];

  // Pre-validate: load all medicines, ensure stock + status.
  for (const it of d.items) {
    const medicine = await db.medicine.findUnique({ where: { id: it.medicineId } });
    if (!medicine) return apiError(`Medicine not found (id: ${it.medicineId})`, 404);
    if (medicine.status !== "ACTIVE") {
      return apiError(`"${medicine.name}" is not active and cannot be sold.`, 400);
    }
    if (medicine.quantity < it.quantity) {
      return apiError(
        `Insufficient stock for "${medicine.name}". Requested ${it.quantity}, available ${medicine.quantity}.`,
        400,
      );
    }
    const unitPrice = it.unitPrice ?? medicine.sellingPrice;
    const itemDiscount = it.discount ?? 0;
    if (itemDiscount > unitPrice * it.quantity) {
      return apiError(
        `Item discount cannot exceed line total for "${medicine.name}".`,
        400,
      );
    }
    const lineTotal = Number((unitPrice * it.quantity - itemDiscount).toFixed(2));
    plans.push({
      medicineId: medicine.id,
      medicineName: medicine.name,
      quantity: it.quantity,
      unitPrice,
      purchasePrice: medicine.purchasePrice,
      discount: itemDiscount,
      total: lineTotal,
      availableQty: medicine.quantity,
    });
  }

  const subtotal = Number(
    plans.reduce((sum, p) => sum + p.total, 0).toFixed(2),
  );
  if (d.discount > subtotal) {
    return apiError("Discount cannot exceed subtotal.", 400);
  }
  const tax = Number((d.tax ?? 0).toFixed(2));
  const total = Number((subtotal - d.discount + tax).toFixed(2));

  // Execute atomically.
  const sale = await db.$transaction(async (tx) => {
    const invoiceNumber = await generateInvoiceNumber(tx);

    const created = await tx.sale.create({
      data: {
        invoiceNumber,
        userId: user.id,
        customerName: d.customerName ?? null,
        subtotal,
        discount: d.discount,
        tax,
        total,
        paymentMethod: d.paymentMethod,
        status: SALE_STATUS.COMPLETED,
        note: d.note ?? null,
        items: {
          createMany: {
            data: plans.map((p) => ({
              medicineId: p.medicineId,
              medicineName: p.medicineName,
              quantity: p.quantity,
              unitPrice: p.unitPrice,
              purchasePrice: p.purchasePrice,
              discount: p.discount,
              total: p.total,
            })),
          },
        },
      },
      include: { items: true, user: { select: { id: true, name: true } } },
    });

    // Decrement stock + write movements.
    for (const p of plans) {
      const newQty = p.availableQty - p.quantity;
      await tx.medicine.update({
        where: { id: p.medicineId },
        data: { quantity: newQty },
      });
      await tx.stockMovement.create({
        data: {
          medicineId: p.medicineId,
          type: STOCK_MOVEMENT_TYPES.SALE,
          quantity: -p.quantity,
          balance: newQty,
          reference: invoiceNumber,
          note: `Sold ${p.quantity} unit(s) — invoice ${invoiceNumber}`,
        },
      });
    }

    return created;
  });

  await logActivity({
    userId: user.id,
    userName: user.name,
    action: "SALE",
    module: "Sales",
    entityId: sale.id,
    description: `Sale ${sale.invoiceNumber} created (total ETB ${sale.total.toFixed(2)})`,
  });

  return apiOk(sale, "Sale completed");
});
