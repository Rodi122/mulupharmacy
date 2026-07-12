// Notification type metadata — icons + tone classes + chart colors for the UI.
// This module imports from lucide-react so it is intended for client use only;
// server route handlers use the lighter `NOTIFICATION_TYPES` enum from
// constants.ts.

import {
  AlertTriangle,
  XCircle,
  Clock,
  AlertOctagon,
  DollarSign,
  TrendingDown,
  Info,
  type LucideIcon,
} from "lucide-react";

import {
  NOTIFICATION_TYPES,
  NOTIFICATION_PRIORITIES,
  type NotificationType,
  type NotificationPriority,
} from "@/lib/constants";

export interface NotificationTypeMeta {
  label: string;
  icon: LucideIcon;
  /** Tailwind classes for the avatar background + text color. */
  toneClass: string;
  /** oklch color used for chart fills (if needed). */
  chartColor: string;
}

export const NOTIFICATION_TYPE_META: Record<NotificationType, NotificationTypeMeta> =
  {
    [NOTIFICATION_TYPES.LOW_STOCK]: {
      label: "Low Stock",
      icon: AlertTriangle,
      toneClass:
        "bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300",
      chartColor: "oklch(0.78 0.16 80)",
    },
    [NOTIFICATION_TYPES.OUT_OF_STOCK]: {
      label: "Out of Stock",
      icon: XCircle,
      toneClass:
        "bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300",
      chartColor: "oklch(0.65 0.2 25)",
    },
    [NOTIFICATION_TYPES.EXPIRING_SOON]: {
      label: "Expiring Soon",
      icon: Clock,
      toneClass:
        "bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300",
      chartColor: "oklch(0.78 0.16 80)",
    },
    [NOTIFICATION_TYPES.EXPIRED]: {
      label: "Expired",
      icon: AlertOctagon,
      toneClass:
        "bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300",
      chartColor: "oklch(0.65 0.2 25)",
    },
    [NOTIFICATION_TYPES.LARGE_EXPENSE]: {
      label: "Large Expense",
      icon: DollarSign,
      toneClass:
        "bg-orange-100 text-orange-700 dark:bg-orange-500/15 dark:text-orange-300",
      chartColor: "oklch(0.72 0.16 50)",
    },
    [NOTIFICATION_TYPES.LOW_SALES]: {
      label: "Low Sales",
      icon: TrendingDown,
      toneClass:
        "bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300",
      chartColor: "oklch(0.65 0.18 15)",
    },
    [NOTIFICATION_TYPES.SYSTEM]: {
      label: "System",
      icon: Info,
      toneClass:
        "bg-slate-100 text-slate-700 dark:bg-slate-500/15 dark:text-slate-300",
      chartColor: "oklch(0.7 0.01 240)",
    },
  };

export const NOTIFICATION_PRIORITY_META: Record<
  NotificationPriority,
  { label: string; toneClass: string }
> = {
  [NOTIFICATION_PRIORITIES.HIGH]: {
    label: "High",
    toneClass:
      "bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300",
  },
  [NOTIFICATION_PRIORITIES.MEDIUM]: {
    label: "Medium",
    toneClass:
      "bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300",
  },
  [NOTIFICATION_PRIORITIES.LOW]: {
    label: "Low",
    toneClass:
      "bg-slate-100 text-slate-700 dark:bg-slate-500/15 dark:text-slate-300",
  },
};

/** Ordered list of types for selects / filter dropdowns. */
export const NOTIFICATION_TYPE_LIST = Object.keys(
  NOTIFICATION_TYPE_META,
) as NotificationType[];

export function getNotificationTypeMeta(
  type: string,
): NotificationTypeMeta {
  return (
    NOTIFICATION_TYPE_META[type as NotificationType] ??
    NOTIFICATION_TYPE_META[NOTIFICATION_TYPES.SYSTEM]
  );
}

export function getNotificationPriorityMeta(priority: string): {
  label: string;
  toneClass: string;
} {
  return (
    NOTIFICATION_PRIORITY_META[priority as NotificationPriority] ?? {
      label: priority,
      toneClass: NOTIFICATION_PRIORITY_META[NOTIFICATION_PRIORITIES.LOW]
        .toneClass,
    }
  );
}

/**
 * Maps a notification type to the appropriate destination view so the
 * "View" button can navigate the user to the relevant module.
 */
export function notificationTypeToView(
  type: string,
): "inventory" | "expenses" | "sales-history" | "analytics" | "notifications" {
  switch (type) {
    case NOTIFICATION_TYPES.LOW_STOCK:
    case NOTIFICATION_TYPES.OUT_OF_STOCK:
    case NOTIFICATION_TYPES.EXPIRING_SOON:
    case NOTIFICATION_TYPES.EXPIRED:
      return "inventory";
    case NOTIFICATION_TYPES.LARGE_EXPENSE:
      return "expenses";
    case NOTIFICATION_TYPES.LOW_SALES:
      return "sales-history";
    default:
      return "notifications";
  }
}
