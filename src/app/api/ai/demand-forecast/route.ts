// GET /api/ai/demand-forecast
// Predicts which medicines will need reordering in the next 14 days based on
// sales velocity. Visible to both OWNER and ADMIN (no profit/cost data is
// passed to the LLM). Uses z-ai-web-dev-sdk.
//
// Returns: { items: [...], summary: "..." }
// Each item: { medicineName, currentStock, dailyAvgSales, daysUntilOut,
//              suggestedReorder, urgency }

import { apiOk, apiError, withAuth } from "@/lib/api";
import {
  gatherBusinessContext,
  callLLM,
  extractJson,
  AiServiceError,
} from "@/lib/ai-helpers";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const SYSTEM_PROMPT = `You are a pharmacy inventory AI. Based on the sales velocity and current stock levels provided, predict which medicines will run out within 14 days. For each, suggest a reorder quantity (typically 2-4 weeks of supply). Only include medicines that genuinely need reordering.

Respond with ONLY a JSON object (no markdown fences, no preamble) of the form:
{"items": [{"medicineName": string, "currentStock": number, "dailyAvgSales": number, "daysUntilOut": number, "suggestedReorder": number, "urgency": "HIGH"|"MEDIUM"|"LOW"}], "summary": string}

The "summary" should be a 2-3 sentence overview. urgency is HIGH if days until out <=3, MEDIUM if <=7, LOW otherwise.`;

interface ForecastItem {
  medicineName: string;
  currentStock: number;
  dailyAvgSales: number;
  daysUntilOut: number | null;
  suggestedReorder: number;
  urgency: "HIGH" | "MEDIUM" | "LOW";
}

interface ForecastResult {
  items: ForecastItem[];
  summary: string;
}

export const GET = withAuth(async (_req, user) => {
  try {
    const ctx = await gatherBusinessContext(user);

    // Build a compact medicine list to send to the LLM.
    const medList = ctx.medicinesWithSales
      .filter(
        (m) =>
          m.quantity <= m.reorderLevel ||
          (m.daysUntilOut != null && m.daysUntilOut <= 14),
      )
      .map((m) => ({
        name: m.name,
        currentStock: m.quantity,
        reorderLevel: m.reorderLevel,
        unit: m.unit,
        dailyAvgSales: m.dailyAvgSales,
        daysUntilOut: m.daysUntilOut,
        last30DaysSold: m.last30DaysSold,
      }));

    if (medList.length === 0) {
      return apiOk({
        items: [],
        summary:
          "All medicines are well stocked. No items require immediate reordering based on current sales velocity.",
      });
    }

    const userPrompt = `Below is the current inventory snapshot for medicines that are low on stock or projected to run out within 14 days. Predict reorder needs.\n\n${JSON.stringify(medList, null, 2)}`;

    const raw = await callLLM({
      system: SYSTEM_PROMPT,
      user: userPrompt,
      temperature: 0.4,
      maxTokens: 1500,
    });

    const parsed = extractJson<ForecastResult>(raw);
    if (parsed.ok && parsed.value && typeof parsed.value === "object") {
      const v = parsed.value as Partial<ForecastResult>;
      const items = Array.isArray(v.items) ? v.items.map(normalizeItem).filter(Boolean) : [];
      const summary =
        typeof v.summary === "string" && v.summary.trim()
          ? v.summary
          : `Identified ${items.length} medicine(s) needing attention.`;
      return apiOk({ items, summary });
    }

    // Parse failed — return raw text as the summary so the UI can still show something.
    return apiOk({
      items: [],
      summary: parsed.raw.slice(0, 500),
    });
  } catch (err) {
    return handleAiError(err);
  }
});

function normalizeItem(x: unknown): ForecastItem | null {
  if (!x || typeof x !== "object") return null;
  const o = x as Record<string, unknown>;
  const validUrgency = ["HIGH", "MEDIUM", "LOW"] as const;
  const urgency = String(o.urgency ?? "MEDIUM").toUpperCase() as ForecastItem["urgency"];
  return {
    medicineName: String(o.medicineName ?? o.name ?? ""),
    currentStock: Number(o.currentStock ?? o.stock ?? 0),
    dailyAvgSales: Number(o.dailyAvgSales ?? o.dailyAvg ?? 0),
    daysUntilOut:
      o.daysUntilOut == null
        ? null
        : Number(o.daysUntilOut),
    suggestedReorder: Number(o.suggestedReorder ?? o.reorder ?? 0),
    urgency: validUrgency.includes(urgency) ? urgency : "MEDIUM",
  };
}

function handleAiError(err: unknown): ReturnType<typeof apiError> {
  if (err instanceof AiServiceError) {
    return apiError(err.message, err.status);
  }
  console.error("[ai/demand-forecast] error:", err);
  return apiError("AI service temporarily unavailable.", 503);
}
