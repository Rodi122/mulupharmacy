// MULUADU PHARMACY — Settings helpers.
// Server-only module. Reads and writes the Setting table (key/value pairs)
// and exposes a strongly-typed `getSetting()` for use across the app.
//
// Settings are intentionally free-form strings — type coercion is the caller's
// responsibility. The SETTING_DEFAULTS map below documents the known keys and
// their default values so any consumer can call `getSetting("currency", "ETB")`
// without having to remember the default.

import { db } from "@/lib/db";

// ---------------------------------------------------------------------------
// Known setting keys + defaults
// ---------------------------------------------------------------------------

export const SETTING_KEYS = {
  pharmacyName: "pharmacy.name",
  pharmacyAddress: "pharmacy.address",
  pharmacyPhone: "pharmacy.phone",
  pharmacyEmail: "pharmacy.email",
  currencySymbol: "pharmacy.currency",
  taxRate: "pharmacy.taxRate",
  lowStockThreshold: "pharmacy.lowStockThreshold",
  logoUrl: "pharmacy.logoUrl",
  notifyLowStock: "notify.lowStock",
  notifyExpiration: "notify.expiration",
  notifyLowSales: "notify.lowSales",
  largeExpenseThreshold: "notify.largeExpenseThreshold",
  lowSalesThreshold: "notify.lowSalesThreshold",
} as const;

export type SettingKey = (typeof SETTING_KEYS)[keyof typeof SETTING_KEYS];

export const SETTING_DEFAULTS: Record<string, string> = {
  [SETTING_KEYS.pharmacyName]: "MULUADU PHARMACY",
  [SETTING_KEYS.pharmacyAddress]: "",
  [SETTING_KEYS.pharmacyPhone]: "",
  [SETTING_KEYS.pharmacyEmail]: "",
  [SETTING_KEYS.currencySymbol]: "ETB",
  [SETTING_KEYS.taxRate]: "0",
  [SETTING_KEYS.lowStockThreshold]: "10",
  [SETTING_KEYS.logoUrl]: "",
  [SETTING_KEYS.notifyLowStock]: "true",
  [SETTING_KEYS.notifyExpiration]: "true",
  [SETTING_KEYS.notifyLowSales]: "true",
  [SETTING_KEYS.largeExpenseThreshold]: "1000",
  [SETTING_KEYS.lowSalesThreshold]: "50",
};

// Settings that are safe to expose to unauthenticated callers (e.g. login page).
export const PUBLIC_SETTING_KEYS: string[] = [
  SETTING_KEYS.pharmacyName,
  SETTING_KEYS.currencySymbol,
  SETTING_KEYS.logoUrl,
];

// ---------------------------------------------------------------------------
// Single read
// ---------------------------------------------------------------------------

/** Reads a single setting and falls back to the default when missing. */
export async function getSetting(
  key: string,
  defaultValue?: string,
): Promise<string> {
  const row = await db.setting.findUnique({ where: { key } });
  if (row?.value != null && row.value !== "") return row.value;
  return defaultValue ?? SETTING_DEFAULTS[key] ?? "";
}

/** Reads a setting and coerces it to a number. */
export async function getSettingNumber(
  key: string,
  defaultValue = 0,
): Promise<number> {
  const raw = await getSetting(key);
  const n = Number(raw);
  return Number.isFinite(n) ? n : defaultValue;
}

/** Reads a setting and coerces it to a boolean ("true" → true). */
export async function getSettingBool(
  key: string,
  defaultValue = false,
): Promise<boolean> {
  const raw = await getSetting(key);
  if (raw === "true") return true;
  if (raw === "false") return false;
  return defaultValue;
}

// ---------------------------------------------------------------------------
// Bulk read / write
// ---------------------------------------------------------------------------

/** Returns ALL settings (defaults filled in for missing keys). */
export async function getAllSettings(): Promise<Record<string, string>> {
  const rows = await db.setting.findMany();
  const map: Record<string, string> = { ...SETTING_DEFAULTS };
  for (const r of rows) {
    map[r.key] = r.value;
  }
  return map;
}

/** Returns only the public settings (for unauthenticated callers). */
export async function getPublicSettings(): Promise<Record<string, string>> {
  const all = await getAllSettings();
  const out: Record<string, string> = {};
  for (const k of PUBLIC_SETTING_KEYS) out[k] = all[k] ?? "";
  return out;
}

/**
 * Upserts a single setting. Thin wrapper around `setSettings` for callers
 * that only need to write one key.
 */
export async function setSetting(key: string, value: string): Promise<void> {
  await db.setting.upsert({
    where: { key },
    update: { value: String(value) },
    create: { key, value: String(value) },
  });
}

/**
 * Bulk upserts a batch of settings. Performs the writes in parallel —
 * settings are independent of each other. Returns nothing; callers that
 * need the refreshed map should call `getAllSettings()` afterwards (or use
 * `upsertSettings` which does both).
 */
export async function setSettings(
  entries: Record<string, string>,
): Promise<void> {
  const keys = Object.keys(entries);
  await Promise.all(
    keys.map((k) =>
      db.setting.upsert({
        where: { key: k },
        update: { value: String(entries[k]) },
        create: { key: k, value: String(entries[k]) },
      }),
    ),
  );
}

/**
 * Upserts a batch of settings and returns the refreshed full map. Performs
 * the writes in parallel — settings are independent of each other.
 */
export async function upsertSettings(
  entries: Record<string, string>,
): Promise<Record<string, string>> {
  await setSettings(entries);
  return getAllSettings();
}
