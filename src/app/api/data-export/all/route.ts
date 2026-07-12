// GET /api/data-export/all
// Downloads a JSON backup of every business table. OWNER only.
// The response is a downloadable attachment (Content-Disposition: attachment).
//
// Excludes password hashes, session tokens and any other auth secrets.
// Logs DATA_EXPORT activity.

import { db } from "@/lib/db";
import { withOwner, logActivity } from "@/lib/api";

export const dynamic = "force-dynamic";

export const GET = withOwner(async (_req, user) => {
  const [
    users,
    categories,
    suppliers,
    medicines,
    stockMovements,
    sales,
    saleItems,
    purchases,
    purchaseItems,
    expenses,
    activityLogs,
    notifications,
    settings,
  ] = await Promise.all([
    db.user.findMany({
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
    }),
    db.category.findMany(),
    db.supplier.findMany(),
    db.medicine.findMany(),
    db.stockMovement.findMany(),
    db.sale.findMany(),
    db.saleItem.findMany(),
    db.purchase.findMany(),
    db.purchaseItem.findMany(),
    db.expense.findMany(),
    db.activityLog.findMany(),
    db.notification.findMany(),
    db.setting.findMany(),
  ]);

  await logActivity({
    userId: user.id,
    userName: user.name,
    action: "DATA_EXPORT",
    module: "Settings",
    description: "Exported full data backup (JSON)",
  });

  const payload = {
    exportedAt: new Date().toISOString(),
    exportedBy: { id: user.id, name: user.name, email: user.email },
    version: 1,
    tables: {
      users,
      categories,
      suppliers,
      medicines,
      stockMovements,
      sales,
      saleItems,
      purchases,
      purchaseItems,
      expenses,
      activityLogs,
      notifications,
      settings,
    },
  };

  const json = JSON.stringify(payload, null, 2);
  const filename = `pharmahub-backup-${new Date().toISOString().slice(0, 10)}.json`;

  return new Response(json, {
    status: 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Content-Length": String(Buffer.byteLength(json)),
    },
  });
});
