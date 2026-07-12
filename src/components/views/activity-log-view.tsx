"use client";

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { format } from "date-fns";
import {
  ScrollText,
  CalendarCheck,
  CalendarRange,
  CalendarDays,
} from "lucide-react";

import { PageHeader } from "@/components/app/page-header";
import { StatCard } from "@/components/app/stat-card";
import { StatusBadge } from "@/components/app/status-badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface ActivityLogItem {
  id: string;
  userId: string | null;
  userName: string | null;
  action: string;
  module: string;
  entityId: string | null;
  description: string;
  createdAt: string;
  user: { id: string; name: string; role: string } | null;
  userRole: string | null;
}

interface ActivityLogsListResponse {
  items: ActivityLogItem[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

interface ActivityLogsSummary {
  todayCount: number;
  weekCount: number;
  monthCount: number;
}

interface ActivityLogsApiResponse {
  items: ActivityLogsListResponse;
  summary: ActivityLogsSummary;
  filters: {
    modules: string[];
    actions: string[];
  };
}

// ---------------------------------------------------------------------------
// Action tone mapping
// ---------------------------------------------------------------------------

const ACTION_TONES: Record<string, string> = {
  // Auth
  LOGIN: "emerald",
  LOGOUT: "slate",
  // CRUD
  CREATE: "emerald",
  CREATE_MEDICINE: "emerald",
  CREATE_CATEGORY: "emerald",
  CREATE_SUPPLIER: "emerald",
  CREATE_EXPENSE: "emerald",
  CREATE_PURCHASE: "emerald",
  CREATE_SALE: "emerald",
  UPDATE: "sky",
  UPDATE_MEDICINE: "sky",
  UPDATE_CATEGORY: "sky",
  UPDATE_SUPPLIER: "sky",
  UPDATE_EXPENSE: "sky",
  UPDATE_PURCHASE: "sky",
  UPDATE_STOCK: "sky",
  ADJUST_STOCK: "amber",
  DELETE: "rose",
  DELETE_MEDICINE: "rose",
  DELETE_CATEGORY: "rose",
  DELETE_SUPPLIER: "rose",
  DELETE_EXPENSE: "rose",
  // Sales / purchases / returns
  SALE: "emerald",
  RETURN_SALE: "amber",
  PURCHASE: "sky",
  RECEIVE_PURCHASE: "emerald",
  // Default
};

function actionTone(action: string): string {
  if (ACTION_TONES[action]) return ACTION_TONES[action];
  const upper = action.toUpperCase();
  if (upper.startsWith("CREATE")) return "emerald";
  if (upper.startsWith("UPDATE")) return "sky";
  if (upper.startsWith("DELETE")) return "rose";
  if (upper.startsWith("LOGIN")) return "emerald";
  if (upper.startsWith("LOGOUT")) return "slate";
  if (upper.includes("SALE")) return "emerald";
  if (upper.includes("PURCHASE")) return "sky";
  if (upper.includes("RETURN")) return "amber";
  if (upper.includes("RECEIVE")) return "emerald";
  if (upper.includes("ADJUST")) return "amber";
  return "slate";
}

function actionLabel(action: string): string {
  return action
    .toLowerCase()
    .split(/[_\s-]+/)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

// ---------------------------------------------------------------------------
// Main view
// ---------------------------------------------------------------------------

export function ActivityLogView() {
  const [search, setSearch] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [moduleFilter, setModuleFilter] = useState<string>("ALL");
  const [actionFilter, setActionFilter] = useState<string>("ALL");
  const [page, setPage] = useState(1);
  const pageSize = 15;

  const queryKey = useMemo(
    () => [
      "activity-logs",
      "list",
      { search, dateFrom, dateTo, moduleFilter, actionFilter, page },
    ],
    [search, dateFrom, dateTo, moduleFilter, actionFilter, page],
  );

  const { data, isLoading } = useQuery<ActivityLogsApiResponse>({
    queryKey,
    queryFn: async () => {
      const params = new URLSearchParams({
        pageSize: String(pageSize),
        page: String(page),
      });
      if (search) params.set("search", search);
      if (dateFrom) params.set("dateFrom", dateFrom);
      if (dateTo) params.set("dateTo", dateTo);
      if (moduleFilter !== "ALL") params.set("module", moduleFilter);
      if (actionFilter !== "ALL") params.set("action", actionFilter);
      const res = await fetch(`/api/activity-logs?${params.toString()}`, {
        cache: "no-store",
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.error ?? "Failed to load activity logs");
      return json.data as ActivityLogsApiResponse;
    },
  });

  // Merge the server-returned distinct values with the currently-selected
  // filter so the dropdown always shows the active selection.
  const availableModules = useMemo(() => {
    const list = data?.filters.modules ?? [];
    const merged =
      moduleFilter !== "ALL" && !list.includes(moduleFilter)
        ? [...list, moduleFilter]
        : list;
    return merged.slice().sort();
  }, [data, moduleFilter]);

  const availableActions = useMemo(() => {
    const list = data?.filters.actions ?? [];
    const merged =
      actionFilter !== "ALL" && !list.includes(actionFilter)
        ? [...list, actionFilter]
        : list;
    return merged.slice().sort();
  }, [data, actionFilter]);

  const list = data?.items;
  const summary = data?.summary;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Activity Log"
        subtitle="Complete history of all actions"
      />

      {/* Stats */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard
          label="Today"
          value={summary?.todayCount ?? "—"}
          subtitle="Activities recorded today"
          icon={CalendarCheck}
          iconClassName="bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300"
        />
        <StatCard
          label="This Week"
          value={summary?.weekCount ?? "—"}
          subtitle="Activities this week"
          icon={CalendarRange}
          iconClassName="bg-sky-100 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300"
        />
        <StatCard
          label="This Month"
          value={summary?.monthCount ?? "—"}
          subtitle="Activities this month"
          icon={CalendarDays}
          iconClassName="bg-violet-100 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300"
        />
      </div>

      {/* Filter bar */}
      <Card>
        <CardContent className="p-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <Input
              placeholder="Search description / user…"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              className="h-9 lg:col-span-1"
            />
            <Input
              type="date"
              value={dateFrom}
              onChange={(e) => {
                setDateFrom(e.target.value);
                setPage(1);
              }}
              className="h-9"
              aria-label="From date"
            />
            <Input
              type="date"
              value={dateTo}
              onChange={(e) => {
                setDateTo(e.target.value);
                setPage(1);
              }}
              className="h-9"
              aria-label="To date"
            />
            <Select
              value={moduleFilter}
              onValueChange={(v) => {
                setModuleFilter(v);
                setPage(1);
              }}
            >
              <SelectTrigger className="h-9 w-full">
                <SelectValue placeholder="All Modules" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">All Modules</SelectItem>
                {availableModules.map((m) => (
                  <SelectItem key={m} value={m}>
                    {m}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select
              value={actionFilter}
              onValueChange={(v) => {
                setActionFilter(v);
                setPage(1);
              }}
            >
              <SelectTrigger className="h-9 w-full">
                <SelectValue placeholder="All Actions" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">All Actions</SelectItem>
                {availableActions.map((a) => (
                  <SelectItem key={a} value={a}>
                    {actionLabel(a)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      {/* Table */}
      <Card>
        <CardContent className="p-0">
          {isLoading || !list ? (
            <div className="space-y-2 p-4">
              {Array.from({ length: 8 }).map((_, i) => (
                <Skeleton key={i} className="h-12 w-full" />
              ))}
            </div>
          ) : (
            <ActivityLogTable items={list.items} />
          )}

          {!isLoading && list && (
            <div className="flex items-center justify-between border-t px-4 py-3 text-sm text-muted-foreground">
              <span>
                Showing {list.items.length === 0 ? 0 : (page - 1) * pageSize + 1}–
                {(page - 1) * pageSize + list.items.length} of {list.total}
              </span>
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  Prev
                </Button>
                <span className="px-2">
                  Page {page} of {Math.max(1, list.totalPages)}
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page >= list.totalPages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Table
// ---------------------------------------------------------------------------

function ActivityLogTable({ items }: { items: ActivityLogItem[] }) {
  if (items.length === 0) {
    return (
      <div className="flex h-40 flex-col items-center justify-center gap-2 text-muted-foreground">
        <ScrollText className="h-7 w-7 opacity-40" />
        <p className="text-sm">No activity found.</p>
      </div>
    );
  }

  return (
    <div className="overflow-x-auto">
      <Table>
        <TableHeader>
          <TableRow className="bg-muted/40">
            <TableHead className="text-xs font-semibold uppercase tracking-wide">Date / Time</TableHead>
            <TableHead className="text-xs font-semibold uppercase tracking-wide">User</TableHead>
            <TableHead className="text-xs font-semibold uppercase tracking-wide">Module</TableHead>
            <TableHead className="text-xs font-semibold uppercase tracking-wide">Action</TableHead>
            <TableHead className="text-xs font-semibold uppercase tracking-wide">Description</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {items.map((l) => {
            const date = new Date(l.createdAt);
            return (
              <TableRow key={l.id} className="hover:bg-muted/30">
                <TableCell className="whitespace-nowrap text-sm text-muted-foreground">
                  {format(date, "MMM d, yyyy")}
                  <br />
                  <span className="text-xs">{format(date, "hh:mm:ss a")}</span>
                </TableCell>
                <TableCell className="text-sm">
                  <div className="flex items-center gap-2">
                    <span className="font-medium text-foreground">
                      {l.userName ?? "System"}
                    </span>
                    {l.userRole && (
                      <StatusBadge
                        status={l.userRole}
                        label={l.userRole === "OWNER" ? "Owner" : "Admin"}
                      />
                    )}
                  </div>
                </TableCell>
                <TableCell>
                  <Badge
                    variant="outline"
                    className="border-transparent bg-muted text-muted-foreground"
                  >
                    {l.module}
                  </Badge>
                </TableCell>
                <TableCell>
                  <Badge
                    variant="outline"
                    className={`border-transparent font-medium ${toneClass(actionTone(l.action))}`}
                  >
                    {actionLabel(l.action)}
                  </Badge>
                </TableCell>
                <TableCell className="max-w-md text-sm">
                  <span className="line-clamp-2 text-foreground">{l.description}</span>
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function toneClass(tone: string): string {
  const map: Record<string, string> = {
    emerald:
      "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300",
    sky: "bg-sky-100 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300",
    amber: "bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300",
    rose: "bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300",
    violet:
      "bg-violet-100 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300",
    slate: "bg-slate-100 text-slate-700 dark:bg-slate-500/15 dark:text-slate-300",
  };
  return map[tone] ?? map.slate;
}
