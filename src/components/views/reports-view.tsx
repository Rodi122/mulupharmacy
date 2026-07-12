"use client";

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { format, parseISO } from "date-fns";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from "recharts";
import {
  TrendingUp,
  DollarSign,
  Wallet,
  PiggyBank,
  ArrowDownRight,
  ArrowUpRight,
  Download,
  Printer,
  Inbox,
  ShieldAlert,
} from "lucide-react";

import { useAuthStore } from "@/lib/stores/auth-store";
import { getExpenseCategoryMeta } from "@/lib/expense-categories";
import { PageHeader } from "@/components/app/page-header";
import { StatCard } from "@/components/app/stat-card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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
import { cn } from "@/lib/utils";
import { formatCurrency as formatCurrencyETB, formatCurrencyShort as formatCurrencyShortETB } from "@/lib/format";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface ReportSummary {
  totalRevenue: number;
  totalExpenses: number;
  totalPurchases: number;
  grossProfit: number;
  netProfit: number;
  salesCount: number;
  returnsCount: number;
  returnsTotal: number;
}

interface TrendPoint {
  date: string;
  label: string;
  revenue: number;
  expenses: number;
  profit: number;
}

interface ExpenseBreakdownItem {
  category: string;
  total: number;
  count: number;
}

interface RevenueBreakdownItem {
  date: string;
  label: string;
  salesCount: number;
  salesTotal: number;
  returnsTotal: number;
  netRevenue: number;
}

interface CashFlow {
  inflows: number;
  outflows: number;
  net: number;
  details: {
    sales: number;
    expenses: number;
    purchases: number;
  };
}

interface ReportData {
  period: {
    from: string;
    to: string;
    label: string;
    bucket: "hour" | "day" | "month";
  };
  summary: ReportSummary;
  revenueTrend: TrendPoint[];
  expenseBreakdown: ExpenseBreakdownItem[];
  revenueBreakdown: RevenueBreakdownItem[];
  cashFlow: CashFlow;
}

// ---------------------------------------------------------------------------
// Constants & helpers
// ---------------------------------------------------------------------------

type PeriodValue = "today" | "week" | "month" | "year" | "custom";

const PERIOD_OPTIONS: { value: PeriodValue; label: string }[] = [
  { value: "today", label: "Today" },
  { value: "week", label: "This Week" },
  { value: "month", label: "This Month" },
  { value: "year", label: "This Year" },
  { value: "custom", label: "Custom Range" },
];

function formatCurrency(n: number): string {
  return formatCurrencyETB(n);
}

function formatCurrencyShort(n: number): string {
  return formatCurrencyShortETB(n);
}

const CHART_EMERALD = "oklch(0.6 0.15 160)";
const CHART_ROSE = "oklch(0.65 0.2 25)";
const CHART_AMBER = "oklch(0.78 0.16 80)";
const CHART_SKY = "oklch(0.7 0.13 240)";
const CHART_VIOLET = "oklch(0.7 0.15 290)";

// ---------------------------------------------------------------------------
// Main view
// ---------------------------------------------------------------------------

