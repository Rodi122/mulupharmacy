"use client";

import { useQuery } from "@tanstack/react-query";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  Legend,
} from "recharts";
import {
  DollarSign,
  ShoppingCart,
  TrendingUp,
  Package,
  AlertTriangle,
  Clock,
  XCircle,
  ArrowRight,
  Inbox,
} from "lucide-react";
import { format, formatDistanceToNow, parseISO } from "date-fns";

import { useAuthStore } from "@/lib/stores/auth-store";
import { useAppStore } from "@/lib/stores/app-store";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { StatCard } from "@/components/app/stat-card";
import { StatusBadge } from "@/components/app/status-badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { formatCurrency, formatCurrencyShort } from "@/lib/format";

interface DashboardData {
  todaySales: { count: number; total: number };
  todayRevenue: number;
  todayProfit: number | null;
  totalMedicines: number;
  lowStockCount: number;
  expiringSoonCount: number;
  outOfStockCount: number;
  salesTrend: { date: string; total: number; count: number }[];
  topMedicines: { name: string; quantity: number; revenue: number }[];
  categoryDistribution: { name: string; value: number }[];
  recentSales: {
    id: string;
    invoiceNumber: string;
    customerName: string | null;
    total: number;
    status: string;
    paymentMethod: string;
    createdAt: string;
  }[];
  recentPurchases: {
    id: string;
    invoiceNumber: string;
    total: number;
    status: string;
    createdAt: string;
    supplier: { name: string } | null;
  }[];
  isOwner: boolean;
}

const PIE_COLORS = [
  "oklch(0.6 0.15 160)",
  "oklch(0.7 0.13 180)",
  "oklch(0.78 0.14 145)",
  "oklch(0.7 0.18 80)",
  "oklch(0.65 0.2 25)",
  "oklch(0.72 0.13 250)",
  "oklch(0.78 0.16 200)",
  "oklch(0.7 0.16 320)",
];

