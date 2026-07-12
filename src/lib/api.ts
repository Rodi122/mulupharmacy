// MULUADU PHARMACY — API utilities.
// Standard response helpers + higher-order wrappers that handle auth, role
// checks and try/catch error handling so route handlers stay clean.

import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/db";
import {
  requireAuth,
  requireOwner,
  AuthError,
  type SafeUser,
} from "@/lib/auth";

// ---------------------------------------------------------------------------
// Response helpers
// ---------------------------------------------------------------------------

export function apiOk<T>(data: T, message?: string) {
  return NextResponse.json({ success: true, data, message });
}

export function apiError(message: string, status = 400) {
  return NextResponse.json({ success: false, error: message }, { status });
}

export interface Paginated<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export function paginate<T>(
  items: T[],
  total: number,
  page: number,
  pageSize: number,
): Paginated<T> {
  return {
    items,
    total,
    page,
    pageSize,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
  };
}

export function parsePaginationParams(req: NextRequest): {
  page: number;
  pageSize: number;
  skip: number;
} {
  const url = new URL(req.url);
  const page = Math.max(1, Number(url.searchParams.get("page") ?? "1"));
  const pageSize = Math.min(
    100,
    Math.max(1, Number(url.searchParams.get("pageSize") ?? "20")),
  );
  return { page, pageSize, skip: (page - 1) * pageSize };
}

// ---------------------------------------------------------------------------
// Activity log
// ---------------------------------------------------------------------------

export async function logActivity(params: {
  userId?: string;
  userName?: string | null;
  action: string;
  module: string;
  entityId?: string;
  description: string;
}): Promise<void> {
  try {
    await db.activityLog.create({ data: params });
  } catch (err) {
    // Logging is best-effort — never fail a request because of it.
    console.error("[logActivity] failed:", err);
  }
}

// ---------------------------------------------------------------------------
// Higher-order wrappers
// ---------------------------------------------------------------------------

export type RouteContext<P extends Record<string, string> = Record<string, never>> = {
  params: Promise<P>;
};

export type AuthedHandler<P extends Record<string, string> = Record<string, never>> = (
  req: NextRequest,
  user: SafeUser,
  ctx: RouteContext<P>,
) => Promise<NextResponse> | NextResponse;

/**
 * Wraps a route handler with auth + try/catch. The handler receives the
 * authenticated user as the 2nd argument.
 */
export function withAuth<P extends Record<string, string> = Record<string, never>>(
  handler: AuthedHandler<P>,
) {
  return async (
    req: NextRequest,
    ctx: RouteContext<P>,
  ): Promise<NextResponse> => {
    try {
      const user = await requireAuth();
      return await handler(req, user, ctx);
    } catch (err) {
      return handleError(err);
    }
  };
}

/**
 * Same as withAuth but requires the OWNER role.
 */
export function withOwner<P extends Record<string, string> = Record<string, never>>(
  handler: AuthedHandler<P>,
) {
  return async (
    req: NextRequest,
    ctx: RouteContext<P>,
  ): Promise<NextResponse> => {
    try {
      const user = await requireOwner();
      return await handler(req, user, ctx);
    } catch (err) {
      return handleError(err);
    }
  };
}

function handleError(err: unknown): NextResponse {
  if (err instanceof AuthError) {
    return apiError(err.message, err.status);
  }
  // Prisma known errors
  const e = err as { code?: string; message?: string };
  if (e?.code === "P2002") {
    return apiError("A record with this value already exists.", 409);
  }
  if (e?.code === "P2025") {
    return apiError("Record not found.", 404);
  }
  console.error("[api] unhandled error:", err);
  const message =
    e?.message && process.env.NODE_ENV !== "production"
      ? e.message
      : "Internal server error";
  return apiError(message, 500);
}
