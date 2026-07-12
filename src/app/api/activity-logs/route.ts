// /api/activity-logs
// GET — paginated list of activity log entries with filters (dateFrom,
//       dateTo, module, action, search). Includes the user name + role.
//       Returns summary stats (todayCount, weekCount, monthCount) alongside
//       the paginated data, plus distinct module/action values for the filter
//       dropdowns. Read-only — no POST/PUT/DELETE (logs are created internally
//       by the `logActivity` helper). Auth required.

import {
  startOfDay,
  endOfDay,
  startOfWeek,
  startOfMonth,
} from "date-fns";
import { db } from "@/lib/db";
import {
  apiOk,
  paginate,
  parsePaginationParams,
  withAuth,
} from "@/lib/api";

export const dynamic = "force-dynamic";

// ---------------------------------------------------------------------------
// GET /api/activity-logs
// ---------------------------------------------------------------------------

export const GET = withAuth(async (req) => {
  const url = new URL(req.url);
  const search = url.searchParams.get("search")?.trim() || "";
  const dateFrom = url.searchParams.get("dateFrom") || undefined;
  const dateTo = url.searchParams.get("dateTo") || undefined;
  const moduleFilter = url.searchParams.get("module") || undefined;
  const actionFilter = url.searchParams.get("action") || undefined;
  const { page, pageSize, skip } = parsePaginationParams(req);

  const where: Record<string, unknown> = {};
  if (search) {
    where.OR = [
      { description: { contains: search, mode: "insensitive" } },
      { userName: { contains: search, mode: "insensitive" } },
      { action: { contains: search, mode: "insensitive" } },
      { module: { contains: search, mode: "insensitive" } },
    ];
  }
  if (moduleFilter) where.module = moduleFilter;
  if (actionFilter) where.action = actionFilter;
  if (dateFrom || dateTo) {
    const gte = dateFrom ? startOfDay(new Date(dateFrom)) : undefined;
    const lte = dateTo ? endOfDay(new Date(dateTo)) : undefined;
    where.createdAt = {};
    if (gte) (where.createdAt as { gte?: Date }).gte = gte;
    if (lte) (where.createdAt as { lte?: Date }).lte = lte;
  }

  const [total, items, todayCount, weekCount, monthCount] = await Promise.all([
    db.activityLog.count({ where }),
    db.activityLog.findMany({
      where,
      include: {
        user: { select: { id: true, name: true, role: true } },
      },
      orderBy: { createdAt: "desc" },
      skip,
      take: pageSize,
    }),
    db.activityLog.count({
      where: {
        createdAt: { gte: startOfDay(new Date()), lte: endOfDay(new Date()) },
      },
    }),
    db.activityLog.count({
      where: { createdAt: { gte: startOfWeek(new Date(), { weekStartsOn: 1 }) } },
    }),
    db.activityLog.count({
      where: { createdAt: { gte: startOfMonth(new Date()) } },
    }),
  ]);

  // Distinct values for filter dropdowns.
  const [modules, actions] = await Promise.all([
    db.activityLog.findMany({
      distinct: ["module"],
      select: { module: true },
      orderBy: { module: "asc" },
    }),
    db.activityLog.findMany({
      distinct: ["action"],
      select: { action: true },
      orderBy: { action: "asc" },
    }),
  ]);

  return apiOk({
    items: paginate(
      items.map((l) => ({
        ...l,
        userRole: l.user?.role ?? null,
      })),
      total,
      page,
      pageSize,
    ),
    summary: { todayCount, weekCount, monthCount },
    filters: {
      modules: modules.map((m) => m.module).filter(Boolean),
      actions: actions.map((a) => a.action).filter(Boolean),
    },
  });
});