export function DashboardView() {
  const { user } = useAuthStore();
  const setView = useAppStore((s) => s.setView);

  const { data, isLoading } = useQuery<DashboardData>({
    queryKey: ["dashboard"],
    queryFn: async () => {
      const res = await fetch("/api/dashboard", { cache: "no-store" });
      const json = await res.json();
      return json.data as DashboardData;
    },
  });

  const isOwner = user?.role === "OWNER";

  if (isLoading || !data) {
    return <DashboardSkeleton />;
  }

  const currency = (n: number | null | undefined) =>
    n == null ? "—" : formatCurrency(n);

  return (
    <div className="space-y-6">
      {/* Stat cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Today's Sales"
          value={data.todaySales.count}
          subtitle={`${currency(data.todaySales.total)} total`}
          icon={ShoppingCart}
          iconClassName="bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300"
        />
        <StatCard
          label="Today's Revenue"
          value={currency(data.todayRevenue)}
          subtitle="From completed sales"
          icon={DollarSign}
          iconClassName="bg-sky-100 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300"
        />
        <StatCard
          label="Today's Profit"
          value={isOwner ? currency(data.todayProfit) : "—"}
          subtitle={isOwner ? "Net of cost" : "Owner only"}
          icon={TrendingUp}
          iconClassName="bg-violet-100 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300"
        />
        <StatCard
          label="Total Medicines"
          value={data.totalMedicines}
          subtitle="In catalog"
          icon={Package}
          iconClassName="bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300"
        />
      </div>

      {/* Alert cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <AlertCard
          icon={AlertTriangle}
          tone="amber"
          label="Low Stock"
          count={data.lowStockCount}
          description="Items at or below reorder level"
          onClick={() => setView("inventory")}
        />
        <AlertCard
          icon={Clock}
          tone="orange"
          label="Expiring Soon"
          count={data.expiringSoonCount}
          description="Expiring within 30 days"
          onClick={() => setView("inventory")}
        />
        <AlertCard
          icon={XCircle}
          tone="rose"
          label="Out of Stock"
          count={data.outOfStockCount}
          description="Items with zero quantity"
          onClick={() => setView("inventory")}
        />
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base font-semibold">
              Sales Trend — Last 7 Days
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={data.salesTrend}>
                  <defs>
                    <linearGradient id="salesFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="oklch(0.6 0.15 160)" stopOpacity={0.4} />
                      <stop offset="95%" stopColor="oklch(0.6 0.15 160)" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="oklch(0.92 0.005 240)" vertical={false} />
                  <XAxis
                    dataKey="date"
                    tickFormatter={(d) => format(parseISO(d), "EEE")}
                    tick={{ fontSize: 12, fill: "oklch(0.5 0.01 240)" }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fontSize: 12, fill: "oklch(0.5 0.01 240)" }}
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
                    formatter={(v: number) => [formatCurrency(v), "Revenue"]}
                  />
                  <Area
                    type="monotone"
                    dataKey="total"
                    stroke="oklch(0.6 0.15 160)"
                    strokeWidth={2}
                    fill="url(#salesFill)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base font-semibold">
              Top 5 Medicines — This Week
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="h-72 w-full">
              {data.topMedicines.length === 0 ? (
                <EmptyChart label="No sales this week yet" />
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={data.topMedicines}
                    layout="vertical"
                    margin={{ left: 20, right: 20 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="oklch(0.92 0.005 240)" horizontal={false} />
                    <XAxis
                      type="number"
                      tick={{ fontSize: 12, fill: "oklch(0.5 0.01 240)" }}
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
                      width={120}
                    />
                    <Tooltip
                      contentStyle={{
                        borderRadius: 12,
                        border: "1px solid oklch(0.92 0.005 240)",
                        fontSize: 12,
                      }}
                      formatter={(v: number, _n, p) => [
                        formatCurrency(v),
                        `Revenue (${p?.payload?.quantity ?? 0} sold)`,
                      ]}
                    />
                    <Bar
                      dataKey="revenue"
                      fill="oklch(0.6 0.15 160)"
                      radius={[0, 6, 6, 0]}
                      barSize={18}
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
            Category Distribution
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="h-72 w-full">
            {data.categoryDistribution.length === 0 ? (
              <EmptyChart label="No categories yet" />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={data.categoryDistribution}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={55}
                    outerRadius={95}
                    paddingAngle={2}
                  >
                    {data.categoryDistribution.map((_, i) => (
                      <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      borderRadius: 12,
                      border: "1px solid oklch(0.92 0.005 240)",
                      fontSize: 12,
                    }}
                  />
                  <Legend
                    wrapperStyle={{ fontSize: 12 }}
                    iconType="circle"
                  />
                </PieChart>
              </ResponsiveContainer>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Recent activity */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex-row items-center justify-between pb-2">
            <CardTitle className="text-base font-semibold">
              Recent Sales
            </CardTitle>
            <Button
              variant="ghost"
              size="sm"
              className="h-8 text-xs"
              onClick={() => setView("sales-history")}
            >
              View all
              <ArrowRight className="ml-1 h-3 w-3" />
            </Button>
          </CardHeader>
          <CardContent>
            {data.recentSales.length === 0 ? (
              <EmptyList label="No recent sales" />
            ) : (
              <ul className="divide-y">
                {data.recentSales.map((s) => (
                  <li
                    key={s.id}
                    className="flex items-center justify-between gap-3 py-3"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">
                        {s.invoiceNumber}
                      </p>
                      <p className="truncate text-xs text-muted-foreground">
                        {s.customerName ?? "Walk-in"} ·{" "}
                        {formatDistanceToNow(new Date(s.createdAt), {
                          addSuffix: true,
                        })}
                      </p>
                    </div>
                    <div className="flex items-center gap-2.5">
                      <span className="text-sm font-semibold">
                        {currency(s.total)}
                      </span>
                      <StatusBadge status={s.status} />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row items-center justify-between pb-2">
            <CardTitle className="text-base font-semibold">
              Recent Purchases
            </CardTitle>
            <Button
              variant="ghost"
              size="sm"
              className="h-8 text-xs"
              onClick={() => setView("purchases")}
            >
              View all
              <ArrowRight className="ml-1 h-3 w-3" />
            </Button>
          </CardHeader>
          <CardContent>
            {data.recentPurchases.length === 0 ? (
              <EmptyList label="No recent purchases" />
            ) : (
              <ul className="divide-y">
                {data.recentPurchases.map((p) => (
                  <li
                    key={p.id}
                    className="flex items-center justify-between gap-3 py-3"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">
                        {p.invoiceNumber}
                      </p>
                      <p className="truncate text-xs text-muted-foreground">
                        {p.supplier?.name ?? "No supplier"} ·{" "}
                        {formatDistanceToNow(new Date(p.createdAt), {
                          addSuffix: true,
                        })}
                      </p>
                    </div>
                    <div className="flex items-center gap-2.5">
                      <span className="text-sm font-semibold">
                        {currency(p.total)}
                      </span>
                      <StatusBadge status={p.status} />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

interface AlertCardProps {
  icon: React.ComponentType<{ className?: string }>;
  tone: "amber" | "orange" | "rose";
  label: string;
  count: number;
  description: string;
  onClick: () => void;
}

const toneClasses = {
  amber: "bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300",
  orange: "bg-orange-100 text-orange-700 dark:bg-orange-500/15 dark:text-orange-300",
  rose: "bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300",
};

function AlertCard({ icon: Icon, tone, label, count, description, onClick }: AlertCardProps) {
  return (
    <Card className="cursor-pointer transition-colors hover:border-primary/40 hover:bg-primary/5" >
      <button onClick={onClick} className="block w-full text-left">
        <CardContent className="flex items-center gap-4 p-5">
          <div className={cn("flex h-11 w-11 items-center justify-center rounded-xl", toneClasses[tone])}>
            <Icon className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium text-muted-foreground">{label}</p>
            <p className="text-2xl font-semibold tracking-tight">{count}</p>
            <p className="text-xs text-muted-foreground">{description}</p>
          </div>
          <ArrowRight className="h-4 w-4 text-muted-foreground" />
        </CardContent>
      </button>
    </Card>
  );
}

function EmptyChart({ label }: { label: string }) {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-2 text-muted-foreground">
      <Inbox className="h-6 w-6 opacity-40" />
      <p className="text-xs">{label}</p>
    </div>
  );
}

function EmptyList({ label }: { label: string }) {
  return (
    <div className="flex h-32 flex-col items-center justify-center gap-2 text-muted-foreground">
      <Inbox className="h-6 w-6 opacity-40" />
      <p className="text-xs">{label}</p>
    </div>
  );
}

function DashboardSkeleton() {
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
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {Array.from({ length: 3 }).map((_, i) => (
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
              <Skeleton className="h-72 w-full" />
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
