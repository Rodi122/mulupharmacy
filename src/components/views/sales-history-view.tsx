"use client";

import { useMemo, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { format } from "date-fns";
import {
  History,
  Receipt as ReceiptIcon,
  RotateCcw,
  Eye,
  Loader2,
  Banknote,
  CreditCard,
  Smartphone,
  TrendingUp,
  ShoppingCart,
  CalendarDays,
  CalendarRange,
} from "lucide-react";

import { useAuthStore } from "@/lib/stores/auth-store";
import { useAppStore } from "@/lib/stores/app-store";
import { PAYMENT_METHODS, PAYMENT_METHOD_LABELS, SALE_STATUS } from "@/lib/constants";
import { PageHeader } from "@/components/app/page-header";
import { StatCard } from "@/components/app/stat-card";
import { StatusBadge } from "@/components/app/status-badge";
import { ConfirmDialog } from "@/components/app/confirm-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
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
import {
  Receipt,
  type ReceiptData,
} from "@/components/app/receipt";
import { cn } from "@/lib/utils";
import { formatCurrency } from "@/lib/format";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface SaleListItem {
  id: string;
  invoiceNumber: string;
  createdAt: string;
  customerName: string | null;
  total: number;
  paymentMethod: string;
  status: string;
  user: { id: string; name: string } | null;
  _count: { items: number };
}

interface SaleDetailItem {
  id: string;
  medicineName: string;
  quantity: number;
  unitPrice: number;
  discount: number;
  total: number;
}

interface SaleDetail extends SaleListItem {
  subtotal: number;
  discount: number;
  tax: number;
  items: SaleDetailItem[];
}

interface SalesResponse {
  items: SaleListItem[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

interface SalesSummary {
  todayCount: number;
  todayTotal: number;
  weekTotal: number;
  monthTotal: number;
  allTimeTotal: number;
  allTimeCount: number;
}

interface SalesApiResponse {
  items: SalesResponse;
  summary: SalesSummary;
}

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const PAYMENT_FILTER_OPTIONS = [
  { value: "ALL", label: "All Payments" },
  { value: PAYMENT_METHODS.CASH, label: PAYMENT_METHOD_LABELS.CASH },
  { value: PAYMENT_METHODS.CARD, label: PAYMENT_METHOD_LABELS.CARD },
  { value: PAYMENT_METHODS.MOBILE, label: PAYMENT_METHOD_LABELS.MOBILE },
];

const STATUS_FILTER_OPTIONS = [
  { value: "ALL", label: "All Status" },
  { value: SALE_STATUS.COMPLETED, label: "Completed" },
  { value: SALE_STATUS.RETURNED, label: "Returned" },
  { value: SALE_STATUS.REFUNDED, label: "Refunded" },
];

const PAYMENT_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  CASH: Banknote,
  CARD: CreditCard,
  MOBILE: Smartphone,
};

// ---------------------------------------------------------------------------
// Main view
// ---------------------------------------------------------------------------

export function SalesHistoryView() {
  const { user } = useAuthStore();
  const { setView } = useAppStore();
  const isOwner = user?.role === "OWNER";
  const queryClient = useQueryClient();

  const [search, setSearch] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [paymentFilter, setPaymentFilter] = useState<string>("ALL");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [page, setPage] = useState(1);
  const pageSize = 10;

  const [detailOpen, setDetailOpen] = useState(false);
  const [activeSale, setActiveSale] = useState<SaleDetail | null>(null);
  const [returnTarget, setReturnTarget] = useState<SaleListItem | null>(null);

  const queryKey = useMemo(
    () => [
      "sales",
      "list",
      { search, dateFrom, dateTo, paymentFilter, statusFilter, page },
    ],
    [search, dateFrom, dateTo, paymentFilter, statusFilter, page],
  );

  const { data, isLoading } = useQuery<SalesApiResponse>({
    queryKey,
    queryFn: async () => {
      const params = new URLSearchParams({
        pageSize: String(pageSize),
        page: String(page),
      });
      if (search) params.set("search", search);
      if (dateFrom) params.set("dateFrom", dateFrom);
      if (dateTo) params.set("dateTo", dateTo);
      if (paymentFilter !== "ALL") params.set("paymentMethod", paymentFilter);
      if (statusFilter !== "ALL") params.set("status", statusFilter);
      const res = await fetch(`/api/sales?${params.toString()}`, { cache: "no-store" });
      const json = await res.json();
      if (!json.success) throw new Error(json.error ?? "Failed to load sales");
      return json.data as SalesApiResponse;
    },
  });

  const list = data?.items;
  const summary = data?.summary;

  const openDetail = async (sale: SaleListItem) => {
    try {
      const res = await fetch(`/api/sales/${sale.id}`, { cache: "no-store" });
      const json = await res.json();
      if (!json.success) throw new Error(json.error ?? "Failed to load sale");
      setActiveSale(json.data as SaleDetail);
      setDetailOpen(true);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to load sale");
    }
  };

  const returnMutation = useMutation({
    mutationFn: async (id: string) => {
      const res = await fetch(`/api/sales/${id}/return`, { method: "POST" });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error ?? "Failed to process return");
      }
      return json.data;
    },
    onSuccess: () => {
      toast.success("Sale returned — stock restored");
      queryClient.invalidateQueries({ queryKey: ["sales"] });
      queryClient.invalidateQueries({ queryKey: ["medicines"] });
      queryClient.invalidateQueries({ queryKey: ["inventory"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      setReturnTarget(null);
      setDetailOpen(false);
      setActiveSale(null);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  // ---------------------------------------------------------------------
  // Render
  // ---------------------------------------------------------------------

  return (
    <div className="space-y-6">
      <PageHeader
        title="Sales History"
        subtitle="Browse, filter and refund past sales"
        actions={
          <Button
            onClick={() => setView("sales")}
            className="bg-primary text-primary-foreground hover:bg-primary/90"
          >
            <ReceiptIcon className="mr-1.5 h-4 w-4" />
            New Sale
          </Button>
        }
      />

      {/* Stats */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Today's Sales"
          value={summary ? `${summary.todayCount}` : "—"}
          subtitle={summary ? `${formatCurrency(summary.todayTotal)} total` : "Loading…"}
          icon={ShoppingCart}
          iconClassName="bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300"
        />
        <StatCard
          label="This Week"
          value={summary ? formatCurrency(summary.weekTotal) : "—"}
          subtitle="Sales total"
          icon={CalendarRange}
          iconClassName="bg-sky-100 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300"
        />
        <StatCard
          label="This Month"
          value={summary ? formatCurrency(summary.monthTotal) : "—"}
          subtitle="Sales total"
          icon={CalendarDays}
          iconClassName="bg-violet-100 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300"
        />
        <StatCard
          label="All Time"
          value={summary ? formatCurrency(summary.allTimeTotal) : "—"}
          subtitle={summary ? `${summary.allTimeCount} sale(s)` : "Loading…"}
          icon={TrendingUp}
          iconClassName="bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300"
        />
      </div>

      {/* Filters */}
      <Card>
        <CardContent className="p-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <div className="lg:col-span-1">
              <Input
                placeholder="Search invoice / customer…"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                className="h-9"
              />
            </div>
            <div>
              <Label className="sr-only" htmlFor="from">From</Label>
              <Input
                id="from"
                type="date"
                value={dateFrom}
                onChange={(e) => {
                  setDateFrom(e.target.value);
                  setPage(1);
                }}
                className="h-9"
              />
            </div>
            <div>
              <Label className="sr-only" htmlFor="to">To</Label>
              <Input
                id="to"
                type="date"
                value={dateTo}
                onChange={(e) => {
                  setDateTo(e.target.value);
                  setPage(1);
                }}
                className="h-9"
              />
            </div>
            <Select
              value={paymentFilter}
              onValueChange={(v) => {
                setPaymentFilter(v);
                setPage(1);
              }}
            >
              <SelectTrigger className="h-9 w-full">
                <SelectValue placeholder="All Payments" />
              </SelectTrigger>
              <SelectContent>
                {PAYMENT_FILTER_OPTIONS.map((o) => (
                  <SelectItem key={o.value} value={o.value}>
                    {o.label}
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
            <SalesTable
              items={list.items}
              isOwner={isOwner}
              onView={openDetail}
              onReturn={(s) => setReturnTarget(s)}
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

      {/* Detail sheet */}
      <Sheet open={detailOpen} onOpenChange={setDetailOpen}>
        <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-md">
          <SheetHeader>
            <SheetTitle className="flex items-center gap-2">
              <ReceiptIcon className="h-4 w-4 text-primary" />
              {activeSale?.invoiceNumber ?? "Sale detail"}
            </SheetTitle>
            <SheetDescription>
              Full sale details and printable receipt.
            </SheetDescription>
          </SheetHeader>

          {activeSale && (
            <div className="space-y-4 p-4">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <StatusBadge status={activeSale.status} />
                <Badge variant="outline" className="border-transparent">
                  {PAYMENT_METHOD_LABELS[activeSale.paymentMethod as keyof typeof PAYMENT_METHOD_LABELS] ?? activeSale.paymentMethod}
                </Badge>
                <span className="text-muted-foreground">
                  {format(new Date(activeSale.createdAt), "MMM d, yyyy · hh:mm a")}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3 text-sm">
                <InfoRow label="Cashier" value={activeSale.user?.name ?? "—"} />
                <InfoRow label="Customer" value={activeSale.customerName ?? "Walk-in"} />
                <InfoRow label="Items" value={`${activeSale.items.length}`} />
                <InfoRow label="Payment" value={PAYMENT_METHOD_LABELS[activeSale.paymentMethod as keyof typeof PAYMENT_METHOD_LABELS] ?? activeSale.paymentMethod} />
              </div>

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
                        <th className="px-3 py-2 text-right font-semibold">Price</th>
                        <th className="px-3 py-2 text-right font-semibold">Total</th>
                      </tr>
                    </thead>
                    <tbody>
                      {activeSale.items.map((it) => (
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

              <div className="space-y-1 rounded-lg bg-muted/30 p-3 text-sm">
                <Row label="Subtotal" value={formatCurrency(activeSale.subtotal)} />
                {activeSale.discount > 0 && (
                  <Row label="Discount" value={`- ${formatCurrency(activeSale.discount)}`} muted />
                )}
                {activeSale.tax > 0 && (
                  <Row label="Tax" value={formatCurrency(activeSale.tax)} muted />
                )}
                <Separator className="my-1" />
                <div className="flex items-center justify-between text-base font-bold">
                  <span>Total</span>
                  <span className="text-primary">{formatCurrency(activeSale.total)}</span>
                </div>
              </div>

              {activeSale.status === SALE_STATUS.COMPLETED && isOwner && (
                <Button
                  variant="outline"
                  className="w-full border-amber-300 text-amber-700 hover:bg-amber-50 dark:border-amber-500/30 dark:text-amber-300 dark:hover:bg-amber-500/10"
                  onClick={() => {
                    setReturnTarget(activeSale);
                    setDetailOpen(false);
                  }}
                >
                  <RotateCcw className="mr-1.5 h-4 w-4" />
                  Process Return / Refund
                </Button>
              )}
              {activeSale.status === SALE_STATUS.COMPLETED && !isOwner && (
                <p className="rounded-lg border border-amber-200 bg-amber-50 p-2 text-center text-xs text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300">
                  Only the Owner can process returns and refunds.
                </p>
              )}

              <Separator />

              <Receipt
                data={saleToReceipt(activeSale, user?.name)}
                footerNote={`Served by ${activeSale.user?.name ?? "—"}`}
              />

              <Button
                className="w-full bg-primary text-primary-foreground hover:bg-primary/90"
                onClick={() => window.print()}
              >
                <ReceiptIcon className="mr-1.5 h-4 w-4" />
                Print Receipt
              </Button>
            </div>
          )}
        </SheetContent>
      </Sheet>

      {/* Return confirm */}
      <ConfirmDialog
        open={!!returnTarget}
        onOpenChange={(o) => !o && setReturnTarget(null)}
        title="Process return?"
        description={
          returnTarget
            ? `Returning "${returnTarget.invoiceNumber}" will restore stock for all items and mark this sale as RETURNED. This action cannot be undone.`
            : ""
        }
        confirmLabel="Confirm return"
        destructive
        loading={returnMutation.isPending}
        onConfirm={() => returnTarget && returnMutation.mutate(returnTarget.id)}
      />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Table
// ---------------------------------------------------------------------------

interface SalesTableProps {
  items: SaleListItem[];
  isOwner: boolean;
  onView: (sale: SaleListItem) => void;
  onReturn: (sale: SaleListItem) => void;
}

function SalesTable({ items, isOwner, onView, onReturn }: SalesTableProps) {
  if (items.length === 0) {
    return (
      <div className="flex h-40 flex-col items-center justify-center gap-2 text-muted-foreground">
        <History className="h-7 w-7 opacity-40" />
        <p className="text-sm">No sales found.</p>
      </div>
    );
  }

  return (
    <div className="overflow-x-auto">
      <Table>
        <TableHeader>
          <TableRow className="bg-muted/40">
            <TableHead className="text-xs font-semibold uppercase tracking-wide">Invoice</TableHead>
            <TableHead className="text-xs font-semibold uppercase tracking-wide">Date / Time</TableHead>
            <TableHead className="text-xs font-semibold uppercase tracking-wide">Customer</TableHead>
            <TableHead className="text-center text-xs font-semibold uppercase tracking-wide">Items</TableHead>
            <TableHead className="text-right text-xs font-semibold uppercase tracking-wide">Total</TableHead>
            <TableHead className="text-xs font-semibold uppercase tracking-wide">Payment</TableHead>
            <TableHead className="text-xs font-semibold uppercase tracking-wide">Status</TableHead>
            <TableHead className="text-xs font-semibold uppercase tracking-wide">Cashier</TableHead>
            <TableHead className="text-right text-xs font-semibold uppercase tracking-wide">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {items.map((s) => {
            const PayIcon = PAYMENT_ICONS[s.paymentMethod];
            const canReturn = isOwner && s.status === SALE_STATUS.COMPLETED;
            return (
              <TableRow key={s.id} className="hover:bg-muted/30">
                <TableCell>
                  <button
                    onClick={() => onView(s)}
                    className="font-mono text-sm font-semibold text-primary hover:underline"
                  >
                    {s.invoiceNumber}
                  </button>
                </TableCell>
                <TableCell className="whitespace-nowrap text-sm text-muted-foreground">
                  {format(new Date(s.createdAt), "MMM d, yyyy")}
                  <br />
                  <span className="text-xs">{format(new Date(s.createdAt), "hh:mm a")}</span>
                </TableCell>
                <TableCell className="text-sm">
                  {s.customerName ?? <span className="text-muted-foreground">Walk-in</span>}
                </TableCell>
                <TableCell className="text-center text-sm">
                  <Badge variant="outline" className="border-transparent bg-muted text-muted-foreground">
                    {s._count.items}
                  </Badge>
                </TableCell>
                <TableCell className="text-right text-sm font-semibold">
                  {formatCurrency(s.total)}
                </TableCell>
                <TableCell>
                  <StatusBadge status={s.paymentMethod} />
                </TableCell>
                <TableCell>
                  <StatusBadge status={s.status} />
                </TableCell>
                <TableCell className="text-sm text-muted-foreground">
                  {s.user?.name ?? "—"}
                </TableCell>
                <TableCell>
                  <div className="flex items-center justify-end gap-1">
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8"
                      onClick={() => onView(s)}
                      aria-label="View"
                    >
                      <Eye className="h-4 w-4" />
                    </Button>
                    {canReturn && (
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-amber-600 hover:bg-amber-50 hover:text-amber-700 dark:hover:bg-amber-500/10"
                        onClick={() => onReturn(s)}
                        aria-label="Process return"
                        title="Process return / refund"
                      >
                        <RotateCcw className="h-4 w-4" />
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
  );
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="text-sm font-medium text-foreground">{value}</p>
    </div>
  );
}

function Row({ label, value, muted }: { label: string; value: string; muted?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <span className={muted ? "text-muted-foreground" : ""}>{label}</span>
      <span className={muted ? "text-muted-foreground" : "font-medium"}>{value}</span>
    </div>
  );
}

function saleToReceipt(s: SaleDetail, cashierName?: string): ReceiptData {
  return {
    invoiceNumber: s.invoiceNumber,
    createdAt: s.createdAt,
    cashierName: s.user?.name ?? cashierName ?? "—",
    customerName: s.customerName,
    items: s.items.map((it) => ({
      medicineName: it.medicineName,
      quantity: it.quantity,
      unitPrice: it.unitPrice,
      discount: it.discount,
      total: it.total,
    })),
    subtotal: s.subtotal,
    discount: s.discount,
    tax: s.tax,
    total: s.total,
    paymentMethod: s.paymentMethod,
    status: s.status,
  };
}
