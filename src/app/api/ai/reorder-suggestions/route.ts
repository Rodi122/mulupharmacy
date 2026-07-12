// GET /api/ai/reorder-suggestions
// Smart reorder recommendations — broader than demand-forecast. Considers
// medicines to reorder, hold, and discontinue. OWNER only (procurement is a
// business decision and the LLM sees cost/profit data).
//
// Returns: { reorder: [...], hold: [...], discontinue: [...], strategy: "..." }
// Each item: { medicineName, currentStock, recommendation, reason }

import { apiOk, apiError, withOwner } from "@/lib/api";
import {
  gatherBusinessContext,
  callLLM,
  extractJson,
  AiServiceError,
} from "@/lib/ai-helpers";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const SYSTEM_PROMPT = `You are a pharmacy procurement advisor. Based on current inventory and sales data, recommend which medicines to REORDER (low stock + selling well), HOLD (adequate stock), or DISCONTINUE (no sales in 30 days + not essential).

Respond with ONLY a JSON object (no markdown fences, no preamble) of the form:
{"reorder": [{"medicineName": string, "currentStock": number, "recommendation": string, "reason": string}], "hold": [...], "discontinue": [...], "strategy": string}

Keep each reason under 15 words. The "strategy" field is a 2-3 sentence overall procurement recommendation.`;

interface ReorderItem {
  medicineName: string;
  currentStock: number;
  recommendation: string;
  reason: string;
}

interface ReorderResult {
  reorder: ReorderItem[];
  hold: ReorderItem[];
  discontinue: ReorderItem[];
  strategy: string;
}

export const GET = withOwner(async (_req, user) => {
  try {
    const ctx = await gatherBusinessContext(user);

    // Compact per-medicine snapshot for the LLM (OWNER only — includes cost).
    const medList = ctx.medicinesWithSales.map((m) => ({
      name: m.name,
      currentStock: m.quantity,
      reorderLevel: m.reorderLevel,
      unit: m.unit,
      purchasePrice: m.purchasePrice,
      sellingPrice: m.sellingPrice,
      dailyAvgSales: m.dailyAvgSales,
      daysUntilOut: m.daysUntilOut,
      last30DaysSold: m.last30DaysSold,
    }));

    if (medList.length === 0) {
      return apiOk({
        reorder: [],
        hold: [],
        discontinue: [],
        strategy: "No medicines in inventory to analyze.",
      });
    }

    const userPrompt = `Below is the full medicine inventory snapshot with sales velocity and cost data. Recommend reorder, hold, and discontinue actions.\n\n${JSON.stringify(medList, null, 2)}`;

    const raw = await callLLM({
      system: SYSTEM_PROMPT,
      user: userPrompt,
      temperature: 0.4,
      maxTokens: 1800,
    });

    const parsed = extractJson<ReorderResult>(raw);
    if (parsed.ok && parsed.value && typeof parsed.value === "object") {
      const v = normalizeResult(parsed.value);
      const strategy =
        typeof (parsed.value as { strategy?: unknown }).strategy === "string" &&
        (parsed.value as { strategy: string }).strategy.trim()
          ? (parsed.value as { strategy: string }).strategy
          : `Reorder ${v.reorder.length}, hold ${v.hold.length}, discontinue ${v.discontinue.length}.`;
      return apiOk({ ...v, strategy });
    }

    // Parse failed — return raw text as strategy.
    return apiOk({
      reorder: [],
      hold: [],
      discontinue: [],
      strategy: parsed.raw.slice(0, 500),
    });
  } catch (err) {
    return handleAiError(err);
  }
});

function normalizeResult(v: unknown): Omit<ReorderResult, "strategy"> {
  const r = (v ?? {}) as Partial<ReorderResult>;
  const clean = (arr: unknown): ReorderItem[] =>
    Array.isArray(arr)
      ? arr
          .filter(
            (x) =>
              x != null &&
              typeof x === "object" &&
              "medicineName" in (x as Record<string, unknown>),
          )
          .map((x) => {
            const o = x as Record<string, unknown>;
            return {
              medicineName: String(o.medicineName ?? ""),
              currentStock: Number(o.currentStock ?? 0),
              recommendation: String(o.recommendation ?? ""),
              reason: String(o.reason ?? ""),
            };
          })
      : [];
  return {
    reorder: clean(r.reorder),
    hold: clean(r.hold),
    discontinue: clean(r.discontinue),
  };
}

function handleAiError(err: unknown): ReturnType<typeof apiError> {
  if (err instanceof AiServiceError) {
    return apiError(err.message, err.status);
  }
  console.error("[ai/reorder-suggestions] error:", err);
  return apiError("AI service temporarily unavailable.", 503);
}
