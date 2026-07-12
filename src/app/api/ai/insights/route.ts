// GET /api/ai/insights
// Proactive pattern detection and opportunities. OWNER only — passes cost and
// profit data to the LLM for a richer analysis. Uses z-ai-web-dev-sdk.
//
// Returns: { items: [...], assessment: "..." }
// Each item: { type: 'OPPORTUNITY'|'WARNING'|'INSIGHT'|'SUGGESTION',
//              title, description, priority: 'HIGH'|'MEDIUM'|'LOW' }

import { apiOk, apiError, withOwner } from "@/lib/api";
import {
  gatherBusinessContext,
  callLLM,
  extractJson,
  AiServiceError,
} from "@/lib/ai-helpers";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const SYSTEM_PROMPT = `You are a pharmacy business intelligence AI. Analyze the provided data and identify: 1) Unusual patterns or anomalies, 2) Growth opportunities, 3) Risk factors, 4) Optimization suggestions.

Respond with ONLY a JSON object (no markdown fences, no preamble) of the form:
{"insights": [{"type": "OPPORTUNITY"|"WARNING"|"INSIGHT"|"SUGGESTION", "title": string, "description": string, "priority": "HIGH"|"MEDIUM"|"LOW"}], "assessment": string}

Provide 5-10 insights. The "assessment" is a 2-sentence overall summary.`;

export type InsightType = "OPPORTUNITY" | "WARNING" | "INSIGHT" | "SUGGESTION";
export type InsightPriority = "HIGH" | "MEDIUM" | "LOW";

export interface InsightItem {
  type: InsightType;
  title: string;
  description: string;
  priority: InsightPriority;
}

interface InsightsResult {
  insights: InsightItem[];
  assessment: string;
}

export const GET = withOwner(async (_req, user) => {
  try {
    const ctx = await gatherBusinessContext(user);
    const userPrompt = buildPrompt(ctx);

    const raw = await callLLM({
      system: SYSTEM_PROMPT,
      user: userPrompt,
      temperature: 0.6,
      maxTokens: 1800,
    });

    const parsed = extractJson<InsightsResult>(raw);
    if (parsed.ok && parsed.value && typeof parsed.value === "object") {
      const v = parsed.value as Partial<InsightsResult>;
      const items = Array.isArray(v.insights)
        ? v.insights
            .filter((x) => x && typeof x === "object" && "title" in (x as Record<string, unknown>))
            .map((x) => normalizeItem(x as Record<string, unknown>))
        : [];
      const assessment =
        typeof v.assessment === "string" && v.assessment.trim()
          ? v.assessment
          : `Generated ${items.length} insight(s) from current data.`;
      return apiOk({ items, assessment });
    }

    // Parse failed — return raw text as the assessment.
    return apiOk({
      items: [],
      assessment: parsed.raw.slice(0, 500),
    });
  } catch (err) {
    return handleAiError(err);
  }
});

function buildPrompt(ctx: Awaited<ReturnType<typeof gatherBusinessContext>>): string {
  const lines: string[] = [];
  lines.push("Pharmacy business intelligence snapshot:");
  lines.push("");
  lines.push("=== TODAY ===");
  lines.push(`- ${ctx.today.salesCount} sales, ETB ${ctx.today.revenue.toFixed(2)} revenue, ETB ${ctx.today.profit?.toFixed(2) ?? "n/a"} profit`);
  lines.push("");
  lines.push("=== THIS MONTH ===");
  lines.push(`- ${ctx.thisMonth.salesCount} sales, ETB ${ctx.thisMonth.revenue.toFixed(2)} revenue`);
  lines.push(`- Expenses: ETB ${ctx.thisMonth.expenses.toFixed(2)}, Net profit: ETB ${ctx.thisMonth.profit?.toFixed(2) ?? "n/a"}`);
  lines.push(`- Returns: ${ctx.thisMonth.returnsCount} (ETB ${ctx.thisMonth.returnsTotal.toFixed(2)})`);
  lines.push("");
  lines.push("=== INVENTORY ===");
  lines.push(`- ${ctx.inventory.total} medicines, ${ctx.inventory.lowStock} low, ${ctx.inventory.outOfStock} out, ${ctx.inventory.expiringWithin30Days} expiring, ${ctx.inventory.expired} expired`);
  lines.push(`- Inventory cost value: ETB ${ctx.inventory.inventoryCostValue?.toFixed(2) ?? "n/a"}`);
  lines.push("");
  if (ctx.topSellers.length > 0) {
    lines.push("=== TOP SELLERS (last 30 days) ===");
    for (const t of ctx.topSellers) {
      lines.push(`- ${t.name}: ${t.quantity} units, ETB ${t.revenue.toFixed(2)}`);
    }
    lines.push("");
  }
  if (ctx.lowStockMedicines.length > 0) {
    lines.push("=== LOW STOCK ===");
    for (const m of ctx.lowStockMedicines.slice(0, 10)) {
      lines.push(`- ${m.name}: ${m.quantity} ${m.unit} (reorder at ${m.reorderLevel})`);
    }
    lines.push("");
  }
  if (ctx.expiringMedicines.length > 0) {
    lines.push("=== EXPIRING SOON ===");
    for (const m of ctx.expiringMedicines.slice(0, 10)) {
      lines.push(`- ${m.name}: ${m.expirationDate} (${m.daysLeft} days)`);
    }
    lines.push("");
  }
  if (ctx.expenseBreakdown.length > 0) {
    lines.push("=== EXPENSE BREAKDOWN ===");
    for (const e of ctx.expenseBreakdown) {
      lines.push(`- ${e.category}: ETB ${e.total.toFixed(2)} (${e.count} entries)`);
    }
    lines.push("");
  }
  // Slow-moving medicines (potential discontinue candidates).
  const slowMovers = ctx.medicinesWithSales
    .filter((m) => m.last30DaysSold === 0 && m.quantity > 0)
    .slice(0, 10);
  if (slowMovers.length > 0) {
    lines.push("=== SLOW MOVING (no sales in 30 days) ===");
    for (const m of slowMovers) {
      lines.push(`- ${m.name}: ${m.quantity} ${m.unit} in stock`);
    }
  }
  return lines.join("\n");
}

function normalizeItem(o: Record<string, unknown>): InsightItem {
  const validTypes: InsightType[] = ["OPPORTUNITY", "WARNING", "INSIGHT", "SUGGESTION"];
  const validPriorities: InsightPriority[] = ["HIGH", "MEDIUM", "LOW"];
  const type = String(o.type ?? "INSIGHT").toUpperCase() as InsightType;
  const priority = String(o.priority ?? "MEDIUM").toUpperCase() as InsightPriority;
  return {
    type: validTypes.includes(type) ? type : "INSIGHT",
    title: String(o.title ?? "Untitled insight"),
    description: String(o.description ?? ""),
    priority: validPriorities.includes(priority) ? priority : "MEDIUM",
  };
}

function handleAiError(err: unknown): ReturnType<typeof apiError> {
  if (err instanceof AiServiceError) {
    return apiError(err.message, err.status);
  }
  console.error("[ai/insights] error:", err);
  return apiError("AI service temporarily unavailable.", 503);
}
