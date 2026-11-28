"use client";

import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Activity, BarChart3, Play } from "lucide-react";
import { z } from "zod";
import { useAuth } from "@/components/auth-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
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
    return <main className="mx-auto max-w-6xl p-6 text-sm text-muted-foreground">Loading...</main>;
  }

  if (!user) {
    return (
      <main className="mx-auto flex max-w-lg flex-1 flex-col items-center justify-center gap-4 px-6 py-16 text-center">
        <h1 className="text-xl font-semibold">Sign in required</h1>
        <p className="text-sm text-muted-foreground">
          Sign in to inspect retrieval benchmarks and LangGraph agent observability metrics.
        </p>
        <Link href="/login">
          <Button>Sign in</Button>
        </Link>
      </main>
    );
  }

  const t = telemetryQuery.data;

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 px-6 py-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Evaluation & Observability</h1>
          <p className="text-sm text-muted-foreground">
            Measure Precision@K, Recall@K, NDCG@K, MRR, constraint adherence, tool success rate,
            latency, and token usage.
          </p>
        </div>
        <Button
          disabled={compareMutation.isPending}
          onClick={() => compareMutation.mutate()}
        >
          <Play className="h-4 w-4" />
          {compareMutation.isPending ? "Running Ablation..." : "Run Retrieval Ablation"}
        </Button>
      </div>

      {compareMutation.error && (
        <p className="text-sm text-destructive">
          {compareMutation.error instanceof Error
            ? compareMutation.error.message
            : "Failed to run evaluation."}
        </p>
      )}

      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center gap-1.5">
              <Activity className="h-3.5 w-3.5" /> Agent Turns
            </CardDescription>
            <CardTitle className="text-2xl">{t?.total_agent_turns ?? 0}</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Tool calls: {t?.total_tool_calls ?? 0}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Tool Success Rate</CardDescription>
            <CardTitle className="text-2xl">
              {t ? `${(t.tool_success_rate * 100).toFixed(1)}%` : "—"}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Avg latency: {t ? `${t.avg_latency_ms.toFixed(0)} ms` : "—"}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Total Tokens Logged</CardDescription>
            <CardTitle className="text-2xl">{t?.total_tokens ?? 0}</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            In: {t?.total_input_tokens ?? 0} / Out: {t?.total_output_tokens ?? 0}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Constraint Violation Rate</CardDescription>
            <CardTitle className="text-2xl">
              {t ? `${(t.recommendation_constraint_violation_rate * 100).toFixed(1)}%` : "—"}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Across persisted recommendations
          </CardContent>
        </Card>
      </section>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <BarChart3 className="h-4 w-4" />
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
                    <th className="py-2 pr-4">Run</th>
                    <th className="py-2 pr-4">Mode</th>
                    <th className="py-2 pr-4">K</th>
                    <th className="py-2 pr-4">P@K</th>
                    <th className="py-2 pr-4">R@K</th>
                    <th className="py-2 pr-4">NDCG@K</th>
                    <th className="py-2 pr-4">MRR</th>
                    <th className="py-2">Violations</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border font-mono text-xs">
                  {runsQuery.data.map((run) => (
                    <tr key={run.id}>
                      <td className="py-2 pr-4 font-sans font-medium">{run.run_name}</td>
                      <td className="py-2 pr-4">
                        <Badge variant="outline">{run.retrieval_mode}</Badge>
                      </td>
                      <td className="py-2 pr-4">{run.k}</td>
                      <td className="py-2 pr-4">
                        {Number(run.metrics.precision_at_k ?? 0).toFixed(3)}
                      </td>
                      <td className="py-2 pr-4">
                        {Number(run.metrics.recall_at_k ?? 0).toFixed(3)}
                      </td>
                      <td className="py-2 pr-4">
                        {Number(run.metrics.ndcg_at_k ?? 0).toFixed(3)}
                      </td>
                      <td className="py-2 pr-4">{Number(run.metrics.mrr ?? 0).toFixed(3)}</td>
                      <td className="py-2">
                        {Number(run.metrics.constraint_violation_rate ?? 0).toFixed(3)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">
              No evaluation runs recorded yet. Create labelled queries via POST
              /api/v1/evaluation/queries, then run ablation comparison.
            </p>
          )}
        </CardContent>
      </Card>
    </main>
  );
}
