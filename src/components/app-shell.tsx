"use client";

import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { useTheme } from "next-themes";
import {
  LayoutDashboard,
  Pill,
  FolderTree,
  Truck,
  Boxes,
  ShoppingCart,
  History,
  PackagePlus,
  Wallet,
  BarChart3,
  PieChart,
  ScrollText,
  Bell,
  Users,
  Settings,
  Menu,
  Sun,
  Moon,
  Search,
  LogOut,
  ChevronDown,
  CheckCheck,
  ArrowRight,
  User,
  type LucideIcon,
} from "lucide-react";
import { formatDistanceToNow } from "date-fns";

import { cn } from "@/lib/utils";
import { useAppStore, type View } from "@/lib/stores/app-store";
import { useAuthStore } from "@/lib/stores/auth-store";
import { USER_ROLE_LABELS } from "@/lib/constants";
import {
  getNotificationTypeMeta,
  notificationTypeToView,
} from "@/lib/notification-types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Avatar,
  AvatarFallback,
} from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";

import { DashboardView } from "@/components/views/dashboard-view";
import { MedicinesView } from "@/components/views/medicines-view";
import { CategoriesView } from "@/components/views/categories-view";
import { SuppliersView } from "@/components/views/suppliers-view";
import { InventoryView } from "@/components/views/inventory-view";
import { SalesView } from "@/components/views/sales-view";
import { SalesHistoryView } from "@/components/views/sales-history-view";
import { PurchasesView } from "@/components/views/purchases-view";
import { ExpensesView } from "@/components/views/expenses-view";
import { ReportsView } from "@/components/views/reports-view";
import { AnalyticsView } from "@/components/views/analytics-view";
import { ActivityLogView } from "@/components/views/activity-log-view";
import { NotificationsView } from "@/components/views/notifications-view";
import { UsersView } from "@/components/views/users-view";
import { SettingsView } from "@/components/views/settings-view";
import { AiAssistant } from "@/components/app/ai-assistant";
import { ProfileDialog } from "@/components/app/profile-dialog";

// ---------------------------------------------------------------------------
// Navigation configuration
// ---------------------------------------------------------------------------

interface NavItem {
  view: View;
  label: string;
  icon: LucideIcon;
  ownerOnly?: boolean;
}

interface NavGroup {
  title: string;
  items: NavItem[];
  ownerOnly?: boolean;
}

const NAV_GROUPS: NavGroup[] = [
  {
    title: "Main",
    items: [{ view: "dashboard", label: "Dashboard", icon: LayoutDashboard }],
  },
  {
    title: "Operations",
    items: [
      { view: "medicines", label: "Medicines", icon: Pill },
      { view: "categories", label: "Categories", icon: FolderTree },
      { view: "suppliers", label: "Suppliers", icon: Truck },
      { view: "inventory", label: "Inventory", icon: Boxes },
      { view: "sales", label: "New Sale", icon: ShoppingCart },
      { view: "sales-history", label: "Sales History", icon: History },
      { view: "purchases", label: "Purchases", icon: PackagePlus },
    ],
  },
  {
    title: "Finance",
    items: [
      { view: "expenses", label: "Expenses", icon: Wallet },
      { view: "reports", label: "Reports", icon: BarChart3, ownerOnly: true },
    ],
  },
  {
    title: "Insights",
    items: [
      { view: "analytics", label: "Analytics", icon: PieChart },
      { view: "activity-log", label: "Activity Log", icon: ScrollText },
    ],
  },
  {
    title: "Administration",
    ownerOnly: true,
    items: [
      { view: "users", label: "Users", icon: Users },
      { view: "settings", label: "Settings", icon: Settings },
    ],
  },
];

