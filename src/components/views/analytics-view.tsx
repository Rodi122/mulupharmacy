"use client";

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { format, parseISO } from "date-fns";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  LineChart,
  Line,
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
  ShoppingCart,
  DollarSign,
  TrendingUp,
  Package,
  Crown,
  Inbox,
  ArrowUpRight,
  ArrowDownRight,
  Boxes,
  AlertTriangle,
  Clock,
  XCircle,
  CheckCircle2,
  Truck,
  ShieldCheck,
  Sparkles,
  Loader2,
  Lightbulb,
  Target,
  TriangleAlert,
  Wand2,
} from "lucide-react";

import { useAuthStore } from "@/lib/stores/auth-store";
import { PageHeader } from "@/components/app/page-header";
import { StatCard } from "@/components/app/stat-card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Progress } from "@/components/ui/progress";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { formatCurrency as formatCurrencyETB, formatCurrencyShort as formatCurrencyShortETB } from "@/lib/format";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

type PeriodValue = "week" | "month" | "quarter" | "year";

interface SalesPerformanceData {
  period: { label: string; from: string; to: string };
  stats: {
    totalSales: number;
    totalRevenue: number;
    avgSaleValue: number;
    totalItemsSold: number;
    previousRevenue: number;
    revenueChangePct: number | null;
  };
  monthlyTrend: { month: string; revenue: number; count: number }[];
  dailyComparison: {
    date: string;
    thisPeriod: number;
    previousPeriod: number;
  }[];
}

interface ProductPerformanceData {
  period: { label: string; from: string; to: string };
  topSelling: { name: string; quantity: number; revenue: number }[];
  leastSelling: { name: string; quantity: number; revenue: number }[];
  fastMoving: { name: string; quantity: number }[];
  slowMoving: { name: string; quantity: number }[];
  highestProfit: { name: string; profit: number; quantity: number }[];
  highestProfitVisible: boolean;
  fastMovingThreshold: number;
  slowMovingThreshold: number;
}

interface CategorySupplierData {
  period: { label: string; from: string; to: string };
  categoryPerformance: {
    name: string;
    medicineCount: number;
    itemsSold: number;
    revenue: number;
    percentage: number;
  }[];
  supplierPerformance: {
    name: string;
    company: string | null;
    productCount: number;
    purchaseCount: number;
    purchaseAmount: number;
    outstandingBalance: number;
  }[];
}

interface InventoryAnalyticsData {
  status: {
    inStock: number;
    lowStock: number;
    outOfStock: number;
    expired: number;
    total: number;
  };
  expirationAnalysis: {
    id: string;
    medicine: string;
    expirationDate: string;
    daysLeft: number;
    category: string;
  }[];
  expirationBuckets: { within30: number; within60: number; within90: number };
  inventoryValueByCategory: { category: string; value: number; count: number }[];
  stockMovementTrend: { date: string; stockIn: number; stockOut: number }[];
  generatedAt: string;
}

interface TrendsData {
  period: { label: string; from: string; to: string };
  weeklyComparison: { day: string; thisWeek: number; lastWeek: number }[];
  monthlyComparison: {
    thisMonth: {
      revenue: number;
      expenses: number;
      profit: number | null;
      salesCount: number;
    };
    lastMonth: {
      revenue: number;
      expenses: number;
      profit: number | null;
      salesCount: number;
    };
    changes: {
      revenue: number;
      expenses: number;
      profit: number | null;
      salesCount: number;
    };
  };
  yearlyTrend: { month: string; revenue: number }[];
}

// ---------------------------------------------------------------------------
// Constants & helpers
// ---------------------------------------------------------------------------

const PERIOD_OPTIONS: { value: PeriodValue; label: string }[] = [
  { value: "week", label: "This Week" },
  { value: "month", label: "This Month" },
  { value: "quarter", label: "This Quarter" },
  { value: "year", label: "This Year" },
];

const CHART_EMERALD = "oklch(0.6 0.15 160)";
const CHART_TEAL = "oklch(0.7 0.13 180)";
const CHART_LIGHT = "oklch(0.78 0.14 145)";
const CHART_AMBER = "oklch(0.78 0.16 80)";
const CHART_TERRACOTTA = "oklch(0.65 0.2 25)";
const CHART_SKY = "oklch(0.7 0.13 240)";
const CHART_VIOLET = "oklch(0.7 0.15 290)";

const PIE_COLORS = [
  CHART_EMERALD,
  CHART_TEAL,
  CHART_AMBER,
  CHART_TERRACOTTA,
  CHART_SKY,
  CHART_VIOLET,
  CHART_LIGHT,
  "oklch(0.72 0.13 200)",
];

function formatCurrency(n: number): string {
  return formatCurrencyETB(n);
}

function formatCurrencyShort(n: number): string {
  return formatCurrencyShortETB(n);
}

function formatNumber(n: number): string {
  return n.toLocaleString();
}

// ---------------------------------------------------------------------------
// Main view
// ---------------------------------------------------------------------------

