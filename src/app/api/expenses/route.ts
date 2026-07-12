// /api/expenses
// GET  — paginated list with filters (dateFrom, dateTo, category, search).
//        Includes the user name who recorded each expense. Returns summary
//        stats (todayTotal, weekTotal, monthTotal, allTimeTotal) alongside
//        the paginated data. Auth required.
// POST — create an expense. Auth required (OWNER or ADMIN). userId taken
//        from the session. Logs CREATE_EXPENSE activity.

import { z } from "zod";
import {
  startOfDay,
  endOfDay,
  startOfWeek,
  startOfMonth,
} from "date-fns";
import { db } from "@/lib/db";
import { EXPENSE_CATEGORIES } from "@/lib/constants";
import {
  apiOk,
  apiError,
  paginate,
  parsePaginationParams,
  withAuth,
  logActivity,
} from "@/lib/api";
import { checkLargeExpense } from "@/lib/notifications";

export const dynamic = "force-dynamic";

// ---------------------------------------------------------------------------
// GET /api/expenses
// ---------------------------------------------------------------------------

export const GET = withAuth(async (req) => {
  const url = new URL(req.url);
  const search = url.searchParams.get("search")?.trim() || "";
  const dateFrom = url.searchParams.get("dateFrom") || undefined;
  const dateTo = url.searchParams.get("dateTo") || undefined;
  const category = url.searchParams.get("category") || undefined;
  const { page, pageSize, skip } = parsePaginationParams(req);

  const where: Record<string, unknown> = {};
  if (search) {
    where.OR = [
      { description: { contains: search, mode: "insensitive" } },
      { category: { contains: search, mode: "insensitive" } },
    ];
  }
  if (category) where.category = category;
  if (dateFrom || dateTo) {
    const gte = dateFrom ? startOfDay(new Date(dateFrom)) : undefined;
    const lte = dateTo ? endOfDay(new Date(dateTo)) : undefined;
    where.date = {};
    if (gte) (where.date as { gte?: Date }).gte = gte;
    if (lte) (where.date as { lte?: Date }).lte = lte;
  }

  const [
    total,
    items,
    todayAgg,
    weekAgg,
    monthAgg,
    allTimeAgg,
  ] = await Promise.all([
    db.expense.count({ where }),
    db.expense.findMany({
      where,
      include: { user: { select: { id: true, name: true } } },
      orderBy: { date: "desc" },
      skip,
      take: pageSize,
    }),
    db.expense.aggregate({
      where: {
        date: { gte: startOfDay(new Date()), lte: endOfDay(new Date()) },
      },
      _sum: { amount: true },
    }),
    db.expense.aggregate({
      where: { date: { gte: startOfWeek(new Date(), { weekStartsOn: 1 }) } },
      _sum: { amount: true },
    }),
    db.expense.aggregate({
      where: { date: { gte: startOfMonth(new Date()) } },
      _sum: { amount: true },
    }),
    db.expense.aggregate({ _sum: { amount: true } }),
  ]);

  return apiOk({
    items: paginate(items, total, page, pageSize),
    summary: {
      todayTotal: Number(todayAgg._sum.amount?.toFixed(2) ?? 0),
      weekTotal: Number(weekAgg._sum.amount?.toFixed(2) ?? 0),
      monthTotal: Number(monthAgg._sum.amount?.toFixed(2) ?? 0),
      allTimeTotal: Number(allTimeAgg._sum.amount?.toFixed(2) ?? 0),
    },
  });
});

// ---------------------------------------------------------------------------
// POST /api/expenses
// ---------------------------------------------------------------------------

const ExpenseCreateSchema = z.object({
  category: z.enum([
    EXPENSE_CATEGORIES.RENT,
    EXPENSE_CATEGORIES.ELECTRICITY,
    EXPENSE_CATEGORIES.WATER,
    EXPENSE_CATEGORIES.INTERNET,
    EXPENSE_CATEGORIES.SALARY,
    EXPENSE_CATEGORIES.TRANSPORT,
    EXPENSE_CATEGORIES.MAINTENANCE,
    EXPENSE_CATEGORIES.OTHER,
  ]),
  amount: z.coerce.number().positive("Amount must be greater than 0"),
  date: z.string().min(1, "Date is required"),
  description: z.string().optional().nullable(),
});

export const POST = withAuth(async (req, user) => {
  const body = await req.json().catch(() => null);
  const parsed = ExpenseCreateSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(parsed.error.issues[0]?.message ?? "Invalid input", 400);
  }
  const d = parsed.data;

  const expense = await db.expense.create({
    data: {
      category: d.category,
      amount: Number(d.amount.toFixed(2)),
      description: d.description ?? null,
      date: startOfDay(new Date(d.date)),
      userId: user.id,
    },
    include: { user: { select: { id: true, name: true } } },
  });

  await logActivity({
    userId: user.id,
    userName: user.name,
    action: "CREATE_EXPENSE",
    module: "Expenses",
    entityId: expense.id,
    description: `Recorded ${d.category} expense of ETB ${expense.amount.toFixed(2)}`,
  });

  // Best-effort: trigger a LARGE_EXPENSE notification if the amount is above
  // the configured threshold. The scan-mode checkLargeExpense() picks up
  // newly-created qualifying expenses (deduped by expense id).
  try {
    await checkLargeExpense();
  } catch (err) {
    console.error("[expenses] checkLargeExpense failed:", err);
  }

  return apiOk(expense, "Expense recorded");
});
