"use client";

import { useEffect, useRef, useState } from "react";
import {
  Sparkles,
  Send,
  Loader2,
  BarChart3,
  TrendingUp,
  PackageSearch,
  Lightbulb,
  User,
  Bot,
  AlertCircle,
} from "lucide-react";

import { useAuthStore } from "@/lib/stores/auth-store";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from "@/components/ui/sheet";
import { cn } from "@/lib/utils";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

type MessageKind =
  | "user"
  | "assistant"
  | "loading"
  | "error"
  | "summary"
  | "forecast"
  | "reorder"
  | "insights";

interface BaseMessage {
  id: string;
  kind: MessageKind;
  text?: string;
}

interface ForecastItem {
  medicineName: string;
  currentStock: number;
  dailyAvgSales: number;
  daysUntilOut: number | null;
  suggestedReorder: number;
  urgency: "HIGH" | "MEDIUM" | "LOW";
}

interface ForecastMessage extends BaseMessage {
  kind: "forecast";
  items: ForecastItem[];
  text: string;
}

interface ReorderItem {
  medicineName: string;
  currentStock: number;
  recommendation: string;
  reason: string;
}

interface ReorderMessage extends BaseMessage {
  kind: "reorder";
  reorder: ReorderItem[];
  hold: ReorderItem[];
  discontinue: ReorderItem[];
  text: string;
}

interface InsightItem {
  type: "OPPORTUNITY" | "WARNING" | "INSIGHT" | "SUGGESTION";
  title: string;
  description: string;
  priority: "HIGH" | "MEDIUM" | "LOW";
}

interface InsightsMessage extends BaseMessage {
  kind: "insights";
  items: InsightItem[];
  assessment?: string;
}

