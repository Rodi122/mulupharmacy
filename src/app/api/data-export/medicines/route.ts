// GET /api/data-export/medicines
// Downloads a CSV of all medicines (with category + supplier names).
// Auth required (OWNER or ADMIN). Logs DATA_EXPORT activity.

import { db } from "@/lib/db";
import { withAuth, logActivity } from "@/lib/api";

export const dynamic = "force-dynamic";

function csvEscape(value: unknown): string {
  const s = value == null ? "" : String(value);
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export const GET = withAuth(async (_req, user) => {
  const meds = await db.medicine.findMany({
    include: {
      category: { select: { name: true } },
      supplier: { select: { name: true } },
    },
    orderBy: { name: "asc" },
  });

  await logActivity({
    userId: user.id,
    userName: user.name,
    action: "DATA_EXPORT",
    module: "Settings",
    description: `Exported ${meds.length} medicine(s) (CSV)`,
  });

  const headers = [
    "Name",
    "Generic Name",
    "Brand",
    "Category",
    "Supplier",
    "Batch Number",
    "Barcode",
    "Quantity",
    "Unit",
    "Purchase Price",
    "Selling Price",
    "Reorder Level",
    "Expiration Date",
    "Manufacturing Date",
    "Status",
    "Description",
  ];

  const rows = meds.map((m) =>
    [
      m.name,
      m.genericName ?? "",
      m.brand ?? "",
      m.category?.name ?? "",
      m.supplier?.name ?? "",
      m.batchNumber ?? "",
      m.barcode ?? "",
      m.quantity,
      m.unit,
      m.purchasePrice.toFixed(2),
      m.sellingPrice.toFixed(2),
      m.reorderLevel,
      m.expirationDate ? m.expirationDate.toISOString().slice(0, 10) : "",
      m.manufacturingDate
        ? m.manufacturingDate.toISOString().slice(0, 10)
        : "",
      m.status,
      m.description ?? "",
    ]
      .map(csvEscape)
      .join(","),
  );

  const csv = [headers.map(csvEscape).join(","), ...rows].join("\r\n");
  const filename = `medicines-${new Date().toISOString().slice(0, 10)}.csv`;

  return new Response(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Content-Length": String(Buffer.byteLength(csv)),
    },
  });
});
