// PUT /api/notifications/:id/read
// Marks a single notification as read. Auth required.

import { db } from "@/lib/db";
import { apiOk, apiError, withAuth, type RouteContext } from "@/lib/api";

export const dynamic = "force-dynamic";

export const PUT = withAuth(async (_req, _user, ctx: RouteContext<{ id: string }>) => {
  const { id } = await ctx.params;
  const existing = await db.notification.findUnique({ where: { id } });
  if (!existing) return apiError("Notification not found", 404);
  if (existing.read) {
    return apiOk(existing, "Already read");
  }
  const updated = await db.notification.update({
    where: { id },
    data: { read: true },
  });
  return apiOk(updated, "Marked as read");
});
