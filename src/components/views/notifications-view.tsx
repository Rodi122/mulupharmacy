"use client";

import { useMemo, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { formatDistanceToNow } from "date-fns";
import {
  CheckCheck,
  CheckCircle2,
  RefreshCw,
  ArrowRight,
} from "lucide-react";

import { useAppStore } from "@/lib/stores/app-store";
import {
  getNotificationTypeMeta,
  getNotificationPriorityMeta,
  notificationTypeToView,
  NOTIFICATION_TYPE_LIST,
} from "@/lib/notification-types";
import { NOTIFICATION_TYPES } from "@/lib/constants";
import { PageHeader } from "@/components/app/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import {
  Tabs,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs";
import { cn } from "@/lib/utils";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface NotificationItem {
  id: string;
  type: string;
  title: string;
  message: string;
  priority: string;
  read: boolean;
  entityId: string | null;
  createdAt: string;
}

interface NotificationsListResponse {
  items: NotificationItem[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

interface NotificationsApiResponse {
  items: NotificationsListResponse;
  unreadCount: number;
}

type FilterTab =
  | "all"
  | "unread"
  | "LOW_STOCK"
  | "OUT_OF_STOCK"
  | "EXPIRING_SOON"
  | "EXPIRED"
  | "LARGE_EXPENSE"
  | "LOW_SALES";

// ---------------------------------------------------------------------------
// Main view
// ---------------------------------------------------------------------------

const PAGE_SIZE = 12;

export function NotificationsView() {
  const queryClient = useQueryClient();
  const setView = useAppStore((s) => s.setView);
  const [tab, setTab] = useState<FilterTab>("all");
  const [page, setPage] = useState(1);

  const queryParams = useMemo(() => {
    const p = new URLSearchParams({ page: String(page), pageSize: String(PAGE_SIZE) });
    if (tab === "unread") p.set("unread", "1");
    else if (tab !== "all") p.set("type", tab);
    return p.toString();
  }, [tab, page]);

  const { data, isLoading, isFetching } = useQuery<NotificationsApiResponse>({
    queryKey: ["notifications", "list", queryParams],
    queryFn: async () => {
      const res = await fetch(`/api/notifications?${queryParams}`, {
        cache: "no-store",
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error ?? "Failed to load notifications");
      }
      return json.data as NotificationsApiResponse;
    },
    retry: false,
  });

  // Reset to page 1 whenever the tab changes.
  const onTabChange = (next: string) => {
    setTab(next as FilterTab);
    setPage(1);
  };

  const markAllReadMut = useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/notifications/mark-all-read", {
        method: "POST",
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error ?? "Failed");
      return json.data;
    },
    onSuccess: (d) => {
      toast.success(`Marked ${d.updated} notification(s) as read`);
      queryClient.invalidateQueries({ queryKey: ["notifications"] });
    },
    onError: (e) =>
      toast.error(e instanceof Error ? e.message : "Failed to mark all read"),
  });

  const refreshMut = useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/notifications/refresh", { method: "POST" });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error ?? "Failed");
      return json.data;
    },
    onSuccess: (d) => {
      toast.success(
        `Notifications refreshed — ${d.totalCreated} alert(s) considered`,
      );
      queryClient.invalidateQueries({ queryKey: ["notifications"] });
    },
    onError: (e) =>
      toast.error(e instanceof Error ? e.message : "Failed to refresh"),
  });

  const list = data?.items.items ?? [];
  const unreadCount = data?.unreadCount ?? 0;
  const total = data?.items.total ?? 0;
  const totalPages = data?.items.totalPages ?? 1;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Notifications"
        subtitle={
          unreadCount > 0
            ? `${unreadCount} unread of ${total} total`
            : `${total} notification(s)`
        }
        actions={
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              className="h-9"
              onClick={() => refreshMut.mutate()}
              disabled={refreshMut.isPending}
            >
              <RefreshCw
                className={cn(
                  "mr-1.5 h-4 w-4",
                  refreshMut.isPending && "animate-spin",
                )}
              />
              Refresh
            </Button>
            <Button
              size="sm"
              className="h-9"
              onClick={() => markAllReadMut.mutate()}
              disabled={markAllReadMut.isPending || unreadCount === 0}
            >
              <CheckCheck className="mr-1.5 h-4 w-4" />
              Mark All Read
            </Button>
          </div>
        }
      />

      <Tabs value={tab} onValueChange={onTabChange}>
        <TabsList className="flex h-auto flex-wrap gap-1">
          <TabsTrigger value="all">All</TabsTrigger>
          <TabsTrigger value="unread">
            Unread
            {unreadCount > 0 && (
              <span className="ml-1 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-semibold text-white">
                {unreadCount > 99 ? "99+" : unreadCount}
              </span>
            )}
          </TabsTrigger>
          {NOTIFICATION_TYPE_LIST.filter(
            (t) => t !== NOTIFICATION_TYPES.SYSTEM,
          ).map((t) => {
            const meta = getNotificationTypeMeta(t);
            return (
              <TabsTrigger key={t} value={t}>
                <meta.icon className="mr-1 h-3.5 w-3.5" />
                {meta.label}
              </TabsTrigger>
            );
          })}
        </TabsList>
      </Tabs>

      {isLoading || !data ? (
        <NotificationsSkeleton />
      ) : list.length === 0 ? (
        <EmptyState tab={tab} />
      ) : (
        <div className="space-y-3">
          {list.map((n) => (
            <NotificationCard
              key={n.id}
              notification={n}
              onView={() => {
                const target = notificationTypeToView(n.type);
                if (target !== "notifications") setView(target);
              }}
              onMarkRead={async (id) => {
                try {
                  const res = await fetch(
                    `/api/notifications/${id}/read`,
                    { method: "PUT" },
                  );
                  const json = await res.json();
                  if (!res.ok || !json.success)
                    throw new Error(json.error ?? "Failed");
                  queryClient.invalidateQueries({ queryKey: ["notifications"] });
                } catch (e) {
                  toast.error(
                    e instanceof Error ? e.message : "Failed to mark read",
                  );
                }
              }}
            />
          ))}
          {totalPages > 1 && (
            <Pagination
              page={page}
              totalPages={totalPages}
              onChange={setPage}
              isFetching={isFetching}
            />
          )}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Notification card
// ---------------------------------------------------------------------------

function NotificationCard({
  notification,
  onView,
  onMarkRead,
}: {
  notification: NotificationItem;
  onView: () => void;
  onMarkRead: (id: string) => Promise<void>;
}) {
  const typeMeta = getNotificationTypeMeta(notification.type);
  const priorityMeta = getNotificationPriorityMeta(notification.priority);
  const Icon = typeMeta.icon;
  const [marking, setMarking] = useState(false);

  const handleMarkRead = async () => {
    setMarking(true);
    try {
      await onMarkRead(notification.id);
    } finally {
      setMarking(false);
    }
  };

  return (
    <Card
      className={cn(
        "transition-colors",
        !notification.read && "border-primary/30 bg-primary/5",
      )}
    >
      <CardContent className="flex items-start gap-4 p-4">
        <div
          className={cn(
            "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl",
            typeMeta.toneClass,
          )}
        >
          <Icon className="h-5 w-5" />
        </div>

        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-sm font-semibold text-foreground">
              {notification.title}
            </p>
            <Badge
              variant="outline"
              className={cn("border-transparent text-[10px] font-medium", priorityMeta.toneClass)}
            >
              {priorityMeta.label}
            </Badge>
            <Badge variant="outline" className="border-transparent bg-muted text-[10px] font-medium text-muted-foreground">
              {typeMeta.label}
            </Badge>
            {!notification.read && (
              <span className="h-2 w-2 rounded-full bg-rose-500" aria-label="Unread" />
            )}
          </div>
          <p className="text-sm text-muted-foreground">{notification.message}</p>
          <p className="text-xs text-muted-foreground">
            {formatDistanceToNow(new Date(notification.createdAt), { addSuffix: true })}
          </p>
        </div>

        <div className="flex shrink-0 flex-col gap-2 sm:flex-row">
          {!notification.read && (
            <Button
              size="sm"
              variant="ghost"
              className="h-8 text-xs"
              disabled={marking}
              onClick={handleMarkRead}
            >
              <CheckCircle2 className="mr-1 h-3.5 w-3.5" />
              Mark Read
            </Button>
          )}
          <Button
            size="sm"
            variant="outline"
            className="h-8 text-xs"
            onClick={onView}
          >
            View
            <ArrowRight className="ml-1 h-3.5 w-3.5" />
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Empty state
// ---------------------------------------------------------------------------

function EmptyState({ tab }: { tab: string }) {
  const isAll = tab === "all";
  return (
    <Card>
      <CardContent className="flex flex-col items-center justify-center gap-3 py-16 text-center">
        <div className="flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300">
          <CheckCircle2 className="h-7 w-7" />
        </div>
        <div className="space-y-1">
          <p className="text-lg font-semibold text-foreground">
            {isAll ? "No notifications" : "Nothing to show here"}
          </p>
          <p className="max-w-sm text-sm text-muted-foreground">
            {isAll
              ? "You're all caught up. New stock, expiry and sales alerts will appear here."
              : "Try switching tabs or refreshing to check for new alerts."}
          </p>
        </div>
      </CardContent>
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Pagination
// ---------------------------------------------------------------------------

function Pagination({
  page,
  totalPages,
  onChange,
  isFetching,
}: {
  page: number;
  totalPages: number;
  onChange: (p: number) => void;
  isFetching: boolean;
}) {
  return (
    <div className="flex items-center justify-center gap-2 pt-2">
      <Button
        variant="outline"
        size="sm"
        className="h-8"
        disabled={page <= 1 || isFetching}
        onClick={() => onChange(page - 1)}
      >
        Previous
      </Button>
      <span className="text-xs text-muted-foreground">
        Page {page} of {totalPages}
      </span>
      <Button
        variant="outline"
        size="sm"
        className="h-8"
        disabled={page >= totalPages || isFetching}
        onClick={() => onChange(page + 1)}
      >
        Next
      </Button>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Skeleton
// ---------------------------------------------------------------------------

function NotificationsSkeleton() {
  return (
    <div className="space-y-3">
      {Array.from({ length: 5 }).map((_, i) => (
        <Card key={i}>
          <CardContent className="flex items-start gap-4 p-4">
            <Skeleton className="h-10 w-10 shrink-0 rounded-xl" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-4 w-1/3" />
              <Skeleton className="h-3 w-2/3" />
              <Skeleton className="h-3 w-1/4" />
            </div>
            <Skeleton className="h-8 w-24" />
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
