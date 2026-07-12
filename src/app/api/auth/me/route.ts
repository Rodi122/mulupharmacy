// GET /api/auth/me
// Returns the currently authenticated user (or 401).

import { NextResponse, type NextRequest } from "next/server";
import { getSession } from "@/lib/auth";
import { apiError, apiOk } from "@/lib/api";

export async function GET(_req: NextRequest) {
  const session = await getSession();
  if (!session) return apiError("Not authenticated", 401);
  return apiOk(session.user);
}

export const dynamic = "force-dynamic";
