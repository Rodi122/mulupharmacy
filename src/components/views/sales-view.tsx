"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  Search,
  ShoppingCart,
  Plus,
  Minus,
  Trash2,
  Loader2,
  X,
  AlertTriangle,
  CheckCircle2,
  Receipt as ReceiptIcon,
  Banknote,
  CreditCard,
  Smartphone,
} from "lucide-react";

import { useAuthStore } from "@/lib/stores/auth-store";
import { useAppStore } from "@/lib/stores/app-store";
import { PAYMENT_METHODS, PAYMENT_METHOD_LABELS } from "@/lib/constants";
import { PageHeader } from "@/components/app/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  RadioGroup,
  RadioGroupItem,
} from "@/components/ui/radio-group";
import {
  Receipt,
  type ReceiptData,
} from "@/components/app/receipt";
import { cn } from "@/lib/utils";
import { formatCurrency } from "@/lib/format";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface MedicineSearch {
  id: string;
  name: string;
  genericName: string | null;
  brand: string | null;
  unit: string;
  quantity: number;
  sellingPrice: number;
  reorderLevel: number;
  status: string;
}

interface CartItem {
  medicineId: string;
  name: string;
  unit: string;
  unitPrice: number;
  quantity: number;
  availableQty: number;
}

interface SaleItemResponse {
  id: string;
  medicineName: string;
  quantity: number;
  unitPrice: number;
  discount: number;
  total: number;
}

interface SaleResponse {
  id: string;
  invoiceNumber: string;
  createdAt: string;
  customerName: string | null;
  paymentMethod: string;
  status: string;
  subtotal: number;
  discount: number;
  tax: number;
  total: number;
  user?: { id: string; name: string } | null;
  items: SaleItemResponse[];
}

type PaymentMethod = (typeof PAYMENT_METHODS)[keyof typeof PAYMENT_METHODS];

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const PAYMENT_OPTIONS: { value: PaymentMethod; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { value: PAYMENT_METHODS.CASH, label: "Cash", icon: Banknote },
  { value: PAYMENT_METHODS.CARD, label: "Card", icon: CreditCard },
  { value: PAYMENT_METHODS.MOBILE, label: "Mobile", icon: Smartphone },
];

// ---------------------------------------------------------------------------
// Main view
// ---------------------------------------------------------------------------

