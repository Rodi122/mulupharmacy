// DELETE /api/settings/danger/clear-logs
// OWNER only. Deletes ALL activity log records.
// Requires `{ confirm: "CONFIRM" }` to proceed. Logs the action (the new log
// entry replaces the cleared history).

import { db } from "@/lib/db";
import { apiOk, apiError, withOwner, logActivity } from "@/lib/api";

export const dynamic = "force-dynamic";

export const DELETE = withOwner(async (req, user) => {
  const body = await req.json().catch(() => null);
  if (!body || body.confirm !== "CONFIRM") {
    return apiError(
      'Confirmation required — send { "confirm": "CONFIRM" } in the body.',
      400,
    );
  }

  const count = await db.activityLog.count();
  await db.activityLog.deleteMany({});

  await logActivity({
    userId: user.id,
    userName: user.name,
    action: "RESET_ACTIVITY_LOGS",
    module: "Settings",
    description: `Cleared ${count} activity log record(s)`,
  });

  return apiOk({ deleted: count }, "Activity logs reset");
});
