"use client";

import { useEffect, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  Save,
  Loader2,
  Database,
  Download,
  AlertTriangle,
  Trash2,
  FileJson,
  FileSpreadsheet,
  Building2,
  Bell,
  ShieldAlert,
} from "lucide-react";

import { useAuthStore } from "@/lib/stores/auth-store";
import { PageHeader } from "@/components/app/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { SETTING_KEYS } from "@/lib/settings";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface SettingsResponse {
  settings: Record<string, string>;
  stats: Record<string, number>;
}

interface FormState {
  // Pharmacy info
  pharmacyName: string;
  pharmacyAddress: string;
  pharmacyPhone: string;
  pharmacyEmail: string;
  currencySymbol: string;
  taxRate: string;
  lowStockThreshold: string;
  logoUrl: string;
  // Notifications
  notifyLowStock: boolean;
  notifyExpiration: boolean;
  notifyLowSales: boolean;
  largeExpenseThreshold: string;
  lowSalesThreshold: string;
}

const DEFAULT_FORM: FormState = {
  pharmacyName: "MULUADU PHARMACY",
  pharmacyAddress: "",
  pharmacyPhone: "",
  pharmacyEmail: "",
  currencySymbol: "ETB",
  taxRate: "0",
  lowStockThreshold: "10",
  logoUrl: "",
  notifyLowStock: true,
  notifyExpiration: true,
  notifyLowSales: true,
  largeExpenseThreshold: "1000",
  lowSalesThreshold: "50",
};

// ---------------------------------------------------------------------------
// Main view
// ---------------------------------------------------------------------------

