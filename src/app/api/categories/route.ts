// /api/categories
// GET  — list (include _count of medicines). Auth required.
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
// GET /api/categories
// ---------------------------------------------------------------------------

export const GET = withAuth(async () => {
  const categories = await db.category.findMany({
    include: {
      _count: { select: { medicines: true } },
    },
    orderBy: { name: "asc" },
  });
  return apiOk(categories);
});

// ---------------------------------------------------------------------------
// POST /api/categories
// ---------------------------------------------------------------------------

const CategoryCreateSchema = z.object({
  name: z.string().min(1, "Name is required"),
  description: z.string().optional().nullable(),
});

export const POST = withAuth(async (req, user) => {
  const body = await req.json().catch(() => null);
  const parsed = CategoryCreateSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(parsed.error.issues[0]?.message ?? "Invalid input", 400);
  }
  const d = parsed.data;

  const category = await db.category.create({
    data: {
      name: d.name,
      description: d.description ?? null,
    },
    include: { _count: { select: { medicines: true } } },
  });

  await logActivity({
    userId: user.id,
    userName: user.name,
    action: "CREATE",
    module: "Category",
    entityId: category.id,
    description: `Created category "${category.name}"`,
  });

  return apiOk(category, "Category created");
});
