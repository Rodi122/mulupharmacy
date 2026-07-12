// DELETE /api/settings/danger/clear-sales
// OWNER only. Deletes ALL sales and sale items from the database.
// Requires a JSON body `{ confirm: "CONFIRM" }` to proceed (we read the body
// even on a DELETE because the action is destructive and we want an explicit
// typed confirmation, not just an empty-method call). Logs the action.
// Returns the number of sales + sale items deleted.
//
// NOTE: this is a destructive admin action — stock is NOT restored. Use this
// only when you want to wipe the sales history (e.g. resetting a demo DB).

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

  const salesCount = await db.sale.count();
  const itemsCount = await db.saleItem.count();

  // SaleItem has ON DELETE CASCADE on Sale, so deleting sales will cascade.
  await db.sale.deleteMany({});

  await logActivity({
    userId: user.id,
    userName: user.name,
    action: "CLEAR_SALES",
    module: "Settings",
    description: `Cleared all sales (${salesCount}) and sale items (${itemsCount})`,
  });

  return apiOk(
    { salesDeleted: salesCount, itemsDeleted: itemsCount },
    "All sales cleared",
  );
});
