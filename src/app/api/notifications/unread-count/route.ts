// GET /api/notifications/unread-count
// Lightweight endpoint used by the topbar notification bell. Returns just
// { count }. Auth required.

import { db } from "@/lib/db";
import { apiOk, withAuth } from "@/lib/api";

export const dynamic = "force-dynamic";

export const GET = withAuth(async () => {
  const count = await db.notification.count({ where: { read: false } });
  return apiOk({ count });
});
