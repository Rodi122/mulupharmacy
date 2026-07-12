"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { format } from "date-fns";
import {
  PackagePlus,
  Plus,
  Search,
  X,
  Trash2,
  Eye,
  CheckCircle2,
  Loader2,
  Clock,
  Package,
  Wallet,
  CalendarDays,
} from "lucide-react";

import { useAuthStore } from "@/lib/stores/auth-store";
import { PURCHASE_STATUS, PURCHASE_STATUS_LABELS } from "@/lib/constants";
import { PageHeader } from "@/components/app/page-header";
import { StatCard } from "@/components/app/stat-card";
import { StatusBadge } from "@/components/app/status-badge";
import { ConfirmDialog } from "@/components/app/confirm-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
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
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { cn } from "@/lib/utils";
import { formatCurrency as formatCurrencyETB } from "@/lib/format";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface SupplierOption {
  id: string;
  name: string;
  company: string | null;
}

interface MedicineSearch {
  id: string;
  name: string;
  genericName: string | null;
  unit: string;
  purchasePrice: number;
  quantity: number;
  status: string;
}

interface PurchaseListItem {
  id: string;
  invoiceNumber: string;
  createdAt: string;
  total: number;
  status: string;
  note: string | null;
  supplierId: string | null;
  supplier: { id: string; name: string; company: string | null } | null;
  user: { id: string; name: string } | null;
  _count: { items: number };
}

interface PurchaseDetailItem {
  id: string;
  medicineName: string;
  quantity: number;
  unitPrice: number;
  total: number;
}

interface PurchaseDetail extends PurchaseListItem {
  items: PurchaseDetailItem[];
}

