// GET /api/data-export/sales
// Downloads a CSV of all sales (with item counts). Auth required.
// Logs DATA_EXPORT activity.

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
  const sales = await db.sale.findMany({
    include: {
      user: { select: { name: true } },
      _count: { select: { items: true } },
    },
    orderBy: { createdAt: "desc" },
  });

  await logActivity({
    userId: user.id,
    userName: user.name,
    action: "DATA_EXPORT",
    module: "Settings",
    description: `Exported ${sales.length} sale(s) (CSV)`,
  });

  const headers = [
    "Invoice",
    "Date",
    "Cashier",
    "Customer",
    "Payment Method",
    "Status",
    "Items",
    "Subtotal",
    "Discount",
    "Tax",
    "Total",
  ];

  const rows = sales.map((s) =>
    [
      s.invoiceNumber,
      s.createdAt.toISOString(),
      s.user?.name ?? "",
      s.customerName ?? "",
      s.paymentMethod,
      s.status,
      s._count.items,
      s.subtotal.toFixed(2),
      s.discount.toFixed(2),
      s.tax.toFixed(2),
      s.total.toFixed(2),
    ]
      .map(csvEscape)
      .join(","),
  );

  const csv = [headers.map(csvEscape).join(","), ...rows].join("\r\n");
  const filename = `sales-${new Date().toISOString().slice(0, 10)}.csv`;

  return new Response(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Content-Length": String(Buffer.byteLength(csv)),
    },
  });
});
