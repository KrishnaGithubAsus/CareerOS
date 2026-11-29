"use client";

import * as React from "react";
import Link from "next/link";
import { useMutation } from "@tanstack/react-query";
import {
  CheckCircle2,
  Filter,
  Search,
  Sparkles,
  XCircle,
} from "lucide-react";
import { useAuth } from "@/components/auth-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { apiFetch } from "@/lib/api-client";
import {
  JobSearchResponseSchema,
  RecommendationResponseSchema,
} from "@/lib/schemas/recommendations";
import { cn } from "@/lib/utils";

function ScoreBar({ label, value, accent }: { label: string; value: number | null; accent: string }) {
  const pct = value !== null ? Math.round(value * 100) : 0;
  return (
    <div className="space-y-1.5 rounded-xl border border-border/70 bg-secondary/35 p-2.5">
      <div className="flex items-center justify-between text-xs">
        <span className="text-muted-foreground">{label}</span>
        <span className="font-mono font-semibold">{value !== null ? `${pct}%` : "—"}</span>
      </div>
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-secondary">
        <div
          className={cn("h-full rounded-full transition-all duration-500", accent)}
          style={{ width: `${value !== null ? pct : 0}%` }}
        />
      </div>
    </div>
  );
}

export default function RecommendationsPage() {
  const { user } = useAuth();
  const [query, setQuery] = React.useState("");
  const [remoteOnly, setRemoteOnly] = React.useState(false);
  const [minSalary, setMinSalary] = React.useState("");
  const [useReranker, setUseReranker] = React.useState(true);
  const [searchMode, setSearchMode] = React.useState<"hybrid" | "keyword" | "vector">("hybrid");

  const recMutation = useMutation({
    mutationFn: () =>
      apiFetch("/api/v1/recommendations/generate", RecommendationResponseSchema, {
        method: "POST",
        body: JSON.stringify({
          query: query.trim() || null,
          constraints: {
            remote_policies: remoteOnly ? ["remote"] : [],
            min_salary: minSalary ? Number(minSalary) : null,
          },
          use_reranker: useReranker,
          top_k: 10,
        }),
      }),
  });

  const searchMutation = useMutation({
    mutationFn: () =>
      apiFetch("/api/v1/search/jobs", JobSearchResponseSchema, {
        method: "POST",
        body: JSON.stringify({
          query: query.trim() || "software engineer",
          mode: searchMode,
          filters: {
            remote_type: remoteOnly ? "remote" : null,
            min_salary: minSalary ? Number(minSalary) : null,
          },
          limit: 10,
        }),
      }),
  });

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 px-6 py-8">
      <div className="animate-fade-in-up">
        <h1 className="text-2xl font-bold tracking-tight">
          Hybrid Search & Deterministic Recommendations
        </h1>
        <p className="text-sm text-muted-foreground">
          Compare keyword, vector, and RRF hybrid retrieval or rank roles against your profile with
          explicit hard constraints and explainable score breakdowns.
        </p>
      </div>

      <Card className="animate-fade-in-up border-primary/15">
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2">
            <Filter className="h-4 w-4 text-primary" />
            Search & Ranking Controls
          </CardTitle>
          <CardDescription>
            Deterministic scoring combines semantic similarity, skill overlap, experience fit, and
            preference alignment.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-3 md:grid-cols-4">
            <Input
              className="md:col-span-2"
              placeholder="Optional target query (e.g. Python FastAPI pgvector)"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            <Input
              type="number"
              placeholder="Min salary (e.g. 120000)"
              value={minSalary}
              onChange={(e) => setMinSalary(e.target.value)}
            />
            <select
              className="h-9 rounded-lg border border-input bg-background px-3 text-sm"
              value={searchMode}
              onChange={(e) =>
                setSearchMode(e.target.value as "hybrid" | "keyword" | "vector")
              }
            >
              <option value="hybrid">Search Mode: Hybrid (RRF)</option>
              <option value="keyword">Search Mode: Keyword (FTS)</option>
              <option value="vector">Search Mode: Vector (pgvector)</option>
            </select>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 border-t border-border/60 pt-3">
            <div className="flex flex-wrap items-center gap-5 text-sm">
              <label className="flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  className="h-4 w-4 rounded accent-primary"
                  checked={remoteOnly}
                  onChange={(e) => setRemoteOnly(e.target.checked)}
                />
                <span>Hard constraint: Remote only</span>
              </label>
              <label className="flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  className="h-4 w-4 rounded accent-primary"
                  checked={useReranker}
                  onChange={(e) => setUseReranker(e.target.checked)}
                />
                <span>Cross-encoder reranking</span>
              </label>
            </div>

            <div className="flex flex-wrap gap-2">
              <Button
                variant="outline"
                disabled={searchMutation.isPending}
                onClick={() => searchMutation.mutate()}
              >
                <Search className="h-4 w-4" />
                {searchMutation.isPending ? "Searching..." : `Run ${searchMode} Search`}
              </Button>
              {user ? (
                <Button
                  variant="gradient"
                  disabled={recMutation.isPending}
                  onClick={() => recMutation.mutate()}
                >
                  <Sparkles className="h-4 w-4" />
                  {recMutation.isPending ? "Ranking..." : "Generate Recommendations"}
                </Button>
              ) : (
                <Link href="/login">
                  <Button variant="gradient">Sign in for Personalized Ranking</Button>
                </Link>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      {recMutation.data && (
        <section className="animate-fade-in-up space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-semibold">
              Personalized Recommendations ({recMutation.data.items.length})
            </h2>
            <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              <Badge variant="outline">Evaluated {recMutation.data.total_evaluated}</Badge>
              <Badge variant="outline">Filtered {recMutation.data.filtered_out_count}</Badge>
              <Badge variant={recMutation.data.reranker_used ? "success" : "secondary"}>
                Reranker: {recMutation.data.reranker_used ? "Active" : "Off"}
              </Badge>
            </div>
          </div>

          <div className="grid gap-4">
            {recMutation.data.items.map((item) => (
              <Card key={item.job.id} className="card-interactive">
                <CardHeader className="pb-3">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex items-start gap-3">
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-600 to-violet-600 text-sm font-bold text-white shadow-sm">
                        #{item.rank}
                      </div>
                      <div>
                        <CardTitle className="text-base">{item.job.title}</CardTitle>
                        <CardDescription>
                          {item.job.company} • {item.job.location ?? "Unspecified"} •{" "}
                          <span className="capitalize">{item.job.remote_type}</span>
                        </CardDescription>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge
                        variant="default"
                        className="bg-gradient-to-r from-indigo-600 to-violet-600 px-3 py-1 text-xs font-bold text-white"
                      >
                        {(item.total_score * 100).toFixed(0)}% Match
                      </Badge>
                      {item.hard_constraints_passed ? (
                        <Badge variant="success">
                          <CheckCircle2 className="mr-1 h-3 w-3" />
                          Constraints OK
                        </Badge>
                      ) : (
                        <Badge variant="destructive">
                          <XCircle className="mr-1 h-3 w-3" />
                          Violated
                        </Badge>
                      )}
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="space-y-4 text-sm">
                  <div className="rounded-xl border border-border/70 bg-accent/40 p-3 text-xs leading-relaxed text-foreground">
                    {item.explanation}
                  </div>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                    <ScoreBar
                      label="Semantic"
                      value={item.score_breakdown.semantic}
                      accent="bg-indigo-500"
                    />
                    <ScoreBar
                      label="Skills"
                      value={item.score_breakdown.skill_overlap}
                      accent="bg-emerald-500"
                    />
                    <ScoreBar
                      label="Experience"
                      value={item.score_breakdown.experience_fit}
                      accent="bg-sky-500"
                    />
                    <ScoreBar
                      label="Preferences"
                      value={item.score_breakdown.soft_preference}
                      accent="bg-violet-500"
                    />
                    <ScoreBar
                      label="Rerank"
                      value={item.score_breakdown.rerank_score}
                      accent="bg-amber-500"
                    />
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {item.matched_skills.map((s) => (
                      <Badge key={s} variant="success">
                        {s}
                      </Badge>
                    ))}
                    {item.missing_skills.slice(0, 5).map((s) => (
                      <Badge key={s} variant="outline">
                        Missing: {s}
                      </Badge>
                    ))}
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </section>
      )}

      {searchMutation.data && (
        <section className="animate-fade-in-up space-y-3">
          <h2 className="text-lg font-semibold">
            {searchMutation.data.mode.toUpperCase()} Search Results ({searchMutation.data.total_hits})
          </h2>
          <div className="grid gap-3">
            {searchMutation.data.hits.map((hit) => (
              <Card key={hit.job.id} className="card-interactive">
                <CardHeader className="pb-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <CardTitle>
                        #{hit.rank} {hit.job.title}
                      </CardTitle>
                      <CardDescription>
                        {hit.job.company} • <span className="capitalize">{hit.job.remote_type}</span>
                      </CardDescription>
                    </div>
                    <div className="flex flex-wrap gap-1.5 font-mono text-xs">
                      <Badge variant="secondary">Score {hit.score.toFixed(4)}</Badge>
                      {hit.keyword_rank && <Badge variant="outline">KW #{hit.keyword_rank}</Badge>}
                      {hit.vector_rank && <Badge variant="outline">VEC #{hit.vector_rank}</Badge>}
                    </div>
                  </div>
                </CardHeader>
                <CardContent>
                  <p className="line-clamp-2 text-sm text-muted-foreground">
                    {hit.job.description_clean}
                  </p>
                </CardContent>
              </Card>
            ))}
          </div>
        </section>
      )}
    </main>
  );
}
