"use client";

import { useMemo, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { format, parseISO } from "date-fns";
import {
  Wallet,
  Plus,
  Pencil,
  Trash2,
  Loader2,
  CalendarDays,
  CalendarRange,
  CalendarCheck,
  Receipt,
} from "lucide-react";

import { useAuthStore } from "@/lib/stores/auth-store";
import {
  EXPENSE_CATEGORIES,
  type ExpenseCategory,
} from "@/lib/constants";
import {
  EXPENSE_CATEGORY_LIST,
  getExpenseCategoryMeta,
} from "@/lib/expense-categories";
import { PageHeader } from "@/components/app/page-header";
import { StatCard } from "@/components/app/stat-card";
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
import { formatCurrency as formatCurrencyETB } from "@/lib/format";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface Expense {
  id: string;
  category: string;
  amount: number;
  description: string | null;
  date: string;
  userId: string;
  createdAt: string;
  updatedAt: string;
  user: { id: string; name: string } | null;
}

interface ExpenseListResponse {
  items: Expense[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

interface ExpenseSummary {
  todayTotal: number;
  weekTotal: number;
  monthTotal: number;
  allTimeTotal: number;
}

interface ExpensesApiResponse {
  items: ExpenseListResponse;
  summary: ExpenseSummary;
}

// ---------------------------------------------------------------------------
// Constants & helpers
// ---------------------------------------------------------------------------

const CATEGORY_OPTIONS = EXPENSE_CATEGORY_LIST.map((c) => ({
  value: c,
  label: getExpenseCategoryMeta(c).label,
}));

const CATEGORY_FILTER_OPTIONS = [
  { value: "ALL", label: "All Categories" },
  ...CATEGORY_OPTIONS,
];

const ExpenseSchema = z.object({
  category: z.enum([
    EXPENSE_CATEGORIES.RENT,
    EXPENSE_CATEGORIES.ELECTRICITY,
    EXPENSE_CATEGORIES.WATER,
    EXPENSE_CATEGORIES.INTERNET,
    EXPENSE_CATEGORIES.SALARY,
    EXPENSE_CATEGORIES.TRANSPORT,
    EXPENSE_CATEGORIES.MAINTENANCE,
    EXPENSE_CATEGORIES.OTHER,
  ]),
  amount: z.coerce.number().positive("Amount must be greater than 0"),
  date: z.string().min(1, "Date is required"),
  description: z.string().optional().nullable(),
});

type ExpenseFormValues = z.infer<typeof ExpenseSchema>;

const DEFAULT_FORM: ExpenseFormValues = {
  category: EXPENSE_CATEGORIES.OTHER,
  amount: 0,
  date: format(new Date(), "yyyy-MM-dd"),
  description: "",
};

function formatCurrency(n: number): string {
  return formatCurrencyETB(n);
}

// ---------------------------------------------------------------------------
// Main view
// ---------------------------------------------------------------------------

export function ExpensesView() {
  const { user } = useAuthStore();
  const isOwner = user?.role === "OWNER";
  const queryClient = useQueryClient();

  const [search, setSearch] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<string>("ALL");
  const [page, setPage] = useState(1);
  const pageSize = 10;

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Expense | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Expense | null>(null);

  const queryKey = useMemo(
    () => [
      "expenses",
      "list",
      { search, dateFrom, dateTo, categoryFilter, page },
    ],
    [search, dateFrom, dateTo, categoryFilter, page],
  );

  const { data, isLoading } = useQuery<ExpensesApiResponse>({
    queryKey,
    queryFn: async () => {
      const params = new URLSearchParams({
        pageSize: String(pageSize),
        page: String(page),
      });
      if (search) params.set("search", search);
      if (dateFrom) params.set("dateFrom", dateFrom);
      if (dateTo) params.set("dateTo", dateTo);
      if (categoryFilter !== "ALL") params.set("category", categoryFilter);
      const res = await fetch(`/api/expenses?${params.toString()}`, {
        cache: "no-store",
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.error ?? "Failed to load expenses");
      return json.data as ExpensesApiResponse;
    },
  });

  const list = data?.items;
  const summary = data?.summary;

  const createMutation = useMutation({
    mutationFn: async (values: ExpenseFormValues) => {
      const res = await fetch("/api/expenses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error ?? "Failed to create");
      return json.data;
    },
    onSuccess: () => {
      toast.success("Expense recorded");
      queryClient.invalidateQueries({ queryKey: ["expenses"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      setDialogOpen(false);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const updateMutation = useMutation({
    mutationFn: async ({ id, values }: { id: string; values: ExpenseFormValues }) => {
      const res = await fetch(`/api/expenses/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error ?? "Failed to update");
      return json.data;
    },
    onSuccess: () => {
      toast.success("Expense updated");
      queryClient.invalidateQueries({ queryKey: ["expenses"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      setDialogOpen(false);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const res = await fetch(`/api/expenses/${id}`, { method: "DELETE" });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error ?? "Failed to delete");
      return json.data;
    },
    onSuccess: () => {
      toast.success("Expense deleted");
      queryClient.invalidateQueries({ queryKey: ["expenses"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      setDeleteTarget(null);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const openCreate = () => {
    setEditing(null);
    setDialogOpen(true);
  };

  const openEdit = (e: Expense) => {
    setEditing(e);
    setDialogOpen(true);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Expenses"
        subtitle="Track operating expenses"
        actions={
          <Button
            onClick={openCreate}
            className="bg-primary text-primary-foreground hover:bg-primary/90"
          >
            <Plus className="mr-1.5 h-4 w-4" />
            Add Expense
          </Button>
        }
      />

      {/* Stats */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="This Month"
          value={summary ? formatCurrency(summary.monthTotal) : "—"}
          subtitle="Total expenses"
          icon={CalendarRange}
          iconClassName="bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300"
        />
        <StatCard
          label="This Week"
          value={summary ? formatCurrency(summary.weekTotal) : "—"}
          subtitle="Total expenses"
          icon={CalendarDays}
          iconClassName="bg-sky-100 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300"
        />
        <StatCard
          label="Today"
          value={summary ? formatCurrency(summary.todayTotal) : "—"}
          subtitle="Total expenses"
          icon={CalendarCheck}
          iconClassName="bg-violet-100 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300"
        />
        <StatCard
          label="All Time"
          value={summary ? formatCurrency(summary.allTimeTotal) : "—"}
          subtitle="Total expenses"
          icon={Wallet}
          iconClassName="bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300"
        />
      </div>

      {/* Filter bar */}
      <Card>
        <CardContent className="p-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Input
              placeholder="Search description / category…"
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
                {CATEGORY_FILTER_OPTIONS.map((o) => (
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
            <ExpensesTable
              items={list.items}
              isOwner={isOwner}
              onEdit={openEdit}
              onDelete={setDeleteTarget}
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

      {/* Add/Edit dialog */}
      <ExpenseFormDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        editing={editing}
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
        title="Delete expense?"
        description={`Are you sure you want to delete the ${getExpenseCategoryMeta(
          deleteTarget?.category ?? "",
        ).label.toLowerCase()} expense of ${formatCurrency(
          deleteTarget?.amount ?? 0,
        )}? This action cannot be undone.`}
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

interface ExpensesTableProps {
  items: Expense[];
  isOwner: boolean;
  onEdit: (e: Expense) => void;
  onDelete: (e: Expense) => void;
}

function ExpensesTable({ items, isOwner, onEdit, onDelete }: ExpensesTableProps) {
  if (items.length === 0) {
    return (
      <div className="flex h-40 flex-col items-center justify-center gap-2 text-muted-foreground">
        <Receipt className="h-7 w-7 opacity-40" />
        <p className="text-sm">No expenses found.</p>
      </div>
    );
  }

  return (
    <div className="overflow-x-auto">
      <Table>
        <TableHeader>
          <TableRow className="bg-muted/40">
            <TableHead className="text-xs font-semibold uppercase tracking-wide">Date</TableHead>
            <TableHead className="text-xs font-semibold uppercase tracking-wide">Category</TableHead>
            <TableHead className="text-xs font-semibold uppercase tracking-wide">Description</TableHead>
            <TableHead className="text-right text-xs font-semibold uppercase tracking-wide">Amount</TableHead>
            <TableHead className="text-xs font-semibold uppercase tracking-wide">Recorded By</TableHead>
            <TableHead className="text-right text-xs font-semibold uppercase tracking-wide">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {items.map((e) => {
            const meta = getExpenseCategoryMeta(e.category);
            const Icon = meta.icon;
            return (
              <TableRow key={e.id} className="hover:bg-muted/30">
                <TableCell className="whitespace-nowrap text-sm text-muted-foreground">
                  {format(parseISO(e.date), "MMM d, yyyy")}
                </TableCell>
                <TableCell>
                  <Badge
                    variant="outline"
                    className={cn("border-transparent font-medium", meta.toneClass)}
                  >
                    <Icon className="mr-1 h-3 w-3" />
                    {meta.label}
                  </Badge>
                </TableCell>
                <TableCell className="max-w-xs text-sm">
                  <span className="line-clamp-2 text-foreground">
                    {e.description ?? <span className="text-muted-foreground">—</span>}
                  </span>
                </TableCell>
                <TableCell className="text-right text-sm font-semibold text-rose-600">
                  −{formatCurrency(e.amount)}
                </TableCell>
                <TableCell className="text-sm text-muted-foreground">
                  {e.user?.name ?? "—"}
                </TableCell>
                <TableCell className="text-right">
                  <div className="flex justify-end gap-1">
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8"
                      onClick={() => onEdit(e)}
                      aria-label="Edit"
                    >
                      <Pencil className="h-4 w-4" />
                    </Button>
                    {isOwner && (
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-rose-600 hover:text-rose-700"
                        onClick={() => onDelete(e)}
                        aria-label="Delete"
                      >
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

interface ExpenseFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editing: Expense | null;
  submitting: boolean;
  onSubmit: (values: ExpenseFormValues) => void;
}

function ExpenseFormDialog({
  open,
  onOpenChange,
  editing,
  submitting,
  onSubmit,
}: ExpenseFormDialogProps) {
  const isEdit = !!editing;

  const defaultValues = useMemo<ExpenseFormValues>(() => {
    if (!editing) return DEFAULT_FORM;
    return {
      category: (EXPENSE_CATEGORY_LIST as readonly string[]).includes(editing.category)
        ? (editing.category as ExpenseCategory)
        : EXPENSE_CATEGORIES.OTHER,
      amount: editing.amount,
      date: format(parseISO(editing.date), "yyyy-MM-dd"),
      description: editing.description ?? "",
    };
  }, [editing]);

  const form = useForm<ExpenseFormValues>({
    resolver: zodResolver(ExpenseSchema),
    defaultValues,
    values: defaultValues,
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{isEdit ? "Edit Expense" : "Add Expense"}</DialogTitle>
          <DialogDescription>
            {isEdit
              ? "Update the expense details."
              : "Record a new operating expense."}
          </DialogDescription>
        </DialogHeader>

        <form
          onSubmit={form.handleSubmit((v) => onSubmit(v))}
          className="space-y-4"
        >
          <FormField label="Category" required error={form.formState.errors.category?.message}>
            <Controller
              control={form.control}
              name="category"
              render={({ field }) => (
                <Select value={field.value} onValueChange={field.onChange}>
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="Select category" />
                  </SelectTrigger>
                  <SelectContent>
                    {CATEGORY_OPTIONS.map((c) => {
                      const meta = getExpenseCategoryMeta(c.value);
                      const Icon = meta.icon;
                      return (
                        <SelectItem key={c.value} value={c.value}>
                          <span className="flex items-center gap-2">
                            <Icon className="h-3.5 w-3.5" />
                            {c.label}
                          </span>
                        </SelectItem>
                      );
                    })}
                  </SelectContent>
                </Select>
              )}
            />
          </FormField>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormField label="Amount (ETB)" required error={form.formState.errors.amount?.message}>
              <Input
                type="number"
                step="0.01"
                min="0.01"
                {...form.register("amount")}
                placeholder="0.00"
              />
            </FormField>
            <FormField label="Date" required error={form.formState.errors.date?.message}>
              <Input type="date" {...form.register("date")} />
            </FormField>
          </div>

          <FormField
            label="Description"
            error={form.formState.errors.description?.message}
          >
            <Textarea
              rows={3}
              {...form.register("description")}
              placeholder="Optional notes about this expense..."
            />
          </FormField>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={submitting}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={submitting}
              className="bg-primary text-primary-foreground hover:bg-primary/90"
            >
              {submitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {isEdit ? "Save Changes" : "Record Expense"}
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
  children,
}: {
  label: string;
  required?: boolean;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <Label className="text-xs font-medium">
        {label}
        {required && <span className="ml-0.5 text-rose-500">*</span>}
      </Label>
      {children}
      {error && <p className="text-[11px] text-destructive">{error}</p>}
    </div>
  );
}