export function ReportsView() {
  const { user } = useAuthStore();
  const isOwner = user?.role === "OWNER";

  const [period, setPeriod] = useState<PeriodValue>("month");
  const [customFrom, setCustomFrom] = useState("");
  const [customTo, setCustomTo] = useState("");

  const queryParams = useMemo(() => {
    const params = new URLSearchParams({ period });
    if (period === "custom") {
      if (customFrom) params.set("from", customFrom);
      if (customTo) params.set("to", customTo);
    }
    return params.toString();
  }, [period, customFrom, customTo]);

  const canFetch = period !== "custom" || (customFrom && customTo);

  const { data, isLoading, error } = useQuery<ReportData>({
    queryKey: ["reports", "summary", queryParams],
    queryFn: async () => {
      const res = await fetch(`/api/reports/summary?${queryParams}`, {
        cache: "no-store",
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error ?? "Failed to load report");
      }
      return json.data as ReportData;
    },
    enabled: canFetch,
    retry: false,
  });

  if (error) {
    toast.error(error instanceof Error ? error.message : "Failed to load report");
  }

  // RBAC: OWNER only — if an ADMIN somehow reaches this view, block it.
  if (!isOwner) {
    return (
      <div className="space-y-6">
        <PageHeader title="Financial Reports" subtitle="Owner-only financial reporting" />
        <Card>
          <CardContent className="flex flex-col items-center justify-center gap-3 py-16 text-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-full bg-rose-100 text-rose-600 dark:bg-rose-500/15 dark:text-rose-300">
              <ShieldAlert className="h-7 w-7" />
            </div>
            <div className="space-y-1">
              <p className="text-lg font-semibold text-foreground">Access Denied</p>
              <p className="max-w-sm text-sm text-muted-foreground">
                Financial reports are restricted to owners. Please contact an owner if
                you need access to this information.
              </p>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Financial Reports"
        subtitle={data ? data.period.label : "Comprehensive financial reporting"}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Select
              value={period}
              onValueChange={(v) => setPeriod(v as PeriodValue)}
            >
              <SelectTrigger className="h-9 w-[150px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {PERIOD_OPTIONS.map((o) => (
                  <SelectItem key={o.value} value={o.value}>
                    {o.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button
              variant="outline"
              size="sm"
              className="h-9"
              onClick={() => exportCsv(data)}
              disabled={!data}
            >
              <Download className="mr-1.5 h-4 w-4" />
              Export CSV
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="h-9"
              onClick={() => window.print()}
              disabled={!data}
            >
              <Printer className="mr-1.5 h-4 w-4" />
              Print
            </Button>
          </div>
        }
      />

      {/* Custom range date pickers */}
      {period === "custom" && (
        <Card>
          <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-end">
            <div className="space-y-1.5">
              <Label className="text-xs font-medium">From</Label>
              <Input
                type="date"
                value={customFrom}
                onChange={(e) => setCustomFrom(e.target.value)}
                className="h-9 sm:w-[180px]"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-medium">To</Label>
              <Input
                type="date"
                value={customTo}
                onChange={(e) => setCustomTo(e.target.value)}
                className="h-9 sm:w-[180px]"
              />
            </div>
            {!canFetch && (
              <p className="text-xs text-muted-foreground">
                Select both dates to load the report.
              </p>
            )}
          </CardContent>
        </Card>
      )}

      {isLoading || !data ? (
        <ReportsSkeleton />
      ) : (
        <ReportContent data={data} />
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Report content
// ---------------------------------------------------------------------------

function ReportContent({ data }: { data: ReportData }) {
  const { summary, revenueTrend, expenseBreakdown, revenueBreakdown, cashFlow, period } =
    data;

  return (
    <div className="space-y-6">
      {/* Summary cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Total Revenue"
          value={formatCurrency(summary.totalRevenue)}
          subtitle={`${summary.salesCount} sale(s) · ${summary.returnsCount} return(s)`}
          icon={DollarSign}
          iconClassName="bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300"
        />
        <StatCard
          label="Total Expenses"
          value={formatCurrency(summary.totalExpenses)}
          subtitle={`${expenseBreakdown.length} categor(y)`}
          icon={Wallet}
          iconClassName="bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300"
        />
        <StatCard
          label="Gross Profit"
          value={formatCurrency(summary.grossProfit)}
          subtitle="Revenue minus cost of goods"
          icon={TrendingUp}
          iconClassName="bg-sky-100 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300"
        />
        <StatCard
          label="Net Profit"
          value={formatCurrency(summary.netProfit)}
          subtitle="Gross profit minus expenses"
          icon={PiggyBank}
          iconClassName="bg-violet-100 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300"
        />
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Revenue vs Expenses */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base font-semibold">
              Revenue vs Expenses
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="h-72 w-full">
              {revenueTrend.length === 0 ? (
                <EmptyChart label="No data in this period" />
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={revenueTrend}>
                    <CartesianGrid
                      strokeDasharray="3 3"
                      stroke="oklch(0.92 0.005 240)"
                      vertical={false}
                    />
                    <XAxis
                      dataKey="label"
                      tick={{ fontSize: 11, fill: "oklch(0.5 0.01 240)" }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      tick={{ fontSize: 11, fill: "oklch(0.5 0.01 240)" }}
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={(v) => formatCurrencyShort(v)}
                    />
                    <Tooltip
                      contentStyle={{
                        borderRadius: 12,
                        border: "1px solid oklch(0.92 0.005 240)",
                        fontSize: 12,
                      }}
                      formatter={(v: number, name) => [formatCurrency(v), name]}
                    />
                    <Legend wrapperStyle={{ fontSize: 12 }} iconType="circle" />
                    <Bar
                      dataKey="revenue"
                      name="Revenue"
                      fill={CHART_EMERALD}
                      radius={[4, 4, 0, 0]}
                      barSize={14}
                    />
                    <Bar
                      dataKey="expenses"
                      name="Expenses"
                      fill={CHART_ROSE}
                      radius={[4, 4, 0, 0]}
                      barSize={14}
                    />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Profit trend */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base font-semibold">Profit Trend</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="h-72 w-full">
              {revenueTrend.length === 0 ? (
                <EmptyChart label="No data in this period" />
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={revenueTrend}>
                    <defs>
                      <linearGradient id="profitFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor={CHART_VIOLET} stopOpacity={0.4} />
                        <stop offset="95%" stopColor={CHART_VIOLET} stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid
                      strokeDasharray="3 3"
                      stroke="oklch(0.92 0.005 240)"
                      vertical={false}
                    />
                    <XAxis
                      dataKey="label"
                      tick={{ fontSize: 11, fill: "oklch(0.5 0.01 240)" }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      tick={{ fontSize: 11, fill: "oklch(0.5 0.01 240)" }}
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={(v) => formatCurrencyShort(v)}
                    />
                    <Tooltip
                      contentStyle={{
                        borderRadius: 12,
                        border: "1px solid oklch(0.92 0.005 240)",
                        fontSize: 12,
                      }}
                      formatter={(v: number) => [formatCurrency(v), "Profit"]}
                    />
                    <Area
                      type="monotone"
                      dataKey="profit"
                      stroke={CHART_VIOLET}
                      strokeWidth={2}
                      fill="url(#profitFill)"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Expense breakdown donut */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base font-semibold">
            Expense Breakdown by Category
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div className="h-72 w-full">
              {expenseBreakdown.length === 0 ? (
                <EmptyChart label="No expenses in this period" />
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={expenseBreakdown}
                      dataKey="total"
                      nameKey="category"
                      innerRadius={55}
                      outerRadius={95}
                      paddingAngle={2}
                    >
                      {expenseBreakdown.map((e) => {
                        const meta = getExpenseCategoryMeta(e.category);
                        return <Cell key={e.category} fill={meta.chartColor} />;
                      })}
                    </Pie>
                    <Tooltip
                      contentStyle={{
                        borderRadius: 12,
                        border: "1px solid oklch(0.92 0.005 240)",
                        fontSize: 12,
                      }}
                      formatter={(v: number, _n, p) => {
                        const meta = getExpenseCategoryMeta(
                          (p?.payload as ExpenseBreakdownItem)?.category ?? "",
                        );
                        return [formatCurrency(v), meta.label];
                      }}
                    />
                    <Legend
                      wrapperStyle={{ fontSize: 12 }}
                      iconType="circle"
                      formatter={(value) => {
                        const meta = getExpenseCategoryMeta(String(value));
                        return meta.label;
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              )}
            </div>
            <ExpenseBreakdownTable items={expenseBreakdown} />
          </div>
        </CardContent>
      </Card>

      {/* Detailed tables */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Revenue breakdown */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base font-semibold">
              Revenue Breakdown
            </CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <RevenueBreakdownTable items={revenueBreakdown} />
          </CardContent>
        </Card>

        {/* Cash flow */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base font-semibold">
              Cash Flow Summary
            </CardTitle>
            <p className="text-xs text-muted-foreground">
              Period: {period.label}
            </p>
          </CardHeader>
          <CardContent>
            <CashFlowPanel cashFlow={cashFlow} />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Sub-components
// ---------------------------------------------------------------------------

function ExpenseBreakdownTable({ items }: { items: ExpenseBreakdownItem[] }) {
  if (items.length === 0) {
    return (
      <div className="flex h-72 flex-col items-center justify-center gap-2 text-muted-foreground">
        <Inbox className="h-6 w-6 opacity-40" />
        <p className="text-xs">No expense data for this period.</p>
      </div>
    );
  }
  const total = items.reduce((acc, i) => acc + i.total, 0);
  return (
    <div className="flex h-full flex-col justify-center">
      <Table>
        <TableHeader>
          <TableRow className="bg-muted/40">
            <TableHead className="text-xs font-semibold uppercase tracking-wide">Category</TableHead>
            <TableHead className="text-right text-xs font-semibold uppercase tracking-wide">Count</TableHead>
            <TableHead className="text-right text-xs font-semibold uppercase tracking-wide">Total</TableHead>
            <TableHead className="text-right text-xs font-semibold uppercase tracking-wide">%</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {items.map((e) => {
            const meta = getExpenseCategoryMeta(e.category);
            const pct = total > 0 ? (e.total / total) * 100 : 0;
            return (
              <TableRow key={e.category} className="hover:bg-muted/30">
                <TableCell>
                  <span className="flex items-center gap-2 text-sm font-medium">
                    <meta.icon className="h-3.5 w-3.5" />
                    {meta.label}
                  </span>
                </TableCell>
                <TableCell className="text-right text-sm">{e.count}</TableCell>
                <TableCell className="text-right text-sm font-semibold text-rose-600">
                  {formatCurrency(e.total)}
                </TableCell>
                <TableCell className="text-right text-xs text-muted-foreground">
                  {pct.toFixed(1)}%
                </TableCell>
              </TableRow>
            );
          })}
          <TableRow className="border-t-2 bg-muted/20">
            <TableCell className="text-sm font-semibold">Total</TableCell>
            <TableCell className="text-right text-sm font-semibold">
              {items.reduce((acc, i) => acc + i.count, 0)}
            </TableCell>
            <TableCell className="text-right text-sm font-semibold">
              {formatCurrency(total)}
            </TableCell>
            <TableCell className="text-right text-xs text-muted-foreground">100%</TableCell>
          </TableRow>
        </TableBody>
      </Table>
    </div>
  );
}

function RevenueBreakdownTable({ items }: { items: RevenueBreakdownItem[] }) {
  if (items.length === 0) {
    return (
      <div className="flex h-32 flex-col items-center justify-center gap-2 text-muted-foreground">
        <Inbox className="h-6 w-6 opacity-40" />
        <p className="text-xs">No revenue data for this period.</p>
      </div>
    );
  }
  return (
    <div className="max-h-80 overflow-y-auto">
      <Table>
        <TableHeader>
          <TableRow className="bg-muted/40 sticky top-0">
            <TableHead className="text-xs font-semibold uppercase tracking-wide">Period</TableHead>
            <TableHead className="text-right text-xs font-semibold uppercase tracking-wide">Sales</TableHead>
            <TableHead className="text-right text-xs font-semibold uppercase tracking-wide">Returns</TableHead>
            <TableHead className="text-right text-xs font-semibold uppercase tracking-wide">Net</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {items.map((r) => (
            <TableRow key={r.date} className="hover:bg-muted/30">
              <TableCell className="text-sm text-muted-foreground">{r.label}</TableCell>
              <TableCell className="text-right text-sm">
                <div className="font-medium text-foreground">{formatCurrency(r.salesTotal)}</div>
                <div className="text-[10px] text-muted-foreground">{r.salesCount} sale(s)</div>
              </TableCell>
              <TableCell className="text-right text-sm text-rose-600">
                {r.returnsTotal > 0 ? `−${formatCurrency(r.returnsTotal)}` : "—"}
              </TableCell>
              <TableCell className="text-right text-sm font-semibold text-emerald-600">
                {formatCurrency(r.netRevenue)}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

function CashFlowPanel({ cashFlow }: { cashFlow: CashFlow }) {
  const rows = [
    {
      label: "Sales (inflows)",
      value: cashFlow.details.sales,
      tone: "positive" as const,
      icon: ArrowUpRight,
    },
    {
      label: "Expenses (outflow)",
      value: -cashFlow.details.expenses,
      tone: "negative" as const,
      icon: ArrowDownRight,
    },
    {
      label: "Purchases (outflow)",
      value: -cashFlow.details.purchases,
      tone: "negative" as const,
      icon: ArrowDownRight,
    },
  ];
  return (
    <div className="space-y-4">
      <div className="space-y-2">
        {rows.map((r) => (
          <div
            key={r.label}
            className="flex items-center justify-between gap-3 rounded-lg border bg-card px-3 py-2.5"
          >
            <div className="flex items-center gap-2.5">
              <span
                className={cn(
                  "flex h-8 w-8 items-center justify-center rounded-lg",
                  r.tone === "positive"
                    ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300"
                    : "bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300",
                )}
              >
                <r.icon className="h-4 w-4" />
              </span>
              <span className="text-sm font-medium text-foreground">{r.label}</span>
            </div>
            <span
              className={cn(
                "text-sm font-semibold",
                r.value >= 0 ? "text-emerald-600" : "text-rose-600",
              )}
            >
              {r.value >= 0 ? "+" : "−"}
              {formatCurrency(Math.abs(r.value))}
            </span>
          </div>
        ))}
      </div>
      <Separator />
      <div className="grid grid-cols-3 gap-3 text-center">
        <CashFlowStat label="Inflows" value={cashFlow.inflows} tone="positive" />
        <CashFlowStat label="Outflows" value={cashFlow.outflows} tone="negative" />
        <CashFlowStat
          label="Net Cash Flow"
          value={cashFlow.net}
          tone={cashFlow.net >= 0 ? "positive" : "negative"}
        />
      </div>
    </div>
  );
}

function CashFlowStat({
  label,
  value,
  tone,
}: {
  label: string;
  value: number;
  tone: "positive" | "negative";
}) {
  return (
    <div
      className={cn(
        "rounded-lg border p-3",
        tone === "positive"
          ? "border-emerald-200 bg-emerald-50 dark:border-emerald-500/20 dark:bg-emerald-500/5"
          : "border-rose-200 bg-rose-50 dark:border-rose-500/20 dark:bg-rose-500/5",
      )}
    >
      <p className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
        {label}
      </p>
      <p
        className={cn(
          "mt-1 text-sm font-semibold",
          tone === "positive" ? "text-emerald-700 dark:text-emerald-300" : "text-rose-700 dark:text-rose-300",
        )}
      >
        {value >= 0 ? "+" : "−"}
        {formatCurrency(Math.abs(value))}
      </p>
    </div>
  );
}

function Separator() {
  return <div className="h-px w-full bg-border" />;
}

function EmptyChart({ label }: { label: string }) {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-2 text-muted-foreground">
      <Inbox className="h-6 w-6 opacity-40" />
      <p className="text-xs">{label}</p>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Skeleton
// ---------------------------------------------------------------------------

function ReportsSkeleton() {
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Card key={i}>
            <CardContent className="p-6">
              <Skeleton className="h-24 w-full" />
            </CardContent>
          </Card>
        ))}
      </div>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {Array.from({ length: 2 }).map((_, i) => (
          <Card key={i}>
            <CardHeader>
              <Skeleton className="h-5 w-48" />
            </CardHeader>
            <CardContent>
              <Skeleton className="h-72 w-full" />
            </CardContent>
          </Card>
        ))}
      </div>
      <Card>
        <CardHeader>
          <Skeleton className="h-5 w-64" />
        </CardHeader>
        <CardContent>
          <Skeleton className="h-72 w-full" />
        </CardContent>
      </Card>
    </div>
  );
}

// ---------------------------------------------------------------------------
// CSV export
// ---------------------------------------------------------------------------

function exportCsv(data: ReportData | undefined): void {
  if (!data) return;
  const lines: string[] = [];

  const escape = (val: string | number) => {
    const s = String(val);
    if (s.includes(",") || s.includes('"') || s.includes("\n")) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  };

  lines.push(`MULUADU PHARMACY Financial Report — ${data.period.label}`);
  lines.push(
    `Period,${escape(format(parseISO(data.period.from), "MMM d, yyyy"))} to ${escape(
      format(parseISO(data.period.to), "MMM d, yyyy"),
    )}`,
  );
  lines.push("");

  // Summary
  lines.push("SUMMARY");
  lines.push("Metric,Value");
  lines.push(`Total Revenue,${escape(data.summary.totalRevenue.toFixed(2))}`);
  lines.push(`Total Expenses,${escape(data.summary.totalExpenses.toFixed(2))}`);
  lines.push(`Total Purchases,${escape(data.summary.totalPurchases.toFixed(2))}`);
  lines.push(`Gross Profit,${escape(data.summary.grossProfit.toFixed(2))}`);
  lines.push(`Net Profit,${escape(data.summary.netProfit.toFixed(2))}`);
  lines.push(`Sales Count,${data.summary.salesCount}`);
  lines.push(`Returns Count,${data.summary.returnsCount}`);
  lines.push(`Returns Total,${escape(data.summary.returnsTotal.toFixed(2))}`);
  lines.push("");

  // Revenue trend
  lines.push("REVENUE TREND");
  lines.push("Period,Revenue,Expenses,Profit");
  for (const p of data.revenueTrend) {
    lines.push(
      [escape(p.label), p.revenue.toFixed(2), p.expenses.toFixed(2), p.profit.toFixed(2)].join(","),
    );
  }
  lines.push("");

  // Expense breakdown
  lines.push("EXPENSE BREAKDOWN");
  lines.push("Category,Count,Total");
  for (const e of data.expenseBreakdown) {
    lines.push(
      [escape(getExpenseCategoryMeta(e.category).label), e.count, e.total.toFixed(2)].join(","),
    );
  }
  lines.push("");

  // Revenue breakdown
  lines.push("REVENUE BREAKDOWN");
  lines.push("Period,Sales Count,Sales Total,Returns Total,Net Revenue");
  for (const r of data.revenueBreakdown) {
    lines.push(
      [
        escape(r.label),
        r.salesCount,
        r.salesTotal.toFixed(2),
        r.returnsTotal.toFixed(2),
        r.netRevenue.toFixed(2),
      ].join(","),
    );
  }
  lines.push("");

  // Cash flow
  lines.push("CASH FLOW");
  lines.push("Type,Amount");
  lines.push(`Sales Inflows,${escape(data.cashFlow.details.sales.toFixed(2))}`);
  lines.push(`Expenses Outflow,${escape(data.cashFlow.details.expenses.toFixed(2))}`);
  lines.push(`Purchases Outflow,${escape(data.cashFlow.details.purchases.toFixed(2))}`);
  lines.push(`Total Inflows,${escape(data.cashFlow.inflows.toFixed(2))}`);
  lines.push(`Total Outflows,${escape(data.cashFlow.outflows.toFixed(2))}`);
  lines.push(`Net Cash Flow,${escape(data.cashFlow.net.toFixed(2))}`);

  const csv = lines.join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `pharmahub-report-${format(new Date(), "yyyyMMdd-HHmmss")}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
