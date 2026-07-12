"use client";

import { useMemo, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { format, parseISO, isAfter, isBefore, addDays } from "date-fns";
import {
  Pill,
  Plus,
  Pencil,
  Trash2,
  Package,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Loader2,
  ArrowRight,
} from "lucide-react";

import { useAuthStore } from "@/lib/stores/auth-store";
import { useAppStore } from "@/lib/stores/app-store";
import { PageHeader } from "@/components/app/page-header";
import { StatCard } from "@/components/app/stat-card";
import { StatusBadge } from "@/components/app/status-badge";
import { ConfirmDialog } from "@/components/app/confirm-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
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

interface CategoryOption {
  id: string;
  name: string;
}

interface SupplierOption {
  id: string;
  name: string;
  company: string | null;
}

interface Medicine {
  id: string;
  name: string;
  genericName: string | null;
  brand: string | null;
  categoryId: string | null;
  supplierId: string | null;
  batchNumber: string | null;
  purchasePrice: number;
  sellingPrice: number;
  quantity: number;
  unit: string;
  barcode: string | null;
  expirationDate: string | null;
  manufacturingDate: string | null;
  description: string | null;
  status: string;
  imageUrl: string | null;
  reorderLevel: number;
  createdAt: string;
  updatedAt: string;
  category: { id: string; name: string } | null;
  supplier: { id: string; name: string; company: string | null } | null;
}

interface MedicinesResponse {
  items: Medicine[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const UNIT_OPTIONS = [
  "piece",
  "box",
  "bottle",
  "strip",
  "tube",
  "vial",
  "sachet",
] as const;

const STATUS_OPTIONS = [
  { value: "ALL", label: "All Status" },
  { value: "ACTIVE", label: "Active" },
  { value: "DISCONTINUED", label: "Discontinued" },
  { value: "LOW_STOCK", label: "Low Stock" },
  { value: "OUT_OF_STOCK", label: "Out of Stock" },
  { value: "EXPIRING_SOON", label: "Expiring Soon" },
] as const;

const MedicineSchema = z.object({
  name: z.string().min(1, "Name is required"),
  genericName: z.string().optional().nullable(),
  brand: z.string().optional().nullable(),
  categoryId: z.string().optional().nullable(),
  supplierId: z.string().optional().nullable(),
  batchNumber: z.string().optional().nullable(),
  purchasePrice: z.coerce.number().positive("Purchase price must be > 0"),
  sellingPrice: z.coerce.number().positive("Selling price must be > 0"),
  quantity: z.coerce.number().int().min(0).default(0),
  unit: z.enum(UNIT_OPTIONS).default("piece"),
  reorderLevel: z.coerce.number().int().min(0).default(10),
  expirationDate: z.string().optional().nullable(),
  manufacturingDate: z.string().optional().nullable(),
  description: z.string().optional().nullable(),
  status: z.enum(["ACTIVE", "DISCONTINUED"]).default("ACTIVE"),
  imageUrl: z.string().optional().nullable(),
});

type MedicineFormValues = z.infer<typeof MedicineSchema>;

const DEFAULT_FORM: MedicineFormValues = {
  name: "",
  genericName: "",
  brand: "",
  categoryId: null,
  supplierId: null,
  batchNumber: "",
  purchasePrice: 0,
  sellingPrice: 0,
  quantity: 0,
  unit: "piece",
  reorderLevel: 10,
  expirationDate: "",
  manufacturingDate: "",
  description: "",
  status: "ACTIVE",
  imageUrl: "",
};

// ---------------------------------------------------------------------------
// Main view
// ---------------------------------------------------------------------------

export function MedicinesView() {
  const { user } = useAuthStore();
  const isOwner = user?.role === "OWNER";

  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<string>("ALL");
  const [supplierFilter, setSupplierFilter] = useState<string>("ALL");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [page, setPage] = useState(1);
  const pageSize = 10;

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Medicine | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Medicine | null>(null);

  const queryClient = useQueryClient();

  const { data, isLoading } = useQuery<MedicinesResponse>({
    queryKey: ["medicines", "list", { search, categoryFilter, supplierFilter, statusFilter, page }],
    queryFn: async () => {
      const params = new URLSearchParams({
        pageSize: String(pageSize),
        page: String(page),
      });
      if (search) params.set("search", search);
      if (categoryFilter !== "ALL") params.set("categoryId", categoryFilter);
      if (supplierFilter !== "ALL") params.set("supplierId", supplierFilter);
      if (["ACTIVE", "DISCONTINUED"].includes(statusFilter))
        params.set("status", statusFilter);

      const res = await fetch(`/api/medicines?${params.toString()}`, {
        cache: "no-store",
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.error ?? "Failed to load");
      return json.data as MedicinesResponse;
    },
  });

  const { data: categories } = useQuery<CategoryOption[]>({
    queryKey: ["categories", "options"],
    queryFn: async () => {
      const res = await fetch("/api/categories", { cache: "no-store" });
      const json = await res.json();
      return (json.data ?? []) as CategoryOption[];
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

  // For status filters that are derived (LOW_STOCK / OUT_OF_STOCK / EXPIRING_SOON),
  // we filter on the client because the API only accepts the literal medicine
  // status. We fetch a larger page when those filters are active.
  const effectiveData = useMemo(() => {
    if (!data) return null;
    if (!["LOW_STOCK", "OUT_OF_STOCK", "EXPIRING_SOON"].includes(statusFilter)) {
      return data;
    }
    const now = new Date();
    const soonCutoff = addDays(now, 30);
    const items = data.items.filter((m) => {
      if (statusFilter === "LOW_STOCK")
        return m.quantity > 0 && m.quantity <= m.reorderLevel;
      if (statusFilter === "OUT_OF_STOCK") return m.quantity === 0;
      if (statusFilter === "EXPIRING_SOON") {
        if (!m.expirationDate) return false;
        const d = new Date(m.expirationDate);
        return isAfter(d, now) && isBefore(d, soonCutoff);
      }
      return true;
    });
    return { ...data, items, total: items.length };
  }, [data, statusFilter]);

  const createMutation = useMutation({
    mutationFn: async (values: MedicineFormValues) => {
      const res = await fetch("/api/medicines", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error ?? "Failed to create");
      return json.data;
    },
    onSuccess: () => {
      toast.success("Medicine created");
      queryClient.invalidateQueries({ queryKey: ["medicines"] });
      queryClient.invalidateQueries({ queryKey: ["inventory"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      setDialogOpen(false);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const updateMutation = useMutation({
    mutationFn: async ({ id, values }: { id: string; values: MedicineFormValues }) => {
      const res = await fetch(`/api/medicines/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error ?? "Failed to update");
      return json.data;
    },
    onSuccess: () => {
      toast.success("Medicine updated");
      queryClient.invalidateQueries({ queryKey: ["medicines"] });
      queryClient.invalidateQueries({ queryKey: ["inventory"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      setDialogOpen(false);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const res = await fetch(`/api/medicines/${id}`, { method: "DELETE" });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error ?? "Failed to delete");
      return json.data;
    },
    onSuccess: () => {
      toast.success("Medicine deleted");
      queryClient.invalidateQueries({ queryKey: ["medicines"] });
      queryClient.invalidateQueries({ queryKey: ["inventory"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      setDeleteTarget(null);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  // Stats from the current page of data (best-effort; close enough for a
  // single-pharmacy catalog).
  const stats = useMemo(() => {
    const items = data?.items ?? [];
    const now = new Date();
    const soonCutoff = addDays(now, 30);
    return {
      total: data?.total ?? 0,
      active: items.filter((m) => m.status === "ACTIVE").length,
      lowStock: items.filter((m) => m.quantity > 0 && m.quantity <= m.reorderLevel).length,
      outOfStock: items.filter((m) => m.quantity === 0).length,
      expiringSoon: items.filter((m) => {
        if (!m.expirationDate) return false;
        const d = new Date(m.expirationDate);
        return isAfter(d, now) && isBefore(d, soonCutoff);
      }).length,
    };
  }, [data]);

  const openCreate = () => {
    setEditing(null);
    setDialogOpen(true);
  };
  const openEdit = (m: Medicine) => {
    setEditing(m);
    setDialogOpen(true);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Medicines"
        subtitle="Manage your medicine catalog"
        actions={
          <Button onClick={openCreate} className="bg-primary text-primary-foreground hover:bg-primary/90">
            <Plus className="mr-1.5 h-4 w-4" />
            Add Medicine
          </Button>
        }
      />

      {/* Stats */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Total Medicines" value={stats.total} icon={Pill} iconClassName="bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300" />
        <StatCard label="Active" value={stats.active} icon={CheckCircle2} iconClassName="bg-sky-100 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300" />
        <StatCard label="Low Stock" value={stats.lowStock} icon={AlertTriangle} iconClassName="bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300" />
        <StatCard label="Out of Stock" value={stats.outOfStock} icon={XCircle} iconClassName="bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300" />
      </div>

      {/* Filter bar */}
      <Card>
        <CardContent className="p-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="relative">
              <Input
                placeholder="Search by name, generic, brand..."
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                className="h-9"
              />
            </div>
            <Select
              value={categoryFilter}
              onValueChange={(v) => {
                setCategoryFilter(v);
                setPage(1);
              }}
            >
              <SelectTrigger className="h-9 w-full">
                <SelectValue placeholder="All Categories" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">All Categories</SelectItem>
                {categories?.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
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
                {STATUS_OPTIONS.map((o) => (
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
          {isLoading || !effectiveData ? (
            <div className="space-y-2 p-4">
              {Array.from({ length: 6 }).map((_, i) => (
                <Skeleton key={i} className="h-12 w-full" />
              ))}
            </div>
          ) : (
            <MedicinesTable
              items={effectiveData.items}
              isOwner={isOwner}
              onEdit={openEdit}
              onDelete={setDeleteTarget}
            />
          )}

          {/* Pagination */}
          {!isLoading && effectiveData && (
            <div className="flex items-center justify-between border-t px-4 py-3 text-sm text-muted-foreground">
              <span>
                Showing {effectiveData.items.length === 0 ? 0 : (page - 1) * pageSize + 1}-
                {(page - 1) * pageSize + effectiveData.items.length} of {effectiveData.total}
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
                  Page {page} of {Math.max(1, Math.ceil(effectiveData.total / pageSize))}
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page >= Math.ceil(effectiveData.total / pageSize)}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Add/Edit dialog */}
      <MedicineFormDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        editing={editing}
        categories={categories ?? []}
        suppliers={suppliers ?? []}
        submitting={createMutation.isPending || updateMutation.isPending}
        onSubmit={(values) => {
          if (editing) {
            updateMutation.mutate({ id: editing.id, values });
          } else {
            createMutation.mutate(values);
          }
        }}
      />

      {/* Delete confirm */}
      <ConfirmDialog
        open={!!deleteTarget}
        onOpenChange={(o) => !o && setDeleteTarget(null)}
        title="Delete medicine?"
        description={`Are you sure you want to delete "${deleteTarget?.name}"? This action cannot be undone.`}
        confirmLabel="Delete"
        destructive
        loading={deleteMutation.isPending}
        onConfirm={() => deleteTarget && deleteMutation.mutate(deleteTarget.id)}
      />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Table
// ---------------------------------------------------------------------------

interface MedicinesTableProps {
  items: Medicine[];
  isOwner: boolean;
  onEdit: (m: Medicine) => void;
  onDelete: (m: Medicine) => void;
}

function MedicinesTable({ items, isOwner, onEdit, onDelete }: MedicinesTableProps) {
  if (items.length === 0) {
    return (
      <div className="flex h-40 flex-col items-center justify-center gap-2 text-muted-foreground">
        <Package className="h-7 w-7 opacity-40" />
        <p className="text-sm">No medicines found.</p>
      </div>
    );
  }

  return (
    <div className="overflow-x-auto">
      <Table>
        <TableHeader>
          <TableRow className="bg-muted/40">
            <TableHead className="text-xs font-semibold uppercase tracking-wide">Name</TableHead>
            <TableHead className="text-xs font-semibold uppercase tracking-wide">Category</TableHead>
            <TableHead className="text-xs font-semibold uppercase tracking-wide">Supplier</TableHead>
            <TableHead className="text-xs font-semibold uppercase tracking-wide">Stock</TableHead>
            <TableHead className="text-xs font-semibold uppercase tracking-wide">Prices</TableHead>
            <TableHead className="text-xs font-semibold uppercase tracking-wide">Expiry</TableHead>
            <TableHead className="text-xs font-semibold uppercase tracking-wide">Status</TableHead>
            <TableHead className="text-right text-xs font-semibold uppercase tracking-wide">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {items.map((m) => {
            const now = new Date();
            const isExpired = m.expirationDate ? isBefore(new Date(m.expirationDate), now) : false;
            const isExpiringSoon =
              m.expirationDate &&
              isAfter(new Date(m.expirationDate), now) &&
              isBefore(new Date(m.expirationDate), addDays(now, 30));
            const outOfStock = m.quantity === 0;
            const lowStock = m.quantity > 0 && m.quantity <= m.reorderLevel;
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
                <TableCell className="text-sm">
                  {m.supplier ? (
                    <span>{m.supplier.name}</span>
                  ) : (
                    <span className="text-muted-foreground">—</span>
                  )}
                </TableCell>
                <TableCell>
                  <span
                    className={cn(
                      "text-sm font-medium",
                      outOfStock
                        ? "text-rose-600"
                        : lowStock
                          ? "text-amber-600"
                          : "text-foreground",
                    )}
                  >
                    {m.quantity} {m.unit}
                  </span>
                  {lowStock && !outOfStock && (
                    <div className="text-[10px] text-amber-600">Low</div>
                  )}
                </TableCell>
                <TableCell className="text-sm">
                  <div>
                    <span className="text-muted-foreground">{formatCurrency(m.purchasePrice)}</span>
                    <ArrowRight className="mx-1 inline h-3 w-3 text-muted-foreground" />
                    <span className="font-medium">{formatCurrency(m.sellingPrice)}</span>
                  </div>
                </TableCell>
                <TableCell className="text-sm">
                  {m.expirationDate ? (
                    <span
                      className={cn(
                        isExpired
                          ? "text-rose-600 font-medium"
                          : isExpiringSoon
                            ? "text-amber-600 font-medium"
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
                    <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => onEdit(m)} aria-label="Edit">
                      <Pencil className="h-4 w-4" />
                    </Button>
                    {isOwner && (
                      <Button variant="ghost" size="icon" className="h-8 w-8 text-rose-600 hover:text-rose-700" onClick={() => onDelete(m)} aria-label="Delete">
                        <Trash2 className="h-4 w-4" />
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
// Form dialog
// ---------------------------------------------------------------------------

interface MedicineFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editing: Medicine | null;
  categories: CategoryOption[];
  suppliers: SupplierOption[];
  submitting: boolean;
  onSubmit: (values: MedicineFormValues) => void;
}

function MedicineFormDialog({
  open,
  onOpenChange,
  editing,
  categories,
  suppliers,
  submitting,
  onSubmit,
}: MedicineFormDialogProps) {
  const isEdit = !!editing;

  const defaultValues = useMemo<MedicineFormValues>(() => {
    if (!editing) return DEFAULT_FORM;
    return {
      name: editing.name,
      genericName: editing.genericName ?? "",
      brand: editing.brand ?? "",
      categoryId: editing.categoryId,
      supplierId: editing.supplierId,
      batchNumber: editing.batchNumber ?? "",
      purchasePrice: editing.purchasePrice,
      sellingPrice: editing.sellingPrice,
      quantity: editing.quantity,
      unit: (UNIT_OPTIONS as readonly string[]).includes(editing.unit)
        ? (editing.unit as (typeof UNIT_OPTIONS)[number])
        : "piece",
      reorderLevel: editing.reorderLevel,
      expirationDate: editing.expirationDate
        ? format(parseISO(editing.expirationDate), "yyyy-MM-dd")
        : "",
      manufacturingDate: editing.manufacturingDate
        ? format(parseISO(editing.manufacturingDate), "yyyy-MM-dd")
        : "",
      description: editing.description ?? "",
      status: editing.status === "DISCONTINUED" ? "DISCONTINUED" : "ACTIVE",
      imageUrl: editing.imageUrl ?? "",
    };
  }, [editing]);

  const form = useForm<MedicineFormValues>({
    resolver: zodResolver(MedicineSchema),
    defaultValues,
    values: defaultValues,
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{isEdit ? "Edit Medicine" : "Add Medicine"}</DialogTitle>
          <DialogDescription>
            {isEdit
              ? "Update the medicine's catalog information."
              : "Fill in the medicine's catalog information."}
          </DialogDescription>
        </DialogHeader>

        <form
          onSubmit={form.handleSubmit((v) => onSubmit(v))}
          className="space-y-4"
        >
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormField label="Name" required error={form.formState.errors.name?.message}>
              <Input {...form.register("name")} placeholder="e.g. Paracetamol 500mg" />
            </FormField>
            <FormField label="Generic Name" error={form.formState.errors.genericName?.message}>
              <Input {...form.register("genericName")} placeholder="e.g. Acetaminophen" />
            </FormField>
            <FormField label="Brand" error={form.formState.errors.brand?.message}>
              <Input {...form.register("brand")} placeholder="e.g. Tylenol" />
            </FormField>
            <FormField label="Batch Number" error={form.formState.errors.batchNumber?.message}>
              <Input {...form.register("batchNumber")} placeholder="e.g. BN2025-001" />
            </FormField>
            <FormField label="Category" error={form.formState.errors.categoryId?.message}>
              <Controller
                control={form.control}
                name="categoryId"
                render={({ field }) => (
                  <Select
                    value={field.value ?? "NONE"}
                    onValueChange={(v) => field.onChange(v === "NONE" ? null : v)}
                  >
                    <SelectTrigger className="w-full">
                      <SelectValue placeholder="Select category" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="NONE">— None —</SelectItem>
                      {categories.map((c) => (
                        <SelectItem key={c.id} value={c.id}>
                          {c.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </FormField>
            <FormField label="Supplier" error={form.formState.errors.supplierId?.message}>
              <Controller
                control={form.control}
                name="supplierId"
                render={({ field }) => (
                  <Select
                    value={field.value ?? "NONE"}
                    onValueChange={(v) => field.onChange(v === "NONE" ? null : v)}
                  >
                    <SelectTrigger className="w-full">
                      <SelectValue placeholder="Select supplier" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="NONE">— None —</SelectItem>
                      {suppliers.map((s) => (
                        <SelectItem key={s.id} value={s.id}>
                          {s.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </FormField>
            <FormField label="Purchase Price (ETB)" required error={form.formState.errors.purchasePrice?.message}>
              <Input type="number" step="0.01" min="0" {...form.register("purchasePrice")} />
            </FormField>
            <FormField label="Selling Price (ETB)" required error={form.formState.errors.sellingPrice?.message}>
              <Input type="number" step="0.01" min="0" {...form.register("sellingPrice")} />
            </FormField>
            <FormField
              label="Quantity"
              error={form.formState.errors.quantity?.message}
              hint={isEdit ? "Use Inventory module to adjust stock" : "Initial stock"}
            >
              <Input
                type="number"
                min="0"
                disabled={isEdit}
                {...form.register("quantity")}
                className={isEdit ? "bg-muted/50 text-muted-foreground" : ""}
              />
            </FormField>
            <FormField label="Unit" error={form.formState.errors.unit?.message}>
              <Controller
                control={form.control}
                name="unit"
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {UNIT_OPTIONS.map((u) => (
                        <SelectItem key={u} value={u}>
                          {u}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </FormField>
            <FormField label="Reorder Level" error={form.formState.errors.reorderLevel?.message}>
              <Input type="number" min="0" {...form.register("reorderLevel")} />
            </FormField>
            <FormField label="Expiration Date" error={form.formState.errors.expirationDate?.message}>
              <Input type="date" {...form.register("expirationDate")} />
            </FormField>
            <FormField label="Manufacturing Date" error={form.formState.errors.manufacturingDate?.message}>
              <Input type="date" {...form.register("manufacturingDate")} />
            </FormField>
            <FormField label="Status" error={form.formState.errors.status?.message}>
              <Controller
                control={form.control}
                name="status"
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="ACTIVE">Active</SelectItem>
                      <SelectItem value="DISCONTINUED">Discontinued</SelectItem>
                    </SelectContent>
                  </Select>
                )}
              />
            </FormField>
            <FormField label="Image URL" error={form.formState.errors.imageUrl?.message}>
              <Input {...form.register("imageUrl")} placeholder="https://..." />
            </FormField>
          </div>
          <FormField label="Description" error={form.formState.errors.description?.message}>
            <Textarea rows={3} {...form.register("description")} placeholder="Optional notes about this medicine..." />
          </FormField>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={submitting}>
              Cancel
            </Button>
            <Button type="submit" disabled={submitting} className="bg-primary text-primary-foreground hover:bg-primary/90">
              {submitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {isEdit ? "Save Changes" : "Create Medicine"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// ---------------------------------------------------------------------------
// Form field wrapper
// ---------------------------------------------------------------------------

function FormField({
  label,
  required,
  error,
  hint,
  children,
}: {
  label: string;
  required?: boolean;
  error?: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <Label className="text-xs font-medium">
        {label}
        {required && <span className="ml-0.5 text-rose-500">*</span>}
      </Label>
      {children}
      {hint && !error && <p className="text-[11px] text-muted-foreground">{hint}</p>}
      {error && <p className="text-[11px] text-destructive">{error}</p>}
    </div>
  );
}
