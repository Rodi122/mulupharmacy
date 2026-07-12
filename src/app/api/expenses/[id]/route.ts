// /api/expenses/:id
// GET    — single expense (with user). Auth required.
// PUT    — update an expense. Auth required (OWNER or ADMIN). Logs UPDATE_EXPENSE.
// DELETE — delete an expense. OWNER only. Logs DELETE_EXPENSE.

import { z } from "zod";
import { startOfDay } from "date-fns";
import { db } from "@/lib/db";
import { EXPENSE_CATEGORIES } from "@/lib/constants";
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
// GET /api/expenses/:id
// ---------------------------------------------------------------------------

export const GET = withAuth(async (_req, _user, ctx: RouteContext<{ id: string }>) => {
  const { id } = await ctx.params;
  const expense = await db.expense.findUnique({
    where: { id },
    include: { user: { select: { id: true, name: true } } },
  });
  if (!expense) return apiError("Expense not found", 404);
  return apiOk(expense);
});

// ---------------------------------------------------------------------------
// PUT /api/expenses/:id
// ---------------------------------------------------------------------------

const ExpenseUpdateSchema = z.object({
  category: z
    .enum([
      EXPENSE_CATEGORIES.RENT,
      EXPENSE_CATEGORIES.ELECTRICITY,
      EXPENSE_CATEGORIES.WATER,
      EXPENSE_CATEGORIES.INTERNET,
      EXPENSE_CATEGORIES.SALARY,
      EXPENSE_CATEGORIES.TRANSPORT,
      EXPENSE_CATEGORIES.MAINTENANCE,
      EXPENSE_CATEGORIES.OTHER,
    ])
    .optional(),
  amount: z.coerce.number().positive("Amount must be greater than 0").optional(),
  date: z.string().min(1, "Date is required").optional(),
  description: z.string().optional().nullable(),
});

export const PUT = withAuth(async (req, user, ctx: RouteContext<{ id: string }>) => {
  const { id } = await ctx.params;
  const existing = await db.expense.findUnique({ where: { id } });
  if (!existing) return apiError("Expense not found", 404);

  const body = await req.json().catch(() => null);
  const parsed = ExpenseUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(parsed.error.issues[0]?.message ?? "Invalid input", 400);
  }
  const d = parsed.data;

  const data: Record<string, unknown> = {};
  if (d.category) data.category = d.category;
  if (typeof d.amount === "number") data.amount = Number(d.amount.toFixed(2));
  if (d.description !== undefined) data.description = d.description ?? null;
  if (d.date) data.date = startOfDay(new Date(d.date));

  const updated = await db.expense.update({
    where: { id },
    data,
    include: { user: { select: { id: true, name: true } } },
  });

  await logActivity({
    userId: user.id,
    userName: user.name,
    action: "UPDATE_EXPENSE",
    module: "Expenses",
    entityId: id,
    description: `Updated ${updated.category} expense of ETB ${updated.amount.toFixed(2)}`,
  });

  return apiOk(updated, "Expense updated");
});

// ---------------------------------------------------------------------------
// DELETE /api/expenses/:id
// ---------------------------------------------------------------------------

export const DELETE = withOwner(async (_req, user, ctx: RouteContext<{ id: string }>) => {
  const { id } = await ctx.params;
  const existing = await db.expense.findUnique({ where: { id } });
  if (!existing) return apiError("Expense not found", 404);

  await db.expense.delete({ where: { id } });

  await logActivity({
    userId: user.id,
    userName: user.name,
    action: "DELETE_EXPENSE",
    module: "Expenses",
    entityId: id,
    description: `Deleted ${existing.category} expense of ETB ${existing.amount.toFixed(2)}`,
  });

  return apiOk({ id }, "Expense deleted");
});
