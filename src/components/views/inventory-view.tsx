"use client";

import { useEffect, useMemo, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { format, parseISO, isAfter, isBefore, addDays } from "date-fns";
import {
  Boxes,
  DollarSign,
  Package,
  AlertTriangle,
  XCircle,
  History,
  SlidersHorizontal,
  Loader2,
  TrendingDown,
  TrendingUp,
  Equal,
} from "lucide-react";

import { useAuthStore } from "@/lib/stores/auth-store";
import { PageHeader } from "@/components/app/page-header";
import { StatCard } from "@/components/app/stat-card";
import { StatusBadge } from "@/components/app/status-badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Tabs,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { cn } from "@/lib/utils";
import { formatCurrency } from "@/lib/format";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface InventoryItem {
  id: string;
  name: string;
  genericName: string | null;
  categoryId: string | null;
  quantity: number;
  unit: string;
  purchasePrice: number;
  sellingPrice: number;
  reorderLevel: number;
  expirationDate: string | null;
  status: string;
  category: { id: string; name: string } | null;
  stockValue: number;
  isOutOfStock: boolean;
  isLowStock: boolean;
  isExpired: boolean;
  isExpiringSoon: boolean;
}

interface InventorySummary {
  totalStockValue: number;
  totalUnits: number;
  lowStockCount: number;
  outOfStockCount: number;
}

interface InventoryResponse {
  items: InventoryItem[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  summary: InventorySummary;
}

interface MovementsResponse {
  medicine: {
    id: string;
    name: string;
    quantity: number;
    unit: string;
  };
  movements: {
    items: StockMovement[];
    total: number;
    page: number;
    pageSize: number;
    totalPages: number;
  };
}

interface StockMovement {
  id: string;
  type: string;
  quantity: number;
  balance: number;
  reference: string | null;
  note: string | null;
  createdAt: string;
}

type FilterTab = "all" | "low" | "out" | "expiring" | "expired";

// ---------------------------------------------------------------------------
// Main view
// ---------------------------------------------------------------------------

export function InventoryView() {
  const { user } = useAuthStore();
  const isOwner = user?.role === "OWNER";
  const queryClient = useQueryClient();

  const [tab, setTab] = useState<FilterTab>("all");
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const pageSize = 10;

  const [movementsTarget, setMovementsTarget] = useState<InventoryItem | null>(null);
  const [adjustTarget, setAdjustTarget] = useState<InventoryItem | null>(null);

  const { data, isLoading } = useQuery<InventoryResponse>({
    queryKey: ["inventory", "list", { tab, page }],
    queryFn: async () => {
      const params = new URLSearchParams({
        pageSize: String(pageSize),
        page: String(page),
      });
      if (tab !== "all") params.set("filter", tab);
      const res = await fetch(`/api/inventory?${params.toString()}`, {
        cache: "no-store",
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.error ?? "Failed to load");
      return json.data as InventoryResponse;
    },
  });

  const filteredItems = useMemo(() => {
    if (!data) return [];
    const q = search.trim().toLowerCase();
    if (!q) return data.items;
    return data.items.filter(
      (m) =>
        m.name.toLowerCase().includes(q) ||
        (m.genericName ?? "").toLowerCase().includes(q),
    );
  }, [data, search]);

  const summary = data?.summary ?? {
    totalStockValue: 0,
    totalUnits: 0,
    lowStockCount: 0,
    outOfStockCount: 0,
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Inventory"
        subtitle="Real-time stock levels and movements"
      />

      {/* Stats */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Total Stock Value"
          value={formatCurrency(summary.totalStockValue)}
          subtitle="At purchase cost"
          icon={DollarSign}
          iconClassName="bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300"
        />
        <StatCard
          label="Total Units"
          value={summary.totalUnits}
          icon={Package}
          iconClassName="bg-sky-100 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300"
        />
        <StatCard
          label="Low Stock Items"
          value={summary.lowStockCount}
          icon={AlertTriangle}
          iconClassName="bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300"
        />
        <StatCard
          label="Out of Stock"
          value={summary.outOfStockCount}
          icon={XCircle}
          iconClassName="bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300"
        />
      </div>

      {/* Filter tabs + search */}
      <Card>
        <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
          <Tabs value={tab} onValueChange={(v) => { setTab(v as FilterTab); setPage(1); }}>
            <TabsList>
              <TabsTrigger value="all">All</TabsTrigger>
              <TabsTrigger value="low">Low Stock</TabsTrigger>
              <TabsTrigger value="out">Out of Stock</TabsTrigger>
              <TabsTrigger value="expiring">Expiring Soon</TabsTrigger>
              <TabsTrigger value="expired">Expired</TabsTrigger>
            </TabsList>
          </Tabs>
          <Input
            placeholder="Search medicines..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="h-9 sm:max-w-xs"
          />
        </CardContent>
      </Card>

      {/* Table */}
      <Card>
        <CardContent className="p-0">
          {isLoading || !data ? (
            <div className="space-y-2 p-4">
              {Array.from({ length: 6 }).map((_, i) => (
                <Skeleton key={i} className="h-12 w-full" />
              ))}
            </div>
          ) : filteredItems.length === 0 ? (
            <div className="flex h-40 flex-col items-center justify-center gap-2 text-muted-foreground">
              <Boxes className="h-7 w-7 opacity-40" />
              <p className="text-sm">No inventory items found.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/40">
                    <TableHead className="text-xs font-semibold uppercase tracking-wide">Medicine</TableHead>
                    <TableHead className="text-xs font-semibold uppercase tracking-wide">Category</TableHead>
                    <TableHead className="text-xs font-semibold uppercase tracking-wide">Quantity</TableHead>
                    <TableHead className="text-xs font-semibold uppercase tracking-wide">Reorder Level</TableHead>
                    <TableHead className="text-xs font-semibold uppercase tracking-wide">Stock Value</TableHead>
                    <TableHead className="text-xs font-semibold uppercase tracking-wide">Expiry</TableHead>
                    <TableHead className="text-xs font-semibold uppercase tracking-wide">Status</TableHead>
                    <TableHead className="text-right text-xs font-semibold uppercase tracking-wide">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredItems.map((m) => {
                    const now = new Date();
                    const expired = m.expirationDate
                      ? isBefore(new Date(m.expirationDate), now)
                      : false;
                    const expiringSoon =
                      m.expirationDate &&
                      isAfter(new Date(m.expirationDate), now) &&
                      isBefore(new Date(m.expirationDate), addDays(now, 30));
                    return (
                      <TableRow key={m.id} className="hover:bg-muted/30">
                        <TableCell className="min-w-[180px]">
                          <div className="font-medium text-foreground">{m.name}</div>
                          {m.genericName && (
                            <div className="text-xs text-muted-foreground">{m.genericName}</div>
                          )}
                        </TableCell>
                        <TableCell>
                          {m.category ? (
                            <Badge variant="outline" className="border-transparent bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300">
                              {m.category.name}
                            </Badge>
                          ) : (
                            <span className="text-xs text-muted-foreground">—</span>
                          )}
                        </TableCell>
                        <TableCell>
                          <span
                            className={cn(
                              "text-sm font-medium",
                              m.isOutOfStock
                                ? "text-rose-600"
                                : m.isLowStock
                                  ? "text-amber-600"
                                  : "text-foreground",
                            )}
                          >
                            {m.quantity} {m.unit}
                          </span>
                        </TableCell>
                        <TableCell className="text-sm text-muted-foreground">
                          {m.reorderLevel} {m.unit}
                        </TableCell>
                        <TableCell className="text-sm font-medium">
                          {formatCurrency(m.stockValue)}
                        </TableCell>
                        <TableCell className="text-sm">
                          {m.expirationDate ? (
                            <span
                              className={cn(
                                expired
                                  ? "font-medium text-rose-600"
                                  : expiringSoon
                                    ? "font-medium text-amber-600"
                                    : "text-foreground",
                              )}
                            >
                              {format(parseISO(m.expirationDate), "MMM d, yyyy")}
                            </span>
                          ) : (
                            <span className="text-muted-foreground">—</span>
                          )}
                        </TableCell>
                        <TableCell>
                          <StatusBadge status={m.status} />
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex justify-end gap-1">
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-8 gap-1.5 text-xs"
                              onClick={() => setMovementsTarget(m)}
                            >
                              <History className="h-3.5 w-3.5" />
                              Movements
                            </Button>
                            {isOwner && (
                              <Button
                                variant="ghost"
                                size="sm"
                                className="h-8 gap-1.5 text-xs"
                                onClick={() => setAdjustTarget(m)}
                              >
                                <SlidersHorizontal className="h-3.5 w-3.5" />
                                Adjust
                              </Button>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}

          {!isLoading && data && (
            <div className="flex items-center justify-between border-t px-4 py-3 text-sm text-muted-foreground">
              <span>
                Showing {data.items.length === 0 ? 0 : (page - 1) * pageSize + 1}-
                {(page - 1) * pageSize + data.items.length} of {data.total}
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
                  Page {page} of {Math.max(1, Math.ceil(data.total / pageSize))}
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page >= Math.ceil(data.total / pageSize)}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <MovementsDialog
        item={movementsTarget}
        open={!!movementsTarget}
        onOpenChange={(o) => !o && setMovementsTarget(null)}
      />

      <AdjustDialog
        item={adjustTarget}
        open={!!adjustTarget}
        onOpenChange={(o) => !o && setAdjustTarget(null)}
        onSuccess={() => {
          queryClient.invalidateQueries({ queryKey: ["inventory"] });
          queryClient.invalidateQueries({ queryKey: ["medicines"] });
          queryClient.invalidateQueries({ queryKey: ["dashboard"] });
        }}
      />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Movements dialog
// ---------------------------------------------------------------------------

interface MovementsDialogProps {
  item: InventoryItem | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

function MovementsDialog({ item, open, onOpenChange }: MovementsDialogProps) {
  const { data, isLoading } = useQuery<MovementsResponse>({
    queryKey: ["inventory", "movements", item?.id],
    queryFn: async () => {
      const res = await fetch(`/api/inventory/${item!.id}/movements?pageSize=50`, {
        cache: "no-store",
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.error ?? "Failed to load");
      return json.data as MovementsResponse;
    },
    enabled: !!item,
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Stock Movements</DialogTitle>
          <DialogDescription>
            {item ? `Movement history for ${item.name}` : ""}
          </DialogDescription>
        </DialogHeader>

        {isLoading || !data ? (
          <div className="space-y-2">
            {Array.from({ length: 5 }).map((_, i) => (
              <Skeleton key={i} className="h-12 w-full" />
            ))}
          </div>
        ) : data.movements.items.length === 0 ? (
          <div className="flex h-32 flex-col items-center justify-center gap-2 text-muted-foreground">
            <History className="h-6 w-6 opacity-40" />
            <p className="text-sm">No stock movements recorded.</p>
          </div>
        ) : (
          <div className="space-y-2">
            <div className="flex items-center justify-between rounded-md border bg-muted/30 px-3 py-2 text-sm">
              <span className="text-muted-foreground">Current balance</span>
              <span className="font-semibold">
                {data.medicine.quantity} {data.medicine.unit}
              </span>
            </div>
            <div className="max-h-[50vh] overflow-y-auto pr-1">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/40">
                    <TableHead className="text-xs font-semibold uppercase">Date</TableHead>
                    <TableHead className="text-xs font-semibold uppercase">Type</TableHead>
                    <TableHead className="text-xs font-semibold uppercase">Change</TableHead>
                    <TableHead className="text-xs font-semibold uppercase">Balance</TableHead>
                    <TableHead className="text-xs font-semibold uppercase">Note</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.movements.items.map((mv) => (
                    <TableRow key={mv.id}>
                      <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                        {format(parseISO(mv.createdAt), "MMM d, yyyy HH:mm")}
                      </TableCell>
                      <TableCell>
                        <StatusBadge status={mv.type} />
                      </TableCell>
                      <TableCell>
                        <span
                          className={cn(
                            "font-medium",
                            mv.quantity > 0
                              ? "text-emerald-600"
                              : mv.quantity < 0
                                ? "text-rose-600"
                                : "text-muted-foreground",
                          )}
                        >
                          {mv.quantity > 0 ? "+" : ""}
                          {mv.quantity}
                        </span>
                      </TableCell>
                      <TableCell className="font-medium">{mv.balance}</TableCell>
                      <TableCell className="max-w-[200px] truncate text-xs text-muted-foreground">
                        {mv.note ?? mv.reference ?? "—"}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

// ---------------------------------------------------------------------------
// Adjust dialog
// ---------------------------------------------------------------------------

interface AdjustDialogProps {
  item: InventoryItem | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess: () => void;
}

function AdjustDialog({ item, open, onOpenChange, onSuccess }: AdjustDialogProps) {
  const queryClient = useQueryClient();
  const [adjustmentType, setAdjustmentType] = useState<"set" | "add" | "subtract">("set");
  const [value, setValue] = useState<string>("");
  const [note, setNote] = useState<string>("");

  // Reset when target changes.
  useEffect(() => {
    if (item) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setAdjustmentType("set");
      setValue(String(item.quantity));
      setNote("");
    }
  }, [item]);

  const mutation = useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/inventory/adjust", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          medicineId: item!.id,
          adjustmentType,
          value: Number(value),
          note: note || undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error ?? "Failed to adjust stock");
      return json.data;
    },
    onSuccess: () => {
      toast.success("Stock adjusted");
      onSuccess();
      queryClient.invalidateQueries({ queryKey: ["inventory", "movements", item?.id] });
      onOpenChange(false);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const numericValue = Number(value) || 0;
  const projected =
    item == null
      ? 0
      : adjustmentType === "set"
        ? numericValue
        : adjustmentType === "add"
          ? item.quantity + numericValue
          : Math.max(0, item.quantity - numericValue);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Adjust Stock</DialogTitle>
          <DialogDescription>
            {item ? `Manually adjust stock for ${item.name}.` : ""}
          </DialogDescription>
        </DialogHeader>

        {item && (
          <div className="space-y-4">
            <div className="flex items-center justify-between rounded-md border bg-muted/30 px-3 py-2 text-sm">
              <span className="text-muted-foreground">Current balance</span>
              <span className="font-semibold">
                {item.quantity} {item.unit}
              </span>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-medium">Adjustment Type</Label>
              <Select
                value={adjustmentType}
                onValueChange={(v) => setAdjustmentType(v as "set" | "add" | "subtract")}
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="set">
                    <span className="flex items-center gap-2">
                      <Equal className="h-3.5 w-3.5" /> Set to exact value
                    </span>
                  </SelectItem>
                  <SelectItem value="add">
                    <span className="flex items-center gap-2">
                      <TrendingUp className="h-3.5 w-3.5" /> Add to current
                    </span>
                  </SelectItem>
                  <SelectItem value="subtract">
                    <span className="flex items-center gap-2">
                      <TrendingDown className="h-3.5 w-3.5" /> Subtract from current
                    </span>
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-medium">Value</Label>
              <Input
                type="number"
                min="0"
                value={value}
                onChange={(e) => setValue(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-medium">Note (optional)</Label>
              <Textarea
                rows={2}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Reason for adjustment..."
              />
            </div>

            <div className="flex items-center justify-between rounded-md border border-primary/30 bg-primary/5 px-3 py-2 text-sm">
              <span className="text-muted-foreground">New balance (projected)</span>
              <span className="font-semibold text-primary">
                {projected} {item.unit}
              </span>
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={mutation.isPending}>
                Cancel
              </Button>
              <Button
                type="button"
                onClick={() => mutation.mutate()}
                disabled={mutation.isPending || value === ""}
                className="bg-primary text-primary-foreground hover:bg-primary/90"
              >
                {mutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Save Adjustment
              </Button>
            </DialogFooter>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
