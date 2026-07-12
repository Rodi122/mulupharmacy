// Centralized enum-like constants for the Pharmacy Management System.
// SQLite has no native enums, so roles and statuses are stored as Strings
// and validated/typed here.

export const USER_ROLES = {
  OWNER: "OWNER",
  ADMIN: "ADMIN",
} as const;
export type UserRole = (typeof USER_ROLES)[keyof typeof USER_ROLES];

export const MEDICINE_STATUS = {
  ACTIVE: "ACTIVE",
  DISCONTINUED: "DISCONTINUED",
} as const;
export type MedicineStatus = (typeof MEDICINE_STATUS)[keyof typeof MEDICINE_STATUS];

export const STOCK_MOVEMENT_TYPES = {
  PURCHASE: "PURCHASE",
  SALE: "SALE",
  ADJUSTMENT: "ADJUSTMENT",
  RETURN: "RETURN",
} as const;
export type StockMovementType =
  (typeof STOCK_MOVEMENT_TYPES)[keyof typeof STOCK_MOVEMENT_TYPES];

export const PAYMENT_METHODS = {
  CASH: "CASH",
  CARD: "CARD",
  MOBILE: "MOBILE",
} as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[keyof typeof PAYMENT_METHODS];

export const SALE_STATUS = {
  COMPLETED: "COMPLETED",
  RETURNED: "RETURNED",
  REFUNDED: "REFUNDED",
} as const;
export type SaleStatus = (typeof SALE_STATUS)[keyof typeof SALE_STATUS];

export const PURCHASE_STATUS = {
  PENDING: "PENDING",
  RECEIVED: "RECEIVED",
  CANCELLED: "CANCELLED",
} as const;
export type PurchaseStatus =
  (typeof PURCHASE_STATUS)[keyof typeof PURCHASE_STATUS];

export const EXPENSE_CATEGORIES = {
  RENT: "RENT",
  ELECTRICITY: "ELECTRICITY",
  WATER: "WATER",
  INTERNET: "INTERNET",
  SALARY: "SALARY",
  TRANSPORT: "TRANSPORT",
  MAINTENANCE: "MAINTENANCE",
  OTHER: "OTHER",
} as const;
export type ExpenseCategory =
  (typeof EXPENSE_CATEGORIES)[keyof typeof EXPENSE_CATEGORIES];

export const NOTIFICATION_PRIORITIES = {
  LOW: "LOW",
  MEDIUM: "MEDIUM",
  HIGH: "HIGH",
} as const;
export type NotificationPriority =
  (typeof NOTIFICATION_PRIORITIES)[keyof typeof NOTIFICATION_PRIORITIES];

export const NOTIFICATION_TYPES = {
  LOW_STOCK: "LOW_STOCK",
  OUT_OF_STOCK: "OUT_OF_STOCK",
  EXPIRING_SOON: "EXPIRING_SOON",
  EXPIRED: "EXPIRED",
  LARGE_EXPENSE: "LARGE_EXPENSE",
  LOW_SALES: "LOW_SALES",
  SYSTEM: "SYSTEM",
} as const;
export type NotificationType =
  (typeof NOTIFICATION_TYPES)[keyof typeof NOTIFICATION_TYPES];

// Utility maps for rendering labels and colors in the UI.

export const USER_ROLE_LABELS: Record<UserRole, string> = {
  OWNER: "Owner",
  ADMIN: "Admin",
};

export const MEDICINE_STATUS_LABELS: Record<MedicineStatus, string> = {
  ACTIVE: "Active",
  DISCONTINUED: "Discontinued",
};

export const STOCK_MOVEMENT_TYPE_LABELS: Record<StockMovementType, string> = {
  PURCHASE: "Purchase",
  SALE: "Sale",
  ADJUSTMENT: "Adjustment",
  RETURN: "Return",
};

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  CASH: "Cash",
  CARD: "Card",
  MOBILE: "Mobile",
};

export const SALE_STATUS_LABELS: Record<SaleStatus, string> = {
  COMPLETED: "Completed",
  RETURNED: "Returned",
  REFUNDED: "Refunded",
};

export const PURCHASE_STATUS_LABELS: Record<PurchaseStatus, string> = {
  PENDING: "Pending",
  RECEIVED: "Received",
  CANCELLED: "Cancelled",
};

export const EXPENSE_CATEGORY_LABELS: Record<ExpenseCategory, string> = {
  RENT: "Rent",
  ELECTRICITY: "Electricity",
  WATER: "Water",
  INTERNET: "Internet",
  SALARY: "Salary",
  TRANSPORT: "Transport",
  MAINTENANCE: "Maintenance",
  OTHER: "Other",
};

export const NOTIFICATION_PRIORITY_LABELS: Record<NotificationPriority, string> = {
  LOW: "Low",
  MEDIUM: "Medium",
  HIGH: "High",
};

// Session config
export const SESSION_COOKIE = "auth-token";
export const SESSION_DURATION_DAYS = 7;
