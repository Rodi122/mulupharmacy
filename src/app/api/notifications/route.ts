// /api/notifications
// GET — list notifications with filters (unreadOnly, type) and pagination.
//      Returns { items, unreadCount, total, page, pageSize, totalPages }.
//      Newest first. Auth required.
//
// Query params:
//   unread   — "1" to return only unread
//   type     — filter by notification type (LOW_STOCK, OUT_OF_STOCK, ...)
//   page     — 1-based page number (default 1)
//   pageSize — items per page, max 50 (default 20)

import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/db";
import {
  apiOk,
  paginate,
  parsePaginationParams,
  withAuth,
} from "@/lib/api";

export const dynamic = "force-dynamic";

export const GET = withAuth(async (req) => {
  const url = new URL(req.url);
  const onlyUnread = url.searchParams.get("unread") === "1";
  const type = url.searchParams.get("type") || undefined;
  const { page, pageSize, skip } = parsePaginationParams(req);

  const where: { read?: boolean; type?: string } = {};
  if (onlyUnread) where.read = false;
  if (type) where.type = type;

  const [total, items, unreadCount] = await Promise.all([
    db.notification.count({ where }),
    db.notification.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip,
      take: pageSize,
    }),
    db.notification.count({ where: { read: false } }),
  ]);

  return apiOk({
    items: paginate(items, total, page, pageSize),
    unreadCount,
  });
});
