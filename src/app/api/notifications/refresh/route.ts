// POST /api/notifications/refresh
// Manually triggers a refresh of all auto-notifications. Auth required.
// Useful for testing or for forcing an update outside the dashboard load.

import { apiOk, withAuth, logActivity } from "@/lib/api";
import { refreshNotifications } from "@/lib/notifications";

export const dynamic = "force-dynamic";

export const POST = withAuth(async (_req, user) => {
  const result = await refreshNotifications();
  await logActivity({
    userId: user.id,
    userName: user.name,
    action: "REFRESH_NOTIFICATIONS",
    module: "Notifications",
    description: `Ran notification checks — ${result.totalCreated} alert(s) considered`,
  });
  return apiOk(result, "Notifications refreshed");
});