interface PurchasesResponse {
  items: PurchaseListItem[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

interface PurchasesSummary {
  totalPurchases: number;
  monthTotal: number;
  pendingCount: number;
  allTimeCost: number;
}

interface PurchasesApiResponse {
  items: PurchasesResponse;
  summary: PurchasesSummary;
}

interface CartLine {
  medicineId: string;
  medicineName: string;
  unit: string;
  quantity: number;
  unitPrice: number;
}

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const STATUS_FILTER_OPTIONS = [
  { value: "ALL", label: "All Status" },
  { value: PURCHASE_STATUS.PENDING, label: PURCHASE_STATUS_LABELS.PENDING },
  { value: PURCHASE_STATUS.RECEIVED, label: PURCHASE_STATUS_LABELS.RECEIVED },
  { value: PURCHASE_STATUS.CANCELLED, label: PURCHASE_STATUS_LABELS.CANCELLED },
];

// ---------------------------------------------------------------------------
// Main view
// ---------------------------------------------------------------------------

export function PurchasesView() {
  const { user } = useAuthStore();
  const queryClient = useQueryClient();

  const [search, setSearch] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [supplierFilter, setSupplierFilter] = useState<string>("ALL");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [page, setPage] = useState(1);
  const pageSize = 10;

  const [createOpen, setCreateOpen] = useState(false);
  const [detailOpen, setDetailOpen] = useState(false);
  const [activePurchase, setActivePurchase] = useState<PurchaseDetail | null>(null);
  const [receiveTarget, setReceiveTarget] = useState<PurchaseListItem | null>(null);
  const [cancelTarget, setCancelTarget] = useState<PurchaseListItem | null>(null);

  const queryKey = useMemo(
    () => [
      "purchases",
      "list",
      { search, dateFrom, dateTo, supplierFilter, statusFilter, page },
    ],
    [search, dateFrom, dateTo, supplierFilter, statusFilter, page],
  );

  const { data, isLoading } = useQuery<PurchasesApiResponse>({
    queryKey,
    queryFn: async () => {
      const params = new URLSearchParams({
        pageSize: String(pageSize),
        page: String(page),
      });
      if (search) params.set("search", search);
      if (dateFrom) params.set("dateFrom", dateFrom);
      if (dateTo) params.set("dateTo", dateTo);
      if (supplierFilter !== "ALL") params.set("supplierId", supplierFilter);
      if (statusFilter !== "ALL") params.set("status", statusFilter);
      const res = await fetch(`/api/purchases?${params.toString()}`, { cache: "no-store" });
      const json = await res.json();
      if (!json.success) throw new Error(json.error ?? "Failed to load purchases");
      return json.data as PurchasesApiResponse;
    },
  });

  const { data: suppliers } = useQuery<SupplierOption[]>({
    queryKey: ["suppliers", "options"],
    queryFn: async () => {
      const res = await fetch("/api/suppliers", { cache: "no-store" });
      const json = await res.json();
      return (json.data ?? []) as SupplierOption[];
    },
  });

  const list = data?.items;
  const summary = data?.summary;

  const openDetail = async (purchase: PurchaseListItem) => {
    try {
      const res = await fetch(`/api/purchases/${purchase.id}`, { cache: "no-store" });
      const json = await res.json();
      if (!json.success) throw new Error(json.error ?? "Failed to load purchase");
      setActivePurchase(json.data as PurchaseDetail);
      setDetailOpen(true);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to load purchase");
    }
  };

  const receiveMutation = useMutation({
    mutationFn: async (id: string) => {
      const res = await fetch(`/api/purchases/${id}/receive`, { method: "POST" });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error ?? "Failed to receive purchase");
      }
      return json.data;
    },
    onSuccess: () => {
      toast.success("Purchase received — stock updated");
      queryClient.invalidateQueries({ queryKey: ["purchases"] });
      queryClient.invalidateQueries({ queryKey: ["medicines"] });
      queryClient.invalidateQueries({ queryKey: ["inventory"] });
      queryClient.invalidateQueries({ queryKey: ["suppliers"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      setReceiveTarget(null);
      setDetailOpen(false);
      setActivePurchase(null);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const cancelMutation = useMutation({
    mutationFn: async (id: string) => {
      const res = await fetch(`/api/purchases/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: PURCHASE_STATUS.CANCELLED }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error ?? "Failed to cancel purchase");
      }
      return json.data;
    },
    onSuccess: () => {
      toast.success("Purchase cancelled");
      queryClient.invalidateQueries({ queryKey: ["purchases"] });
      setCancelTarget(null);
      setDetailOpen(false);
      setActivePurchase(null);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Purchases"
        subtitle="Record supplier purchases and receive stock"
        actions={
          <Button
            onClick={() => setCreateOpen(true)}
            className="bg-primary text-primary-foreground hover:bg-primary/90"
          >
            <Plus className="mr-1.5 h-4 w-4" />
            New Purchase
          </Button>
        }
      />

      {/* Stats */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Total Purchases"
          value={summary?.totalPurchases ?? "—"}
          subtitle="All time"
          icon={PackagePlus}
          iconClassName="bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300"
        />
        <StatCard
          label="This Month"
          value={summary ? formatCurrency(summary.monthTotal) : "—"}
          subtitle="Purchase value"
          icon={CalendarDays}
          iconClassName="bg-sky-100 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300"
        />
        <StatCard
          label="Pending"
          value={summary?.pendingCount ?? "—"}
          subtitle="Awaiting receipt"
          icon={Clock}
          iconClassName="bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300"
        />
        <StatCard
          label="All-Time Cost"
          value={summary ? formatCurrency(summary.allTimeCost) : "—"}
          subtitle="Received purchases"
          icon={Wallet}
          iconClassName="bg-violet-100 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300"
        />
      </div>

      {/* Filters */}
      <Card>
        <CardContent className="p-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <Input
              placeholder="Search invoice number…"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              className="h-9"
            />
            <Input
              type="date"
              value={dateFrom}
              onChange={(e) => {
                setDateFrom(e.target.value);
                setPage(1);
              }}
              className="h-9"
            />
            <Input
              type="date"
              value={dateTo}
              onChange={(e) => {
                setDateTo(e.target.value);
                setPage(1);
              }}
              className="h-9"
            />
            <Select
              value={supplierFilter}
              onValueChange={(v) => {
                setSupplierFilter(v);
                setPage(1);
              }}
            >
              <SelectTrigger className="h-9 w-full">
                <SelectValue placeholder="All Suppliers" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">All Suppliers</SelectItem>
                {suppliers?.map((s) => (
                  <SelectItem key={s.id} value={s.id}>
                    {s.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select
              value={statusFilter}
              onValueChange={(v) => {
                setStatusFilter(v);
                setPage(1);
              }}
            >
              <SelectTrigger className="h-9 w-full">
                <SelectValue placeholder="All Status" />
              </SelectTrigger>
              <SelectContent>
                {STATUS_FILTER_OPTIONS.map((o) => (
                  <SelectItem key={o.value} value={o.value}>
                    {o.label}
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
              {Array.from({ length: 6 }).map((_, i) => (
                <Skeleton key={i} className="h-12 w-full" />
              ))}
            </div>
          ) : (
            <PurchasesTable
              items={list.items}
              onView={openDetail}
              onReceive={(p) => setReceiveTarget(p)}
              onCancel={(p) => setCancelTarget(p)}
            />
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

      {/* New purchase dialog */}
      <NewPurchaseDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        suppliers={suppliers ?? []}
        onSuccess={() => {
          queryClient.invalidateQueries({ queryKey: ["purchases"] });
          queryClient.invalidateQueries({ queryKey: ["medicines"] });
          queryClient.invalidateQueries({ queryKey: ["inventory"] });
          queryClient.invalidateQueries({ queryKey: ["suppliers"] });
          queryClient.invalidateQueries({ queryKey: ["dashboard"] });
        }}
      />

      {/* Detail sheet */}
      <Sheet open={detailOpen} onOpenChange={setDetailOpen}>
        <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-md">
          <SheetHeader>
            <SheetTitle className="flex items-center gap-2">
              <PackagePlus className="h-4 w-4 text-primary" />
              {activePurchase?.invoiceNumber ?? "Purchase detail"}
            </SheetTitle>
            <SheetDescription>
              Purchase details, items and actions.
            </SheetDescription>
          </SheetHeader>

          {activePurchase && (
            <div className="space-y-4 p-4">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <StatusBadge status={activePurchase.status} />
                <span className="text-muted-foreground">
                  {format(new Date(activePurchase.createdAt), "MMM d, yyyy · hh:mm a")}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3 text-sm">
                <InfoRow label="Supplier" value={activePurchase.supplier?.name ?? "—"} />
                <InfoRow label="Items" value={`${activePurchase.items.length}`} />
                <InfoRow label="Created by" value={activePurchase.user?.name ?? "—"} />
                <InfoRow label="Total" value={formatCurrencyETB(activePurchase.total)} />
              </div>

              {activePurchase.note && (
                <div className="rounded-lg border bg-muted/30 p-3 text-sm">
                  <p className="text-xs text-muted-foreground">Note</p>
                  <p className="mt-0.5 text-foreground">{activePurchase.note}</p>
                </div>
              )}

              <Separator />

              <div>
                <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Items
                </p>
                <div className="rounded-lg border">
                  <table className="w-full text-sm">
                    <thead className="bg-muted/40 text-xs uppercase tracking-wide text-muted-foreground">
                      <tr>
                        <th className="px-3 py-2 text-left font-semibold">Item</th>
                        <th className="px-3 py-2 text-center font-semibold">Qty</th>
                        <th className="px-3 py-2 text-right font-semibold">Unit</th>
                        <th className="px-3 py-2 text-right font-semibold">Total</th>
                      </tr>
                    </thead>
                    <tbody>
                      {activePurchase.items.map((it) => (
                        <tr key={it.id} className="border-t">
                          <td className="px-3 py-2">{it.medicineName}</td>
                          <td className="px-3 py-2 text-center">{it.quantity}</td>
                          <td className="px-3 py-2 text-right">{formatCurrency(it.unitPrice)}</td>
                          <td className="px-3 py-2 text-right font-medium">{formatCurrency(it.total)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {activePurchase.status === PURCHASE_STATUS.PENDING && (
                <div className="space-y-2">
                  <Button
                    className="w-full bg-primary text-primary-foreground hover:bg-primary/90"
                    onClick={() => {
                      setReceiveTarget(activePurchase);
                      setDetailOpen(false);
                    }}
                  >
                    <CheckCircle2 className="mr-1.5 h-4 w-4" />
                    Receive Purchase
                  </Button>
                  <Button
                    variant="outline"
                    className="w-full border-rose-300 text-rose-600 hover:bg-rose-50 dark:border-rose-500/30 dark:hover:bg-rose-500/10"
                    onClick={() => {
                      setCancelTarget(activePurchase);
                      setDetailOpen(false);
                    }}
                  >
                    Cancel Purchase
                  </Button>
                </div>
              )}
              {activePurchase.status === PURCHASE_STATUS.RECEIVED && (
                <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300">
                  <CheckCircle2 className="h-4 w-4" />
                  This purchase has been received. Stock has been updated.
                </div>
              )}
              {activePurchase.status === PURCHASE_STATUS.CANCELLED && (
                <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
                  This purchase was cancelled. No stock was affected.
                </div>
              )}
            </div>
          )}
        </SheetContent>
      </Sheet>

      {/* Receive confirm */}
      <ConfirmDialog
        open={!!receiveTarget}
        onOpenChange={(o) => !o && setReceiveTarget(null)}
        title="Receive purchase?"
        description={
          receiveTarget
            ? `Receiving "${receiveTarget.invoiceNumber}" will add ${receiveTarget._count.items} item line(s) to inventory and mark this purchase as RECEIVED. This action cannot be undone.`
            : ""
        }
        confirmLabel="Confirm receive"
        loading={receiveMutation.isPending}
        onConfirm={() => receiveTarget && receiveMutation.mutate(receiveTarget.id)}
      />

      {/* Cancel confirm */}
      <ConfirmDialog
        open={!!cancelTarget}
        onOpenChange={(o) => !o && setCancelTarget(null)}
        title="Cancel purchase?"
        description={
          cancelTarget
            ? `Cancelling "${cancelTarget.invoiceNumber}" will mark it as CANCELLED. No stock will change. This action cannot be undone.`
            : ""
        }
        confirmLabel="Cancel purchase"
        destructive
        loading={cancelMutation.isPending}
        onConfirm={() => cancelTarget && cancelMutation.mutate(cancelTarget.id)}
      />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Table
// ---------------------------------------------------------------------------

interface PurchasesTableProps {
  items: PurchaseListItem[];
  onView: (p: PurchaseListItem) => void;
  onReceive: (p: PurchaseListItem) => void;
  onCancel: (p: PurchaseListItem) => void;
}

function PurchasesTable({ items, onView, onReceive, onCancel }: PurchasesTableProps) {
  if (items.length === 0) {
    return (
      <div className="flex h-40 flex-col items-center justify-center gap-2 text-muted-foreground">
        <Package className="h-7 w-7 opacity-40" />
        <p className="text-sm">No purchases found.</p>
      </div>
    );
  }

  return (
    <div className="overflow-x-auto">
      <Table>
        <TableHeader>
          <TableRow className="bg-muted/40">
            <TableHead className="text-xs font-semibold uppercase tracking-wide">Invoice</TableHead>
            <TableHead className="text-xs font-semibold uppercase tracking-wide">Date</TableHead>
            <TableHead className="text-xs font-semibold uppercase tracking-wide">Supplier</TableHead>
            <TableHead className="text-center text-xs font-semibold uppercase tracking-wide">Items</TableHead>
            <TableHead className="text-right text-xs font-semibold uppercase tracking-wide">Total</TableHead>
            <TableHead className="text-xs font-semibold uppercase tracking-wide">Status</TableHead>
            <TableHead className="text-right text-xs font-semibold uppercase tracking-wide">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {items.map((p) => {
            const isPending = p.status === PURCHASE_STATUS.PENDING;
            return (
              <TableRow key={p.id} className="hover:bg-muted/30">
                <TableCell>
                  <button
                    onClick={() => onView(p)}
                    className="font-mono text-sm font-semibold text-primary hover:underline"
                  >
                    {p.invoiceNumber}
                  </button>
                </TableCell>
                <TableCell className="whitespace-nowrap text-sm text-muted-foreground">
                  {format(new Date(p.createdAt), "MMM d, yyyy")}
                </TableCell>
                <TableCell className="text-sm">
                  {p.supplier ? (
                    <span>{p.supplier.name}</span>
                  ) : (
                    <span className="text-muted-foreground">—</span>
                  )}
                </TableCell>
                <TableCell className="text-center text-sm">
                  <Badge variant="outline" className="border-transparent bg-muted text-muted-foreground">
                    {p._count.items}
                  </Badge>
                </TableCell>
                <TableCell className="text-right text-sm font-semibold">
                  {formatCurrency(p.total)}
                </TableCell>
                <TableCell>
                  <StatusBadge status={p.status} />
                </TableCell>
                <TableCell>
                  <div className="flex items-center justify-end gap-1">
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8"
                      onClick={() => onView(p)}
                      aria-label="View"
                    >
                      <Eye className="h-4 w-4" />
                    </Button>
                    {isPending && (
                      <>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-emerald-600 hover:bg-emerald-50 hover:text-emerald-700 dark:hover:bg-emerald-500/10"
                          onClick={() => onReceive(p)}
                          aria-label="Receive"
                          title="Receive into inventory"
                        >
                          <CheckCircle2 className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-rose-600 hover:bg-rose-50 hover:text-rose-700 dark:hover:bg-rose-500/10"
                          onClick={() => onCancel(p)}
                          aria-label="Cancel"
                          title="Cancel purchase"
                        >
                          <X className="h-4 w-4" />
                        </Button>
                      </>
                    )}
                  </div>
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
// New purchase dialog
// ---------------------------------------------------------------------------

interface NewPurchaseDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  suppliers: SupplierOption[];
  onSuccess: () => void;
}

function NewPurchaseDialog({
  open,
  onOpenChange,
  suppliers,
  onSuccess,
}: NewPurchaseDialogProps) {
  const [supplierId, setSupplierId] = useState<string>("");
  const [note, setNote] = useState("");
  const [status, setStatus] = useState<string>(PURCHASE_STATUS.RECEIVED);
  const [cart, setCart] = useState<CartLine[]>([]);
  const [search, setSearch] = useState("");
  const [showResults, setShowResults] = useState(false);
  const searchBoxRef = useRef<HTMLDivElement>(null);

  // Reset on close
  useEffect(() => {
    if (!open) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setSupplierId("");
      setNote("");
      setStatus(PURCHASE_STATUS.RECEIVED);
      setCart([]);
      setSearch("");
      setShowResults(false);
    }
  }, [open]);

  // Close dropdown on outside click
  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (!searchBoxRef.current) return;
      if (!searchBoxRef.current.contains(e.target as Node)) {
        setShowResults(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);

  const { data: searchResults, isLoading: searching } = useQuery<MedicineSearch[]>({
    queryKey: ["medicines", "po-search", search],
    queryFn: async () => {
      const params = new URLSearchParams({ pageSize: "10" });
      if (search) params.set("search", search);
      const res = await fetch(`/api/medicines?${params.toString()}`, { cache: "no-store" });
      const json = await res.json();
      if (!json.success) throw new Error(json.error ?? "Failed to search");
      return json.data.items as MedicineSearch[];
    },
    enabled: search.length > 0,
    staleTime: 10_000,
  });

  const addItem = (m: MedicineSearch) => {
    setCart((prev) => {
      const existing = prev.find((p) => p.medicineId === m.id);
      if (existing) {
        return prev.map((p) =>
          p.medicineId === m.id ? { ...p, quantity: p.quantity + 1 } : p,
        );
      }
      return [
        ...prev,
        {
          medicineId: m.id,
          medicineName: m.name,
          unit: m.unit,
          quantity: 1,
          unitPrice: m.purchasePrice,
        },
      ];
    });
    setShowResults(false);
    setSearch("");
    toast.success(`Added ${m.name}`);
  };

  const updateQty = (id: string, qty: number) => {
    setCart((prev) =>
      prev.map((p) =>
        p.medicineId === id ? { ...p, quantity: Math.max(1, Math.floor(qty) || 1) } : p,
      ),
    );
  };

  const updatePrice = (id: string, price: number) => {
    setCart((prev) =>
      prev.map((p) =>
        p.medicineId === id ? { ...p, unitPrice: Math.max(0, Number(price.toFixed(2))) } : p,
      ),
    );
  };

  const removeItem = (id: string) => {
    setCart((prev) => prev.filter((p) => p.medicineId !== id));
  };

  const total = useMemo(
    () => Number(cart.reduce((s, p) => s + p.unitPrice * p.quantity, 0).toFixed(2)),
    [cart],
  );

  const createMutation = useMutation({
    mutationFn: async () => {
      const body = {
        supplierId: supplierId || null,
        items: cart.map((p) => ({
          medicineId: p.medicineId,
          quantity: p.quantity,
          unitPrice: p.unitPrice,
        })),
        note: note.trim() || null,
        status,
      };
      const res = await fetch("/api/purchases", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error ?? "Failed to create purchase");
      }
      return json.data;
    },
    onSuccess: () => {
      toast.success(
        status === PURCHASE_STATUS.RECEIVED
          ? "Purchase recorded — stock updated"
          : "Purchase saved as PENDING",
      );
      onSuccess();
      onOpenChange(false);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const canSubmit =
    cart.length > 0 &&
    cart.every((p) => p.quantity >= 1 && p.unitPrice > 0) &&
    !createMutation.isPending;

  const handleSubmit = () => {
    if (cart.length === 0) {
      toast.error("Add at least one item");
      return;
    }
    const badPrice = cart.find((p) => p.unitPrice <= 0);
    if (badPrice) {
      toast.error(`Unit price for "${badPrice.medicineName}" must be > 0`);
      return;
    }
    createMutation.mutate();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <PackagePlus className="h-5 w-5 text-primary" />
            New Purchase
          </DialogTitle>
          <DialogDescription>
            Record a supplier purchase. Mark as &quot;Received&quot; to add items to inventory now.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {/* Supplier + status */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Supplier (optional)</Label>
              <Select value={supplierId} onValueChange={setSupplierId}>
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Select supplier" />
                </SelectTrigger>
                <SelectContent>
                  {suppliers.map((s) => (
                    <SelectItem key={s.id} value={s.id}>
                      {s.name}
                      {s.company ? ` · ${s.company}` : ""}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Status</Label>
              <Select value={status} onValueChange={setStatus}>
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={PURCHASE_STATUS.RECEIVED}>
                    Received (add stock now)
                  </SelectItem>
                  <SelectItem value={PURCHASE_STATUS.PENDING}>
                    Pending (stock added when received)
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Medicine search */}
          <div ref={searchBoxRef} className="relative space-y-1.5">
            <Label>Add medicines</Label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder="Search medicine by name / generic / brand…"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setShowResults(true);
                }}
                onFocus={() => setShowResults(true)}
                className="pl-9"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => {
                    setSearch("");
                    setShowResults(false);
                  }}
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1 text-muted-foreground hover:bg-muted"
                  aria-label="Clear"
                >
                  <X className="h-4 w-4" />
                </button>
              )}

              {showResults && search && (
                <div className="absolute z-30 mt-1 max-h-72 w-full overflow-y-auto rounded-lg border bg-popover shadow-lg">
                  {searching ? (
                    <div className="flex items-center gap-2 p-4 text-sm text-muted-foreground">
                      <Loader2 className="h-4 w-4 animate-spin" /> Searching…
                    </div>
                  ) : !searchResults || searchResults.length === 0 ? (
                    <div className="p-4 text-center text-sm text-muted-foreground">
                      No matching medicines.
                    </div>
                  ) : (
                    <ul className="divide-y">
                      {searchResults.map((m) => (
                        <li key={m.id}>
                          <button
                            type="button"
                            onClick={() => addItem(m)}
                            className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left hover:bg-muted"
                          >
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-sm font-medium text-foreground">
                                {m.name}
                              </p>
                              <p className="truncate text-xs text-muted-foreground">
                                {m.genericName ?? "—"} · {m.unit}
                              </p>
                            </div>
                            <div className="text-right">
                              <p className="text-xs text-muted-foreground">Last cost</p>
                              <p className="text-sm font-semibold text-primary">
                                {formatCurrency(m.purchasePrice)}
                              </p>
                            </div>
                            <Plus className="h-4 w-4 text-primary" />
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Items */}
          <div className="rounded-lg border">
            {cart.length === 0 ? (
              <div className="flex h-32 flex-col items-center justify-center gap-2 text-muted-foreground">
                <Package className="h-6 w-6 opacity-40" />
                <p className="text-sm">No items added yet</p>
              </div>
            ) : (
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b bg-muted/40 text-xs uppercase tracking-wide text-muted-foreground">
                    <th className="px-3 py-2 text-left font-semibold">Medicine</th>
                    <th className="px-3 py-2 text-right font-semibold">Unit Cost</th>
                    <th className="px-3 py-2 text-center font-semibold">Qty</th>
                    <th className="px-3 py-2 text-right font-semibold">Total</th>
                    <th className="px-3 py-2"></th>
                  </tr>
                </thead>
                <tbody>
                  {cart.map((item) => (
                    <tr key={item.medicineId} className="border-b last:border-0">
                      <td className="px-3 py-2">
                        <div className="font-medium text-foreground">{item.medicineName}</div>
                        <div className="text-xs text-muted-foreground">{item.unit}</div>
                      </td>
                      <td className="px-3 py-2 text-right">
                        <Input
                          type="number"
                          min={0}
                          step="0.01"
                          value={item.unitPrice}
                          onChange={(e) => updatePrice(item.medicineId, Number(e.target.value))}
                          className="h-8 w-24 text-right"
                        />
                      </td>
                      <td className="px-3 py-2">
                        <Input
                          type="number"
                          min={1}
                          value={item.quantity}
                          onChange={(e) => updateQty(item.medicineId, Number(e.target.value))}
                          className="h-8 w-16 text-center"
                        />
                      </td>
                      <td className="px-3 py-2 text-right font-medium">
                        {formatCurrency(item.unitPrice * item.quantity)}
                      </td>
                      <td className="px-3 py-2 text-right">
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10"
                          onClick={() => removeItem(item.medicineId)}
                          aria-label="Remove"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="bg-muted/30">
                    <td colSpan={3} className="px-3 py-2 text-right text-sm font-medium">
                      Purchase Total
                    </td>
                    <td className="px-3 py-2 text-right text-base font-bold text-primary">
                      {formatCurrency(total)}
                    </td>
                    <td />
                  </tr>
                </tfoot>
              </table>
            )}
          </div>

          {/* Note */}
          <div className="space-y-1.5">
            <Label htmlFor="po-note">Note (optional)</Label>
            <Textarea
              id="po-note"
              rows={2}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Reference, delivery info, etc."
            />
          </div>

          {/* Status hint */}
          <div
            className={cn(
              "rounded-lg border p-3 text-xs",
              status === PURCHASE_STATUS.RECEIVED
                ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300"
                : "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300",
            )}
          >
            {status === PURCHASE_STATUS.RECEIVED
              ? "Stock will be incremented immediately and supplier balance updated."
              : "Stock will NOT change. Use the 'Receive' action later to add items to inventory."}
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={createMutation.isPending}>
            Cancel
          </Button>
          <Button
            onClick={handleSubmit}
            disabled={!canSubmit}
            className="bg-primary text-primary-foreground hover:bg-primary/90"
          >
            {createMutation.isPending ? (
              <>
                <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                Saving…
              </>
            ) : (
              <>
                <CheckCircle2 className="mr-1.5 h-4 w-4" />
                Save Purchase
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ---------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="text-sm font-medium text-foreground">{value}</p>
    </div>
  );
}

function formatCurrency(n: number): string {
  return formatCurrencyETB(n);
}
