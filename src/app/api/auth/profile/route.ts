// /api/auth/profile
// GET — returns the currently authenticated user's full profile (no hash).
// PUT — lets an authenticated user update their own name/email/phone and
//       optionally change their password. The current password must be
//       verified before a new password is accepted. Email changes are
//       checked for uniqueness across OTHER users. Logs UPDATE_PROFILE and
//       (when applicable) CHANGE_PASSWORD activity.

import { z } from "zod";
import { db } from "@/lib/db";
import { hashPassword, verifyPassword } from "@/lib/auth";
import {
  apiOk,
  apiError,
  withAuth,
  logActivity,
} from "@/lib/api";

export const dynamic = "force-dynamic";

const PROFILE_SELECT = {
  id: true,
  email: true,
  name: true,
  role: true,
  phone: true,
  avatar: true,
  active: true,
  lastLoginAt: true,
  createdAt: true,
  updatedAt: true,
} as const;

// ---------------------------------------------------------------------------
// GET /api/auth/profile
// ---------------------------------------------------------------------------

export const GET = withAuth(async (_req, user) => {
  const profile = await db.user.findUnique({
    where: { id: user.id },
    select: PROFILE_SELECT,
  });
  if (!profile) return apiError("User not found", 404);
  return apiOk(profile);
});

// ---------------------------------------------------------------------------
// PUT /api/auth/profile
// ---------------------------------------------------------------------------

const ProfileUpdateSchema = z.object({
  name: z.string().min(1, "Name is required"),
  email: z.string().email("Please enter a valid email"),
  phone: z.string().optional().nullable(),
  currentPassword: z.string().optional(),
  newPassword: z.string().optional(),
});

export const PUT = withAuth(async (req, user) => {
  const body = await req.json().catch(() => null);
  const parsed = ProfileUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(parsed.error.issues[0]?.message ?? "Invalid input", 400);
  }
  const d = parsed.data;

  // Always load the existing user — we need the password hash for password
  // verification and the current email for the uniqueness check.
  const existing = await db.user.findUnique({ where: { id: user.id } });
  if (!existing) return apiError("User not found", 404);

  // Email uniqueness: reject if the new email is already used by a DIFFERENT
  // user.
  if (d.email !== existing.email) {
    const taken = await db.user.findUnique({ where: { email: d.email } });
    if (taken && taken.id !== user.id) {
      return apiError("Email already in use", 409);
    }
  }

  // Password change handling.
  let passwordChanged = false;
  if (d.newPassword && d.newPassword.length > 0) {
    if (!d.currentPassword) {
      return apiError(
        "Current password required to change password",
        400,
      );
    }
    if (d.newPassword.length < 6) {
      return apiError(
        "New password must be at least 6 characters",
        400,
      );
    }
    const ok = await verifyPassword(d.currentPassword, existing.passwordHash);
    if (!ok) {
      return apiError("Current password is incorrect", 400);
    }
    passwordChanged = true;
  }

  const data: Record<string, unknown> = {
    name: d.name,
    email: d.email,
    phone: d.phone ?? null,
  };
  if (passwordChanged) {
    data.passwordHash = await hashPassword(d.newPassword as string);
  }

  const updated = await db.user.update({
    where: { id: user.id },
    data,
    select: PROFILE_SELECT,
  });

  await logActivity({
    userId: user.id,
    userName: updated.name,
    action: "UPDATE_PROFILE",
    module: "Auth",
    entityId: user.id,
    description: `Updated own profile (${updated.email})`,
  });
  if (passwordChanged) {
    await logActivity({
      userId: user.id,
      userName: updated.name,
      action: "CHANGE_PASSWORD",
      module: "Auth",
      entityId: user.id,
      description: "Changed own password",
    });
  }

  return apiOk(updated, "Profile updated");
});
