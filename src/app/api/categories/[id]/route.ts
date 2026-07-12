// /api/categories/:id
// GET    — single category with medicine count.
// PUT    — update. Auth required.
// DELETE — Auth required. Prevented if the category has medicines.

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
// GET /api/categories/:id
// ---------------------------------------------------------------------------

export const GET = withAuth(async (_req, _user, ctx: RouteContext<{ id: string }>) => {
  const { id } = await ctx.params;
  const category = await db.category.findUnique({
    where: { id },
    include: { _count: { select: { medicines: true } } },
  });
  if (!category) return apiError("Category not found", 404);
  return apiOk(category);
});

// ---------------------------------------------------------------------------
// PUT /api/categories/:id
// ---------------------------------------------------------------------------

const CategoryUpdateSchema = z.object({
  name: z.string().min(1).optional(),
  description: z.string().optional().nullable(),
});

export const PUT = withAuth(async (req, user, ctx: RouteContext<{ id: string }>) => {
  const { id } = await ctx.params;
  const existing = await db.category.findUnique({ where: { id } });
  if (!existing) return apiError("Category not found", 404);

  const body = await req.json().catch(() => null);
  const parsed = CategoryUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(parsed.error.issues[0]?.message ?? "Invalid input", 400);
  }
  const d = parsed.data;

  const data: Record<string, unknown> = {};
  if (d.name !== undefined) data.name = d.name;
  if (d.description !== undefined) data.description = d.description ?? null;

  const updated = await db.category.update({
    where: { id },
    data,
    include: { _count: { select: { medicines: true } } },
  });

  await logActivity({
    userId: user.id,
    userName: user.name,
    action: "UPDATE",
    module: "Category",
    entityId: updated.id,
    description: `Updated category "${updated.name}"`,
  });

  return apiOk(updated, "Category updated");
});

// ---------------------------------------------------------------------------
// DELETE /api/categories/:id
// ---------------------------------------------------------------------------

export const DELETE = withAuth(async (_req, user, ctx: RouteContext<{ id: string }>) => {
  const { id } = await ctx.params;
  const existing = await db.category.findUnique({
    where: { id },
    include: { _count: { select: { medicines: true } } },
  });
  if (!existing) return apiError("Category not found", 404);

  if (existing._count.medicines > 0) {
    return apiError(
      `Cannot delete: ${existing._count.medicines} medicine(s) use this category.`,
      409,
    );
  }

  await db.category.delete({ where: { id } });

  await logActivity({
    userId: user.id,
    userName: user.name,
    action: "DELETE",
    module: "Category",
    entityId: id,
    description: `Deleted category "${existing.name}"`,
  });

  return apiOk({ id }, "Category deleted");
});
