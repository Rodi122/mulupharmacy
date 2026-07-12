// /api/settings
// GET — read all settings (defaults filled for missing keys). OWNER only.
// PUT — bulk upsert settings. OWNER only. Body: { settings: Record<string,string> }
//        Also supports the legacy "flat" shape where the body itself is the
//        settings object (treated as the settings map directly).
//
// Logs UPDATE_SETTINGS activity. Returns the refreshed full settings map.
// Also returns the database record counts per table on GET (used by the
// Settings view's Backup & Data Management section).

import { db } from "@/lib/db";
import {
  apiOk,
  apiError,
  withOwner,
  logActivity,
} from "@/lib/api";
import { getAllSettings, upsertSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";

// ---------------------------------------------------------------------------
// GET /api/settings
// ---------------------------------------------------------------------------

export const GET = withOwner(async () => {
  const settings = await getAllSettings();
  const stats = await getDbStats();
  return apiOk({ settings, stats });
});

// ---------------------------------------------------------------------------
// PUT /api/settings
// ---------------------------------------------------------------------------

export const PUT = withOwner(async (req, user) => {
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return apiError("Invalid request body", 400);
  }

  // Accept either { settings: {...} } or a flat { key: value } shape.
  const incoming: Record<string, unknown> =
    body.settings && typeof body.settings === "object"
      ? (body.settings as Record<string, unknown>)
      : (body as Record<string, unknown>);

  // Coerce every value to string. Skip any non-scalar values silently.
  const cleaned: Record<string, string> = {};
  for (const [k, v] of Object.entries(incoming)) {
    if (v == null) continue;
    if (
      typeof v === "string" ||
      typeof v === "number" ||
      typeof v === "boolean"
    ) {
      cleaned[k] = String(v);
    }
  }

  if (Object.keys(cleaned).length === 0) {
    return apiError("No settings provided", 400);
  }

  const settings = await upsertSettings(cleaned);

  await logActivity({
    userId: user.id,
    userName: user.name,
    action: "UPDATE_SETTINGS",
    module: "Settings",
    description: `Updated ${Object.keys(cleaned).length} setting(s)`,
  });

  return apiOk(settings, "Settings saved");
});

// ---------------------------------------------------------------------------
// Database stats (record counts per table)
// ---------------------------------------------------------------------------

async function getDbStats(): Promise<Record<string, number>> {
  const [
    users,
    categories,
    suppliers,
    medicines,
    sales,
    saleItems,
    purchases,
    purchaseItems,
    expenses,
    stockMovements,
    activityLogs,
    notifications,
    settings,
    sessions,
  ] = await Promise.all([
    db.user.count(),
    db.category.count(),
    db.supplier.count(),
    db.medicine.count(),
    db.sale.count(),
    db.saleItem.count(),
    db.purchase.count(),
    db.purchaseItem.count(),
    db.expense.count(),
    db.stockMovement.count(),
    db.activityLog.count(),
    db.notification.count(),
    db.setting.count(),
    db.session.count(),
  ]);
  return {
    users,
    categories,
    suppliers,
    medicines,
    sales,
    saleItems,
    purchases,
    purchaseItems,
    expenses,
    stockMovements,
    activityLogs,
    notifications,
    settings,
    sessions,
  };
}