export function SalesView() {
  const { user } = useAuthStore();
  const { setView } = useAppStore();
  const queryClient = useQueryClient();

  const [search, setSearch] = useState("");
  const [showResults, setShowResults] = useState(false);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [customerName, setCustomerName] = useState("");
  const [discount, setDiscount] = useState(0);
  const [taxPercent, setTaxPercent] = useState(0);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>(PAYMENT_METHODS.CASH);
  const [receipt, setReceipt] = useState<ReceiptData | null>(null);
  const [receiptOpen, setReceiptOpen] = useState(false);

  const searchBoxRef = useRef<HTMLDivElement>(null);

  // Search medicines (debounced via the queryKey + staleTime).
  const { data: searchResults, isLoading: searching } = useQuery<MedicineSearch[]>({
    queryKey: ["medicines", "pos-search", search],
    queryFn: async () => {
      const params = new URLSearchParams({ pageSize: "10" });
      if (search) params.set("search", search);
      params.set("status", "ACTIVE");
      const res = await fetch(`/api/medicines?${params.toString()}`, { cache: "no-store" });
      const json = await res.json();
      if (!json.success) throw new Error(json.error ?? "Failed to search");
      // Only show medicines with stock > 0
      return (json.data.items as MedicineSearch[]).filter((m) => m.quantity > 0);
    },
    enabled: search.length > 0,
    staleTime: 10_000,
  });

  // Close the dropdown when clicking outside it.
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

  // ---------------------------------------------------------------------
  // Cart operations
  // ---------------------------------------------------------------------

  const addToCart = (m: MedicineSearch) => {
    setCart((prev) => {
      const existing = prev.find((p) => p.medicineId === m.id);
      if (existing) {
        if (existing.quantity >= m.quantity) {
          toast.error(`No more "${m.name}" in stock`);
          return prev;
        }
        return prev.map((p) =>
          p.medicineId === m.id ? { ...p, quantity: p.quantity + 1 } : p,
        );
      }
      return [
        ...prev,
        {
          medicineId: m.id,
          name: m.name,
          unit: m.unit,
          unitPrice: m.sellingPrice,
          quantity: 1,
          availableQty: m.quantity,
        },
      ];
    });
    setShowResults(false);
    setSearch("");
    toast.success(`Added ${m.name}`);
  };

  const updateQty = (medicineId: string, qty: number) => {
    setCart((prev) =>
      prev.map((p) => {
        if (p.medicineId !== medicineId) return p;
        const safe = Math.max(1, Math.min(p.availableQty, Math.floor(qty) || 1));
        return { ...p, quantity: safe };
      }),
    );
  };

  const updatePrice = (medicineId: string, price: number) => {
    setCart((prev) =>
      prev.map((p) =>
        p.medicineId === medicineId
          ? { ...p, unitPrice: Math.max(0, Number(price.toFixed(2))) }
          : p,
      ),
    );
  };

  const removeItem = (medicineId: string) => {
    setCart((prev) => prev.filter((p) => p.medicineId !== medicineId));
  };

  const clearCart = () => {
    setCart([]);
    setCustomerName("");
    setDiscount(0);
    setTaxPercent(0);
    setPaymentMethod(PAYMENT_METHODS.CASH);
  };

  // ---------------------------------------------------------------------
  // Totals
  // ---------------------------------------------------------------------

  const totals = useMemo(() => {
    const subtotal = Number(
      cart.reduce((s, p) => s + p.unitPrice * p.quantity, 0).toFixed(2),
    );
    const safeDiscount = Math.max(0, Math.min(discount, subtotal));
    const tax = Number(((subtotal - safeDiscount) * (taxPercent / 100)).toFixed(2));
    const total = Number((subtotal - safeDiscount + tax).toFixed(2));
    return { subtotal, discount: safeDiscount, tax, total };
  }, [cart, discount, taxPercent]);

  const lowStockItems = cart.filter((p) => p.availableQty < 5);

  // ---------------------------------------------------------------------
  // Create sale mutation
  // ---------------------------------------------------------------------

  const checkoutMutation = useMutation({
    mutationFn: async () => {
      const body = {
        items: cart.map((p) => ({
          medicineId: p.medicineId,
          quantity: p.quantity,
          unitPrice: p.unitPrice,
        })),
        customerName: customerName.trim() || null,
        discount: totals.discount,
        tax: totals.tax,
        paymentMethod,
      };
      const res = await fetch("/api/sales", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error ?? "Failed to complete sale");
      }
      return json.data as SaleResponse;
    },
    onSuccess: (sale) => {
      toast.success(`Sale ${sale.invoiceNumber} completed`);
      // Build receipt
      setReceipt({
        invoiceNumber: sale.invoiceNumber,
        createdAt: sale.createdAt,
        cashierName: user?.name ?? "—",
        customerName: sale.customerName,
        items: sale.items.map((it) => ({
          medicineName: it.medicineName,
          quantity: it.quantity,
          unitPrice: it.unitPrice,
          discount: it.discount,
          total: it.total,
        })),
        subtotal: sale.subtotal,
        discount: sale.discount,
        tax: sale.tax,
        total: sale.total,
        paymentMethod: sale.paymentMethod,
        status: sale.status,
      });
      setReceiptOpen(true);
      clearCart();
      // Invalidate caches that depend on stock / sales.
      queryClient.invalidateQueries({ queryKey: ["medicines"] });
      queryClient.invalidateQueries({ queryKey: ["inventory"] });
      queryClient.invalidateQueries({ queryKey: ["sales"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      queryClient.invalidateQueries({ queryKey: ["notifications"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const canCheckout =
    cart.length > 0 &&
    !cart.some((p) => p.quantity < 1 || p.quantity > p.availableQty) &&
    !checkoutMutation.isPending;

  const handleCheckout = () => {
    if (cart.length === 0) {
      toast.error("Cart is empty");
      return;
    }
    const overStock = cart.find((p) => p.quantity > p.availableQty);
    if (overStock) {
      toast.error(`"${overStock.name}" quantity exceeds available stock (${overStock.availableQty})`);
      return;
    }
    checkoutMutation.mutate();
  };

  // ---------------------------------------------------------------------
  // Render
  // ---------------------------------------------------------------------

  return (
    <div className="space-y-6">
      <PageHeader
        title="New Sale"
        subtitle="Process a point-of-sale transaction"
        actions={
          <Button
            variant="outline"
            onClick={() => setView("sales-history")}
          >
            <ReceiptIcon className="mr-1.5 h-4 w-4" />
            Sales History
          </Button>
        }
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3 xl:gap-6">
        {/* LEFT: search + cart (2/3) */}
        <div className="space-y-4 lg:col-span-2">
          {/* Search */}
          <Card>
            <CardContent className="p-4">
              <div ref={searchBoxRef} className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  placeholder="Search medicine by name, generic, brand or barcode…"
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setShowResults(true);
                  }}
                  onFocus={() => setShowResults(true)}
                  className="h-10 pl-9"
                />
                {search && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearch("");
                      setShowResults(false);
                    }}
                    className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1 text-muted-foreground hover:bg-muted"
                    aria-label="Clear search"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}

                {/* Results dropdown */}
                {showResults && search && (
                  <div className="absolute z-30 mt-2 max-h-80 w-full overflow-y-auto rounded-lg border bg-popover shadow-lg">
                    {searching ? (
                      <div className="flex items-center gap-2 p-4 text-sm text-muted-foreground">
                        <Loader2 className="h-4 w-4 animate-spin" /> Searching…
                      </div>
                    ) : !searchResults || searchResults.length === 0 ? (
                      <div className="p-4 text-center text-sm text-muted-foreground">
                        No matching medicines in stock.
                      </div>
                    ) : (
                      <ul className="divide-y">
                        {searchResults.map((m) => (
                          <li key={m.id}>
                            <button
                              type="button"
                              onClick={() => addToCart(m)}
                              className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left hover:bg-muted"
                            >
                              <div className="min-w-0 flex-1">
                                <p className="truncate text-sm font-medium text-foreground">
                                  {m.name}
                                </p>
                                <p className="truncate text-xs text-muted-foreground">
                                  {[m.genericName, m.brand].filter(Boolean).join(" · ") || "—"}
                                </p>
                              </div>
                              <div className="flex items-center gap-3 text-right">
                                <div>
                                  <p className="text-xs text-muted-foreground">Stock</p>
                                  <p className={cn(
                                    "text-sm font-medium",
                                    m.quantity < 5 ? "text-amber-600" : "text-foreground",
                                  )}>
                                    {m.quantity} {m.unit}
                                  </p>
                                </div>
                                <div>
                                  <p className="text-xs text-muted-foreground">Price</p>
                                  <p className="text-sm font-semibold text-primary">
                                    {formatCurrency(m.sellingPrice)}
                                  </p>
                                </div>
                                <Plus className="h-4 w-4 text-primary" />
                              </div>
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              </div>
            </CardContent>
          </Card>

          {/* Cart */}
          <Card>
            <CardContent className="p-0">
              <div className="flex items-center justify-between border-b px-4 py-3">
                <div className="flex items-center gap-2">
                  <ShoppingCart className="h-4 w-4 text-primary" />
                  <h2 className="text-sm font-semibold">Cart</h2>
                  <Badge variant="outline" className="border-transparent bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300">
                    {cart.length} item{cart.length === 1 ? "" : "s"}
                  </Badge>
                </div>
                {cart.length > 0 && (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="text-rose-600 hover:bg-rose-50 hover:text-rose-700 dark:hover:bg-rose-500/10"
                    onClick={clearCart}
                  >
                    <Trash2 className="mr-1 h-3.5 w-3.5" />
                    Clear
                  </Button>
                )}
              </div>

              {cart.length === 0 ? (
                <div className="flex h-48 flex-col items-center justify-center gap-2 text-muted-foreground">
                  <ShoppingCart className="h-8 w-8 opacity-40" />
                  <p className="text-sm">Scan or search medicines to start a sale</p>
                </div>
              ) : (
                <>
                  {/* Cart items table — desktop view */}
                  <div className="hidden overflow-x-auto md:block">
                    <CartTable
                      cart={cart}
                      onQty={updateQty}
                      onPrice={updatePrice}
                      onRemove={removeItem}
                    />
                  </div>

                  {/* Cart items — mobile cards */}
                  <div className="divide-y md:hidden">
                    {cart.map((item) => (
                      <CartRowMobile
                        key={item.medicineId}
                        item={item}
                        onQty={(q) => updateQty(item.medicineId, q)}
                        onPrice={(p) => updatePrice(item.medicineId, p)}
                        onRemove={() => removeItem(item.medicineId)}
                      />
                    ))}
                  </div>

                  {/* Cart totals summary */}
                  <div className="border-t bg-muted/30 p-4">
                    <div className="ml-auto max-w-sm space-y-1.5 text-sm">
                      <SummaryRow label="Subtotal" value={formatCurrency(totals.subtotal)} />
                      <div className="flex items-center justify-between gap-2">
                        <Label htmlFor="discount" className="text-muted-foreground">Discount (ETB)</Label>
                        <Input
                          id="discount"
                          type="number"
                          min={0}
                          step="0.01"
                          value={discount || ""}
                          onChange={(e) => setDiscount(Math.max(0, Number(e.target.value)))}
                          className="h-8 w-28 text-right"
                          placeholder="0.00"
                        />
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <Label htmlFor="tax" className="text-muted-foreground">Tax (%)</Label>
                        <Input
                          id="tax"
                          type="number"
                          min={0}
                          step="0.01"
                          value={taxPercent || ""}
                          onChange={(e) => setTaxPercent(Math.max(0, Number(e.target.value)))}
                          className="h-8 w-28 text-right"
                          placeholder="0"
                        />
                      </div>
                      <SummaryRow label="Tax amount" value={formatCurrency(totals.tax)} muted />
                      <Separator className="my-1" />
                      <div className="flex items-center justify-between text-base font-semibold">
                        <span>Total</span>
                        <span className="text-primary">{formatCurrency(totals.total)}</span>
                      </div>
                    </div>
                  </div>
                </>
              )}
            </CardContent>
          </Card>
        </div>

        {/* RIGHT: checkout (1/3) */}
        <div className="lg:col-span-1">
          <Card className="lg:sticky lg:top-20">
            <CardContent className="space-y-4 p-5">
              <div>
                <h2 className="text-sm font-semibold">Checkout</h2>
                <p className="text-xs text-muted-foreground">Confirm customer + payment, then complete.</p>
              </div>

              {/* Customer */}
              <div className="space-y-1.5">
                <Label htmlFor="customer">Customer name (optional)</Label>
                <Input
                  id="customer"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Walk-in customer"
                  className="h-9"
                />
              </div>

              {/* Payment method */}
              <div className="space-y-2">
                <Label>Payment method</Label>
                <RadioGroup
                  value={paymentMethod}
                  onValueChange={(v) => setPaymentMethod(v as PaymentMethod)}
                  className="grid grid-cols-3 gap-2"
                >
                  {PAYMENT_OPTIONS.map((opt) => {
                    const active = paymentMethod === opt.value;
                    const Icon = opt.icon;
                    return (
                      <label
                        key={opt.value}
                        htmlFor={`pm-${opt.value}`}
                        className={cn(
                          "flex cursor-pointer flex-col items-center gap-1 rounded-lg border px-2 py-3 text-center text-xs transition-colors",
                          active
                            ? "border-primary bg-primary/10 text-primary"
                            : "border-border hover:bg-muted",
                        )}
                      >
                        <RadioGroupItem id={`pm-${opt.value}`} value={opt.value} className="sr-only" />
                        <Icon className="h-4 w-4" />
                        <span className="font-medium">{opt.label}</span>
                      </label>
                    );
                  })}
                </RadioGroup>
              </div>

              <Separator />

              {/* Order summary */}
              <div className="space-y-1.5 text-sm">
                <SummaryRow label={`Subtotal (${cart.length} item${cart.length === 1 ? "" : "s"})`} value={formatCurrency(totals.subtotal)} />
                {totals.discount > 0 && (
                  <SummaryRow label="Discount" value={`- ${formatCurrency(totals.discount)}`} muted />
                )}
                {totals.tax > 0 && (
                  <SummaryRow label="Tax" value={formatCurrency(totals.tax)} muted />
                )}
                <Separator className="my-1" />
                <div className="flex items-center justify-between text-xl font-bold">
                  <span>Total</span>
                  <span className="text-primary">{formatCurrency(totals.total)}</span>
                </div>
              </div>

              {/* Low-stock warning */}
              {lowStockItems.length > 0 && (
                <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  <div>
                    <p className="font-medium">Low stock warning</p>
                    <p className="mt-0.5">
                      {lowStockItems.map((i) => i.name).join(", ")} — restock soon.
                    </p>
                  </div>
                </div>
              )}

              <Button
                onClick={handleCheckout}
                disabled={!canCheckout}
                className="h-11 w-full bg-primary text-primary-foreground text-base hover:bg-primary/90 disabled:opacity-50"
              >
                {checkoutMutation.isPending ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Processing…
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="mr-2 h-4 w-4" />
                    Complete Sale
                  </>
                )}
              </Button>

              <p className="text-center text-[11px] text-muted-foreground">
                Cashier: {user?.name ?? "—"}
              </p>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Receipt dialog */}
      <Dialog open={receiptOpen} onOpenChange={setReceiptOpen}>
        <DialogContent className="sm:max-w-[380px]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-emerald-700">
              <CheckCircle2 className="h-5 w-5" />
              Sale Completed
            </DialogTitle>
            <DialogDescription>
              The sale was recorded successfully. Print or close to continue.
            </DialogDescription>
          </DialogHeader>
          {receipt && (
            <Receipt
              data={receipt}
              footerNote={`Served by ${user?.name ?? "—"}`}
            />
          )}
          <div className="flex gap-2">
            <Button
              variant="outline"
              className="flex-1"
              onClick={() => setReceiptOpen(false)}
            >
              New Sale
            </Button>
            <Button
              className="flex-1 bg-primary text-primary-foreground hover:bg-primary/90"
              onClick={() => window.print()}
            >
              <ReceiptIcon className="mr-1.5 h-4 w-4" />
              Print
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Cart table (desktop)
// ---------------------------------------------------------------------------

interface CartTableProps {
  cart: CartItem[];
  onQty: (id: string, qty: number) => void;
  onPrice: (id: string, price: number) => void;
  onRemove: (id: string) => void;
}

function CartTable({ cart, onQty, onPrice, onRemove }: CartTableProps) {
  return (
    <table className="w-full text-sm">
      <thead>
        <tr className="border-b bg-muted/40 text-xs uppercase tracking-wide text-muted-foreground">
          <th className="px-4 py-2 text-left font-semibold">Medicine</th>
          <th className="px-4 py-2 text-right font-semibold">Price</th>
          <th className="px-4 py-2 text-center font-semibold">Quantity</th>
          <th className="px-4 py-2 text-right font-semibold">Subtotal</th>
          <th className="px-4 py-2 text-right font-semibold"></th>
        </tr>
      </thead>
      <tbody>
        {cart.map((item) => {
          const overStock = item.quantity > item.availableQty;
          return (
            <tr key={item.medicineId} className="border-b last:border-0 hover:bg-muted/20">
              <td className="px-4 py-3">
                <div className="font-medium text-foreground">{item.name}</div>
                <div className="text-xs text-muted-foreground">
                  {item.unit} · {item.availableQty} in stock
                </div>
              </td>
              <td className="px-4 py-3 text-right">
                <Input
                  type="number"
                  min={0}
                  step="0.01"
                  value={item.unitPrice}
                  onChange={(e) => onPrice(item.medicineId, Number(e.target.value))}
                  className="h-8 w-24 text-right"
                />
              </td>
              <td className="px-4 py-3">
                <div className="flex items-center justify-center gap-1">
                  <Button
                    variant="outline"
                    size="icon"
                    className="h-7 w-7"
                    onClick={() => onQty(item.medicineId, item.quantity - 1)}
                    disabled={item.quantity <= 1}
                    aria-label="Decrease quantity"
                  >
                    <Minus className="h-3 w-3" />
                  </Button>
                  <Input
                    type="number"
                    min={1}
                    max={item.availableQty}
                    value={item.quantity}
                    onChange={(e) => onQty(item.medicineId, Number(e.target.value))}
                    className={cn(
                      "h-8 w-16 text-center",
                      overStock && "border-rose-500 text-rose-600 focus-visible:ring-rose-500",
                    )}
                  />
                  <Button
                    variant="outline"
                    size="icon"
                    className="h-7 w-7"
                    onClick={() => onQty(item.medicineId, item.quantity + 1)}
                    disabled={item.quantity >= item.availableQty}
                    aria-label="Increase quantity"
                  >
                    <Plus className="h-3 w-3" />
                  </Button>
                </div>
                {overStock && (
                  <p className="mt-1 text-center text-[11px] text-rose-600">Exceeds stock</p>
                )}
              </td>
              <td className="px-4 py-3 text-right font-semibold">
                {formatCurrency(item.unitPrice * item.quantity)}
              </td>
              <td className="px-4 py-3 text-right">
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7 text-rose-600 hover:bg-rose-50 hover:text-rose-700 dark:hover:bg-rose-500/10"
                  onClick={() => onRemove(item.medicineId)}
                  aria-label="Remove item"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

// ---------------------------------------------------------------------------
// Cart row (mobile)
// ---------------------------------------------------------------------------

function CartRowMobile({
  item,
  onQty,
  onPrice,
  onRemove,
}: {
  item: CartItem;
  onQty: (q: number) => void;
  onPrice: (p: number) => void;
  onRemove: () => void;
}) {
  const overStock = item.quantity > item.availableQty;
  return (
    <div className="p-4">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-sm font-medium text-foreground">{item.name}</p>
          <p className="text-xs text-muted-foreground">
            {item.unit} · {item.availableQty} in stock
          </p>
        </div>
        <Button
          variant="ghost"
          size="icon"
          className="h-7 w-7 shrink-0 text-rose-600"
          onClick={onRemove}
          aria-label="Remove item"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </Button>
      </div>
      <div className="mt-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1">
          <span className="text-xs text-muted-foreground">ETB</span>
          <Input
            type="number"
            min={0}
            step="0.01"
            value={item.unitPrice}
            onChange={(e) => onPrice(Number(e.target.value))}
            className="h-8 w-20 text-right"
          />
          <span className="text-xs text-muted-foreground">/ {item.unit}</span>
        </div>
        <div className="flex items-center gap-1">
          <Button
            variant="outline"
            size="icon"
            className="h-7 w-7"
            onClick={() => onQty(item.quantity - 1)}
            disabled={item.quantity <= 1}
            aria-label="Decrease"
          >
            <Minus className="h-3 w-3" />
          </Button>
          <Input
            type="number"
            min={1}
            max={item.availableQty}
            value={item.quantity}
            onChange={(e) => onQty(Number(e.target.value))}
            className={cn(
              "h-8 w-14 text-center",
              overStock && "border-rose-500 text-rose-600",
            )}
          />
          <Button
            variant="outline"
            size="icon"
            className="h-7 w-7"
            onClick={() => onQty(item.quantity + 1)}
            disabled={item.quantity >= item.availableQty}
            aria-label="Increase"
          >
            <Plus className="h-3 w-3" />
          </Button>
        </div>
      </div>
      <div className="mt-2 flex items-center justify-between text-sm">
        {overStock ? (
          <span className="text-[11px] text-rose-600">Exceeds available stock</span>
        ) : (
          <span />
        )}
        <span className="font-semibold">{formatCurrency(item.unitPrice * item.quantity)}</span>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Small shared helpers
// ---------------------------------------------------------------------------

function SummaryRow({ label, value, muted }: { label: string; value: string; muted?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <span className={muted ? "text-muted-foreground" : "text-foreground"}>{label}</span>
      <span className={muted ? "text-muted-foreground" : "font-medium"}>{value}</span>
    </div>
  );
}
