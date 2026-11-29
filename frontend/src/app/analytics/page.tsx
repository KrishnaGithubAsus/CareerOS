"use client";

import * as React from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Activity, BarChart3, Cpu, Play, ShieldCheck, Timer } from "lucide-react";
import { z } from "zod";
import {
  EvalComparisonChart,
  TokenBreakdownBar,
} from "@/components/analytics/eval-comparison-chart";
import { useAuth } from "@/components/auth-provider";
import { AlertBanner } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { Select } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { StatTile } from "@/components/ui/stat-tile";
import { apiFetch } from "@/lib/api-client";
import {
  AgentTelemetrySummarySchema,
  EvalComparisonResponseSchema,
  EvalRunSchema,
} from "@/lib/schemas/tailoring";
import { getErrorMessage } from "@/lib/utils";

type SortMetric = "latest" | "ndcg_at_k" | "precision_at_k" | "mrr";

export default function AnalyticsPage() {
  const { user, isLoading: authLoading } = useAuth();
  const queryClient = useQueryClient();
  const [sortBy, setSortBy] = React.useState<SortMetric>("latest");

  const telemetryQuery = useQuery({
    queryKey: ["evaluation", "agent-metrics"],
    queryFn: () => apiFetch("/api/v1/evaluation/agent-metrics", AgentTelemetrySummarySchema),
    enabled: Boolean(user),
  });

  const runsQuery = useQuery({
    queryKey: ["evaluation", "runs"],
    queryFn: () => apiFetch("/api/v1/evaluation/runs", z.array(EvalRunSchema)),
    enabled: Boolean(user),
  });

  const compareMutation = useMutation({
    mutationFn: () =>
      apiFetch("/api/v1/evaluation/compare", EvalComparisonResponseSchema, {
        method: "POST",
        body: JSON.stringify({ run_name_prefix: "ui-ablation", k: 5 }),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["evaluation", "runs"] });
    },
  });

  const sortedRuns = React.useMemo(() => {
    const list = [...(runsQuery.data ?? [])];
    if (sortBy === "latest") return list;
    return list.sort((a, b) => Number(b.metrics[sortBy] ?? 0) - Number(a.metrics[sortBy] ?? 0));
  }, [runsQuery.data, sortBy]);

  if (authLoading) {
    return (
      <main className="mx-auto w-full max-w-6xl space-y-6 px-4 py-8 sm:px-6">
        <Skeleton className="h-20 w-full" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Skeleton className="h-28 w-full" />
          <Skeleton className="h-28 w-full" />
          <Skeleton className="h-28 w-full" />
          <Skeleton className="h-28 w-full" />
        </div>
        <Skeleton className="h-72 w-full" />
      </main>
    );
  }

  if (!user) {
    return (
      <main className="mx-auto flex w-full max-w-2xl flex-1 items-center px-4 py-16 sm:px-6">
        <EmptyState
          className="w-full"
          icon={BarChart3}
          title="Sign in to view Evaluation & Telemetry"
          description="Inspect offline IR benchmarks (Precision@K, Recall@K, NDCG@K, MRR) alongside LangGraph agent tool success, latency, and token metrics."
          action={
            <Link href="/login">
              <Button>Sign in</Button>
            </Link>
          }
        />
      </main>
    );
  }

  const t = telemetryQuery.data;

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 px-4 py-8 sm:px-6">
      <PageHeader
        title="Evaluation & Telemetry"
        description="Track Precision@K, Recall@K, NDCG@K, MRR, constraint adherence, tool success rate, latency, and token consumption."
        actions={
          <Button disabled={compareMutation.isPending} onClick={() => compareMutation.mutate()}>
            <Play aria-hidden="true" className="h-4 w-4" />
            {compareMutation.isPending ? "Running ablation..." : "Run retrieval ablation"}
          </Button>
        }
      />

      {compareMutation.error && (
        <AlertBanner variant="error">
          {getErrorMessage(compareMutation.error, "Failed to run retrieval ablation.")}
        </AlertBanner>
      )}
      {telemetryQuery.error && (
        <AlertBanner variant="error">
          {getErrorMessage(telemetryQuery.error, "Unable to load agent telemetry.")}
        </AlertBanner>
      )}

      <section aria-label="Agent telemetry KPIs" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatTile
          label="Agent turns"
          icon={Activity}
          loading={telemetryQuery.isLoading}
          value={t?.total_agent_turns ?? 0}
          detail={`Tool calls executed: ${t?.total_tool_calls ?? 0}`}
        />
        <StatTile
          label="Tool success rate"
          icon={Timer}
          loading={telemetryQuery.isLoading}
          value={t ? `${(t.tool_success_rate * 100).toFixed(1)}%` : "—"}
          detail={`Avg latency: ${t ? `${t.avg_latency_ms.toFixed(0)} ms` : "—"}`}
        />
        <StatTile
          label="Tokens logged"
          icon={Cpu}
          loading={telemetryQuery.isLoading}
          value={t ? t.total_tokens.toLocaleString() : 0}
          detail={
            t
              ? `In: ${t.total_input_tokens.toLocaleString()} · Out: ${t.total_output_tokens.toLocaleString()}`
              : "No tokens recorded"
          }
        />
        <StatTile
          label="Constraint violations"
          icon={ShieldCheck}
          loading={telemetryQuery.isLoading}
          value={t ? `${(t.recommendation_constraint_violation_rate * 100).toFixed(1)}%` : "—"}
          detail="Across logged recommendations"
        />
      </section>

      {t && t.total_tokens > 0 && (
        <Card>
          <CardContent className="pt-5">
            <TokenBreakdownBar telemetry={t} />
          </CardContent>
        </Card>
      )}

      {runsQuery.data && runsQuery.data.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <BarChart3 aria-hidden="true" className="h-4 w-4 text-primary" />
              Retrieval Mode Metric Comparison
            </CardTitle>
            <CardDescription>
              Visual comparison of P@K, R@K, NDCG@K, and MRR across recent ablation runs.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <EvalComparisonChart runs={sortedRuns} />
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <CardTitle>Evaluation Runs Table</CardTitle>
            <CardDescription>
              Reproducible offline comparisons across keyword, vector, hybrid, and reranked modes.
            </CardDescription>
          </div>
          {sortedRuns.length > 1 && (
            <Select
              aria-label="Sort evaluation runs"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortMetric)}
            >
              <option value="latest">Sort: Most recent</option>
              <option value="ndcg_at_k">Sort: Highest NDCG@K</option>
              <option value="precision_at_k">Sort: Highest P@K</option>
              <option value="mrr">Sort: Highest MRR</option>
            </Select>
          )}
        </CardHeader>
        <CardContent>
          {runsQuery.error ? (
            <AlertBanner variant="error">
              {getErrorMessage(runsQuery.error, "Unable to load evaluation runs.")}
            </AlertBanner>
          ) : runsQuery.isLoading ? (
            <Skeleton className="h-48 w-full" />
          ) : sortedRuns.length ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-border text-xs font-semibold text-muted-foreground">
                  <tr>
                    <th scope="col" className="py-3 pr-4">Run</th>
                    <th scope="col" className="py-3 pr-4">Mode</th>
                    <th scope="col" className="py-3 pr-4">K</th>
                    <th
                      scope="col"
                      aria-sort={sortBy === "precision_at_k" ? "descending" : "none"}
                      className="py-3 pr-4"
                    >
                      P@K
                    </th>
                    <th scope="col" className="py-3 pr-4">R@K</th>
                    <th
                      scope="col"
                      aria-sort={sortBy === "ndcg_at_k" ? "descending" : "none"}
                      className="py-3 pr-4"
                    >
                      NDCG@K
                    </th>
                    <th
                      scope="col"
                      aria-sort={sortBy === "mrr" ? "descending" : "none"}
                      className="py-3 pr-4"
                    >
                      MRR
                    </th>
                    <th scope="col" className="py-3">Violations</th>
                  </tr>
                </thead>
                <tbody className="tabular-nums divide-y divide-border font-mono text-xs">
                  {sortedRuns.map((run) => {
                    const ndcg = Number(run.metrics.ndcg_at_k ?? 0);
                    return (
                      <tr key={run.id} className="transition-colors hover:bg-secondary/40">
                        <td className="py-3 pr-4 font-sans font-medium text-foreground">
                          {run.run_name}
                        </td>
                        <td className="py-3 pr-4">
                          <Badge variant="outline">{run.retrieval_mode}</Badge>
                        </td>
                        <td className="py-3 pr-4">{run.k}</td>
                        <td className="py-3 pr-4">
                          {Number(run.metrics.precision_at_k ?? 0).toFixed(3)}
                        </td>
                        <td className="py-3 pr-4">
                          {Number(run.metrics.recall_at_k ?? 0).toFixed(3)}
                        </td>
                        <td className="py-3 pr-4">
                          <div className="flex items-center gap-2">
                            <span>{ndcg.toFixed(3)}</span>
                            <div className="h-1.5 w-16 overflow-hidden rounded-full bg-secondary">
                              <div
                                className="h-full rounded-full bg-primary"
                                style={{ width: `${Math.min(100, Math.round(ndcg * 100))}%` }}
                              />
                            </div>
                          </div>
                        </td>
                        <td className="py-3 pr-4">{Number(run.metrics.mrr ?? 0).toFixed(3)}</td>
                        <td className="py-3">
                          {Number(run.metrics.constraint_violation_rate ?? 0).toFixed(3)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <EmptyState
              icon={BarChart3}
              title="No evaluation runs recorded"
              description="Seed labelled evaluation queries via POST /api/v1/evaluation/queries, then click Run retrieval ablation to benchmark keyword, vector, hybrid, and reranked retrieval."
            />
          )}
        </CardContent>
      </Card>
    </main>
  );
}
