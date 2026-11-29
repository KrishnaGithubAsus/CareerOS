"use client";

import * as React from "react";
import { Badge } from "@/components/ui/badge";
import type { AgentTelemetrySummary, EvalRun } from "@/lib/schemas/tailoring";
import { cn } from "@/lib/utils";

const METRIC_SERIES = [
  { key: "precision_at_k", label: "Precision@K", color: "bg-blue-600 dark:bg-blue-500", dot: "bg-blue-600 dark:bg-blue-500" },
  { key: "recall_at_k", label: "Recall@K", color: "bg-emerald-600 dark:bg-emerald-500", dot: "bg-emerald-600 dark:bg-emerald-500" },
  { key: "ndcg_at_k", label: "NDCG@K", color: "bg-amber-600 dark:bg-amber-500", dot: "bg-amber-600 dark:bg-amber-500" },
  { key: "mrr", label: "MRR", color: "bg-slate-600 dark:bg-slate-400", dot: "bg-slate-600 dark:bg-slate-400" },
] as const;

export function EvalComparisonChart({ runs }: { runs: EvalRun[] }) {
  const [selectedId, setSelectedId] = React.useState<string | null>(null);
  const visibleRuns = runs.slice(0, 6);
  const activeRun =
    visibleRuns.find((r) => r.id === selectedId) ?? visibleRuns[0] ?? null;

  if (!visibleRuns.length) return null;

  return (
    <div className="space-y-4">
      {/* Legend */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
          {METRIC_SERIES.map((series) => (
            <span key={series.key} className="inline-flex items-center gap-1.5">
              <span aria-hidden="true" className={cn("h-2.5 w-2.5 rounded-xs", series.dot)} />
              <span className="font-medium text-foreground">{series.label}</span>
            </span>
          ))}
        </div>
        <span className="text-xs text-muted-foreground">
          Showing {visibleRuns.length} most recent runs (0.00–1.00 scale)
        </span>
      </div>

      {/* Grouped Horizontal Comparison Bars */}
      <div className="grid gap-3">
        {visibleRuns.map((run) => {
          const isSelected = activeRun?.id === run.id;
          return (
            <button
              key={run.id}
              type="button"
              onClick={() => setSelectedId(run.id)}
              aria-pressed={isSelected}
              className={cn(
                "w-full cursor-pointer rounded-xl border p-3.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                isSelected
                  ? "border-primary/45 bg-accent/40"
                  : "border-border bg-secondary/20 hover:bg-secondary/45"
              )}
            >
              <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-semibold text-foreground">{run.run_name}</span>
                  <Badge variant="outline">{run.retrieval_mode}</Badge>
                </div>
                <span className="tabular-nums font-mono text-xs text-muted-foreground">
                  K={run.k}
                </span>
              </div>

              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                {METRIC_SERIES.map((series) => {
                  const val = Math.max(0, Math.min(1, Number(run.metrics[series.key] ?? 0)));
                  const pct = Math.round(val * 100);
                  return (
                    <div key={series.key} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-muted-foreground">{series.label}</span>
                        <span className="tabular-nums font-mono font-semibold text-foreground">
                          {val.toFixed(3)}
                        </span>
                      </div>
                      <div
                        role="meter"
                        aria-label={`${run.run_name} ${series.label}`}
                        aria-valuemin={0}
                        aria-valuemax={1}
                        aria-valuenow={Number(val.toFixed(3))}
                        className="h-2 w-full overflow-hidden rounded-full bg-secondary"
                      >
                        <div
                          className={cn("h-full rounded-full transition-all duration-300", series.color)}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function TokenBreakdownBar({ telemetry }: { telemetry?: AgentTelemetrySummary }) {
  if (!telemetry) return null;
  const total = telemetry.total_tokens || 0;
  const inputPct = total > 0 ? Math.round((telemetry.total_input_tokens / total) * 100) : 0;
  const outputPct = total > 0 ? 100 - inputPct : 0;

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="font-medium text-foreground">Input vs. output token mix</span>
        <span className="tabular-nums font-mono text-muted-foreground">
          {telemetry.total_input_tokens.toLocaleString()} in /{" "}
          {telemetry.total_output_tokens.toLocaleString()} out
        </span>
      </div>
      <div className="flex h-3 w-full overflow-hidden rounded-full bg-secondary">
        {total > 0 ? (
          <>
            <div
              className="h-full bg-blue-600 transition-all duration-300 dark:bg-blue-500"
              style={{ width: `${inputPct}%` }}
              title={`Input tokens: ${inputPct}%`}
            />
            <div
              className="h-full bg-emerald-600 transition-all duration-300 dark:bg-emerald-500"
              style={{ width: `${outputPct}%` }}
              title={`Output tokens: ${outputPct}%`}
            />
          </>
        ) : null}
      </div>
      <div className="flex flex-wrap gap-4 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          <span aria-hidden="true" className="h-2 w-2 rounded-xs bg-blue-600 dark:bg-blue-500" />
          <span className="tabular-nums">Input ({inputPct}%)</span>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span aria-hidden="true" className="h-2 w-2 rounded-xs bg-emerald-600 dark:bg-emerald-500" />
          <span className="tabular-nums">Output ({outputPct}%)</span>
        </span>
      </div>
    </div>
  );
}