type Message =
  | BaseMessage
  | ForecastMessage
  | ReorderMessage
  | InsightsMessage;

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export function AiAssistant() {
  const { user } = useAuthStore();
  const isOwner = user?.role === "OWNER";
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>([
    {
      id: "intro",
      kind: "assistant",
      text: `Hi ${user?.name?.split(" ")[0] ?? "there"}! I'm MULUADU AI. Ask me anything about your pharmacy, or tap a quick action below to get started.`,
    },
  ]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Auto-scroll to the latest message.
  useEffect(() => {
    if (!scrollRef.current) return;
    scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
  }, [messages, open]);

  // Focus the chat input when the sheet opens.
  useEffect(() => {
    if (open) {
      const t = setTimeout(() => inputRef.current?.focus(), 250);
      return () => clearTimeout(t);
    }
  }, [open]);

  const addMessage = (m: Message) => {
    setMessages((prev) => [...prev, m]);
  };
  const updateLast = (id: string, patch: Partial<Message>) => {
    setMessages((prev) =>
      prev.map((m) => (m.id === id ? ({ ...m, ...patch } as Message) : m)),
    );
  };

  // -------------------------------------------------------------------------
  // Action runners
  // -------------------------------------------------------------------------

  const runAction = async (kind: "summary" | "forecast" | "reorder" | "insights") => {
    setBusy(true);
    const placeholderId = `${kind}-${Date.now()}`;
    addMessage({ id: placeholderId, kind: "loading" });
    try {
      // Map quick-action kind → actual API endpoint path.
      const endpoint: Record<typeof kind, string> = {
        summary: "/api/ai/business-summary",
        forecast: "/api/ai/demand-forecast",
        reorder: "/api/ai/reorder-suggestions",
        insights: "/api/ai/insights",
      };
      const res = await fetch(endpoint[kind], { cache: "no-store" });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error ?? "AI request failed");
      }
      const data = json.data ?? {};
      if (kind === "summary") {
        updateLast(placeholderId, {
          kind: "summary",
          text: data.summary,
        });
      } else if (kind === "forecast") {
        updateLast(placeholderId, {
          kind: "forecast",
          items: data.items ?? [],
          text: data.summary ?? "",
        });
      } else if (kind === "reorder") {
        updateLast(placeholderId, {
          kind: "reorder",
          reorder: data.reorder ?? [],
          hold: data.hold ?? [],
          discontinue: data.discontinue ?? [],
          text: data.strategy ?? data.summary ?? "",
        });
      } else if (kind === "insights") {
        updateLast(placeholderId, {
          kind: "insights",
          items: data.items ?? [],
          assessment: data.assessment,
        });
      }
    } catch (e) {
      updateLast(placeholderId, {
        kind: "error",
        text:
          e instanceof Error
            ? e.message
            : "Something went wrong. Please try again.",
      });
    } finally {
      setBusy(false);
    }
  };

  const sendQuestion = async () => {
    const q = input.trim();
    if (!q || busy) return;
    setInput("");
    addMessage({ id: `u-${Date.now()}`, kind: "user", text: q });
    setBusy(true);
    const placeholderId = `a-${Date.now()}`;
    addMessage({ id: placeholderId, kind: "loading" });
    try {
      const res = await fetch("/api/ai/ask", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: q }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error ?? "AI request failed");
      }
      updateLast(placeholderId, {
        kind: "assistant",
        text: json.data.answer,
      });
    } catch (e) {
      updateLast(placeholderId, {
        kind: "error",
        text:
          e instanceof Error
            ? e.message
            : "Something went wrong. Please try again.",
      });
    } finally {
      setBusy(false);
    }
  };

  // -------------------------------------------------------------------------
  // Render
  // -------------------------------------------------------------------------

  return (
    <>
      {/* Floating action button */}
      <button
        onClick={() => setOpen(true)}
        aria-label="Open AI assistant"
        className={cn(
          "fixed bottom-5 right-5 z-50 flex h-14 w-14 items-center justify-center rounded-full shadow-lg transition-all",
          "bg-primary text-primary-foreground hover:bg-primary/90 hover:shadow-xl",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2",
          open && "scale-0 opacity-0",
        )}
      >
        <Sparkles className="h-6 w-6" />
        <span className="absolute inset-0 -z-10 animate-ping rounded-full bg-primary/40 [animation-duration:2.5s]" />
      </button>

      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent
          side="right"
          className="flex w-full flex-col gap-0 p-0 sm:max-w-md"
        >
          {/* Header */}
          <SheetHeader className="border-b bg-primary/5 px-4 py-3">
            <div className="flex items-center gap-3">
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-primary text-primary-foreground">
                <Sparkles className="h-4 w-4" />
              </span>
              <div>
                <SheetTitle className="text-sm font-semibold">
                  MULUADU AI
                </SheetTitle>
                <SheetDescription className="text-[11px]">
                  Your pharmacy business assistant
                </SheetDescription>
              </div>
            </div>
          </SheetHeader>

          {/* Quick actions */}
          <div className="border-b px-3 py-2.5">
            <p className="mb-1.5 px-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
              Quick actions
            </p>
            <div className="grid grid-cols-2 gap-1.5">
              <QuickAction
                icon={BarChart3}
                label="Business Summary"
                onClick={() => runAction("summary")}
                disabled={busy}
              />
              <QuickAction
                icon={TrendingUp}
                label="Demand Forecast"
                onClick={() => runAction("forecast")}
                disabled={busy}
              />
              {isOwner && (
                <QuickAction
                  icon={PackageSearch}
                  label="Reorder"
                  onClick={() => runAction("reorder")}
                  disabled={busy}
                />
              )}
              {isOwner && (
                <QuickAction
                  icon={Lightbulb}
                  label="Insights"
                  onClick={() => runAction("insights")}
                  disabled={busy}
                />
              )}
            </div>
            {!isOwner && (
              <p className="mt-1.5 px-1 text-[10px] text-muted-foreground">
                Procurement and Insights are available to owners only.
              </p>
            )}
          </div>

          {/* Messages */}
          <div
            ref={scrollRef}
            className="flex-1 overflow-y-auto px-3 py-3"
          >
            <div className="space-y-3">
              {messages.map((m) => (
                <MessageBubble key={m.id} message={m} />
              ))}
            </div>
          </div>

          {/* Input */}
          <div className="border-t p-3">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void sendQuestion();
              }}
              className="flex items-center gap-2"
            >
              <Input
                ref={inputRef}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Ask about your pharmacy..."
                disabled={busy}
                className="h-9"
              />
              <Button
                type="submit"
                size="icon"
                className="h-9 w-9 shrink-0 bg-primary text-primary-foreground hover:bg-primary/90"
                disabled={!input.trim() || busy}
                aria-label="Send"
              >
                {busy ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Send className="h-4 w-4" />
                )}
              </Button>
            </form>
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}

// ---------------------------------------------------------------------------
// Sub-components
// ---------------------------------------------------------------------------

function QuickAction({
  icon: Icon,
  label,
  onClick,
  disabled,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={cn(
        "flex items-center gap-1.5 rounded-lg border bg-card px-2.5 py-1.5 text-xs font-medium transition-colors",
        "hover:border-primary/40 hover:bg-muted/40",
        "disabled:cursor-not-allowed disabled:opacity-50",
      )}
    >
      <Icon className="h-3.5 w-3.5 text-primary" />
      <span className="truncate">{label}</span>
    </button>
  );
}

