"use client";

import { useMemo, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { format, formatDistanceToNow, parseISO } from "date-fns";
import {
  Truck,
  Plus,
  Pencil,
  Trash2,
  Eye,
  Loader2,
  Phone,
  Mail,
  MapPin,
  Wallet,
  Package,
  ShoppingCart,
} from "lucide-react";

import { useAuthStore } from "@/lib/stores/auth-store";
import { PageHeader } from "@/components/app/page-header";
import { StatCard } from "@/components/app/stat-card";
import { StatusBadge } from "@/components/app/status-badge";
import { ConfirmDialog } from "@/components/app/confirm-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Separator } from "@/components/ui/separator";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
import { formatCurrency } from "@/lib/format";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface Supplier {
  id: string;
  name: string;
  company: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  notes: string | null;
  outstandingBalance: number;
  createdAt: string;
  _count: { medicines: number; purchases: number };
}

interface SupplierDetail {
  id: string;
  name: string;
  company: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  notes: string | null;
  outstandingBalance: number;
  createdAt: string;
  medicines: {
    id: string;
    name: string;
    genericName: string | null;
    brand: string | null;
    quantity: number;
    status: string;
  }[];
  purchases: {
    id: string;
    invoiceNumber: string;
    total: number;
    status: string;
    createdAt: string;
  }[];
  _count: { medicines: number; purchases: number };
}

// ---------------------------------------------------------------------------
// Schema
// ---------------------------------------------------------------------------

const SupplierSchema = z.object({
  name: z.string().min(1, "Name is required"),
  company: z.string().optional().nullable(),
  phone: z.string().optional().nullable(),
  email: z
    .string()
    .email("Invalid email")
    .optional()
    .or(z.literal(""))
    .nullable(),
  address: z.string().optional().nullable(),
  notes: z.string().optional().nullable(),
});

type SupplierFormValues = z.infer<typeof SupplierSchema>;

const DEFAULT_FORM: SupplierFormValues = {
  name: "",
  company: "",
  phone: "",
  email: "",
  address: "",
  notes: "",
};

// ---------------------------------------------------------------------------
// Main view
// ---------------------------------------------------------------------------

export function SuppliersView() {
  const { user } = useAuthStore();
  const isOwner = user?.role === "OWNER";
  const queryClient = useQueryClient();

  const [search, setSearch] = useState("");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Supplier | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Supplier | null>(null);
  const [viewTargetId, setViewTargetId] = useState<string | null>(null);

  const { data, isLoading } = useQuery<Supplier[]>({
    queryKey: ["suppliers", "list"],
    queryFn: async () => {
      const res = await fetch("/api/suppliers", { cache: "no-store" });
      const json = await res.json();
      if (!json.success) throw new Error(json.error ?? "Failed to load");
      return json.data as Supplier[];
    },
  });

  const { data: viewDetail } = useQuery<SupplierDetail>({
    queryKey: ["suppliers", "detail", viewTargetId],
    queryFn: async () => {
      const res = await fetch(`/api/suppliers/${viewTargetId}`, { cache: "no-store" });
      const json = await res.json();
      if (!json.success) throw new Error(json.error ?? "Failed to load");
      return json.data as SupplierDetail;
    },
    enabled: !!viewTargetId,
  });

  const filtered = useMemo(() => {
    if (!data) return [];
    const q = search.trim().toLowerCase();
    if (!q) return data;
    return data.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        (s.company ?? "").toLowerCase().includes(q) ||
        (s.phone ?? "").toLowerCase().includes(q) ||
        (s.email ?? "").toLowerCase().includes(q),
    );
  }, [data, search]);

  const stats = useMemo(() => {
    if (!data) return { total: 0, balance: 0, products: 0 };
    return {
      total: data.length,
      balance: data.reduce((sum, s) => sum + (s.outstandingBalance ?? 0), 0),
      products: data.reduce((sum, s) => sum + s._count.medicines, 0),
    };
  }, [data]);

  const createMutation = useMutation({
    mutationFn: async (values: SupplierFormValues) => {
      const res = await fetch("/api/suppliers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error ?? "Failed to create");
      return json.data;
    },
    onSuccess: () => {
      toast.success("Supplier created");
      queryClient.invalidateQueries({ queryKey: ["suppliers"] });
      setDialogOpen(false);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const updateMutation = useMutation({
    mutationFn: async ({ id, values }: { id: string; values: SupplierFormValues }) => {
      const res = await fetch(`/api/suppliers/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error ?? "Failed to update");
      return json.data;
    },
    onSuccess: () => {
      toast.success("Supplier updated");
      queryClient.invalidateQueries({ queryKey: ["suppliers"] });
      setDialogOpen(false);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const res = await fetch(`/api/suppliers/${id}`, { method: "DELETE" });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error ?? "Failed to delete");
      return json.data;
    },
    onSuccess: () => {
      toast.success("Supplier deleted");
      queryClient.invalidateQueries({ queryKey: ["suppliers"] });
      setDeleteTarget(null);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const openCreate = () => {
    setEditing(null);
    setDialogOpen(true);
  };
  const openEdit = (s: Supplier) => {
    setEditing(s);
    setDialogOpen(true);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Suppliers"
        subtitle="Manage your supplier directory"
        actions={
          <Button onClick={openCreate} className="bg-primary text-primary-foreground hover:bg-primary/90">
            <Plus className="mr-1.5 h-4 w-4" />
            Add Supplier
          </Button>
        }
      />

      {/* Stats */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard label="Total Suppliers" value={stats.total} icon={Truck} iconClassName="bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300" />
        <StatCard
          label="Outstanding Balance"
          value={formatCurrency(stats.balance)}
          icon={Wallet}
          iconClassName="bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300"
        />
        <StatCard
          label="Products Supplied"
          value={stats.products}
          icon={Package}
          iconClassName="bg-sky-100 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300"
        />
      </div>

      <Card>
        <CardContent className="p-4">
          <Input
            placeholder="Search suppliers..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="h-9 sm:max-w-xs"
          />
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-0">
          {isLoading || !data ? (
            <div className="space-y-2 p-4">
              {Array.from({ length: 6 }).map((_, i) => (
                <Skeleton key={i} className="h-12 w-full" />
              ))}
            </div>
          ) : filtered.length === 0 ? (
            <div className="flex h-40 flex-col items-center justify-center gap-2 text-muted-foreground">
              <Truck className="h-7 w-7 opacity-40" />
              <p className="text-sm">No suppliers found.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/40">
                    <TableHead className="text-xs font-semibold uppercase tracking-wide">Name</TableHead>
                    <TableHead className="text-xs font-semibold uppercase tracking-wide">Phone</TableHead>
                    <TableHead className="text-xs font-semibold uppercase tracking-wide">Email</TableHead>
                    <TableHead className="text-xs font-semibold uppercase tracking-wide">Medicines</TableHead>
                    <TableHead className="text-xs font-semibold uppercase tracking-wide">Balance</TableHead>
                    <TableHead className="text-right text-xs font-semibold uppercase tracking-wide">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filtered.map((s) => (
                    <TableRow key={s.id} className="hover:bg-muted/30">
                      <TableCell className="min-w-[160px]">
                        <div className="font-medium text-foreground">{s.name}</div>
                        {s.company && (
                          <div className="text-xs text-muted-foreground">{s.company}</div>
                        )}
                      </TableCell>
                      <TableCell className="text-sm">
                        {s.phone ?? <span className="text-muted-foreground">—</span>}
                      </TableCell>
                      <TableCell className="text-sm">
                        {s.email ?? <span className="text-muted-foreground">—</span>}
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline" className="border-transparent bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300">
                          <Package className="mr-1 h-3 w-3" />
                          {s._count.medicines}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <span
                          className={cn(
                            "text-sm font-medium",
                            s.outstandingBalance > 0 ? "text-amber-600" : "text-foreground",
                          )}
                        >
                          {formatCurrency(s.outstandingBalance)}
                        </span>
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-1">
                          <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => setViewTargetId(s.id)} aria-label="View">
                            <Eye className="h-4 w-4" />
                          </Button>
                          <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => openEdit(s)} aria-label="Edit">
                            <Pencil className="h-4 w-4" />
                          </Button>
                          {isOwner && (
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8 text-rose-600 hover:text-rose-700"
                              onClick={() => setDeleteTarget(s)}
                              aria-label="Delete"
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      <SupplierFormDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        editing={editing}
        submitting={createMutation.isPending || updateMutation.isPending}
        onSubmit={(values) => {
          if (editing) updateMutation.mutate({ id: editing.id, values });
          else createMutation.mutate(values);
        }}
      />

      <ConfirmDialog
        open={!!deleteTarget}
        onOpenChange={(o) => !o && setDeleteTarget(null)}
        title="Delete supplier?"
        description={
          deleteTarget
            ? `Are you sure you want to delete "${deleteTarget.name}"? This action cannot be undone.`
            : ""
        }
        confirmLabel="Delete"
        destructive
        loading={deleteMutation.isPending}
        onConfirm={() => deleteTarget && deleteMutation.mutate(deleteTarget.id)}
      />

      <SupplierDetailSheet
        open={!!viewTargetId}
        onOpenChange={(o) => !o && setViewTargetId(null)}
        detail={viewDetail}
        loading={!!viewTargetId && !viewDetail}
      />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Form dialog
// ---------------------------------------------------------------------------

interface SupplierFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editing: Supplier | null;
  submitting: boolean;
  onSubmit: (values: SupplierFormValues) => void;
}

function SupplierFormDialog({
  open,
  onOpenChange,
  editing,
  submitting,
  onSubmit,
}: SupplierFormDialogProps) {
  const isEdit = !!editing;

  const defaultValues = useMemo<SupplierFormValues>(
    () => ({
      name: editing?.name ?? "",
      company: editing?.company ?? "",
      phone: editing?.phone ?? "",
      email: editing?.email ?? "",
      address: editing?.address ?? "",
      notes: editing?.notes ?? "",
    }),
    [editing],
  );

  const form = useForm<SupplierFormValues>({
    resolver: zodResolver(SupplierSchema),
    defaultValues,
    values: defaultValues,
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{isEdit ? "Edit Supplier" : "Add Supplier"}</DialogTitle>
          <DialogDescription>
            {isEdit ? "Update this supplier's details." : "Add a new supplier to your directory."}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={form.handleSubmit((v) => onSubmit(v))} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5 sm:col-span-2">
              <Label className="text-xs font-medium">
                Name <span className="text-rose-500">*</span>
              </Label>
              <Input {...form.register("name")} placeholder="e.g. MedSupply Co." />
              {form.formState.errors.name && (
                <p className="text-[11px] text-destructive">{form.formState.errors.name.message}</p>
              )}
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-medium">Company</Label>
              <Input {...form.register("company")} placeholder="Company name" />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-medium">Phone</Label>
              <Input {...form.register("phone")} placeholder="+1 555 000 0000" />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label className="text-xs font-medium">Email</Label>
              <Input type="email" {...form.register("email")} placeholder="contact@supplier.com" />
              {form.formState.errors.email && (
                <p className="text-[11px] text-destructive">{form.formState.errors.email.message}</p>
              )}
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label className="text-xs font-medium">Address</Label>
              <Textarea rows={2} {...form.register("address")} placeholder="Street, city, country" />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label className="text-xs font-medium">Notes</Label>
              <Textarea rows={2} {...form.register("notes")} placeholder="Internal notes..." />
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={submitting}>
              Cancel
            </Button>
            <Button type="submit" disabled={submitting} className="bg-primary text-primary-foreground hover:bg-primary/90">
              {submitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {isEdit ? "Save Changes" : "Create Supplier"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// ---------------------------------------------------------------------------
// Detail sheet
// ---------------------------------------------------------------------------

interface SupplierDetailSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  detail: SupplierDetail | undefined;
  loading: boolean;
}

function SupplierDetailSheet({ open, onOpenChange, detail, loading }: SupplierDetailSheetProps) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-lg">
        <SheetHeader>
          <SheetTitle>{detail?.name ?? "Supplier"}</SheetTitle>
          <SheetDescription>
            {detail?.company ?? "Supplier details"}
          </SheetDescription>
        </SheetHeader>

        {loading || !detail ? (
          <div className="space-y-3 p-4">
            <Skeleton className="h-20 w-full" />
            <Skeleton className="h-40 w-full" />
          </div>
        ) : (
          <div className="space-y-6 p-4">
            {/* Contact */}
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-semibold">Contact</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-sm">
                <DetailRow icon={Phone} label="Phone" value={detail.phone} />
                <DetailRow icon={Mail} label="Email" value={detail.email} />
                <DetailRow icon={MapPin} label="Address" value={detail.address} />
                <Separator />
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">Outstanding Balance</span>
                  <span
                    className={cn(
                      "font-semibold",
                      detail.outstandingBalance > 0 ? "text-amber-600" : "text-foreground",
                    )}
                  >
                    {formatCurrency(detail.outstandingBalance)}
                  </span>
                </div>
              </CardContent>
            </Card>

            {/* Stats */}
            <div className="grid grid-cols-2 gap-3">
              <Card>
                <CardContent className="flex items-center gap-3 p-4">
                  <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
                    <Package className="h-4 w-4" />
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">Medicines</p>
                    <p className="text-lg font-semibold">{detail._count.medicines}</p>
                  </div>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="flex items-center gap-3 p-4">
                  <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-sky-100 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300">
                    <ShoppingCart className="h-4 w-4" />
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">Purchases</p>
                    <p className="text-lg font-semibold">{detail._count.purchases}</p>
                  </div>
                </CardContent>
              </Card>
            </div>

            {/* Medicines */}
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-semibold">Medicines Supplied</CardTitle>
              </CardHeader>
              <CardContent>
                {detail.medicines.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No medicines linked to this supplier.</p>
                ) : (
                  <ul className="max-h-56 space-y-2 overflow-y-auto pr-1">
                    {detail.medicines.map((m) => (
                      <li key={m.id} className="flex items-center justify-between gap-2 rounded-md border p-2 text-sm">
                        <div className="min-w-0">
                          <p className="truncate font-medium">{m.name}</p>
                          {m.genericName && (
                            <p className="truncate text-xs text-muted-foreground">{m.genericName}</p>
                          )}
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="text-xs text-muted-foreground">{m.quantity} units</span>
                          <StatusBadge status={m.status} />
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>

            {/* Purchase history */}
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-semibold">Purchase History</CardTitle>
              </CardHeader>
              <CardContent>
                {detail.purchases.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No purchases from this supplier.</p>
                ) : (
                  <ul className="max-h-72 space-y-2 overflow-y-auto pr-1">
                    {detail.purchases.map((p) => (
                      <li key={p.id} className="flex items-center justify-between gap-2 rounded-md border p-2 text-sm">
                        <div className="min-w-0">
                          <p className="truncate font-medium">{p.invoiceNumber}</p>
                          <p className="text-xs text-muted-foreground">
                            {format(parseISO(p.createdAt), "MMM d, yyyy")} ·{" "}
                            {formatDistanceToNow(parseISO(p.createdAt), { addSuffix: true })}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="font-semibold">{formatCurrency(p.total)}</span>
                          <StatusBadge status={p.status} />
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>

            {detail.notes && (
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-semibold">Notes</CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-sm text-muted-foreground">{detail.notes}</p>
                </CardContent>
              </Card>
            )}
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}

function DetailRow({
  icon: Icon,
  label,
  value,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: string | null;
}) {
  return (
    <div className="flex items-start gap-2">
      <Icon className="mt-0.5 h-4 w-4 text-muted-foreground" />
      <div className="min-w-0 flex-1">
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className="text-sm text-foreground">{value || "—"}</p>
      </div>
    </div>
  );
}