const VIEW_META: Record<View, { title: string; subtitle?: string; icon: LucideIcon; description: string }> = {
  dashboard: {
    title: "Dashboard",
    subtitle: "Overview of your pharmacy operations",
    icon: LayoutDashboard,
    description: "",
  },
  medicines: {
    title: "Medicines",
    subtitle: "Manage your medicine catalog",
    icon: Pill,
    description: "Browse, search and edit your full medicine catalog with details like generic name, brand, batch, prices and stock.",
  },
  categories: {
    title: "Categories",
    subtitle: "Organize medicines into categories",
    icon: FolderTree,
    description: "Create and manage categories to keep your medicine catalog organized and easy to filter.",
  },
  suppliers: {
    title: "Suppliers",
    subtitle: "Manage your supplier directory",
    icon: Truck,
    description: "Track supplier contacts, outstanding balances and the purchase history for each supplier.",
  },
  inventory: {
    title: "Inventory",
    subtitle: "Real-time stock levels and movements",
    icon: Boxes,
    description: "Monitor stock quantities, low-stock alerts, expirations and stock movement history.",
  },
  sales: {
    title: "New Sale",
    subtitle: "Create a new sales transaction",
    icon: ShoppingCart,
    description: "Quickly build a cart, apply discounts and taxes, and complete a sale with cash, card or mobile payment.",
  },
  "sales-history": {
    title: "Sales History",
    subtitle: "Browse past sales transactions",
    icon: History,
    description: "View, filter and refund past sales. Drill into a sale to see its line items and payment details.",
  },
  purchases: {
    title: "Purchases",
    subtitle: "Manage purchase orders from suppliers",
    icon: PackagePlus,
    description: "Create purchase orders, receive stock into inventory, and track outstanding supplier balances.",
  },
  expenses: {
    title: "Expenses",
    subtitle: "Track operating expenses",
    icon: Wallet,
    description: "Record and categorize pharmacy expenses like rent, utilities, salaries and transport.",
  },
  reports: {
    title: "Reports",
    subtitle: "Financial and operational reports",
    icon: BarChart3,
    description: "Generate sales, profit, expense and tax reports over custom date ranges. Export to PDF or CSV.",
  },
  analytics: {
    title: "Analytics",
    subtitle: "Deep insights into your business",
    icon: PieChart,
    description: "Visualize trends, top products, customer behavior and KPIs to make data-driven decisions.",
  },
  "activity-log": {
    title: "Activity Log",
    subtitle: "Audit trail of all actions",
    icon: ScrollText,
    description: "See every action performed in the system — logins, sales, edits, deletions — for full auditability.",
  },
  notifications: {
    title: "Notifications",
    subtitle: "Stock & expiry alerts",
    icon: Bell,
    description: "View and dismiss notifications for low stock, out-of-stock, expiring soon and expired medicines.",
  },
  users: {
    title: "Users",
    subtitle: "Manage staff accounts",
    icon: Users,
    description: "Create users, assign roles (Owner/Admin), activate or deactivate accounts, and reset passwords.",
  },
  settings: {
    title: "Settings",
    subtitle: "Pharmacy configuration",
    icon: Settings,
    description: "Configure pharmacy profile, currency, tax rate, low-stock threshold and other system settings.",
  },
};

// ---------------------------------------------------------------------------
// AppShell
// ---------------------------------------------------------------------------

