// /api/users/:id
// GET    — single user. OWNER only.
// PUT    — update a user. OWNER only. Password is optional (leave blank to
//          keep the existing hash). Cannot deactivate or demote the last
//          remaining OWNER. Logs UPDATE_USER activity.
// DELETE — OWNER only. Cannot delete yourself. Cannot delete the last OWNER.
//          Logs DELETE_USER activity. Sessions for the deleted user are
//          cascade-deleted by Prisma.

import { z } from "zod";
import { db } from "@/lib/db";
import { hashPassword } from "@/lib/auth";
import { USER_ROLES } from "@/lib/constants";
import {
  apiOk,
  apiError,
  withOwner,
  logActivity,
  type RouteContext,
} from "@/lib/api";

export const dynamic = "force-dynamic";

const USER_SELECT = {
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
// GET /api/users/:id
// ---------------------------------------------------------------------------

export const GET = withOwner(async (_req, _user, ctx: RouteContext<{ id: string }>) => {
  const { id } = await ctx.params;
  const u = await db.user.findUnique({ where: { id }, select: USER_SELECT });
  if (!u) return apiError("User not found", 404);
  return apiOk(u);
});

// ---------------------------------------------------------------------------
// PUT /api/users/:id
// ---------------------------------------------------------------------------

const UserUpdateSchema = z.object({
  name: z.string().min(1).optional(),
  email: z.string().email().optional(),
  password: z.string().min(6).optional(),
  role: z.enum([USER_ROLES.OWNER, USER_ROLES.ADMIN]).optional(),
  phone: z.string().optional().nullable(),
  active: z.boolean().optional(),
});

export const PUT = withOwner(async (req, user, ctx: RouteContext<{ id: string }>) => {
  const { id } = await ctx.params;
  const existing = await db.user.findUnique({ where: { id } });
  if (!existing) return apiError("User not found", 404);

  const body = await req.json().catch(() => null);
  const parsed = UserUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(parsed.error.issues[0]?.message ?? "Invalid input", 400);
  }
  const d = parsed.data;

  // If changing email, ensure it's not already taken.
  if (d.email && d.email !== existing.email) {
    const taken = await db.user.findUnique({ where: { email: d.email } });
    if (taken) return apiError("Email already in use", 409);
  }

  // Guard: cannot demote or deactivate the last OWNER.
  if (existing.role === USER_ROLES.OWNER) {
    const wantsDemote =
      d.role !== undefined && d.role !== USER_ROLES.OWNER;
    const wantsDeactivate = d.active === false;
    if (wantsDemote || wantsDeactivate) {
      const ownerCount = await db.user.count({
        where: { role: USER_ROLES.OWNER },
      });
      if (ownerCount <= 1) {
        return apiError(
          "Cannot demote or deactivate the last remaining Owner.",
          400,
        );
      }
    }
  }

  const data: Record<string, unknown> = {};
  if (d.name !== undefined) data.name = d.name;
  if (d.email !== undefined) data.email = d.email;
  if (d.role !== undefined) data.role = d.role;
  if (d.phone !== undefined) data.phone = d.phone ?? null;
  if (d.active !== undefined) data.active = d.active;
  if (d.password) data.passwordHash = await hashPassword(d.password);

  const updated = await db.user.update({
    where: { id },
    data,
    select: USER_SELECT,
  });

  // If the user was deactivated, kill all their sessions so they can't keep
  // using the app on an existing token.
  if (d.active === false) {
    await db.session.deleteMany({ where: { userId: id } }).catch(() => {});
  }

  await logActivity({
    userId: user.id,
    userName: user.name,
    action: "UPDATE_USER",
    module: "Users",
    entityId: id,
    description: `Updated user "${updated.name}" (${updated.email})`,
  });

  return apiOk(updated, "User updated");
});

// ---------------------------------------------------------------------------
// DELETE /api/users/:id
// ---------------------------------------------------------------------------

export const DELETE = withOwner(async (_req, user, ctx: RouteContext<{ id: string }>) => {
  const { id } = await ctx.params;

  if (id === user.id) {
    return apiError("You cannot delete your own account.", 400);
  }

  const existing = await db.user.findUnique({ where: { id } });
  if (!existing) return apiError("User not found", 404);

  if (existing.role === USER_ROLES.OWNER) {
    const ownerCount = await db.user.count({
      where: { role: USER_ROLES.OWNER },
    });
    if (ownerCount <= 1) {
      return apiError(
        "Cannot delete the last remaining Owner account.",
        400,
      );
    }
  }

  await db.user.delete({ where: { id } });

  await logActivity({
    userId: user.id,
    userName: user.name,
    action: "DELETE_USER",
    module: "Users",
    entityId: id,
    description: `Deleted user "${existing.name}" (${existing.email})`,
  });

  return apiOk({ id }, "User deleted");
});
