// POST /api/auth/login
// Validates credentials, creates a session, sets the auth cookie, returns user.

import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import bcrypt from "bcryptjs";
import { db } from "@/lib/db";
import { createSession, toSafeUser, AuthError } from "@/lib/auth";
import { apiError, apiOk, logActivity } from "@/lib/api";

const LoginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => null);
    const parsed = LoginSchema.safeParse(body);
    if (!parsed.success) {
      return apiError("Please enter a valid email and password.", 400);
    }
    const { email, password } = parsed.data;

    const user = await db.user.findUnique({ where: { email } });
    if (!user) {
      return apiError("Invalid email or password.", 401);
    }
    if (!user.active) {
      return apiError(
        "Account deactivated. Please contact an administrator.",
        401,
      );
    }

    const ok = await bcrypt.compare(password, user.passwordHash);
    if (!ok) {
      return apiError("Invalid email or password.", 401);
    }

    await createSession(user.id);
    await db.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });

    await logActivity({
      userId: user.id,
      userName: user.name,
      action: "LOGIN",
      module: "Auth",
      description: `${user.name} signed in`,
    });

    return apiOk(toSafeUser(user), "Logged in");
  } catch (err) {
    if (err instanceof AuthError) return apiError(err.message, err.status);
    console.error("[login] error:", err);
    return apiError("Login failed. Please try again.", 500);
  }
}

export const dynamic = "force-dynamic";
