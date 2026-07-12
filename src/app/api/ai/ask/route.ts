// POST /api/ai/ask
// Interactive Q&A. Body: { question: string }. Uses z-ai-web-dev-sdk.
// OWNER gets full business context; ADMIN gets a filtered context without
// profit/cost data. Returns: { answer: "..." }

import { z } from "zod";
import { apiOk, apiError, withAuth } from "@/lib/api";
import {
  gatherBusinessContext,
  callLLM,
  AiServiceError,
} from "@/lib/ai-helpers";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const SYSTEM_PROMPT = `You are MULUADU PHARMACY AI, a pharmacy business assistant. Answer the user's question based on the provided pharmacy data. Be concise, specific, and actionable. If the question cannot be answered from the data, say so. If profit-related data is restricted for this user, do not reveal it. Use bullet points (•) where helpful. Format key numbers in bold.`;

const AskSchema = z.object({
  question: z.string().min(1, "Question is required").max(1000),
});

export const POST = withAuth(async (req, user) => {
  try {
    const body = await req.json().catch(() => null);
    const parsed = AskSchema.safeParse(body);
    if (!parsed.success) {
      return apiError(parsed.error.issues[0]?.message ?? "Invalid input", 400);
    }

    const ctx = await gatherBusinessContext(user);
    const contextBlock = buildContextBlock(ctx);
    const userPrompt = `Context (your role: ${ctx.role})\n${contextBlock}\n\nQuestion: ${parsed.data.question}`;

    const answer = await callLLM({
      system: SYSTEM_PROMPT,
      user: userPrompt,
      temperature: 0.5,
      maxTokens: 1000,
    });

    return apiOk({ answer, role: user.role });
  } catch (err) {
    return handleAiError(err);
  }
});

function buildContextBlock(ctx: Awaited<ReturnType<typeof gatherBusinessContext>>): string {
  const lines: string[] = [];
  const isOwner = ctx.role === "OWNER";
  lines.push(`As of: ${ctx.asOf}`);
  lines.push(`Today: ${ctx.today.salesCount} sales, ETB ${ctx.today.revenue.toFixed(2)} revenue${isOwner && ctx.today.profit != null ? `, ETB ${ctx.today.profit.toFixed(2)} profit` : ""}.`);
  lines.push(`This month: ${ctx.thisMonth.salesCount} sales, ETB ${ctx.thisMonth.revenue.toFixed(2)} revenue${isOwner ? `, ETB ${ctx.thisMonth.expenses.toFixed(2)} expenses` : ""}${isOwner && ctx.thisMonth.profit != null ? `, ETB ${ctx.thisMonth.profit.toFixed(2)} net profit` : ""}.`);
  lines.push(`Inventory: ${ctx.inventory.total} medicines, ${ctx.inventory.lowStock} low, ${ctx.inventory.outOfStock} out, ${ctx.inventory.expiringWithin30Days} expiring soon, ${ctx.inventory.expired} expired.`);
  if (isOwner && ctx.inventory.inventoryCostValue != null) {
    lines.push(`Inventory cost value: ETB ${ctx.inventory.inventoryCostValue.toFixed(2)}`);
  }
  if (ctx.topSellers.length > 0) {
    lines.push(
      `Top sellers (last 30 days): ${ctx.topSellers.slice(0, 5).map((t) => `${t.name} (${t.quantity}u, ETB ${t.revenue.toFixed(2)})`).join(", ")}`,
    );
  }
  if (ctx.lowStockMedicines.length > 0) {
    lines.push(
      `Low stock: ${ctx.lowStockMedicines.map((m) => `${m.name} (${m.quantity} ${m.unit})`).join(", ")}`,
    );
  }
  if (ctx.expiringMedicines.length > 0) {
    lines.push(
      `Expiring soon: ${ctx.expiringMedicines.map((m) => `${m.name} (${m.expirationDate})`).join(", ")}`,
    );
  }
  // Expense breakdown is OWNER-only (financial detail).
  if (isOwner && ctx.expenseBreakdown.length > 0) {
    lines.push(
      `Expense categories: ${ctx.expenseBreakdown.map((e) => `${e.category} ETB ${e.total.toFixed(2)}`).join(", ")}`,
    );
  }
  return lines.join("\n");
}

function handleAiError(err: unknown): ReturnType<typeof apiError> {
  if (err instanceof AiServiceError) {
    return apiError(err.message, err.status);
  }
  console.error("[ai/ask] error:", err);
  return apiError("AI service temporarily unavailable.", 503);
}
