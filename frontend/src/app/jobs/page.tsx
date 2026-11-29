"use client";

import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Bookmark,
  BookmarkCheck,
  Building2,
  Download,
  ExternalLink,
  MapPin,
  Search,
  Upload,
} from "lucide-react";
import { z } from "zod";
import { useAuth } from "@/components/auth-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { apiFetch, apiUpload } from "@/lib/api-client";
import {
  JobIngestionRunSchema,
  JobListResponseSchema,
  SavedJobSchema,
} from "@/lib/schemas/jobs";
import { cn } from "@/lib/utils";

function formatSalary(min: number | null, max: number | null, currency: string) {
  if (!min && !max) return null;
  const fmt = (n: number) => `${currency} ${Math.round(n / 1000)}k`;
  if (min && max) return `${fmt(min)} – ${fmt(max)}`;
  return min ? `${fmt(min)}+` : `Up to ${fmt(max!)}`;
}

export default function JobsPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const [tab, setTab] = React.useState<"all" | "saved">("all");
  const [queryText, setQueryText] = React.useState("");
  const [remoteFilter, setRemoteFilter] = React.useState("");
  const [syncSource, setSyncSource] = React.useState<"remotive" | "greenhouse" | "lever">("remotive");
  const [boardToken, setBoardToken] = React.useState("");
  const [ingestionStatus, setIngestionStatus] = React.useState<string | null>(null);

  const jobsQuery = useQuery({
    queryKey: ["jobs", queryText, remoteFilter],
    queryFn: () => {
      const params = new URLSearchParams();
      if (queryText.trim()) params.set("q", queryText.trim());
      if (remoteFilter) params.set("remote_type", remoteFilter);
      params.set("limit", "30");
      return apiFetch(`/api/v1/jobs?${params.toString()}`, JobListResponseSchema);
    },
  });

  const savedQuery = useQuery({
    queryKey: ["jobs", "saved"],
    queryFn: () => apiFetch("/api/v1/jobs/saved", z.array(SavedJobSchema)),
    enabled: Boolean(user),
  });

  const savedJobIds = React.useMemo(
    () => new Set((savedQuery.data ?? []).map((s) => s.job_id)),
    [savedQuery.data]
  );

  const syncMutation = useMutation({
    mutationFn: () =>
      apiFetch(`/api/v1/ingestion/sync/${syncSource}`, JobIngestionRunSchema, {
        method: "POST",
        body: JSON.stringify({
          board_token: syncSource === "remotive" ? null : boardToken,
          query: queryText || null,
          limit: 25,
        }),
      }),
    onSuccess: (run) => {
      setIngestionStatus(
        `Synced ${run.source}: ${run.items_created} created, ${run.items_updated} updated, ${run.items_skipped} skipped.`
      );
      void queryClient.invalidateQueries({ queryKey: ["jobs"] });
    },
    onError: (err) => {
      setIngestionStatus(err instanceof Error ? err.message : "Sync failed.");
    },
  });

  const csvMutation = useMutation({
    mutationFn: (file: File) => {
      const fd = new FormData();
      fd.append("file", file);
      return apiUpload("/api/v1/ingestion/import-csv", JobIngestionRunSchema, fd);
    },
    onSuccess: (run) => {
      setIngestionStatus(
        `CSV imported: ${run.items_created} created, ${run.items_updated} updated, ${run.items_skipped} skipped.`
      );
      void queryClient.invalidateQueries({ queryKey: ["jobs"] });
    },
    onError: (err) => {
      setIngestionStatus(err instanceof Error ? err.message : "CSV import failed.");
    },
  });

  const toggleSaveMutation = useMutation({
    mutationFn: async ({ jobId, isSaved }: { jobId: string; isSaved: boolean }) => {
      if (isSaved) {
        await apiFetch(`/api/v1/jobs/${jobId}/save`, z.undefined(), { method: "DELETE" });
      } else {
        await apiFetch(`/api/v1/jobs/${jobId}/save`, SavedJobSchema, {
          method: "POST",
          body: JSON.stringify({ status: "saved" }),
        });
      }
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["jobs", "saved"] });
    },
  });

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 px-6 py-8">
      <div className="animate-fade-in-up flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Job Discovery & Ingestion</h1>
          <p className="text-sm text-muted-foreground">
            Normalize, deduplicate, filter, and bookmark roles from permitted APIs and CSV feeds.
          </p>
        </div>
        <div className="inline-flex rounded-xl border border-border bg-card p-1 shadow-2xs">
          <button
            type="button"
            onClick={() => setTab("all")}
            className={cn(
              "cursor-pointer rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors",
              tab === "all" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"
            )}
          >
            All Jobs ({jobsQuery.data?.total ?? 0})
          </button>
          {user && (
            <button
              type="button"
              onClick={() => setTab("saved")}
              className={cn(
                "cursor-pointer rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors",
                tab === "saved"
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              Saved ({savedQuery.data?.length ?? 0})
            </button>
          )}
        </div>
      </div>

      {user && (
        <Card className="animate-fade-in-up border-primary/15">
          <CardHeader className="pb-3">
            <CardTitle>Ingest Job Postings</CardTitle>
            <CardDescription>
              Sync permitted public APIs (Remotive, Greenhouse, Lever) or upload a UTF-8 CSV feed.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <select
                className="h-9 rounded-lg border border-input bg-background px-3 text-sm"
                value={syncSource}
                onChange={(e) =>
                  setSyncSource(e.target.value as "remotive" | "greenhouse" | "lever")
                }
              >
                <option value="remotive">Remotive Public API</option>
                <option value="greenhouse">Greenhouse Board API</option>
                <option value="lever">Lever Postings API</option>
              </select>

              {syncSource !== "remotive" && (
                <Input
                  className="max-w-xs"
                  placeholder="Board/company slug (e.g. stripe)"
                  value={boardToken}
                  onChange={(e) => setBoardToken(e.target.value)}
                />
              )}

              <Button
                size="sm"
                variant="gradient"
                disabled={syncMutation.isPending}
                onClick={() => syncMutation.mutate()}
              >
                <Download className="h-4 w-4" />
                {syncMutation.isPending ? "Syncing..." : "Sync Jobs"}
              </Button>

              <label className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-border bg-card px-3 text-xs font-medium transition-colors hover:border-primary/40 hover:bg-accent">
                <Upload className="h-3.5 w-3.5" />
                Import CSV
                <input
                  type="file"
                  accept=".csv,text/csv"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) csvMutation.mutate(file);
                  }}
                />
              </label>
            </div>
            {ingestionStatus && (
              <div className="rounded-xl border border-primary/20 bg-accent/60 px-3 py-2 text-xs font-medium text-accent-foreground">
                {ingestionStatus}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {tab === "all" && (
        <>
          <div className="flex flex-wrap gap-3">
            <div className="relative min-w-[240px] flex-1">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                className="pl-9"
                placeholder="Search title, company, or description..."
                value={queryText}
                onChange={(e) => setQueryText(e.target.value)}
              />
            </div>
            <select
              className="h-9 rounded-lg border border-input bg-background px-3 text-sm"
              value={remoteFilter}
              onChange={(e) => setRemoteFilter(e.target.value)}
            >
              <option value="">All Work Modes</option>
              <option value="remote">Remote</option>
              <option value="hybrid">Hybrid</option>
              <option value="onsite">Onsite</option>
            </select>
          </div>

          <div className="grid gap-4">
            {jobsQuery.isLoading ? (
              Array.from({ length: 3 }).map((_, idx) => <Skeleton key={idx} className="h-36 w-full" />)
            ) : jobsQuery.data?.items.length ? (
              jobsQuery.data.items.map((job) => {
                const isSaved = savedJobIds.has(job.id);
                const salaryLabel = formatSalary(job.salary_min, job.salary_max, job.salary_currency);
                return (
                  <Card key={job.id} className="card-interactive">
                    <CardHeader className="pb-3">
                      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                        <div className="flex items-start gap-3">
                          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent font-bold text-primary">
                            {job.company.slice(0, 2).toUpperCase()}
                          </div>
                          <div>
                            <CardTitle className="text-base">{job.title}</CardTitle>
                            <CardDescription className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                              <span className="inline-flex items-center gap-1 font-medium text-foreground">
                                <Building2 className="h-3 w-3 text-muted-foreground" />
                                {job.company}
                              </span>
                              <span className="inline-flex items-center gap-1">
                                <MapPin className="h-3 w-3" />
                                {job.location ?? "Location unspecified"}
                              </span>
                            </CardDescription>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          {salaryLabel && <Badge variant="success">{salaryLabel}</Badge>}
                          <Badge variant="outline" className="capitalize">
                            {job.remote_type}
                          </Badge>
                          <Badge variant="secondary" className="capitalize">
                            {job.experience_level}
                          </Badge>
                          <Badge variant="outline">{job.source}</Badge>
                          {user && (
                            <Button
                              size="sm"
                              variant={isSaved ? "default" : "outline"}
                              onClick={() => toggleSaveMutation.mutate({ jobId: job.id, isSaved })}
                            >
                              {isSaved ? (
                                <>
                                  <BookmarkCheck className="h-3.5 w-3.5" />
                                  Saved
                                </>
                              ) : (
                                <>
                                  <Bookmark className="h-3.5 w-3.5" />
                                  Save
                                </>
                              )}
                            </Button>
                          )}
                        </div>
                      </div>
                    </CardHeader>
                    <CardContent className="space-y-3">
                      <p className="line-clamp-3 text-sm leading-relaxed text-muted-foreground">
                        {job.description_clean}
                      </p>
                      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-3">
                        <div className="flex flex-wrap gap-1.5">
                          {job.required_skills.slice(0, 8).map((skill) => (
                            <Badge key={skill} variant="secondary" className="text-[11px]">
                              {skill}
                            </Badge>
                          ))}
                        </div>
                        {job.apply_url && (
                          <a
                            href={job.apply_url}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
                          >
                            Apply Now <ExternalLink className="h-3 w-3" />
                          </a>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                );
              })
            ) : (
              <Card>
                <CardContent className="py-12 text-center text-sm text-muted-foreground">
                  No jobs match your current filters. Sync from a public API or import a CSV feed
                  above.
                </CardContent>
              </Card>
            )}
          </div>
        </>
      )}

      {tab === "saved" && (
        <div className="grid gap-4">
          {savedQuery.data?.length ? (
            savedQuery.data.map((entry) => (
              <Card key={entry.id} className="card-interactive">
                <CardHeader className="pb-2">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <CardTitle>{entry.job.title}</CardTitle>
                      <CardDescription>
                        {entry.job.company} • Status:{" "}
                        <span className="font-medium capitalize text-foreground">
                          {entry.status}
                        </span>
                      </CardDescription>
                    </div>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        toggleSaveMutation.mutate({ jobId: entry.job_id, isSaved: true })
                      }
                    >
                      Remove
                    </Button>
                  </div>
                </CardHeader>
                <CardContent>
                  <p className="line-clamp-2 text-sm text-muted-foreground">
                    {entry.job.description_clean}
                  </p>
                </CardContent>
              </Card>
            ))
          ) : (
            <Card>
              <CardContent className="py-12 text-center text-sm text-muted-foreground">
                You have not saved any jobs yet.
              </CardContent>
            </Card>
          )}
        </div>
      )}
    </main>
  );
}
