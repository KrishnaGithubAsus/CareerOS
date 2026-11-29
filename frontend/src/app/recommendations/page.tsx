"use client";

import * as React from "react";
import Link from "next/link";
import { useMutation } from "@tanstack/react-query";
import {
  CheckCircle2,
  Compass,
  ExternalLink,
  Filter,
  Search,
  Sparkles,
  XCircle,
} from "lucide-react";
import { useAuth } from "@/components/auth-provider";
import { AlertBanner } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/page-header";
import { Select } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { apiFetch } from "@/lib/api-client";
import {
  JobSearchResponseSchema,
  RecommendationResponseSchema,
} from "@/lib/schemas/recommendations";
import { cn, getErrorMessage } from "@/lib/utils";

function ScoreBar({
  label,
  value,
  tone,
}: {
  label: string;
  value: number | null;
  tone: string;
}) {
  const pct = value !== null ? Math.max(0, Math.min(100, Math.round(value * 100))) : 0;
  return (
    <div className="space-y-1.5 rounded-lg border border-border bg-secondary/35 p-2.5">
      <div className="flex items-center justify-between text-xs">
        <span className="text-muted-foreground">{label}</span>
        <span className="tabular-nums font-mono font-semibold text-foreground">
          {value !== null ? `${pct}%` : "—"}
        </span>
      </div>
      <div
        role="meter"
        aria-label={`${label} score`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct}
        className="h-1.5 w-full overflow-hidden rounded-full bg-secondary"
      >
        <div
          className={cn("h-full rounded-full transition-all duration-300", tone)}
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
    <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 px-4 py-8 sm:px-6">
      <PageHeader
        title="Hybrid Search & Ranked Matches"
        description="Compare FTS keyword, pgvector semantic, and RRF hybrid search alongside deterministic constraint-filtered ranking."
      />

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2">
            <Filter aria-hidden="true" className="h-4 w-4 text-primary" />
            Search & Ranking Controls
          </CardTitle>
          <CardDescription>
            Deterministic scoring combines semantic similarity, skill overlap, experience fit, and
            preference alignment.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 md:grid-cols-4">
            <div className="space-y-1.5 md:col-span-2">
              <label className="block text-xs font-medium text-muted-foreground" htmlFor="rec-query">
                Target query (optional for personalized ranking)
              </label>
              <Input
                id="rec-query"
                placeholder="e.g. Python FastAPI pgvector distributed systems"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-muted-foreground" htmlFor="rec-salary">
                Minimum salary (annual)
              </label>
              <Input
                id="rec-salary"
                type="number"
                min="0"
                placeholder="e.g. 120000"
                value={minSalary}
                onChange={(e) => setMinSalary(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-muted-foreground" htmlFor="rec-mode">
                Retrieval mode
              </label>
              <Select
                id="rec-mode"
                className="w-full"
                value={searchMode}
                onChange={(e) =>
                  setSearchMode(e.target.value as "hybrid" | "keyword" | "vector")
                }
              >
                <option value="hybrid">Hybrid (RRF)</option>
                <option value="keyword">Keyword (FTS)</option>
                <option value="vector">Vector (pgvector)</option>
              </Select>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 border-t border-border pt-4">
            <div className="flex flex-wrap items-center gap-5 text-sm">
              <label className="flex cursor-pointer items-center gap-2 text-foreground">
                <input
                  type="checkbox"
                  className="h-4 w-4 rounded accent-primary focus-visible:ring-2 focus-visible:ring-ring"
                  checked={remoteOnly}
                  onChange={(e) => setRemoteOnly(e.target.checked)}
                />
                <span>Hard constraint: Remote only</span>
              </label>
              <label className="flex cursor-pointer items-center gap-2 text-foreground">
                <input
                  type="checkbox"
                  className="h-4 w-4 rounded accent-primary focus-visible:ring-2 focus-visible:ring-ring"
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
                <Search aria-hidden="true" className="h-4 w-4" />
                {searchMutation.isPending ? "Searching..." : `Run ${searchMode} search`}
              </Button>
              {user ? (
                <Button
                  disabled={recMutation.isPending}
                  onClick={() => recMutation.mutate()}
                >
                  <Sparkles aria-hidden="true" className="h-4 w-4" />
                  {recMutation.isPending ? "Ranking..." : "Generate recommendations"}
                </Button>
              ) : (
                <Link href="/login">
                  <Button>Sign in for personalized ranking</Button>
                </Link>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      {recMutation.error && (
        <AlertBanner variant="error" title="Recommendation error">
          {getErrorMessage(recMutation.error, "Unable to generate recommendations.")}
        </AlertBanner>
      )}
      {searchMutation.error && (
        <AlertBanner variant="error" title="Search error">
          {getErrorMessage(searchMutation.error, "Unable to run job search.")}
        </AlertBanner>
      )}

      {recMutation.isPending && (
        <div className="grid gap-4">
          <Skeleton className="h-48 w-full" />
          <Skeleton className="h-48 w-full" />
        </div>
      )}

      {recMutation.data && (
        <section aria-label="Personalized recommendations" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-semibold text-foreground">
              Personalized Recommendations ({recMutation.data.items.length})
            </h2>
            <div className="tabular-nums flex flex-wrap items-center gap-2 text-xs">
              <Badge variant="outline">Evaluated: {recMutation.data.total_evaluated}</Badge>
              <Badge variant="outline">Filtered out: {recMutation.data.filtered_out_count}</Badge>
              <Badge variant={recMutation.data.reranker_used ? "success" : "secondary"}>
                Reranker: {recMutation.data.reranker_used ? "Active" : "Off"}
              </Badge>
            </div>
          </div>

          {recMutation.data.items.length ? (
            <div className="grid gap-4">
              {recMutation.data.items.map((item) => (
                <Card key={item.job.id} className="surface-interactive">
                  <CardHeader className="pb-3">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="flex items-start gap-3">
                        <div className="tabular-nums flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-primary/25 bg-accent text-sm font-bold text-primary">
                          #{item.rank}
                        </div>
                        <div>
                          <CardTitle className="text-base">{item.job.title}</CardTitle>
                          <CardDescription className="text-xs">
                            {item.job.company} · {item.job.location ?? "Location unspecified"} ·{" "}
                            <span className="capitalize">{item.job.remote_type}</span>
                          </CardDescription>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="info" className="tabular-nums font-semibold">
                          {(item.total_score * 100).toFixed(0)}% match
                        </Badge>
                        {item.hard_constraints_passed ? (
                          <Badge variant="success">
                            <CheckCircle2 aria-hidden="true" className="h-3 w-3" />
                            Constraints passed
                          </Badge>
                        ) : (
                          <Badge variant="destructive">
                            <XCircle aria-hidden="true" className="h-3 w-3" />
                            Constraint violated
                          </Badge>
                        )}
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-4 text-sm">
                    <p className="rounded-lg border border-border bg-secondary/35 p-3 text-xs leading-relaxed text-foreground">
                      {item.explanation}
                    </p>

                    {!item.hard_constraints_passed && item.constraint_violations.length > 0 && (
                      <AlertBanner variant="warning" title="Constraint violations">
                        {item.constraint_violations.join("; ")}
                      </AlertBanner>
                    )}

                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                      <ScoreBar
                        label="Semantic"
                        value={item.score_breakdown.semantic}
                        tone="bg-blue-600 dark:bg-blue-500"
                      />
                      <ScoreBar
                        label="Skills"
                        value={item.score_breakdown.skill_overlap}
                        tone="bg-emerald-600 dark:bg-emerald-500"
                      />
                      <ScoreBar
                        label="Experience"
                        value={item.score_breakdown.experience_fit}
                        tone="bg-slate-600 dark:bg-slate-400"
                      />
                      <ScoreBar
                        label="Preferences"
                        value={item.score_breakdown.soft_preference}
                        tone="bg-indigo-600 dark:bg-indigo-400"
                      />
                      <ScoreBar
                        label="Rerank"
                        value={item.score_breakdown.rerank_score}
                        tone="bg-amber-600 dark:bg-amber-500"
                      />
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
                      <div className="flex flex-wrap gap-1.5">
                        {item.matched_skills.map((s) => (
                          <Badge key={s} variant="success">
                            {s}
                          </Badge>
                        ))}
                        {item.missing_skills.slice(0, 6).map((s) => (
                          <Badge key={s} variant="outline">
                            Missing: {s}
                          </Badge>
                        ))}
                      </div>
                      {item.job.apply_url && (
                        <a
                          href={item.job.apply_url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
                        >
                          Apply externally <ExternalLink aria-hidden="true" className="h-3 w-3" />
                        </a>
                      )}
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          ) : (
            <EmptyState
              icon={Compass}
              title="No roles satisfied your filters"
              description="All evaluated jobs were filtered out by your current constraints, or no jobs exist in the catalog yet. Adjust your salary/remote constraints or ingest jobs first."
            />
          )}
        </section>
      )}

      {searchMutation.isPending && <Skeleton className="h-36 w-full" />}

      {searchMutation.data && (
        <section aria-label="Search results" className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-semibold text-foreground">
              {searchMutation.data.mode.toUpperCase()} Search Results ({searchMutation.data.total_hits})
            </h2>
          </div>
          {searchMutation.data.hits.length ? (
            <div className="grid gap-3">
              {searchMutation.data.hits.map((hit) => (
                <Card key={hit.job.id} className="surface-interactive">
                  <CardHeader className="pb-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <CardTitle className="text-base">
                          #{hit.rank} {hit.job.title}
                        </CardTitle>
                        <CardDescription className="text-xs">
                          {hit.job.company} ·{" "}
                          <span className="capitalize">{hit.job.remote_type}</span>
                        </CardDescription>
                      </div>
                      <div className="tabular-nums flex flex-wrap gap-1.5 font-mono text-xs">
                        <Badge variant="secondary">Score {hit.score.toFixed(4)}</Badge>
                        {hit.keyword_rank && <Badge variant="outline">KW #{hit.keyword_rank}</Badge>}
                        {hit.vector_rank && <Badge variant="outline">VEC #{hit.vector_rank}</Badge>}
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent>
                    <p className="line-clamp-2 text-sm leading-relaxed text-muted-foreground">
                      {hit.job.description_clean}
                    </p>
                  </CardContent>
                </Card>
              ))}
            </div>
          ) : (
            <EmptyState
              icon={Search}
              title="No hits matched this search query"
              description="Try broader keywords or switch retrieval mode between Hybrid, Keyword, and Vector."
            />
          )}
        </section>
      )}

      {!recMutation.data && !searchMutation.data && !recMutation.isPending && !searchMutation.isPending && (
        <EmptyState
          icon={Sparkles}
          title="Ready to search or rank opportunities"
          description="Use the controls above to run raw FTS/vector retrieval or generate constraint-checked personalized recommendations."
        />
      )}
    </main>
  );
}
