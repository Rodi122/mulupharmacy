// POST /api/notifications/mark-all-read
// Marks every notification as read for the current context. Auth required.

import { db } from "@/lib/db";
import { apiOk, withAuth, logActivity } from "@/lib/api";

export const dynamic = "force-dynamic";

export const POST = withAuth(async (_req, user) => {
  const result = await db.notification.updateMany({
    where: { read: false },
    data: { read: true },
  });
  await logActivity({
    userId: user.id,
    userName: user.name,
    action: "MARK_NOTIFICATIONS_READ",
    module: "Notifications",
    description: `Marked ${result.count} notification(s) as read`,
  });
  return apiOk({ updated: result.count }, "All notifications marked as read");
});