function MessageBubble({ message }: { message: Message }) {
  if (message.kind === "user") {
    return (
      <div className="flex justify-end">
        <div className="flex max-w-[85%] items-start gap-2">
          <div className="rounded-2xl rounded-br-sm bg-primary px-3 py-2 text-sm text-primary-foreground">
            {message.text}
          </div>
          <span className="mt-1 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground">
            <User className="h-3.5 w-3.5" />
          </span>
        </div>
      </div>
    );
  }

  if (message.kind === "loading") {
    return (
      <div className="flex justify-start">
        <div className="flex max-w-[85%] items-start gap-2">
          <span className="mt-1 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
            <Bot className="h-3.5 w-3.5" />
          </span>
          <div className="rounded-2xl rounded-bl-sm bg-muted px-3 py-2.5">
            <TypingDots />
          </div>
        </div>
      </div>
    );
  }

  if (message.kind === "error") {
    return (
      <div className="flex justify-start">
        <div className="flex max-w-[85%] items-start gap-2">
          <span className="mt-1 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-rose-100 text-rose-600 dark:bg-rose-500/15 dark:text-rose-300">
            <AlertCircle className="h-3.5 w-3.5" />
          </span>
          <div className="rounded-2xl rounded-bl-sm border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
            {message.text}
          </div>
        </div>
      </div>
    );
  }

  // Structured assistant messages — render header + content card.
  return (
    <div className="flex justify-start">
      <div className="flex max-w-[90%] items-start gap-2">
        <span className="mt-1 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
          <Bot className="h-3.5 w-3.5" />
        </span>
        <div className="min-w-0 flex-1 space-y-2">
          {message.kind === "summary" && (
            <Card title="Business Summary">
              <FormattedText text={message.text ?? ""} />
            </Card>
          )}
          {message.kind === "forecast" && (
            <ForecastCard
              message={message as ForecastMessage}
            />
          )}
          {message.kind === "reorder" && (
            <ReorderCard message={message as ReorderMessage} />
          )}
          {message.kind === "insights" && (
            <InsightsCard message={message as InsightsMessage} />
          )}
          {message.kind === "assistant" && (
            <div className="rounded-2xl rounded-bl-sm bg-muted px-3 py-2 text-sm">
              <FormattedText text={message.text ?? ""} />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function Card({
  title,
  children,
}: {
  title?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-2xl rounded-bl-sm border bg-card px-3 py-2.5 text-sm">
      {title && (
        <p className="mb-1.5 text-xs font-semibold text-primary">{title}</p>
      )}
      {children}
    </div>
  );
}

function FormattedText({ text }: { text: string }) {
  // Lightweight markdown-ish rendering: split on newlines, render lines
  // starting with • or - as bullet rows, and bold **text**.
  const lines = text.split(/\n/).filter((l) => l.trim().length > 0);
  return (
    <div className="space-y-1">
      {lines.map((l, i) => {
        const bullet = /^\s*[•\-*]\s+/.test(l);
        const content = bullet ? l.replace(/^\s*[•\-*]\s+/, "") : l;
        return (
          <div
            key={i}
            className={cn(
              "flex gap-1.5",
              bullet && "pl-1",
            )}
          >
            {bullet && <span className="text-primary">•</span>}
            <span className="whitespace-pre-wrap break-words">
              {renderBold(content)}
            </span>
          </div>
        );
      })}
    </div>
  );
}

function renderBold(text: string): React.ReactNode {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((p, i) => {
    if (/^\*\*[^*]+\*\*$/.test(p)) {
      return (
        <strong key={i} className="font-semibold">
          {p.slice(2, -2)}
        </strong>
      );
    }
    return <span key={i}>{p}</span>;
  });
}

function TypingDots() {
  return (
    <div className="flex items-center gap-1 py-0.5">
      <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-muted-foreground/60 [animation-delay:-0.3s]" />
      <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-muted-foreground/60 [animation-delay:-0.15s]" />
      <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-muted-foreground/60" />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Structured message cards
// ---------------------------------------------------------------------------

const URGENCY_TONE: Record<string, string> = {
  HIGH: "bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300",
  MEDIUM: "bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300",
  LOW: "bg-sky-100 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300",
};

function ForecastCard({ message }: { message: ForecastMessage }) {
  const { items, text } = message;
  return (
    <Card title="Demand Forecast (next 14 days)">
      <p className="mb-2 text-xs text-muted-foreground">
        {text || `Identified ${items.length} medicine(s) needing attention.`}
      </p>
      {items.length === 0 ? (
        <p className="text-xs text-muted-foreground">
          No items require reordering based on current sales velocity.
        </p>
      ) : (
        <div className="space-y-1.5">
          {items.slice(0, 8).map((it, i) => (
            <div
              key={i}
              className="rounded-lg border bg-muted/30 p-2 text-xs"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-medium">{it.medicineName}</span>
                <span
                  className={cn(
                    "rounded px-1.5 py-0.5 text-[10px] font-semibold",
                    URGENCY_TONE[it.urgency],
                  )}
                >
                  {it.urgency}
                </span>
              </div>
              <div className="mt-1 grid grid-cols-2 gap-x-2 gap-y-0.5 text-[11px] text-muted-foreground">
                <span>Stock: {it.currentStock}</span>
                <span>Avg/day: {it.dailyAvgSales}</span>
                <span>
                  Days left: {it.daysUntilOut ?? "—"}
                </span>
                <span>Reorder: {it.suggestedReorder}</span>
              </div>
            </div>
          ))}
          {items.length > 8 && (
            <p className="pt-1 text-center text-[11px] text-muted-foreground">
              + {items.length - 8} more
            </p>
          )}
        </div>
      )}
    </Card>
  );
}

function ReorderCard({ message }: { message: ReorderMessage }) {
  const { reorder, hold, discontinue, text } = message;
  return (
    <Card title="Reorder Suggestions">
      <p className="mb-2 text-xs text-muted-foreground">{text}</p>
      <ReorderGroup title="Reorder" items={reorder} tone="emerald" />
      <ReorderGroup title="Hold" items={hold} tone="amber" />
      <ReorderGroup title="Discontinue" items={discontinue} tone="rose" />
    </Card>
  );
}

function ReorderGroup({
  title,
  items,
  tone,
}: {
  title: string;
  items: ReorderItem[];
  tone: "emerald" | "amber" | "rose";
}) {
  if (items.length === 0) return null;
  const toneClass = {
    emerald: "text-emerald-700 dark:text-emerald-300",
    amber: "text-amber-700 dark:text-amber-300",
    rose: "text-rose-700 dark:text-rose-300",
  }[tone];
  return (
    <div className="mb-2">
      <p className={cn("text-[11px] font-semibold uppercase tracking-wide", toneClass)}>
        {title} ({items.length})
      </p>
      <div className="mt-1 space-y-1">
        {items.slice(0, 5).map((it, i) => (
          <div key={i} className="rounded border bg-muted/30 p-1.5 text-xs">
            <div className="flex justify-between gap-2">
              <span className="font-medium">{it.medicineName}</span>
              <span className="text-[11px] text-muted-foreground">
                Stock: {it.currentStock}
              </span>
            </div>
            {it.recommendation && (
              <p className="text-[11px] text-muted-foreground">
                {it.recommendation}
              </p>
            )}
            {it.reason && (
              <p className="text-[11px] italic text-muted-foreground">
                {it.reason}
              </p>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

const INSIGHT_TONE: Record<string, { border: string; bg: string; text: string }> = {
  OPPORTUNITY: {
    border: "border-l-emerald-500",
    bg: "bg-emerald-50/60 dark:bg-emerald-500/10",
    text: "text-emerald-700 dark:text-emerald-300",
  },
  WARNING: {
    border: "border-l-amber-500",
    bg: "bg-amber-50/60 dark:bg-amber-500/10",
    text: "text-amber-700 dark:text-amber-300",
  },
  INSIGHT: {
    border: "border-l-sky-500",
    bg: "bg-sky-50/60 dark:bg-sky-500/10",
    text: "text-sky-700 dark:text-sky-300",
  },
  SUGGESTION: {
    border: "border-l-violet-500",
    bg: "bg-violet-50/60 dark:bg-violet-500/10",
    text: "text-violet-700 dark:text-violet-300",
  },
};

const PRIORITY_TONE: Record<string, string> = {
  HIGH: "bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300",
  MEDIUM: "bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300",
  LOW: "bg-slate-100 text-slate-700 dark:bg-slate-500/15 dark:text-slate-300",
};

function InsightsCard({ message }: { message: InsightsMessage }) {
  const { items, assessment } = message;
  return (
    <Card title="AI Insights">
      {assessment && (
        <p className="mb-2 text-xs text-muted-foreground">{assessment}</p>
      )}
      {items.length === 0 ? (
        <p className="text-xs text-muted-foreground">
          No insights available right now.
        </p>
      ) : (
        <div className="space-y-1.5">
          {items.map((it, i) => {
            const tone = INSIGHT_TONE[it.type] ?? INSIGHT_TONE.INSIGHT;
            return (
              <div
                key={i}
                className={cn(
                  "rounded-lg border border-l-4 p-2",
                  tone.border,
                  tone.bg,
                )}
              >
                <div className="flex items-start justify-between gap-2">
                  <p className={cn("text-xs font-semibold", tone.text)}>
                    {it.title}
                  </p>
                  <span
                    className={cn(
                      "shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold",
                      PRIORITY_TONE[it.priority],
                    )}
                  >
                    {it.priority}
                  </span>
                </div>
                <p className="mt-0.5 text-[11px] text-muted-foreground">
                  {it.description}
                </p>
                <p className="mt-1 text-[10px] uppercase tracking-wide text-muted-foreground/70">
                  {it.type}
                </p>
              </div>
            );
          })}
        </div>
      )}
    </Card>
  );
}
