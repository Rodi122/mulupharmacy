// Expense category metadata — icons + colors for the UI.
// This module imports from lucide-react so it is intended for client use only;
// server route handlers use the lighter `EXPENSE_CATEGORY_LABELS` map in
// constants.ts instead.

import {
  Building2,
  Zap,
  Droplets,
  Wifi,
  Users,
  Truck,
  Wrench,
  Receipt,
  type LucideIcon,
} from "lucide-react";

import {
  EXPENSE_CATEGORIES,
  type ExpenseCategory,
} from "@/lib/constants";

export interface ExpenseCategoryMeta {
  label: string;
  icon: LucideIcon;
  /** Tailwind utility classes for the badge / avatar background + text color. */
  toneClass: string;
  /** Hex/oklch color used for chart fills. */
  chartColor: string;
}

export const EXPENSE_CATEGORY_META: Record<ExpenseCategory, ExpenseCategoryMeta> = {
  [EXPENSE_CATEGORIES.RENT]: {
    label: "Rent",
    icon: Building2,
    toneClass:
      "bg-sky-100 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300",
    chartColor: "oklch(0.7 0.13 240)",
  },
  [EXPENSE_CATEGORIES.ELECTRICITY]: {
    label: "Electricity",
    icon: Zap,
    toneClass:
      "bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300",
    chartColor: "oklch(0.78 0.16 80)",
  },
  [EXPENSE_CATEGORIES.WATER]: {
    label: "Water",
    icon: Droplets,
    toneClass:
      "bg-cyan-100 text-cyan-700 dark:bg-cyan-500/15 dark:text-cyan-300",
    chartColor: "oklch(0.72 0.13 200)",
  },
  [EXPENSE_CATEGORIES.INTERNET]: {
    label: "Internet",
    icon: Wifi,
    toneClass:
      "bg-violet-100 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300",
    chartColor: "oklch(0.7 0.15 290)",
  },
  [EXPENSE_CATEGORIES.SALARY]: {
    label: "Salary",
    icon: Users,
    toneClass:
      "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300",
    chartColor: "oklch(0.6 0.15 160)",
  },
  [EXPENSE_CATEGORIES.TRANSPORT]: {
    label: "Transportation",
    icon: Truck,
    toneClass:
      "bg-orange-100 text-orange-700 dark:bg-orange-500/15 dark:text-orange-300",
    chartColor: "oklch(0.72 0.16 50)",
  },
  [EXPENSE_CATEGORIES.MAINTENANCE]: {
    label: "Maintenance",
    icon: Wrench,
    toneClass:
      "bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300",
    chartColor: "oklch(0.65 0.2 25)",
  },
  [EXPENSE_CATEGORIES.OTHER]: {
    label: "Other",
    icon: Receipt,
    toneClass:
      "bg-slate-100 text-slate-700 dark:bg-slate-500/15 dark:text-slate-300",
    chartColor: "oklch(0.7 0.01 240)",
  },
};

/** Ordered list of categories for selects / iteration. */
export const EXPENSE_CATEGORY_LIST = Object.keys(
  EXPENSE_CATEGORY_META,
) as ExpenseCategory[];

export function getExpenseCategoryMeta(
  category: string,
): ExpenseCategoryMeta {
  return (
    EXPENSE_CATEGORY_META[category as ExpenseCategory] ??
    EXPENSE_CATEGORY_META[EXPENSE_CATEGORIES.OTHER]
  );
}
