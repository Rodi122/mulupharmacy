// MULUADU PHARMACY — Currency / number formatting helpers.
// Shared across all view components so currency is rendered consistently as
// "ETB 1,234.56" (symbol prefix, space, number with 2 decimals and thousands
// separators). The default symbol "ETB" matches the seed default and is used
// everywhere in the UI; callers can override per-call if needed.

/**
 * Formats a number as a currency string. Defaults to the Ethiopian Birr
 * symbol "ETB". Returns "ETB 0.00" for null/undefined/NaN inputs so the UI
 * always shows a stable value rather than "ETB NaN".
 *
 *   formatCurrency(1234.5)        // "ETB 1,234.50"
 *   formatCurrency(0)             // "ETB 0.00"
 *   formatCurrency(null)          // "ETB 0.00"
 *   formatCurrency(1234, "USD")   // "USD 1,234.00"
 */
export function formatCurrency(
  amount: number | null | undefined,
  symbol: string = "ETB",
): string {
  const safe = Number.isFinite(amount as number) ? (amount as number) : 0;
  const formatted = new Intl.NumberFormat("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(safe || 0);
  return `${symbol} ${formatted}`;
}

/**
 * Compact currency formatter for chart axes / tooltips where space is tight.
 * Large numbers are shortened with a "k" suffix.
 *
 *   formatCurrencyShort(1234)     // "ETB 1.2k"
 *   formatCurrencyShort(999)      // "ETB 999"
 *   formatCurrencyShort(0)        // "ETB 0"
 */
export function formatCurrencyShort(
  amount: number | null | undefined,
  symbol: string = "ETB",
): string {
  const safe = Number.isFinite(amount as number) ? (amount as number) : 0;
  if (Math.abs(safe) >= 1000) {
    return `${symbol} ${(safe / 1000).toFixed(1)}k`;
  }
  return `${symbol} ${Math.round(safe)}`;
}

/**
 * Plain number formatter with thousands separators (no currency symbol).
 *
 *   formatNumber(1234)   // "1,234"
 *   formatNumber(0)      // "0"
 */
export function formatNumber(value: number | null | undefined): string {
  const safe = Number.isFinite(value as number) ? (value as number) : 0;
  return new Intl.NumberFormat("en-US").format(safe || 0);
}