export function AppShell() {
  const { user, logout } = useAuthStore();
  const { view, setView, sidebarOpen, setSidebarOpen } = useAppStore();
  const router = useRouter();

  const meta = VIEW_META[view];

  const handleLogout = async () => {
    await logout();
    toast.success("Signed out");
    router.refresh();
  };

  const filteredGroups = useMemo(() => {
    if (!user) return [];
    return NAV_GROUPS.filter(
      (g) => !g.ownerOnly || user.role === "OWNER",
    );
  }, [user]);

  const SidebarContent = (
    <div className="flex h-full flex-col">
      {/* Logo */}
      <div className="flex h-16 items-center gap-2.5 border-b px-5">
        <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary text-primary-foreground">
          <Pill className="h-5 w-5" />
        </div>
        <div className="leading-none">
          <p className="text-base font-semibold tracking-tight">MULUADU PHARMACY</p>
          <p className="text-[10px] text-muted-foreground">Pharmacy System</p>
        </div>
      </div>

      {/* Nav */}
      <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
        {filteredGroups.map((group) => {
          const groupItems = group.items.filter(
            (it) => !it.ownerOnly || user?.role === "OWNER",
          );
          if (groupItems.length === 0) return null;
          return (
          <div key={group.title} className="space-y-1">
            <p className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
              {group.title}
            </p>
            {groupItems.map((item) => {
              const active = view === item.view;
              const Icon = item.icon;
              return (
                <button
                  key={item.view}
                  onClick={() => setView(item.view)}
                  className={cn(
                    "group relative flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                    active
                      ? "bg-primary/10 text-primary"
                      : "text-muted-foreground hover:bg-muted hover:text-foreground",
                  )}
                >
                  {active && (
                    <span className="absolute left-0 top-1/2 h-5 w-1 -translate-y-1/2 rounded-r-full bg-primary" />
                  )}
                  <Icon
                    className={cn(
                      "h-4 w-4 shrink-0",
                      active
                        ? "text-primary"
                        : "text-muted-foreground group-hover:text-foreground",
                    )}
                  />
                  {item.label}
                </button>
              );
            })}
          </div>
          );
        })}
      </nav>

      {/* User info */}
      {user && (
        <div className="border-t p-3">
          <div className="flex items-center gap-3 rounded-lg p-2">
            <Avatar className="h-9 w-9 border">
              <AvatarFallback className="bg-primary/10 text-primary text-xs font-semibold">
                {getInitials(user.name)}
              </AvatarFallback>
            </Avatar>
            <div className="min-w-0 flex-1 leading-tight">
              <p className="truncate text-sm font-medium text-foreground">
                {user.name}
              </p>
              <p className="truncate text-xs text-muted-foreground">
                {user.email}
              </p>
            </div>
            <Badge
              variant="outline"
              className={cn(
                "border-transparent text-[10px] font-medium",
                user.role === "OWNER"
                  ? "bg-violet-100 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300"
                  : "bg-sky-100 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300",
              )}
            >
              {USER_ROLE_LABELS[user.role]}
            </Badge>
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={handleLogout}
            className="mt-1 w-full justify-start text-muted-foreground hover:text-foreground"
          >
            <LogOut className="mr-2 h-4 w-4" />
            Sign out
          </Button>
        </div>
      )}
    </div>
  );

  return (
    <div className="flex min-h-screen flex-col bg-background">
      {/* Mobile sidebar (Sheet) */}
      <Sheet open={sidebarOpen} onOpenChange={setSidebarOpen}>
        <SheetContent side="left" className="w-72 p-0">
          <SheetHeader className="sr-only">
            <SheetTitle>Navigation</SheetTitle>
          </SheetHeader>
          {SidebarContent}
        </SheetContent>
      </Sheet>

      <div className="flex flex-1">
        {/* Desktop sidebar */}
        <aside className="sticky top-0 hidden h-screen w-64 shrink-0 border-r bg-card lg:block">
          {SidebarContent}
        </aside>

        {/* Main */}
        <div className="flex min-w-0 flex-1 flex-col">
          <Topbar
            title={meta.title}
            onMenuClick={() => setSidebarOpen(true)}
            onNavigateNotifications={() => setView("notifications")}
          />
          <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8">
            <div className="mx-auto w-full max-w-7xl">
              <ContentView view={view} />
            </div>
          </main>
          <Footer />
        </div>
      </div>

      {/* Floating AI Assistant — visible to all authenticated users */}
      <AiAssistant />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Topbar
// ---------------------------------------------------------------------------

interface TopbarProps {
  title: string;
  onMenuClick: () => void;
  onNavigateNotifications: () => void;
}

interface TopbarNotification {
  id: string;
  type: string;
  title: string;
  message: string;
  priority: string;
  read: boolean;
  createdAt: string;
}

function Topbar({ title, onMenuClick, onNavigateNotifications }: TopbarProps) {
  const { user, logout } = useAuthStore();
  const { theme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const router = useRouter();
  const setView = useAppStore((s) => s.setView);
  const queryClient = useQueryClient();

  // next-themes is only safe to read after mount
  useEffect(() => {
    setMounted(true);
  }, []);

  // Unread count — polled every 60s. Lightweight endpoint.
  const { data: unreadData } = useQuery<{ count: number }>({
    queryKey: ["notifications", "unread-count"],
    queryFn: async () => {
      const res = await fetch("/api/notifications/unread-count", {
        cache: "no-store",
      });
      const json = await res.json();
      return json?.data ?? { count: 0 };
    },
    refetchInterval: 60 * 1000,
  });
  const unread = unreadData?.count ?? 0;

  // Recent notifications for the dropdown.
  const { data: recentData, refetch } = useQuery<{
    items: TopbarNotification[];
    unreadCount: number;
  }>({
    queryKey: ["notifications", "recent"],
    queryFn: async () => {
      const res = await fetch("/api/notifications?pageSize=8", {
        cache: "no-store",
      });
      const json = await res.json();
      return json?.data?.items ?? { items: [], unreadCount: 0 };
    },
    enabled: false, // fetched on-demand when popover opens
  });
  const recent = recentData?.items ?? [];

  const toggleTheme = () => {
    setTheme(theme === "dark" ? "light" : "dark");
  };

  const handleLogout = async () => {
    await logout();
    toast.success("Signed out");
    router.refresh();
  };

  const handleMarkAllRead = async () => {
    try {
      const res = await fetch("/api/notifications/mark-all-read", {
        method: "POST",
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error ?? "Failed");
      toast.success("All notifications marked as read");
      queryClient.invalidateQueries({ queryKey: ["notifications"] });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed");
    }
  };

  const handleMarkSingleRead = async (id: string) => {
    try {
      const res = await fetch(`/api/notifications/${id}/read`, {
        method: "PUT",
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error ?? "Failed");
      queryClient.invalidateQueries({ queryKey: ["notifications"] });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed");
    }
  };

  const handleNotificationClick = (n: TopbarNotification) => {
    if (!n.read) handleMarkSingleRead(n.id);
    const target = notificationTypeToView(n.type);
    setView(target);
  };

  return (
    <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b bg-background/95 px-4 backdrop-blur supports-[backdrop-filter]:bg-background/80 sm:px-6 lg:px-8">
      <Button
        variant="ghost"
        size="icon"
        className="lg:hidden"
        onClick={onMenuClick}
        aria-label="Open menu"
      >
        <Menu className="h-5 w-5" />
      </Button>

      <h1 className="text-lg font-semibold tracking-tight">{title}</h1>

      <div className="ml-auto flex items-center gap-1.5 sm:gap-2">
        {/* Search (decorative for now) */}
        <div className="relative hidden md:block">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Search..."
            className="h-9 w-48 pl-9 lg:w-64"
            onChange={() => {}}
          />
        </div>

        {/* Notifications dropdown */}
        <Popover
          onOpenChange={(open) => {
            if (open) refetch();
          }}
        >
          <PopoverTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              className="relative"
              aria-label="Notifications"
            >
              <Bell className="h-5 w-5" />
              {unread > 0 && (
                <span className="absolute right-1.5 top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-semibold text-white">
                  {unread > 9 ? "9+" : unread}
                </span>
              )}
            </Button>
          </PopoverTrigger>
          <PopoverContent
            align="end"
            className="w-80 p-0 sm:w-96"
          >
            <div className="flex items-center justify-between border-b px-4 py-3">
              <div>
                <p className="text-sm font-semibold">Notifications</p>
                <p className="text-xs text-muted-foreground">
                  {unread > 0
                    ? `${unread} unread`
                    : "You're all caught up"}
                </p>
              </div>
              {unread > 0 && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-7 text-xs"
                  onClick={handleMarkAllRead}
                >
                  <CheckCheck className="mr-1 h-3.5 w-3.5" />
                  Mark all read
                </Button>
              )}
            </div>
            <ScrollArea className="max-h-80">
              {recent.length === 0 ? (
                <div className="flex flex-col items-center justify-center gap-2 py-10 text-center text-muted-foreground">
                  <Bell className="h-6 w-6 opacity-40" />
                  <p className="text-xs">No notifications yet</p>
                </div>
              ) : (
                <ul className="divide-y">
                  {recent.map((n) => {
                    const meta = getNotificationTypeMeta(n.type);
                    const Icon = meta.icon;
                    return (
                      <li key={n.id}>
                        <button
                          onClick={() => handleNotificationClick(n)}
                          className={cn(
                            "flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-muted/60",
                            !n.read && "bg-primary/5",
                          )}
                        >
                          <span
                            className={cn(
                              "flex h-8 w-8 shrink-0 items-center justify-center rounded-lg",
                              meta.toneClass,
                            )}
                          >
                            <Icon className="h-4 w-4" />
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-medium">
                              {n.title}
                            </p>
                            <p className="line-clamp-2 text-xs text-muted-foreground">
                              {n.message}
                            </p>
                            <p className="mt-0.5 text-[10px] text-muted-foreground">
                              {formatDistanceToNow(new Date(n.createdAt), {
                                addSuffix: true,
                              })}
                            </p>
                          </div>
                          {!n.read && (
                            <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-rose-500" />
                          )}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </ScrollArea>
            <div className="border-t p-2">
              <Button
                variant="ghost"
                size="sm"
                className="w-full justify-center text-xs"
                onClick={() => {
                  onNavigateNotifications();
                }}
              >
                View all notifications
                <ArrowRight className="ml-1 h-3.5 w-3.5" />
              </Button>
            </div>
          </PopoverContent>
        </Popover>

        {/* Theme toggle */}
        <Button
          variant="ghost"
          size="icon"
          onClick={toggleTheme}
          aria-label="Toggle theme"
        >
          {mounted && theme === "dark" ? (
            <Sun className="h-5 w-5" />
          ) : (
            <Moon className="h-5 w-5" />
          )}
        </Button>

        {/* User dropdown */}
        {user && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" className="h-9 gap-2 px-1.5 sm:pr-3">
                <Avatar className="h-7 w-7 border">
                  <AvatarFallback className="bg-primary/10 text-primary text-[10px] font-semibold">
                    {getInitials(user.name)}
                  </AvatarFallback>
                </Avatar>
                <span className="hidden text-sm font-medium sm:inline">
                  {user.name}
                </span>
                <ChevronDown className="hidden h-3.5 w-3.5 text-muted-foreground sm:inline" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              <DropdownMenuLabel>
                <div className="flex flex-col gap-0.5">
                  <span className="text-sm font-medium">{user.name}</span>
                  <span className="text-xs font-normal text-muted-foreground">
                    {user.email}
                  </span>
                </div>
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => setProfileOpen(true)}>
                <User className="mr-2 h-4 w-4" />
                My Profile
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={handleLogout}
                className="text-rose-600 focus:text-rose-600"
              >
                <LogOut className="mr-2 h-4 w-4" />
                Sign out
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>

      <ProfileDialog open={profileOpen} onOpenChange={setProfileOpen} />
    </header>
  );
}

// ---------------------------------------------------------------------------
// Footer
// ---------------------------------------------------------------------------

function Footer() {
  return (
    <footer className="mt-auto border-t bg-card px-4 py-4 text-center text-xs text-muted-foreground sm:px-6 lg:px-8">
      MULUADU PHARMACY © 2025 — Pharmacy Management System
    </footer>
  );
}

// ---------------------------------------------------------------------------
// Content router
// ---------------------------------------------------------------------------

function ContentView({ view }: { view: View }) {
  if (view === "dashboard") return <DashboardView />;
  if (view === "medicines") return <MedicinesView />;
  if (view === "categories") return <CategoriesView />;
  if (view === "suppliers") return <SuppliersView />;
  if (view === "inventory") return <InventoryView />;
  if (view === "sales") return <SalesView />;
  if (view === "sales-history") return <SalesHistoryView />;
  if (view === "purchases") return <PurchasesView />;
  if (view === "expenses") return <ExpensesView />;
  if (view === "reports") return <ReportsView />;
  if (view === "analytics") return <AnalyticsView />;
  if (view === "activity-log") return <ActivityLogView />;
  if (view === "notifications") return <NotificationsView />;
  if (view === "users") return <UsersView />;
  if (view === "settings") return <SettingsView />;

  // Fallback for unknown views (shouldn't happen — all views are wired above).
  const meta = VIEW_META[view];
  return (
    <div className="flex min-h-[40vh] flex-col items-center justify-center gap-2 text-center text-muted-foreground">
      <p className="text-sm font-medium">{meta?.title ?? "Coming soon"}</p>
      <p className="text-xs">This view is not yet available.</p>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function getInitials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p.charAt(0).toUpperCase())
    .join("");
}