export function SettingsView() {
  const { user } = useAuthStore();
  const queryClient = useQueryClient();

  const [form, setForm] = useState<FormState>(DEFAULT_FORM);
  const [confirmText, setConfirmText] = useState("");
  const [dangerAction, setDangerAction] = useState<
    null | "clearSales" | "resetLogs"
  >(null);

  const { data, isLoading } = useQuery<SettingsResponse>({
    queryKey: ["settings"],
    queryFn: async () => {
      const res = await fetch("/api/settings", { cache: "no-store" });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error ?? "Failed");
      return json.data as SettingsResponse;
    },
  });

  // Hydrate the form when settings arrive. The eslint rule
  // react-hooks/set-state-in-effect warns about calling setState inside an
  // effect, but here we genuinely need to sync local form state with the
  // fetched settings payload — there is no react-hook-form `values` prop
  // because the form uses plain useState. The hydration is gated on `data`
  // changing, so it only fires once per fetch.
  useEffect(() => {
    if (!data) return;
    const s = data.settings;
    /* eslint-disable-next-line react-hooks/set-state-in-effect */
    setForm({
      pharmacyName: s[SETTING_KEYS.pharmacyName] ?? "MULUADU PHARMACY",
      pharmacyAddress: s[SETTING_KEYS.pharmacyAddress] ?? "",
      pharmacyPhone: s[SETTING_KEYS.pharmacyPhone] ?? "",
      pharmacyEmail: s[SETTING_KEYS.pharmacyEmail] ?? "",
      currencySymbol: s[SETTING_KEYS.currencySymbol] ?? "ETB",
      taxRate: s[SETTING_KEYS.taxRate] ?? "0",
      lowStockThreshold: s[SETTING_KEYS.lowStockThreshold] ?? "10",
      logoUrl: s[SETTING_KEYS.logoUrl] ?? "",
      notifyLowStock: s[SETTING_KEYS.notifyLowStock] !== "false",
      notifyExpiration: s[SETTING_KEYS.notifyExpiration] !== "false",
      notifyLowSales: s[SETTING_KEYS.notifyLowSales] !== "false",
      largeExpenseThreshold: s[SETTING_KEYS.largeExpenseThreshold] ?? "1000",
      lowSalesThreshold: s[SETTING_KEYS.lowSalesThreshold] ?? "50",
    });
  }, [data]);

  const saveMutation = useMutation({
    mutationFn: async (values: FormState) => {
      const payload: Record<string, string> = {
        [SETTING_KEYS.pharmacyName]: values.pharmacyName,
        [SETTING_KEYS.pharmacyAddress]: values.pharmacyAddress,
        [SETTING_KEYS.pharmacyPhone]: values.pharmacyPhone,
        [SETTING_KEYS.pharmacyEmail]: values.pharmacyEmail,
        [SETTING_KEYS.currencySymbol]: values.currencySymbol,
        [SETTING_KEYS.taxRate]: values.taxRate,
        [SETTING_KEYS.lowStockThreshold]: values.lowStockThreshold,
        [SETTING_KEYS.logoUrl]: values.logoUrl,
        [SETTING_KEYS.notifyLowStock]: String(values.notifyLowStock),
        [SETTING_KEYS.notifyExpiration]: String(values.notifyExpiration),
        [SETTING_KEYS.notifyLowSales]: String(values.notifyLowSales),
        [SETTING_KEYS.largeExpenseThreshold]: values.largeExpenseThreshold,
        [SETTING_KEYS.lowSalesThreshold]: values.lowSalesThreshold,
      };
      const res = await fetch("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ settings: payload }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error ?? "Failed");
      return json.data;
    },
    onSuccess: () => {
      toast.success("Settings saved");
      queryClient.invalidateQueries({ queryKey: ["settings"] });
      queryClient.invalidateQueries({ queryKey: ["public-settings"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const clearSalesMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/settings/danger/clear-sales", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirm: "CONFIRM" }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error ?? "Failed");
      return json.data;
    },
    onSuccess: (d: { salesDeleted: number; itemsDeleted: number }) => {
      toast.success(
        `Cleared ${d.salesDeleted} sales and ${d.itemsDeleted} sale items`,
      );
      closeDanger();
      queryClient.invalidateQueries({ queryKey: ["settings"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const resetLogsMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/settings/danger/clear-logs", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirm: "CONFIRM" }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error ?? "Failed");
      return json.data;
    },
    onSuccess: (d: { deleted: number }) => {
      toast.success(`Reset ${d.deleted} activity log entries`);
      closeDanger();
      queryClient.invalidateQueries({ queryKey: ["settings"] });
      queryClient.invalidateQueries({ queryKey: ["activity-logs"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  function closeDanger() {
    setDangerAction(null);
    setConfirmText("");
  }

  if (!user || user.role !== "OWNER") {
    return <AccessDenied />;
  }

  const saving = saveMutation.isPending;
  const dangerPending = clearSalesMutation.isPending || resetLogsMutation.isPending;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Settings"
        subtitle="Configure your pharmacy system"
        actions={
          <Button
            onClick={() => saveMutation.mutate(form)}
            disabled={saving || isLoading}
            className="bg-primary text-primary-foreground hover:bg-primary/90"
          >
            {saving ? (
              <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
            ) : (
              <Save className="mr-1.5 h-4 w-4" />
            )}
            Save Changes
          </Button>
        }
      />

      {isLoading || !data ? (
        <SettingsSkeleton />
      ) : (
        <Tabs defaultValue="pharmacy" className="space-y-4">
          <TabsList className="grid w-full grid-cols-2 sm:grid-cols-4">
            <TabsTrigger value="pharmacy" className="gap-1.5">
              <Building2 className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Pharmacy</span>
            </TabsTrigger>
            <TabsTrigger value="notifications" className="gap-1.5">
              <Bell className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Notifications</span>
            </TabsTrigger>
            <TabsTrigger value="backup" className="gap-1.5">
              <Database className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Backup</span>
            </TabsTrigger>
            <TabsTrigger value="danger" className="gap-1.5 text-rose-600">
              <ShieldAlert className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Danger Zone</span>
            </TabsTrigger>
          </TabsList>

          {/* ----------------------------------------------------------------- */}
          {/* Pharmacy info                                                     */}
          {/* ----------------------------------------------------------------- */}
          <TabsContent value="pharmacy" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <Building2 className="h-4 w-4 text-primary" />
                  Pharmacy Information
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <Field label="Pharmacy Name" required>
                    <Input
                      value={form.pharmacyName}
                      onChange={(e) =>
                        setForm({ ...form, pharmacyName: e.target.value })
                      }
                      placeholder="MULUADU PHARMACY"
                    />
                  </Field>
                  <Field label="Currency Symbol">
                    <Input
                      value={form.currencySymbol}
                      onChange={(e) =>
                        setForm({ ...form, currencySymbol: e.target.value })
                      }
                      placeholder="ETB"
                      maxLength={3}
                    />
                  </Field>
                  <Field label="Phone">
                    <Input
                      value={form.pharmacyPhone}
                      onChange={(e) =>
                        setForm({ ...form, pharmacyPhone: e.target.value })
                      }
                      placeholder="+1 (555) 010-2030"
                    />
                  </Field>
                  <Field label="Email">
                    <Input
                      type="email"
                      value={form.pharmacyEmail}
                      onChange={(e) =>
                        setForm({ ...form, pharmacyEmail: e.target.value })
                      }
                      placeholder="hello@pharmahub.com"
                    />
                  </Field>
                  <Field label="Address" className="sm:col-span-2">
                    <Input
                      value={form.pharmacyAddress}
                      onChange={(e) =>
                        setForm({ ...form, pharmacyAddress: e.target.value })
                      }
                      placeholder="123 Wellness St, City"
                    />
                  </Field>
                  <Field label="Tax Rate (%)">
                    <Input
                      type="number"
                      min="0"
                      step="0.01"
                      value={form.taxRate}
                      onChange={(e) =>
                        setForm({ ...form, taxRate: e.target.value })
                      }
                      placeholder="0"
                    />
                  </Field>
                  <Field label="Low Stock Threshold (default for new medicines)">
                    <Input
                      type="number"
                      min="0"
                      value={form.lowStockThreshold}
                      onChange={(e) =>
                        setForm({ ...form, lowStockThreshold: e.target.value })
                      }
                      placeholder="10"
                    />
                  </Field>
                  <Field label="Logo URL (optional)" className="sm:col-span-2">
                    <Input
                      type="url"
                      value={form.logoUrl}
                      onChange={(e) =>
                        setForm({ ...form, logoUrl: e.target.value })
                      }
                      placeholder="https://..."
                    />
                  </Field>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* ----------------------------------------------------------------- */}
          {/* Notifications                                                     */}
          {/* ----------------------------------------------------------------- */}
          <TabsContent value="notifications" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <Bell className="h-4 w-4 text-primary" />
                  Notification Preferences
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-1">
                <ToggleRow
                  label="Low Stock Alerts"
                  description="Notify when medicines reach their reorder level."
                  checked={form.notifyLowStock}
                  onChange={(v) => setForm({ ...form, notifyLowStock: v })}
                />
                <ToggleRow
                  label="Expiration Alerts"
                  description="Notify when medicines are expiring within 30 days."
                  checked={form.notifyExpiration}
                  onChange={(v) => setForm({ ...form, notifyExpiration: v })}
                />
                <ToggleRow
                  label="Low Sales Alerts"
                  description="Notify when daily sales fall below a threshold of the 7-day average."
                  checked={form.notifyLowSales}
                  onChange={(v) => setForm({ ...form, notifyLowSales: v })}
                />
                <div className="grid grid-cols-1 gap-4 border-t pt-4 sm:grid-cols-2">
                  <Field label="Large Expense Threshold (ETB)">
                    <Input
                      type="number"
                      min="0"
                      value={form.largeExpenseThreshold}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          largeExpenseThreshold: e.target.value,
                        })
                      }
                      placeholder="1000"
                    />
                  </Field>
                  <Field label="Low Sales Threshold (% of 7-day average)">
                    <Input
                      type="number"
                      min="0"
                      max="100"
                      value={form.lowSalesThreshold}
                      onChange={(e) =>
                        setForm({ ...form, lowSalesThreshold: e.target.value })
                      }
                      placeholder="50"
                    />
                  </Field>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* ----------------------------------------------------------------- */}
          {/* Backup & Data Management                                          */}
          {/* ----------------------------------------------------------------- */}
          <TabsContent value="backup" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <Download className="h-4 w-4 text-primary" />
                  Data Export
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <DownloadCard
                    icon={FileJson}
                    title="Full Backup"
                    description="JSON file with every table."
                    href="/api/data-export/all"
                    tone="emerald"
                  />
                  <DownloadCard
                    icon={FileSpreadsheet}
                    title="Medicines (CSV)"
                    description="Full catalog export."
                    href="/api/data-export/medicines"
                    tone="sky"
                  />
                  <DownloadCard
                    icon={FileSpreadsheet}
                    title="Sales (CSV)"
                    description="All sales records."
                    href="/api/data-export/sales"
                    tone="violet"
                  />
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <Database className="h-4 w-4 text-primary" />
                  Database Stats
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                  {Object.entries(data.stats).map(([key, val]) => (
                    <div
                      key={key}
                      className="rounded-lg border bg-muted/30 p-3"
                    >
                      <p className="text-[10px] uppercase tracking-wide text-muted-foreground">
                        {prettifyKey(key)}
                      </p>
                      <p className="mt-1 text-lg font-semibold">
                        {val.toLocaleString()}
                      </p>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* ----------------------------------------------------------------- */}
          {/* Danger Zone                                                       */}
          {/* ----------------------------------------------------------------- */}
          <TabsContent value="danger" className="space-y-4">
            <Card className="border-rose-300 dark:border-rose-500/40">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base text-rose-600">
                  <ShieldAlert className="h-4 w-4" />
                  Danger Zone
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <DangerRow
                  icon={Trash2}
                  title="Clear All Sales"
                  description="Permanently delete every sale and sale item from the database. This cannot be undone."
                  buttonLabel="Clear Sales"
                  onAction={() => setDangerAction("clearSales")}
                />
                <DangerRow
                  icon={AlertTriangle}
                  title="Reset Activity Logs"
                  description="Permanently delete every activity log entry. This cannot be undone."
                  buttonLabel="Reset Logs"
                  onAction={() => setDangerAction("resetLogs")}
                />
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      )}

      <DangerConfirmDialog
        open={dangerAction !== null}
        title={
          dangerAction === "clearSales"
            ? "Clear ALL sales data?"
            : "Reset ALL activity logs?"
        }
        description={
          dangerAction === "clearSales"
            ? "This permanently deletes every sale and sale item. To confirm, type CONFIRM below."
            : "This permanently deletes every activity log entry. To confirm, type CONFIRM below."
        }
        loading={dangerPending}
        confirmText={confirmText}
        onConfirmTextChange={setConfirmText}
        onCancel={closeDanger}
        onConfirm={() => {
          if (confirmText !== "CONFIRM") {
            toast.error('You must type "CONFIRM" to proceed.');
            return;
          }
          if (dangerAction === "clearSales") clearSalesMutation.mutate();
          else if (dangerAction === "resetLogs") resetLogsMutation.mutate();
        }}
      />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Sub-components
// ---------------------------------------------------------------------------

function Field({
  label,
  required,
  children,
  className,
}: {
  label: string;
  required?: boolean;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("space-y-1.5", className)}>
      <Label className="text-xs font-medium">
        {label} {required && <span className="text-rose-500">*</span>}
      </Label>
      {children}
    </div>
  );
}

function ToggleRow({
  label,
  description,
  checked,
  onChange,
}: {
  label: string;
  description: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-4 border-b py-3 last:border-0">
      <div className="space-y-0.5">
        <p className="text-sm font-medium">{label}</p>
        <p className="text-xs text-muted-foreground">{description}</p>
      </div>
      <Switch checked={checked} onCheckedChange={onChange} />
    </div>
  );
}

function DownloadCard({
  icon: Icon,
  title,
  description,
  href,
  tone,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  description: string;
  href: string;
  tone: "emerald" | "sky" | "violet";
}) {
  const toneClass = {
    emerald:
      "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300",
    sky: "bg-sky-100 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300",
    violet:
      "bg-violet-100 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300",
  }[tone];
  return (
    <a
      href={href}
      download
      className="group flex flex-col gap-2 rounded-xl border bg-card p-4 transition-colors hover:border-primary/40 hover:bg-muted/30"
    >
      <span
        className={cn(
          "flex h-9 w-9 items-center justify-center rounded-lg",
          toneClass,
        )}
      >
        <Icon className="h-4 w-4" />
      </span>
      <p className="text-sm font-medium">{title}</p>
      <p className="text-xs text-muted-foreground">{description}</p>
      <span className="mt-auto inline-flex items-center gap-1 text-xs font-medium text-primary">
        <Download className="h-3 w-3" />
        Download
      </span>
    </a>
  );
}

function DangerRow({
  icon: Icon,
  title,
  description,
  buttonLabel,
  onAction,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  description: string;
  buttonLabel: string;
  onAction: () => void;
}) {
  return (
    <div className="flex flex-col gap-3 rounded-lg border border-rose-200 bg-rose-50/40 p-4 dark:border-rose-500/30 dark:bg-rose-500/5 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-start gap-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300">
          <Icon className="h-4 w-4" />
        </span>
        <div className="space-y-0.5">
          <p className="text-sm font-semibold text-rose-700 dark:text-rose-300">
            {title}
          </p>
          <p className="text-xs text-muted-foreground">{description}</p>
        </div>
      </div>
      <Button
        variant="outline"
        size="sm"
        onClick={onAction}
        className="border-rose-300 text-rose-700 hover:bg-rose-100 hover:text-rose-800 dark:border-rose-500/40 dark:text-rose-300 dark:hover:bg-rose-500/10"
      >
        {buttonLabel}
      </Button>
    </div>
  );
}

function DangerConfirmDialog({
  open,
  title,
  description,
  loading,
  confirmText,
  onConfirmTextChange,
  onCancel,
  onConfirm,
}: {
  open: boolean;
  title: string;
  description: string;
  loading: boolean;
  confirmText: string;
  onConfirmTextChange: (v: string) => void;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onCancel()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="text-rose-600">{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <div className="space-y-2">
          <Label className="text-xs font-medium">
            Type <span className="font-mono font-semibold">CONFIRM</span> to
            proceed
          </Label>
          <Input
            value={confirmText}
            onChange={(e) => onConfirmTextChange(e.target.value)}
            placeholder="CONFIRM"
            autoFocus
            className="font-mono"
          />
        </div>
        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={onCancel}
            disabled={loading}
          >
            Cancel
          </Button>
          <Button
            type="button"
            onClick={onConfirm}
            disabled={loading || confirmText !== "CONFIRM"}
            className="bg-rose-600 text-white hover:bg-rose-700"
          >
            {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Execute
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function AccessDenied() {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 text-center">
      <span className="flex h-14 w-14 items-center justify-center rounded-full bg-rose-100 text-rose-600 dark:bg-rose-500/15 dark:text-rose-300">
        <ShieldAlert className="h-7 w-7" />
      </span>
      <div>
        <p className="text-lg font-semibold">Owner access required</p>
        <p className="text-sm text-muted-foreground">
          Settings can only be managed by the pharmacy owner.
        </p>
      </div>
    </div>
  );
}

function SettingsSkeleton() {
  return (
    <div className="space-y-4">
      <Skeleton className="h-10 w-full" />
      <Skeleton className="h-64 w-full" />
    </div>
  );
}

function prettifyKey(key: string): string {
  return key
    .replace(/([A-Z])/g, " $1")
    .replace(/^./, (s) => s.toUpperCase())
    .trim();
}
