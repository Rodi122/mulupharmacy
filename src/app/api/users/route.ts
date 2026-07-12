// /api/users
// GET  — list all users. OWNER only. Returns summary stats too.
// POST — create a new user. OWNER only. Hashes the password with bcrypt and
//        logs CREATE_USER activity. Email must be unique (Prisma P2002 → 409).

import { z } from "zod";
import { db } from "@/lib/db";
import { hashPassword } from "@/lib/auth";
import { USER_ROLES } from "@/lib/constants";
import {
  apiOk,
  apiError,
  withOwner,
  logActivity,
} from "@/lib/api";

export const dynamic = "force-dynamic";

// ---------------------------------------------------------------------------
// GET /api/users
// ---------------------------------------------------------------------------

export const GET = withOwner(async () => {
  const users = await db.user.findMany({
    select: {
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
    },
    orderBy: { createdAt: "asc" },
  });

  const summary = {
    total: users.length,
    active: users.filter((u) => u.active).length,
    owners: users.filter((u) => u.role === USER_ROLES.OWNER).length,
    admins: users.filter((u) => u.role === USER_ROLES.ADMIN).length,
  };

  return apiOk({ users, summary });
});

// ---------------------------------------------------------------------------
// POST /api/users
// ---------------------------------------------------------------------------

const UserCreateSchema = z.object({
  name: z.string().min(1, "Name is required"),
  email: z.string().email("Valid email is required"),
  password: z.string().min(6, "Password must be at least 6 characters"),
  role: z.enum([USER_ROLES.OWNER, USER_ROLES.ADMIN]).default(USER_ROLES.ADMIN),
  phone: z.string().optional().nullable(),
  active: z.boolean().default(true),
});

export const POST = withOwner(async (req, user) => {
  const body = await req.json().catch(() => null);
  const parsed = UserCreateSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(parsed.error.issues[0]?.message ?? "Invalid input", 400);
  }
  const d = parsed.data;

  const existing = await db.user.findUnique({ where: { email: d.email } });
  if (existing) {
    return apiError("A user with this email already exists.", 409);
  }

  const passwordHash = await hashPassword(d.password);
  const created = await db.user.create({
    data: {
      name: d.name,
      email: d.email,
      passwordHash,
      role: d.role,
      phone: d.phone ?? null,
      active: d.active,
    },
    select: {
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
    },
  });

  await logActivity({
    userId: user.id,
    userName: user.name,
    action: "CREATE_USER",
    module: "Users",
    entityId: created.id,
    description: `Created user "${created.name}" (${created.email}) as ${created.role}`,
  });

  return apiOk(created, "User created");
});
