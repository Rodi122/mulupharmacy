"use client";

import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

type Tone =
  | "emerald"
  | "amber"
  | "rose"
  | "sky"
  | "violet"
  | "slate"
  | "orange"
  | "neutral";

const toneClasses: Record<Tone, string> = {
  emerald: "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300",
  amber: "bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300",
  rose: "bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300",
  sky: "bg-sky-100 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300",
  violet: "bg-violet-100 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300",
  slate: "bg-slate-100 text-slate-700 dark:bg-slate-500/15 dark:text-slate-300",
  orange: "bg-orange-100 text-orange-700 dark:bg-orange-500/15 dark:text-orange-300",
  neutral: "bg-muted text-muted-foreground",
};

// Map of known status strings to a tone. Unknown statuses fall back to neutral.
const statusTones: Record<string, Tone> = {
  // Sale
  COMPLETED: "emerald",
  RETURNED: "amber",
  REFUNDED: "rose",
  // Purchase
  RECEIVED: "emerald",
  PENDING: "amber",
  CANCELLED: "rose",
  // Medicine
  ACTIVE: "emerald",
  DISCONTINUED: "slate",
  // Payment methods
  CASH: "sky",
  CARD: "violet",
  MOBILE: "emerald",
  // Stock movement
  PURCHASE: "sky",
  SALE: "emerald",
  ADJUSTMENT: "amber",
  RETURN: "rose",
  // User role
  OWNER: "violet",
  ADMIN: "sky",
  // Notification priority
  LOW: "slate",
  MEDIUM: "amber",
  HIGH: "rose",
  // Notification types
  LOW_STOCK: "amber",
  OUT_OF_STOCK: "rose",
  EXPIRING_SOON: "amber",
  EXPIRED: "rose",
  SYSTEM: "slate",
};

interface StatusBadgeProps {
  status: string;
  label?: string;
  className?: string;
}

export function StatusBadge({ status, label, className }: StatusBadgeProps) {
  const tone = statusTones[status] ?? "neutral";
  const text = label ?? prettify(status);
  return (
    <Badge
      variant="outline"
      className={cn(
        "border-transparent font-medium",
        toneClasses[tone],
        className,
      )}
    >
      {text}
    </Badge>
  );
}

function prettify(s: string): string {
  return s
    .toLowerCase()
    .split(/[_\s-]+/)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}