export function AnalyticsView() {
  const { user } = useAuthStore();
  const isOwner = user?.role === "OWNER";
  const [period, setPeriod] = useState<PeriodValue>("month");

  const salesQ = useQuery<SalesPerformanceData>({
    queryKey: ["analytics", "sales-performance", period],
    queryFn: async () => {
      const res = await fetch(
        `/api/analytics/sales-performance?period=${period}`,
        { cache: "no-store" },
      );
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error ?? "Failed to load sales analytics");
      }
      return json.data as SalesPerformanceData;
    },
    retry: false,
  });

  const productQ = useQuery<ProductPerformanceData>({
    queryKey: ["analytics", "product-performance", period],
    queryFn: async () => {
      const res = await fetch(
        `/api/analytics/product-performance?period=${period}`,
        { cache: "no-store" },
      );
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error ?? "Failed to load product analytics");
      }
      return json.data as ProductPerformanceData;
    },
    retry: false,
  });

  const catQ = useQuery<CategorySupplierData>({
    queryKey: ["analytics", "category-supplier", period],
    queryFn: async () => {
      const res = await fetch(
        `/api/analytics/category-supplier?period=${period}`,
        { cache: "no-store" },
      );
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error ?? "Failed to load category analytics");
      }
      return json.data as CategorySupplierData;
    },
    retry: false,
  });

  const inventoryQ = useQuery<InventoryAnalyticsData>({
    queryKey: ["analytics", "inventory"],
    queryFn: async () => {
      const res = await fetch(`/api/analytics/inventory`, { cache: "no-store" });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error ?? "Failed to load inventory analytics");
      }
      return json.data as InventoryAnalyticsData;
    },
    retry: false,
  });

  const trendsQ = useQuery<TrendsData>({
    queryKey: ["analytics", "trends", period],
    queryFn: async () => {
      const res = await fetch(`/api/analytics/trends?period=${period}`, {
        cache: "no-store",
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error ?? "Failed to load trends");
      }
      return json.data as TrendsData;
    },
    retry: false,
  });

  // Surface any fetch error to the user (non-blocking).
  useMemo(() => {
    const err =
      salesQ.error || productQ.error || catQ.error || inventoryQ.error || trendsQ.error;
    if (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load analytics");
    }
  }, [salesQ.error, productQ.error, catQ.error, inventoryQ.error, trendsQ.error]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Analytics"
        subtitle="Business intelligence and insights"
        actions={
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
        }
      />

      {/* AI Insights section */}
      <AiInsightsSection isOwner={isOwner} />

      {/* Section 1 — Sales Performance */}
      <section className="space-y-4">
        <SectionHeading
          icon={TrendingUp}
          title="Sales Performance"
          subtitle={
            salesQ.data ? `Period: ${salesQ.data.period.label}` : undefined
          }
        />
        {salesQ.isLoading || !salesQ.data ? (
          <SalesPerformanceSkeleton />
        ) : (
          <SalesPerformanceSection data={salesQ.data} />
        )}
      </section>

      {/* Section 2 — Product Performance */}
      <section className="space-y-4">
        <SectionHeading
          icon={Package}
          title="Product Performance"
          subtitle={
            productQ.data ? `Period: ${productQ.data.period.label}` : undefined
          }
        />
        {productQ.isLoading || !productQ.data ? (
          <ProductPerformanceSkeleton />
        ) : (
          <ProductPerformanceSection data={productQ.data} isOwner={isOwner} />
        )}
      </section>

      {/* Section 3 — Category & Supplier */}
      <section className="space-y-4">
        <SectionHeading
          icon={Boxes}
          title="Category & Supplier Performance"
          subtitle={
            catQ.data ? `Period: ${catQ.data.period.label}` : undefined
          }
        />
        {catQ.isLoading || !catQ.data ? (
          <CategorySupplierSkeleton />
        ) : (
          <CategorySupplierSection data={catQ.data} />
        )}
      </section>

      {/* Section 4 — Inventory Analytics */}
      <section className="space-y-4">
        <SectionHeading
          icon={AlertTriangle}
          title="Inventory Analytics"
          subtitle="Live snapshot of stock, expirations and movements"
        />
        {inventoryQ.isLoading || !inventoryQ.data ? (
          <InventorySkeleton />
        ) : (
          <InventorySection data={inventoryQ.data} />
        )}
      </section>

      {/* Section 5 — Trends & Comparisons */}
      <section className="space-y-4">
        <SectionHeading
          icon={DollarSign}
          title="Trends & Comparisons"
          subtitle={
            trendsQ.data ? `Period: ${trendsQ.data.period.label}` : undefined
          }
        />
        {trendsQ.isLoading || !trendsQ.data ? (
          <TrendsSkeleton />
        ) : (
          <TrendsSection data={trendsQ.data} isOwner={isOwner} />
        )}
      </section>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Section heading
// ---------------------------------------------------------------------------

function SectionHeading({
  icon: Icon,
  title,
  subtitle,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  subtitle?: string;
}) {
  return (
    <div className="flex items-center gap-2.5">
      <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
        <Icon className="h-4 w-4" />
      </span>
      <div>
        <h2 className="text-base font-semibold tracking-tight">{title}</h2>
        {subtitle && (
          <p className="text-xs text-muted-foreground">{subtitle}</p>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Section 1 — Sales Performance
// ---------------------------------------------------------------------------

function SalesPerformanceSection({ data }: { data: SalesPerformanceData }) {
  const { stats, monthlyTrend, dailyComparison } = data;
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Total Sales"
          value={formatNumber(stats.totalSales)}
          subtitle="Completed transactions"
          icon={ShoppingCart}
          iconClassName="bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300"
        />
        <StatCard
          label="Total Revenue"
          value={formatCurrency(stats.totalRevenue)}
          subtitle={
            stats.revenueChangePct !== null
              ? `${stats.revenueChangePct >= 0 ? "+" : ""}${stats.revenueChangePct}% vs previous`
              : "vs previous period"
          }
          trend={stats.revenueChangePct ?? undefined}
          icon={DollarSign}
          iconClassName="bg-sky-100 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300"
        />
        <StatCard
          label="Avg Sale Value"
          value={formatCurrency(stats.avgSaleValue)}
          subtitle="Revenue / sale"
          icon={TrendingUp}
          iconClassName="bg-violet-100 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300"
        />
        <StatCard
          label="Items Sold"
          value={formatNumber(stats.totalItemsSold)}
          subtitle="Units across all sales"
          icon={Package}
          iconClassName="bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300"
        />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base font-semibold">
              Monthly Sales Trend — Last 6 Months
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="h-72 w-full">
              {monthlyTrend.every((m) => m.count === 0) ? (
                <EmptyChart label="No sales data in this range" />
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={monthlyTrend}>
                    <defs>
                      <linearGradient id="revFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor={CHART_EMERALD} stopOpacity={0.4} />
                        <stop offset="95%" stopColor={CHART_EMERALD} stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="oklch(0.92 0.005 240)" vertical={false} />
                    <XAxis
                      dataKey="month"
                      tick={{ fontSize: 11, fill: "oklch(0.5 0.01 240)" }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      yAxisId="left"
                      tick={{ fontSize: 11, fill: "oklch(0.5 0.01 240)" }}
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={(v) => formatCurrencyShort(v)}
                    />
                    <YAxis
                      yAxisId="right"
                      orientation="right"
                      tick={{ fontSize: 11, fill: "oklch(0.5 0.01 240)" }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      contentStyle={{
                        borderRadius: 12,
                        border: "1px solid oklch(0.92 0.005 240)",
                        fontSize: 12,
                      }}
                      formatter={(v: number, name) =>
                        name === "revenue"
                          ? [formatCurrency(v), "Revenue"]
                          : [v, "Sales"]
                      }
                    />
                    <Legend wrapperStyle={{ fontSize: 12 }} iconType="circle" />
                    <Area
                      yAxisId="left"
                      type="monotone"
                      dataKey="revenue"
                      name="revenue"
                      stroke={CHART_EMERALD}
                      strokeWidth={2}
                      fill="url(#revFill)"
                    />
                    <Line
                      yAxisId="right"
                      type="monotone"
                      dataKey="count"
                      name="count"
                      stroke={CHART_TERRACOTTA}
                      strokeWidth={2}
                      dot={{ r: 3, fill: CHART_TERRACOTTA }}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              )}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base font-semibold">
              Daily Comparison — This vs Previous Period
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="h-72 w-full">
              {dailyComparison.every((d) => d.thisPeriod === 0 && d.previousPeriod === 0) ? (
                <EmptyChart label="No data for comparison" />
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={dailyComparison}>
                    <CartesianGrid strokeDasharray="3 3" stroke="oklch(0.92 0.005 240)" vertical={false} />
                    <XAxis
                      dataKey="date"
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
                      formatter={(v: number) => formatCurrency(v)}
                    />
                    <Legend wrapperStyle={{ fontSize: 12 }} iconType="circle" />
                    <Bar dataKey="thisPeriod" name="This Period" fill={CHART_EMERALD} radius={[4, 4, 0, 0]} barSize={14} />
                    <Bar dataKey="previousPeriod" name="Previous Period" fill={CHART_LIGHT} radius={[4, 4, 0, 0]} barSize={14} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Section 2 — Product Performance
// ---------------------------------------------------------------------------

function ProductPerformanceSection({
  data,
  isOwner,
}: {
  data: ProductPerformanceData;
  isOwner: boolean;
}) {
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base font-semibold">
              Top 10 Selling Medicines
            </CardTitle>
            <p className="text-xs text-muted-foreground">By units sold</p>
          </CardHeader>
          <CardContent>
            <div className="h-80 w-full">
              {data.topSelling.length === 0 ? (
                <EmptyChart label="No sales in this period" />
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={data.topSelling}
                    layout="vertical"
                    margin={{ left: 10, right: 20 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="oklch(0.92 0.005 240)" horizontal={false} />
                    <XAxis
                      type="number"
                      tick={{ fontSize: 11, fill: "oklch(0.5 0.01 240)" }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      type="category"
                      dataKey="name"
                      tick={{ fontSize: 11, fill: "oklch(0.3 0.01 240)" }}
                      axisLine={false}
                      tickLine={false}
                      width={130}
                      tickFormatter={(v: string) =>
                        v.length > 18 ? v.slice(0, 17) + "…" : v
                      }
                    />
                    <Tooltip
                      contentStyle={{
                        borderRadius: 12,
                        border: "1px solid oklch(0.92 0.005 240)",
                        fontSize: 12,
                      }}
                      formatter={(v: number, _n, p) => [
                        `${v} units · ${formatCurrency(
                          (p?.payload as { revenue?: number })?.revenue ?? 0,
                        )}`,
                        "Sold",
                      ]}
                    />
                    <Bar
                      dataKey="quantity"
                      name="Units Sold"
                      fill={CHART_EMERALD}
                      radius={[0, 6, 6, 0]}
                      barSize={16}
                    />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base font-semibold">
              Least Selling Medicines
            </CardTitle>
            <p className="text-xs text-muted-foreground">Bottom 10 by units sold</p>
          </CardHeader>
          <CardContent className="p-0">
            <LeastSellingTable items={data.leastSelling} />
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base font-semibold">
            Fast Moving vs Slow Moving
          </CardTitle>
          <p className="text-xs text-muted-foreground">
            Fast: ≥ {data.fastMovingThreshold} units · Slow: ≤ {data.slowMovingThreshold} units
          </p>
        </CardHeader>
        <CardContent>
          <Tabs defaultValue="fast">
            <TabsList>
              <TabsTrigger value="fast">
                <ArrowUpRight className="h-3.5 w-3.5 text-emerald-600" />
                Fast ({data.fastMoving.length})
              </TabsTrigger>
              <TabsTrigger value="slow">
                <ArrowDownRight className="h-3.5 w-3.5 text-rose-600" />
                Slow ({data.slowMoving.length})
              </TabsTrigger>
            </TabsList>
            <TabsContent value="fast" className="mt-4">
              <MovingList
                items={data.fastMoving}
                tone="positive"
                emptyLabel="No fast-moving medicines in this period."
              />
            </TabsContent>
            <TabsContent value="slow" className="mt-4">
              <MovingList
                items={data.slowMoving}
                tone="negative"
                emptyLabel="No slow-moving medicines in this period."
              />
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2">
          <div className="flex items-center justify-between">
            <CardTitle className="text-base font-semibold">
              Highest Profit Medicines
            </CardTitle>
            {isOwner ? (
              <Badge className="border-transparent bg-violet-100 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300">
                <Crown className="mr-1 h-3 w-3" /> Owner only
              </Badge>
            ) : (
              <Badge className="border-transparent bg-slate-100 text-slate-600 dark:bg-slate-500/15 dark:text-slate-300">
                <ShieldCheck className="mr-1 h-3 w-3" /> Restricted
              </Badge>
            )}
          </div>
        </CardHeader>
        <CardContent>
          {isOwner ? (
            data.highestProfit.length === 0 ? (
              <EmptyChart label="No profit data in this period" />
            ) : (
              <div className="h-80 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={data.highestProfit}
                    layout="vertical"
                    margin={{ left: 10, right: 20 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="oklch(0.92 0.005 240)" horizontal={false} />
                    <XAxis
                      type="number"
                      tick={{ fontSize: 11, fill: "oklch(0.5 0.01 240)" }}
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={(v) => formatCurrencyShort(v)}
                    />
                    <YAxis
                      type="category"
                      dataKey="name"
                      tick={{ fontSize: 11, fill: "oklch(0.3 0.01 240)" }}
                      axisLine={false}
                      tickLine={false}
                      width={130}
                      tickFormatter={(v: string) =>
                        v.length > 18 ? v.slice(0, 17) + "…" : v
                      }
                    />
                    <Tooltip
                      contentStyle={{
                        borderRadius: 12,
                        border: "1px solid oklch(0.92 0.005 240)",
                        fontSize: 12,
                      }}
                      formatter={(v: number, _n, p) => [
                        `${formatCurrency(v)} · ${(p?.payload as { quantity?: number })?.quantity ?? 0} units`,
                        "Profit",
                      ]}
                    />
                    <Bar
                      dataKey="profit"
                      name="Profit"
                      fill={CHART_VIOLET}
                      radius={[0, 6, 6, 0]}
                      barSize={16}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )
          ) : (
            <div className="flex h-40 flex-col items-center justify-center gap-2 text-muted-foreground">
              <ShieldCheck className="h-6 w-6 opacity-40" />
              <p className="text-xs text-center">
                Profit data available to Owner only.
              </p>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function LeastSellingTable({
  items,
}: {
  items: { name: string; quantity: number; revenue: number }[];
}) {
  if (items.length === 0) {
    return (
      <div className="flex h-40 flex-col items-center justify-center gap-2 text-muted-foreground">
        <Inbox className="h-6 w-6 opacity-40" />
        <p className="text-xs">No items with sales in this period.</p>
      </div>
    );
  }
  return (
    <div className="max-h-80 overflow-y-auto">
      <Table>
        <TableHeader>
          <TableRow className="bg-muted/40 sticky top-0">
            <TableHead className="text-xs font-semibold uppercase tracking-wide">Medicine</TableHead>
            <TableHead className="text-right text-xs font-semibold uppercase tracking-wide">Units</TableHead>
            <TableHead className="text-right text-xs font-semibold uppercase tracking-wide">Revenue</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {items.map((it, idx) => (
            <TableRow key={`${it.name}-${idx}`} className="hover:bg-muted/30">
              <TableCell className="text-sm font-medium">{it.name}</TableCell>
              <TableCell className="text-right text-sm">
                <Badge variant="outline" className="border-transparent bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300">
                  {it.quantity}
                </Badge>
              </TableCell>
              <TableCell className="text-right text-sm font-medium">
                {formatCurrency(it.revenue)}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

function MovingList({
  items,
  tone,
  emptyLabel,
}: {
  items: { name: string; quantity: number }[];
  tone: "positive" | "negative";
  emptyLabel: string;
}) {
  if (items.length === 0) {
    return (
      <div className="flex h-32 flex-col items-center justify-center gap-2 text-muted-foreground">
        <Inbox className="h-6 w-6 opacity-40" />
        <p className="text-xs">{emptyLabel}</p>
      </div>
    );
  }
  const max = Math.max(...items.map((i) => i.quantity));
  return (
    <div className="space-y-2">
      {items.map((it, idx) => (
        <div
          key={`${it.name}-${idx}`}
          className="flex items-center gap-3 rounded-lg border bg-card px-3 py-2"
        >
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium">{it.name}</p>
            <Progress
              value={max > 0 ? (it.quantity / max) * 100 : 0}
              className={cn(
                "mt-1.5 h-1.5",
                tone === "positive"
                  ? "[&_[data-slot=progress-indicator]]:bg-emerald-500"
                  : "[&_[data-slot=progress-indicator]]:bg-rose-500",
              )}
            />
          </div>
          <Badge
            variant="outline"
            className={cn(
              "border-transparent",
              tone === "positive"
                ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300"
                : "bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300",
            )}
          >
            {it.quantity} units
          </Badge>
        </div>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Section 3 — Category & Supplier
// ---------------------------------------------------------------------------

function CategorySupplierSection({ data }: { data: CategorySupplierData }) {
  const totalRevenue = data.categoryPerformance.reduce(
    (a, c) => a + c.revenue,
    0,
  );
  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base font-semibold">
            Category Performance
          </CardTitle>
          <p className="text-xs text-muted-foreground">
            Revenue share by category
          </p>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div className="h-72 w-full">
              {data.categoryPerformance.length === 0 ||
              totalRevenue === 0 ? (
                <EmptyChart label="No sales by category in this period" />
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={data.categoryPerformance}
                      dataKey="revenue"
                      nameKey="name"
                      innerRadius={55}
                      outerRadius={95}
                      paddingAngle={2}
                    >
                      {data.categoryPerformance.map((_, i) => (
                        <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{
                        borderRadius: 12,
                        border: "1px solid oklch(0.92 0.005 240)",
                        fontSize: 12,
                      }}
                      formatter={(v: number, _n, p) => [
                        formatCurrency(v),
                        (p?.payload as { name?: string })?.name ?? "",
                      ]}
                    />
                    <Legend wrapperStyle={{ fontSize: 11 }} iconType="circle" />
                  </PieChart>
                </ResponsiveContainer>
              )}
            </div>
            <CategoryTable items={data.categoryPerformance} total={totalRevenue} />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base font-semibold">
            Supplier Performance
          </CardTitle>
          <p className="text-xs text-muted-foreground">
            Top suppliers by purchase volume this period
          </p>
        </CardHeader>
        <CardContent className="p-0">
          <SupplierTable items={data.supplierPerformance} />
        </CardContent>
      </Card>
    </div>
  );
}

function CategoryTable({
  items,
  total,
}: {
  items: CategorySupplierData["categoryPerformance"];
  total: number;
}) {
  if (items.length === 0) {
    return (
      <div className="flex h-72 flex-col items-center justify-center gap-2 text-muted-foreground">
        <Inbox className="h-6 w-6 opacity-40" />
        <p className="text-xs">No category data for this period.</p>
      </div>
    );
  }
  return (
    <div className="flex h-full flex-col justify-center">
      <Table>
        <TableHeader>
          <TableRow className="bg-muted/40">
            <TableHead className="text-xs font-semibold uppercase tracking-wide">Category</TableHead>
            <TableHead className="text-right text-xs font-semibold uppercase tracking-wide">Meds</TableHead>
            <TableHead className="text-right text-xs font-semibold uppercase tracking-wide">Items</TableHead>
            <TableHead className="text-right text-xs font-semibold uppercase tracking-wide">Revenue</TableHead>
            <TableHead className="text-right text-xs font-semibold uppercase tracking-wide">%</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {items.slice(0, 8).map((c, i) => (
            <TableRow key={c.name} className="hover:bg-muted/30">
              <TableCell className="text-sm font-medium">
                <span className="flex items-center gap-2">
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: PIE_COLORS[i % PIE_COLORS.length] }}
                  />
                  {c.name}
                </span>
              </TableCell>
              <TableCell className="text-right text-sm">{c.medicineCount}</TableCell>
              <TableCell className="text-right text-sm">{c.itemsSold}</TableCell>
              <TableCell className="text-right text-sm font-semibold text-emerald-600">
                {formatCurrency(c.revenue)}
              </TableCell>
              <TableCell className="text-right text-xs text-muted-foreground">
                {total > 0 ? ((c.revenue / total) * 100).toFixed(1) : "0.0"}%
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

function SupplierTable({
  items,
}: {
  items: CategorySupplierData["supplierPerformance"];
}) {
  if (items.length === 0) {
    return (
      <div className="flex h-32 flex-col items-center justify-center gap-2 text-muted-foreground">
        <Truck className="h-6 w-6 opacity-40" />
        <p className="text-xs">No suppliers yet.</p>
      </div>
    );
  }
  return (
    <div className="max-h-96 overflow-y-auto">
      <Table>
        <TableHeader>
          <TableRow className="bg-muted/40 sticky top-0">
            <TableHead className="text-xs font-semibold uppercase tracking-wide">Supplier</TableHead>
            <TableHead className="text-right text-xs font-semibold uppercase tracking-wide">Products</TableHead>
            <TableHead className="text-right text-xs font-semibold uppercase tracking-wide">Purchases</TableHead>
            <TableHead className="text-right text-xs font-semibold uppercase tracking-wide">Purchased</TableHead>
            <TableHead className="text-right text-xs font-semibold uppercase tracking-wide">Balance</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {items.map((s) => (
            <TableRow key={s.name} className="hover:bg-muted/30">
              <TableCell>
                <p className="text-sm font-medium">{s.name}</p>
                {s.company && (
                  <p className="text-xs text-muted-foreground">{s.company}</p>
                )}
              </TableCell>
              <TableCell className="text-right text-sm">{s.productCount}</TableCell>
              <TableCell className="text-right text-sm">{s.purchaseCount}</TableCell>
              <TableCell className="text-right text-sm font-medium">
                {formatCurrency(s.purchaseAmount)}
              </TableCell>
              <TableCell className="text-right text-sm">
                <span
                  className={cn(
                    "font-medium",
                    s.outstandingBalance > 0
                      ? "text-rose-600"
                      : "text-emerald-600",
                  )}
                >
                  {formatCurrency(s.outstandingBalance)}
                </span>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Section 4 — Inventory Analytics
// ---------------------------------------------------------------------------

function InventorySection({ data }: { data: InventoryAnalyticsData }) {
  const statusData = [
    { name: "In Stock", value: data.status.inStock, color: CHART_EMERALD },
    { name: "Low Stock", value: data.status.lowStock, color: CHART_AMBER },
    { name: "Out of Stock", value: data.status.outOfStock, color: CHART_TERRACOTTA },
    { name: "Expired", value: data.status.expired, color: "oklch(0.55 0.2 25)" },
  ].filter((d) => d.value > 0);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatusTile
          icon={CheckCircle2}
          tone="emerald"
          label="In Stock"
          value={data.status.inStock}
          total={data.status.total}
        />
        <StatusTile
          icon={AlertTriangle}
          tone="amber"
          label="Low Stock"
          value={data.status.lowStock}
          total={data.status.total}
        />
        <StatusTile
          icon={XCircle}
          tone="rose"
          label="Out of Stock"
          value={data.status.outOfStock}
          total={data.status.total}
        />
        <StatusTile
          icon={Clock}
          tone="rose"
          label="Expired"
          value={data.status.expired}
          total={data.status.total}
        />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base font-semibold">
              Inventory Status
            </CardTitle>
            <p className="text-xs text-muted-foreground">
              {data.status.total} medicines total
            </p>
          </CardHeader>
          <CardContent>
            <div className="h-64 w-full">
              {statusData.length === 0 ? (
                <EmptyChart label="No medicines in inventory" />
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={statusData}
                      dataKey="value"
                      nameKey="name"
                      innerRadius={55}
                      outerRadius={90}
                      paddingAngle={2}
                    >
                      {statusData.map((d) => (
                        <Cell key={d.name} fill={d.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{
                        borderRadius: 12,
                        border: "1px solid oklch(0.92 0.005 240)",
                        fontSize: 12,
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: 12 }} iconType="circle" />
                  </PieChart>
                </ResponsiveContainer>
              )}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base font-semibold">
              Inventory Value by Category
            </CardTitle>
            <p className="text-xs text-muted-foreground">
              Stock value = quantity × purchase price
            </p>
          </CardHeader>
          <CardContent>
            <div className="h-64 w-full">
              {data.inventoryValueByCategory.length === 0 ? (
                <EmptyChart label="No inventory value to display" />
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.inventoryValueByCategory}>
                    <CartesianGrid strokeDasharray="3 3" stroke="oklch(0.92 0.005 240)" vertical={false} />
                    <XAxis
                      dataKey="category"
                      tick={{ fontSize: 10, fill: "oklch(0.5 0.01 240)" }}
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={(v: string) =>
                        v.length > 10 ? v.slice(0, 9) + "…" : v
                      }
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
                      formatter={(v: number, _n, p) => [
                        formatCurrency(v),
                        `${(p?.payload as { count?: number })?.count ?? 0} medicines`,
                      ]}
                    />
                    <Bar
                      dataKey="value"
                      name="Stock Value"
                      fill={CHART_TEAL}
                      radius={[4, 4, 0, 0]}
                      barSize={24}
                    />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base font-semibold">
            Expiration Analysis
          </CardTitle>
          <p className="text-xs text-muted-foreground">
            <Badge variant="outline" className="mr-1.5 border-transparent bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300">
              ≤ 30 days: {data.expirationBuckets.within30}
            </Badge>
            <Badge variant="outline" className="mr-1.5 border-transparent bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300">
              31–60 days: {data.expirationBuckets.within60}
            </Badge>
            <Badge variant="outline" className="border-transparent bg-sky-100 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300">
              61–90 days: {data.expirationBuckets.within90}
            </Badge>
          </p>
        </CardHeader>
        <CardContent className="p-0">
          {data.expirationAnalysis.length === 0 ? (
            <div className="flex h-32 flex-col items-center justify-center gap-2 text-muted-foreground">
              <CheckCircle2 className="h-6 w-6 opacity-40" />
              <p className="text-xs">No medicines expiring in the next 90 days.</p>
            </div>
          ) : (
            <div className="max-h-80 overflow-y-auto">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/40 sticky top-0">
                    <TableHead className="text-xs font-semibold uppercase tracking-wide">Medicine</TableHead>
                    <TableHead className="text-xs font-semibold uppercase tracking-wide">Category</TableHead>
                    <TableHead className="text-right text-xs font-semibold uppercase tracking-wide">Expires</TableHead>
                    <TableHead className="text-right text-xs font-semibold uppercase tracking-wide">Days Left</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.expirationAnalysis.map((e) => (
                    <TableRow key={e.id} className="hover:bg-muted/30">
                      <TableCell className="text-sm font-medium">{e.medicine}</TableCell>
                      <TableCell className="text-sm text-muted-foreground">{e.category}</TableCell>
                      <TableCell className="text-right text-sm text-muted-foreground">
                        {format(parseISO(e.expirationDate), "MMM d, yyyy")}
                      </TableCell>
                      <TableCell className="text-right">
                        <Badge
                          variant="outline"
                          className={cn(
                            "border-transparent",
                            e.daysLeft <= 30
                              ? "bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300"
                              : e.daysLeft <= 60
                                ? "bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300"
                                : "bg-sky-100 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300",
                          )}
                        >
                          {e.daysLeft}d
                        </Badge>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base font-semibold">
            Stock Movement Trend — Last 30 Days
          </CardTitle>
          <p className="text-xs text-muted-foreground">
            Stock in (purchases + returns) vs stock out (sales)
          </p>
        </CardHeader>
        <CardContent>
          <div className="h-72 w-full">
            {data.stockMovementTrend.every(
              (d) => d.stockIn === 0 && d.stockOut === 0,
            ) ? (
              <EmptyChart label="No stock movements in the last 30 days" />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={data.stockMovementTrend}>
                  <CartesianGrid strokeDasharray="3 3" stroke="oklch(0.92 0.005 240)" vertical={false} />
                  <XAxis
                    dataKey="date"
                    tickFormatter={(d) => format(parseISO(String(d)), "MMM d")}
                    tick={{ fontSize: 10, fill: "oklch(0.5 0.01 240)" }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fontSize: 11, fill: "oklch(0.5 0.01 240)" }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      borderRadius: 12,
                      border: "1px solid oklch(0.92 0.005 240)",
                      fontSize: 12,
                    }}
                    labelFormatter={(d) => format(parseISO(String(d)), "MMM d, yyyy")}
                    formatter={(v: number, name) => [v, name === "stockIn" ? "Stock In" : "Stock Out"]}
                  />
                  <Legend wrapperStyle={{ fontSize: 12 }} iconType="circle" />
                  <Line
                    type="monotone"
                    dataKey="stockIn"
                    name="stockIn"
                    stroke={CHART_EMERALD}
                    strokeWidth={2}
                    dot={false}
                  />
                  <Line
                    type="monotone"
                    dataKey="stockOut"
                    name="stockOut"
                    stroke={CHART_TERRACOTTA}
                    strokeWidth={2}
                    dot={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function StatusTile({
  icon: Icon,
  tone,
  label,
  value,
  total,
}: {
  icon: React.ComponentType<{ className?: string }>;
  tone: "emerald" | "amber" | "rose";
  label: string;
  value: number;
  total: number;
}) {
  const pct = total > 0 ? (value / total) * 100 : 0;
  const toneClasses = {
    emerald: "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300",
    amber: "bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300",
    rose: "bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300",
  }[tone];
  return (
    <Card>
      <CardContent className="flex items-center gap-4 p-5">
        <div className={cn("flex h-11 w-11 items-center justify-center rounded-xl", toneClasses)}>
          <Icon className="h-5 w-5" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium text-muted-foreground">{label}</p>
          <p className="text-2xl font-semibold tracking-tight">{value}</p>
          <p className="text-xs text-muted-foreground">{pct.toFixed(1)}% of catalog</p>
        </div>
      </CardContent>
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Section 5 — Trends & Comparisons
// ---------------------------------------------------------------------------

function TrendsSection({ data, isOwner }: { data: TrendsData; isOwner: boolean }) {
  const { weeklyComparison, monthlyComparison, yearlyTrend } = data;
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base font-semibold">
              Weekly Comparison — This Week vs Last Week
            </CardTitle>
            <p className="text-xs text-muted-foreground">Revenue by day of week</p>
          </CardHeader>
          <CardContent>
            <div className="h-72 w-full">
              {weeklyComparison.every((d) => d.thisWeek === 0 && d.lastWeek === 0) ? (
                <EmptyChart label="No sales data for comparison" />
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={weeklyComparison}>
                    <CartesianGrid strokeDasharray="3 3" stroke="oklch(0.92 0.005 240)" vertical={false} />
                    <XAxis
                      dataKey="day"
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
                      formatter={(v: number) => formatCurrency(v)}
                    />
                    <Legend wrapperStyle={{ fontSize: 12 }} iconType="circle" />
                    <Bar dataKey="thisWeek" name="This Week" fill={CHART_EMERALD} radius={[4, 4, 0, 0]} barSize={14} />
                    <Bar dataKey="lastWeek" name="Last Week" fill={CHART_LIGHT} radius={[4, 4, 0, 0]} barSize={14} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base font-semibold">
              Revenue Trend — Last 12 Months
            </CardTitle>
            <p className="text-xs text-muted-foreground">Monthly revenue</p>
          </CardHeader>
          <CardContent>
            <div className="h-72 w-full">
              {yearlyTrend.every((d) => d.revenue === 0) ? (
                <EmptyChart label="No revenue in the last 12 months" />
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={yearlyTrend}>
                    <CartesianGrid strokeDasharray="3 3" stroke="oklch(0.92 0.005 240)" vertical={false} />
                    <XAxis
                      dataKey="month"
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
                      formatter={(v: number) => [formatCurrency(v), "Revenue"]}
                    />
                    <Line
                      type="monotone"
                      dataKey="revenue"
                      name="Revenue"
                      stroke={CHART_EMERALD}
                      strokeWidth={2}
                      dot={{ r: 3, fill: CHART_EMERALD }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base font-semibold">
            Monthly Comparison — This Month vs Last Month
          </CardTitle>
          <p className="text-xs text-muted-foreground">
            Summary metrics with percentage change
          </p>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <ComparisonCard
              label="Revenue"
              thisValue={formatCurrency(monthlyComparison.thisMonth.revenue)}
              lastValue={formatCurrency(monthlyComparison.lastMonth.revenue)}
              changePct={monthlyComparison.changes.revenue}
            />
            <ComparisonCard
              label="Expenses"
              thisValue={formatCurrency(monthlyComparison.thisMonth.expenses)}
              lastValue={formatCurrency(monthlyComparison.lastMonth.expenses)}
              changePct={monthlyComparison.changes.expenses}
              invertTone
            />
            <ComparisonCard
              label="Profit"
              thisValue={
                isOwner
                  ? formatCurrency(monthlyComparison.thisMonth.profit ?? 0)
                  : "—"
              }
              lastValue={
                isOwner
                  ? formatCurrency(monthlyComparison.lastMonth.profit ?? 0)
                  : "—"
              }
              changePct={
                isOwner ? monthlyComparison.changes.profit ?? null : null
              }
              restricted={!isOwner}
            />
            <ComparisonCard
              label="Sales Count"
              thisValue={formatNumber(monthlyComparison.thisMonth.salesCount)}
              lastValue={formatNumber(monthlyComparison.lastMonth.salesCount)}
              changePct={monthlyComparison.changes.salesCount}
            />
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function ComparisonCard({
  label,
  thisValue,
  lastValue,
  changePct,
  invertTone = false,
  restricted = false,
}: {
  label: string;
  thisValue: string;
  lastValue: string;
  changePct: number | null;
  invertTone?: boolean;
  restricted?: boolean;
}) {
  // For metrics where "increase" is bad (e.g. expenses), invert the tone.
  const positive = changePct === null ? null : changePct >= 0;
  const goodTone = invertTone ? positive === false : positive === true;
  return (
    <div className="rounded-lg border bg-card p-4">
      <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
        {label}
      </p>
      <p className="mt-1.5 text-2xl font-semibold tracking-tight">{thisValue}</p>
      <div className="mt-2 flex items-center gap-2 text-xs">
        {restricted ? (
          <span className="text-muted-foreground">Owner only</span>
        ) : changePct === null ? (
          <span className="text-muted-foreground">No prior data</span>
        ) : (
          <span
            className={cn(
              "inline-flex items-center gap-0.5 font-medium",
              goodTone ? "text-emerald-600" : "text-rose-600",
            )}
          >
            {changePct >= 0 ? (
              <ArrowUpRight className="h-3 w-3" />
            ) : (
              <ArrowDownRight className="h-3 w-3" />
            )}
            {Math.abs(changePct)}%
          </span>
        )}
        <span className="text-muted-foreground">vs {lastValue}</span>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Shared empty state + skeletons
// ---------------------------------------------------------------------------

function EmptyChart({ label }: { label: string }) {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-2 text-muted-foreground">
      <Inbox className="h-6 w-6 opacity-40" />
      <p className="text-xs">{label}</p>
    </div>
  );
}

function SalesPerformanceSkeleton() {
  return (
    <div className="space-y-4">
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
    </div>
  );
}

function ProductPerformanceSkeleton() {
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {Array.from({ length: 2 }).map((_, i) => (
          <Card key={i}>
            <CardHeader>
              <Skeleton className="h-5 w-48" />
            </CardHeader>
            <CardContent>
              <Skeleton className="h-80 w-full" />
            </CardContent>
          </Card>
        ))}
      </div>
      <Card>
        <CardHeader>
          <Skeleton className="h-5 w-64" />
        </CardHeader>
        <CardContent>
          <Skeleton className="h-32 w-full" />
        </CardContent>
      </Card>
    </div>
  );
}

function CategorySupplierSkeleton() {
  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <Skeleton className="h-5 w-48" />
        </CardHeader>
        <CardContent>
          <Skeleton className="h-72 w-full" />
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <Skeleton className="h-5 w-48" />
        </CardHeader>
        <CardContent>
          <Skeleton className="h-64 w-full" />
        </CardContent>
      </Card>
    </div>
  );
}

function InventorySkeleton() {
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Card key={i}>
            <CardContent className="p-5">
              <Skeleton className="h-16 w-full" />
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
              <Skeleton className="h-64 w-full" />
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}

function TrendsSkeleton() {
  return (
    <div className="space-y-4">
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
          <Skeleton className="h-32 w-full" />
        </CardContent>
      </Card>
    </div>
  );
}

// ---------------------------------------------------------------------------
// AI Insights section
// ---------------------------------------------------------------------------

interface AiInsightItem {
  type: "OPPORTUNITY" | "WARNING" | "INSIGHT" | "SUGGESTION";
  title: string;
  description: string;
  priority: "HIGH" | "MEDIUM" | "LOW";
}

interface AiInsightsResult {
  items?: AiInsightItem[];
  assessment?: string;
  // business-summary response shape (used for ADMIN)
  summary?: string;
  role?: string;
}

const AI_INSIGHT_TONE: Record<
  string,
  {
    border: string;
    bg: string;
    text: string;
    icon: React.ComponentType<{ className?: string }>;
  }
> = {
  OPPORTUNITY: {
    border: "border-l-emerald-500",
    bg: "bg-emerald-50/60 dark:bg-emerald-500/10",
    text: "text-emerald-700 dark:text-emerald-300",
    icon: Target,
  },
  WARNING: {
    border: "border-l-amber-500",
    bg: "bg-amber-50/60 dark:bg-amber-500/10",
    text: "text-amber-700 dark:text-amber-300",
    icon: TriangleAlert,
  },
  INSIGHT: {
    border: "border-l-sky-500",
    bg: "bg-sky-50/60 dark:bg-sky-500/10",
    text: "text-sky-700 dark:text-sky-300",
    icon: Lightbulb,
  },
  SUGGESTION: {
    border: "border-l-violet-500",
    bg: "bg-violet-50/60 dark:bg-violet-500/10",
    text: "text-violet-700 dark:text-violet-300",
    icon: Wand2,
  },
};

const AI_PRIORITY_TONE: Record<string, string> = {
  HIGH: "bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300",
  MEDIUM:
    "bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300",
  LOW: "bg-slate-100 text-slate-700 dark:bg-slate-500/15 dark:text-slate-300",
};

function AiInsightsSection({ isOwner }: { isOwner: boolean }) {
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<AiInsightsResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleGenerate = async () => {
    setLoading(true);
    setError(null);
    setResult(null);
    try {
      const endpoint = isOwner
        ? "/api/ai/insights"
        : "/api/ai/business-summary";
      const res = await fetch(endpoint, { cache: "no-store" });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error ?? "AI service unavailable");
      }
      setResult(json.data as AiInsightsResult);
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Failed to generate insights",
      );
    } finally {
      setLoading(false);
    }
  };

  const items = result?.items ?? [];
  const assessment = result?.assessment;
  const summary = result?.summary;

  return (
    <section className="space-y-4">
      <SectionHeading
        icon={Sparkles}
        title="AI Insights"
        subtitle={
          isOwner
            ? "Generate AI-powered analysis of your business data"
            : "Generate an AI summary of your business"
        }
      />
      <Card>
        <CardContent className="p-6">
          {!result && !loading && !error && (
            <EmptyAiState onGenerate={handleGenerate} />
          )}

          {loading && <AiInsightsSkeleton />}

          {error && !loading && (
            <div className="flex flex-col items-center gap-3 py-6 text-center">
              <span className="flex h-12 w-12 items-center justify-center rounded-full bg-rose-100 text-rose-600 dark:bg-rose-500/15 dark:text-rose-300">
                <AlertTriangle className="h-6 w-6" />
              </span>
              <div>
                <p className="text-sm font-semibold">
                  Couldn&apos;t generate insights
                </p>
                <p className="text-xs text-muted-foreground">{error}</p>
              </div>
              <Button
                onClick={handleGenerate}
                variant="outline"
                size="sm"
                className="mt-1"
              >
                Try again
              </Button>
            </div>
          )}

          {result && !loading && !error && (
            <div className="space-y-3">
              {assessment && (
                <div className="rounded-lg border bg-primary/5 p-3">
                  <p className="text-xs font-semibold uppercase tracking-wide text-primary">
                    Overall Assessment
                  </p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {assessment}
                  </p>
                </div>
              )}

              {summary && items.length === 0 && (
                <div className="rounded-lg border p-3 text-sm">
                  <FormattedAiText text={summary} />
                </div>
              )}

              {items.length > 0 && (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {items.map((it, i) => {
                    const tone =
                      AI_INSIGHT_TONE[it.type] ?? AI_INSIGHT_TONE.INSIGHT;
                    const Icon = tone.icon;
                    return (
                      <div
                        key={i}
                        className={cn(
                          "rounded-lg border border-l-4 p-3",
                          tone.border,
                          tone.bg,
                        )}
                      >
                        <div className="flex items-start gap-2">
                          <span
                            className={cn(
                              "flex h-7 w-7 shrink-0 items-center justify-center rounded-md",
                              tone.text,
                            )}
                          >
                            <Icon className="h-3.5 w-3.5" />
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-start justify-between gap-2">
                              <p
                                className={cn(
                                  "text-sm font-semibold",
                                  tone.text,
                                )}
                              >
                                {it.title}
                              </p>
                              <span
                                className={cn(
                                  "shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold",
                                  AI_PRIORITY_TONE[it.priority],
                                )}
                              >
                                {it.priority}
                              </span>
                            </div>
                            <p className="mt-0.5 text-xs text-muted-foreground">
                              {it.description}
                            </p>
                            <p className="mt-1 text-[10px] uppercase tracking-wide text-muted-foreground/70">
                              {it.type}
                            </p>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              <div className="flex justify-end pt-1">
                <Button
                  onClick={handleGenerate}
                  variant="outline"
                  size="sm"
                  disabled={loading}
                >
                  <Sparkles className="mr-1.5 h-3.5 w-3.5" />
                  Regenerate
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </section>
  );
}

function EmptyAiState({ onGenerate }: { onGenerate: () => void }) {
  return (
    <div className="flex flex-col items-center gap-3 py-8 text-center">
      <span className="flex h-14 w-14 items-center justify-center rounded-full bg-primary/10 text-primary">
        <Sparkles className="h-7 w-7" />
      </span>
      <div className="max-w-md">
        <p className="text-base font-semibold">AI-Powered Insights</p>
        <p className="mt-1 text-sm text-muted-foreground">
          Generate AI-powered analysis of your business data — uncover
          opportunities, risks, and optimization suggestions.
        </p>
      </div>
      <Button
        onClick={onGenerate}
        className="mt-2 bg-primary text-primary-foreground hover:bg-primary/90"
      >
        <Sparkles className="mr-1.5 h-4 w-4" />
        Generate AI Insights
      </Button>
    </div>
  );
}

function AiInsightsSkeleton() {
  return (
    <div className="space-y-3">
      <Skeleton className="h-16 w-full" />
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-24 w-full" />
        ))}
      </div>
      <div className="flex justify-center pt-2 text-xs text-muted-foreground">
        <Loader2 className="mr-1.5 h-3 w-3 animate-spin" />
        AI is analyzing your data…
      </div>
    </div>
  );
}

function FormattedAiText({ text }: { text: string }) {
  const lines = text.split(/\n/).filter((l) => l.trim().length > 0);
  return (
    <div className="space-y-1">
      {lines.map((l, i) => {
        const bullet = /^\s*[•\-*]\s+/.test(l);
        const content = bullet ? l.replace(/^\s*[•\-*]\s+/, "") : l;
        return (
          <div
            key={i}
            className={cn("flex gap-1.5", bullet && "pl-1")}
          >
            {bullet && <span className="text-primary">•</span>}
            <span className="whitespace-pre-wrap break-words">
              {renderAiBold(content)}
            </span>
          </div>
        );
      })}
    </div>
  );
}

function renderAiBold(text: string): React.ReactNode {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((p, i) => {
    if (/^\*\*[^*]+\*\*$/.test(p)) {
      return (
        <strong key={i} className="font-semibold">
          {p.slice(2, -2)}
        </strong>
      );
    }
    return <span key={i}>{p}</span>;
  });
}
