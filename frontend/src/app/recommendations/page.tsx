"use client";

import * as React from "react";
import Link from "next/link";
import { useMutation } from "@tanstack/react-query";
import { CheckCircle2, Filter, Search, Sparkles, XCircle } from "lucide-react";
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
      <div>
        <h1 className="text-2xl font-bold tracking-tight">
          Hybrid Search & Deterministic Recommendations
        </h1>
        <p className="text-sm text-muted-foreground">
          Compare keyword, vector, and RRF hybrid retrieval or rank roles against your profile with
          explicit constraint checks and score breakdowns.
        </p>
      </div>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2">
            <Filter className="h-4 w-4" />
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
              className="h-9 rounded-md border border-input bg-background px-3 text-sm"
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

          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-4 text-sm">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={remoteOnly}
                  onChange={(e) => setRemoteOnly(e.target.checked)}
                />
                Hard constraint: Remote only
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={useReranker}
                  onChange={(e) => setUseReranker(e.target.checked)}
                />
                Cross-encoder reranking
              </label>
            </div>

            <div className="flex gap-2">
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
                  disabled={recMutation.isPending}
                  onClick={() => recMutation.mutate()}
                >
                  <Sparkles className="h-4 w-4" />
                  {recMutation.isPending ? "Ranking..." : "Generate Recommendations"}
                </Button>
              ) : (
                <Link href="/login">
                  <Button>Sign in for Personalized Ranking</Button>
                </Link>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      {recMutation.data && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-semibold">
              Personalized Recommendations ({recMutation.data.items.length})
            </h2>
            <p className="text-xs text-muted-foreground">
              Evaluated {recMutation.data.total_evaluated} candidates • Filtered out{" "}
              {recMutation.data.filtered_out_count} by hard constraints • Reranker:{" "}
              {recMutation.data.reranker_used ? "Active" : "Off"}
            </p>
          </div>

          <div className="grid gap-4">
            {recMutation.data.items.map((item) => (
              <Card key={item.job.id}>
                <CardHeader className="pb-2">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <CardTitle>
                        #{item.rank} {item.job.title}
                      </CardTitle>
                      <CardDescription>
                        {item.job.company} • {item.job.location ?? "Unspecified"} •{" "}
                        {item.job.remote_type}
                      </CardDescription>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge variant="default">
                        Match {(item.total_score * 100).toFixed(0)}%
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
                <CardContent className="space-y-3 text-sm">
                  <p className="text-muted-foreground">{item.explanation}</p>
                  <div className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-5">
                    <div className="rounded border border-border p-2">
                      Semantic: {(item.score_breakdown.semantic * 100).toFixed(0)}%
                    </div>
                    <div className="rounded border border-border p-2">
                      Skills: {(item.score_breakdown.skill_overlap * 100).toFixed(0)}%
                    </div>
                    <div className="rounded border border-border p-2">
                      Experience: {(item.score_breakdown.experience_fit * 100).toFixed(0)}%
                    </div>
                    <div className="rounded border border-border p-2">
                      Preferences: {(item.score_breakdown.soft_preference * 100).toFixed(0)}%
                    </div>
                    <div className="rounded border border-border p-2">
                      Rerank:{" "}
                      {item.score_breakdown.rerank_score !== null
                        ? `${(item.score_breakdown.rerank_score * 100).toFixed(0)}%`
                        : "—"}
                    </div>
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
        <section className="space-y-3">
          <h2 className="text-lg font-semibold">
            {searchMutation.data.mode.toUpperCase()} Search Results (
            {searchMutation.data.total_hits})
          </h2>
          <div className="grid gap-3">
            {searchMutation.data.hits.map((hit) => (
              <Card key={hit.job.id}>
                <CardHeader className="pb-2">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <CardTitle>
                        #{hit.rank} {hit.job.title}
                      </CardTitle>
                      <CardDescription>
                        {hit.job.company} • {hit.job.remote_type}
                      </CardDescription>
                    </div>
                    <div className="flex gap-2 font-mono text-xs">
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
