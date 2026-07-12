// GET /api/ai/business-summary
// Generates a natural-language executive summary of the pharmacy business
// using z-ai-web-dev-sdk. Auth required. OWNER sees profit figures; ADMIN
// gets a filtered summary without profit/cost data.
//
// Returns: { summary: "..." }

import { apiOk, apiError, withAuth } from "@/lib/api";
import {
  gatherBusinessContext,
  callLLM,
  AiServiceError,
} from "@/lib/ai-helpers";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const SYSTEM_PROMPT = `You are a pharmacy business analyst. Provide a concise, actionable executive summary of the pharmacy's current state based on the data provided. Highlight key metrics, notable trends, and items needing attention. Use a professional but friendly tone. Keep it under 300 words. Use bullet points (•) for key findings. Format important numbers in bold.`;

export const GET = withAuth(async (_req, user) => {
  try {
    const ctx = await gatherBusinessContext(user);
    const userPrompt = buildUserPrompt(ctx);

    const summary = await callLLM({
      system: SYSTEM_PROMPT,
      user: userPrompt,
      temperature: 0.7,
      maxTokens: 800,
    });

    return apiOk({ summary, role: user.role });
  } catch (err) {
    return handleAiError(err);
  }
});

function buildUserPrompt(ctx: Awaited<ReturnType<typeof gatherBusinessContext>>): string {
  const lines: string[] = [];
  lines.push(`Pharmacy business snapshot as of ${ctx.asOf}.`);
  lines.push("");
  lines.push("=== TODAY ===");
  lines.push(`- Sales: ${ctx.today.salesCount} transactions`);
  lines.push(`- Revenue: ETB ${ctx.today.revenue.toFixed(2)}`);
  if (ctx.today.profit != null) {
    lines.push(`- Profit: ETB ${ctx.today.profit.toFixed(2)}`);
  } else {
    lines.push("- Profit: (not visible to your role)");
  }
  lines.push("");
  lines.push("=== THIS MONTH ===");
  lines.push(`- Sales: ${ctx.thisMonth.salesCount} transactions`);
  lines.push(`- Revenue: ETB ${ctx.thisMonth.revenue.toFixed(2)}`);
  if (ctx.thisMonth.profit != null) {
    lines.push(`- Expenses: ETB ${ctx.thisMonth.expenses.toFixed(2)}`);
    lines.push(`- Net Profit: ETB ${ctx.thisMonth.profit.toFixed(2)}`);
  }
  lines.push(`- Returns: ${ctx.thisMonth.returnsCount} totaling ETB ${ctx.thisMonth.returnsTotal.toFixed(2)}`);
  lines.push("");
  lines.push("=== INVENTORY ===");
  lines.push(`- Total medicines: ${ctx.inventory.total}`);
  lines.push(`- Low stock: ${ctx.inventory.lowStock}`);
  lines.push(`- Out of stock: ${ctx.inventory.outOfStock}`);
  lines.push(`- Expiring within 30 days: ${ctx.inventory.expiringWithin30Days}`);
  lines.push(`- Already expired: ${ctx.inventory.expired}`);
  if (ctx.inventory.inventoryCostValue != null) {
    lines.push(`- Inventory cost value: ETB ${ctx.inventory.inventoryCostValue.toFixed(2)}`);
  }
  lines.push("");
  if (ctx.topSellers.length > 0) {
    lines.push("=== TOP SELLERS (last 30 days) ===");
    for (const t of ctx.topSellers.slice(0, 5)) {
      lines.push(`- ${t.name}: ${t.quantity} units, ETB ${t.revenue.toFixed(2)} revenue`);
    }
    lines.push("");
  }
  if (ctx.lowStockMedicines.length > 0) {
    lines.push("=== LOW STOCK ITEMS ===");
    for (const m of ctx.lowStockMedicines.slice(0, 8)) {
      lines.push(`- ${m.name}: ${m.quantity} ${m.unit} (reorder at ${m.reorderLevel})`);
    }
    lines.push("");
  }
  if (ctx.expiringMedicines.length > 0) {
    lines.push("=== EXPIRING SOON ===");
    for (const m of ctx.expiringMedicines.slice(0, 8)) {
      lines.push(`- ${m.name}: expires ${m.expirationDate} (${m.daysLeft} days)`);
    }
    lines.push("");
  }
  // Expense breakdown is OWNER-only (cost/financial detail).
  if (ctx.thisMonth.profit != null && ctx.expenseBreakdown.length > 0) {
    lines.push("=== EXPENSE BREAKDOWN (this month) ===");
    for (const e of ctx.expenseBreakdown) {
      lines.push(`- ${e.category}: ETB ${e.total.toFixed(2)} across ${e.count} entries`);
    }
  }
  return lines.join("\n");
}

function handleAiError(err: unknown): ReturnType<typeof apiError> {
  if (err instanceof AiServiceError) {
    return apiError(err.message, err.status);
  }
  console.error("[ai/business-summary] error:", err);
  return apiError("AI service temporarily unavailable.", 503);
}
