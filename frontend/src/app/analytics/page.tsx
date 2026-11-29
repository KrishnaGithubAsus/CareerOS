"use client";

import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Activity, BarChart3, Cpu, Play, ShieldCheck, Timer } from "lucide-react";
import { z } from "zod";
import { useAuth } from "@/components/auth-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { apiFetch } from "@/lib/api-client";
import {
  AgentTelemetrySummarySchema,
  EvalComparisonResponseSchema,
  EvalRunSchema,
} from "@/lib/schemas/tailoring";

export default function AnalyticsPage() {
  const { user, isLoading: authLoading } = useAuth();
  const queryClient = useQueryClient();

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

  if (authLoading) {
    return (
      <main className="mx-auto w-full max-w-6xl space-y-4 p-6">
        <Skeleton className="h-28 w-full" />
        <Skeleton className="h-64 w-full" />
      </main>
    );
  }

  if (!user) {
    return (
      <main className="mx-auto flex max-w-lg flex-1 flex-col items-center justify-center gap-4 px-6 py-16 text-center">
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-accent text-primary">
          <BarChart3 className="h-6 w-6" />
        </div>
        <h1 className="text-xl font-semibold">Sign in to view Evaluation & Telemetry</h1>
        <p className="text-sm text-muted-foreground">
          Inspect retrieval benchmarks (Precision@K, Recall@K, NDCG@K, MRR) and LangGraph agent
          observability metrics.
        </p>
        <Link href="/login">
          <Button variant="gradient">Sign in</Button>
        </Link>
      </main>
    );
  }

  const t = telemetryQuery.data;

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 px-6 py-8">
      <div className="animate-fade-in-up flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Evaluation & Observability</h1>
          <p className="text-sm text-muted-foreground">
            Track Precision@K, Recall@K, NDCG@K, MRR, constraint adherence, tool success rate,
            latency, and token usage.
          </p>
        </div>
        <Button
          variant="gradient"
          disabled={compareMutation.isPending}
          onClick={() => compareMutation.mutate()}
        >
          <Play className="h-4 w-4" />
          {compareMutation.isPending ? "Running Ablation..." : "Run Retrieval Ablation"}
        </Button>
      </div>

      {compareMutation.error && (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-sm text-rose-600 dark:text-rose-400">
          {compareMutation.error instanceof Error
            ? compareMutation.error.message
            : "Failed to run evaluation."}
        </div>
      )}

      <section className="animate-fade-in-up grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="card-interactive">
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center justify-between">
              <span>Agent Turns</span>
              <Activity className="h-4 w-4 text-indigo-500" />
            </CardDescription>
            <CardTitle className="text-3xl font-bold">{t?.total_agent_turns ?? 0}</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Tool calls executed: {t?.total_tool_calls ?? 0}
          </CardContent>
        </Card>

        <Card className="card-interactive">
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center justify-between">
              <span>Tool Success Rate</span>
              <Timer className="h-4 w-4 text-emerald-500" />
            </CardDescription>
            <CardTitle className="text-3xl font-bold">
              {t ? `${(t.tool_success_rate * 100).toFixed(1)}%` : "—"}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Avg latency: {t ? `${t.avg_latency_ms.toFixed(0)} ms` : "—"}
          </CardContent>
        </Card>

        <Card className="card-interactive">
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center justify-between">
              <span>Tokens Logged</span>
              <Cpu className="h-4 w-4 text-violet-500" />
            </CardDescription>
            <CardTitle className="text-3xl font-bold">{t?.total_tokens ?? 0}</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            In: {t?.total_input_tokens ?? 0} / Out: {t?.total_output_tokens ?? 0}
          </CardContent>
        </Card>

        <Card className="card-interactive">
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center justify-between">
              <span>Constraint Violations</span>
              <ShieldCheck className="h-4 w-4 text-sky-500" />
            </CardDescription>
            <CardTitle className="text-3xl font-bold">
              {t ? `${(t.recommendation_constraint_violation_rate * 100).toFixed(1)}%` : "—"}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Across logged recommendations
          </CardContent>
        </Card>
      </section>

      <Card className="animate-fade-in-up">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <BarChart3 className="h-4 w-4 text-primary" />
            Retrieval & Ranking Evaluation Runs
          </CardTitle>
          <CardDescription>
            Reproducible offline comparisons across keyword, vector, hybrid, and reranked modes.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {runsQuery.data?.length ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-border text-xs uppercase text-muted-foreground">
                  <tr>
                    <th className="py-2.5 pr-4">Run</th>
                    <th className="py-2.5 pr-4">Mode</th>
                    <th className="py-2.5 pr-4">K</th>
                    <th className="py-2.5 pr-4">P@K</th>
                    <th className="py-2.5 pr-4">R@K</th>
                    <th className="py-2.5 pr-4">NDCG@K</th>
                    <th className="py-2.5 pr-4">MRR</th>
                    <th className="py-2.5">Violations</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border font-mono text-xs">
                  {runsQuery.data.map((run) => {
                    const ndcg = Number(run.metrics.ndcg_at_k ?? 0);
                    return (
                      <tr key={run.id} className="hover:bg-secondary/35">
                        <td className="py-2.5 pr-4 font-sans font-medium">{run.run_name}</td>
                        <td className="py-2.5 pr-4">
                          <Badge variant="outline">{run.retrieval_mode}</Badge>
                        </td>
                        <td className="py-2.5 pr-4">{run.k}</td>
                        <td className="py-2.5 pr-4">
                          {Number(run.metrics.precision_at_k ?? 0).toFixed(3)}
                        </td>
                        <td className="py-2.5 pr-4">
                          {Number(run.metrics.recall_at_k ?? 0).toFixed(3)}
                        </td>
                        <td className="py-2.5 pr-4">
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
                        <td className="py-2.5 pr-4">{Number(run.metrics.mrr ?? 0).toFixed(3)}</td>
                        <td className="py-2.5">
                          {Number(run.metrics.constraint_violation_rate ?? 0).toFixed(3)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-border py-10 text-center text-sm text-muted-foreground">
              No evaluation runs recorded yet. Create labelled queries via{" "}
              <code className="rounded bg-secondary px-1.5 py-0.5 font-mono text-xs">
                POST /api/v1/evaluation/queries
              </code>{" "}
              in Swagger, then click <strong>Run Retrieval Ablation</strong>.
            </div>
          )}
        </CardContent>
      </Card>
    </main>
  );
}
