// POST /api/auth/logout
// Destroys the current session and clears the auth cookie.

import { NextResponse, type NextRequest } from "next/server";
import { destroySession, getSession } from "@/lib/auth";
import { apiOk, logActivity } from "@/lib/api";

export async function POST(_req: NextRequest) {
  const session = await getSession();
  if (session) {
    await logActivity({
      userId: session.user.id,
      userName: session.user.name,
      action: "LOGOUT",
      module: "Auth",
      description: `${session.user.name} signed out`,
    });
  }
  await destroySession();
  return apiOk(null, "Logged out");
}

export const dynamic = "force-dynamic";
