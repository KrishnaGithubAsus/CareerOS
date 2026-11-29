"use client";

import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Bookmark,
  BookmarkCheck,
  Briefcase,
  Building2,
  ChevronDown,
  ChevronUp,
  Download,
  ExternalLink,
  MapPin,
  Search,
  Upload,
} from "lucide-react";
import { z } from "zod";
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
import { apiFetch, apiUpload } from "@/lib/api-client";
import {
  JobIngestionRunSchema,
  JobListResponseSchema,
  SavedJobSchema,
} from "@/lib/schemas/jobs";
import { cn, getErrorMessage } from "@/lib/utils";

function formatSalary(min: number | null, max: number | null, currency: string) {
  if (!min && !max) return null;
  const fmt = (n: number) => `${currency} ${Math.round(n / 1000)}k`;
  if (min && max) return `${fmt(min)}–${fmt(max)}`;
  return min ? `${fmt(min)}+` : `Up to ${fmt(max!)}`;
}

export default function JobsPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const [tab, setTab] = React.useState<"all" | "saved">("all");
  const [queryText, setQueryText] = React.useState("");
  const [remoteFilter, setRemoteFilter] = React.useState("");
  const [expandedJobIds, setExpandedJobIds] = React.useState<Set<string>>(() => new Set());

  const [syncSource, setSyncSource] = React.useState<"remotive" | "greenhouse" | "lever">("remotive");
  const [boardToken, setBoardToken] = React.useState("");
  const [ingestionStatus, setIngestionStatus] = React.useState<{
    variant: "success" | "error";
    message: string;
  } | null>(null);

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
      setIngestionStatus({
        variant: "success",
        message: `Synced ${run.source}: ${run.items_created} created, ${run.items_updated} updated, ${run.items_skipped} skipped.`,
      });
      void queryClient.invalidateQueries({ queryKey: ["jobs"] });
    },
    onError: (err) => {
      setIngestionStatus({
        variant: "error",
        message: getErrorMessage(err, "Job sync failed."),
      });
    },
  });

  const csvMutation = useMutation({
    mutationFn: (file: File) => {
      const fd = new FormData();
      fd.append("file", file);
      return apiUpload("/api/v1/ingestion/import-csv", JobIngestionRunSchema, fd);
    },
    onSuccess: (run) => {
      setIngestionStatus({
        variant: "success",
        message: `CSV imported: ${run.items_created} created, ${run.items_updated} updated, ${run.items_skipped} skipped.`,
      });
      void queryClient.invalidateQueries({ queryKey: ["jobs"] });
    },
    onError: (err) => {
      setIngestionStatus({
        variant: "error",
        message: getErrorMessage(err, "CSV import failed."),
      });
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

  function toggleExpanded(id: string) {
    setExpandedJobIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 px-4 py-8 sm:px-6">
      <PageHeader
        title="Jobs & Discovery"
        description="Normalize, deduplicate, filter, and bookmark roles from permitted public APIs and CSV feeds."
        actions={
          <div
            role="tablist"
            aria-label="Job views"
            className="inline-flex rounded-lg border border-border bg-secondary/50 p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={tab === "all"}
              onClick={() => setTab("all")}
              className={cn(
                "tabular-nums cursor-pointer rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                tab === "all"
                  ? "bg-card text-foreground shadow-2xs"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              All jobs ({jobsQuery.data?.total ?? 0})
            </button>
            {user && (
              <button
                type="button"
                role="tab"
                aria-selected={tab === "saved"}
                onClick={() => setTab("saved")}
                className={cn(
                  "tabular-nums cursor-pointer rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  tab === "saved"
                    ? "bg-card text-foreground shadow-2xs"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                Saved ({savedQuery.data?.length ?? 0})
              </button>
            )}
          </div>
        }
      />

      {user && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle>Ingest Job Postings</CardTitle>
            <CardDescription>
              Sync permitted job APIs or import a UTF-8 CSV feed into your indexed catalog.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <Select
                aria-label="Select job ingestion source"
                value={syncSource}
                onChange={(e) =>
                  setSyncSource(e.target.value as "remotive" | "greenhouse" | "lever")
                }
              >
                <option value="remotive">Remotive Public API</option>
                <option value="greenhouse">Greenhouse Board API</option>
                <option value="lever">Lever Postings API</option>
              </Select>

              {syncSource !== "remotive" && (
                <Input
                  aria-label="Company board slug"
                  className="max-w-xs"
                  placeholder="Board slug (e.g. stripe)"
                  value={boardToken}
                  onChange={(e) => setBoardToken(e.target.value)}
                />
              )}

              <Button
                disabled={syncMutation.isPending || (syncSource !== "remotive" && !boardToken.trim())}
                onClick={() => syncMutation.mutate()}
              >
                <Download aria-hidden="true" className="h-4 w-4" />
                {syncMutation.isPending ? "Syncing..." : "Sync jobs"}
              </Button>

              <label className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-lg border border-border bg-card px-4 text-sm font-medium text-foreground shadow-2xs transition-colors hover:bg-secondary/70 focus-within:ring-2 focus-within:ring-ring">
                <Upload aria-hidden="true" className="h-4 w-4 text-muted-foreground" />
                <span>{csvMutation.isPending ? "Importing..." : "Import CSV"}</span>
                <input
                  type="file"
                  accept=".csv,text/csv"
                  className="sr-only"
                  disabled={csvMutation.isPending}
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) csvMutation.mutate(file);
                  }}
                />
              </label>
            </div>
            {ingestionStatus && (
              <AlertBanner variant={ingestionStatus.variant}>{ingestionStatus.message}</AlertBanner>
            )}
          </CardContent>
        </Card>
      )}

      {toggleSaveMutation.error && (
        <AlertBanner variant="error">
          {getErrorMessage(toggleSaveMutation.error, "Unable to update saved job state.")}
        </AlertBanner>
      )}

      {tab === "all" && (
        <>
          <div className="flex flex-col gap-3 sm:flex-row">
            <div className="relative flex-1">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-muted-foreground"
              />
              <Input
                aria-label="Filter jobs by title, company, or description"
                className="pl-9"
                placeholder="Search title, company, or keywords..."
                value={queryText}
                onChange={(e) => setQueryText(e.target.value)}
              />
            </div>
            <Select
              aria-label="Filter by work mode"
              value={remoteFilter}
              onChange={(e) => setRemoteFilter(e.target.value)}
            >
              <option value="">All work modes</option>
              <option value="remote">Remote</option>
              <option value="hybrid">Hybrid</option>
              <option value="onsite">Onsite</option>
            </Select>
          </div>

          {jobsQuery.error ? (
            <AlertBanner variant="error">
              {getErrorMessage(jobsQuery.error, "Unable to load jobs catalog.")}
            </AlertBanner>
          ) : jobsQuery.isLoading ? (
            <div className="grid gap-4">
              {Array.from({ length: 3 }).map((_, idx) => (
                <Skeleton key={idx} className="h-40 w-full" />
              ))}
            </div>
          ) : jobsQuery.data?.items.length ? (
            <div className="grid gap-4">
              {jobsQuery.data.items.map((job) => {
                const isSaved = savedJobIds.has(job.id);
                const isExpanded = expandedJobIds.has(job.id);
                const salaryLabel = formatSalary(job.salary_min, job.salary_max, job.salary_currency);

                return (
                  <Card key={job.id} className="surface-interactive">
                    <CardHeader className="pb-3">
                      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                        <div className="flex items-start gap-3">
                          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-border bg-secondary text-xs font-bold text-foreground">
                            {job.company.slice(0, 2).toUpperCase()}
                          </div>
                          <div>
                            <CardTitle className="text-base">{job.title}</CardTitle>
                            <CardDescription className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                              <span className="inline-flex items-center gap-1 font-medium text-foreground">
                                <Building2 aria-hidden="true" className="h-3.5 w-3.5 text-muted-foreground" />
                                {job.company}
                              </span>
                              <span className="inline-flex items-center gap-1">
                                <MapPin aria-hidden="true" className="h-3.5 w-3.5" />
                                {job.location ?? "Location unspecified"}
                              </span>
                            </CardDescription>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          {salaryLabel && (
                            <Badge variant="success" className="tabular-nums">
                              {salaryLabel}
                            </Badge>
                          )}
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
                              aria-pressed={isSaved}
                              disabled={toggleSaveMutation.isPending}
                              onClick={() => toggleSaveMutation.mutate({ jobId: job.id, isSaved })}
                            >
                              {isSaved ? (
                                <>
                                  <BookmarkCheck aria-hidden="true" className="h-3.5 w-3.5" />
                                  Saved
                                </>
                              ) : (
                                <>
                                  <Bookmark aria-hidden="true" className="h-3.5 w-3.5" />
                                  Save
                                </>
                              )}
                            </Button>
                          )}
                        </div>
                      </div>
                    </CardHeader>

                    <CardContent className="space-y-3">
                      <p
                        className={cn(
                          "text-sm leading-relaxed text-muted-foreground",
                          !isExpanded && "line-clamp-3"
                        )}
                      >
                        {job.description_clean}
                      </p>

                      {job.required_skills.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {job.required_skills.slice(0, 10).map((skill) => (
                            <Badge key={skill} variant="secondary">
                              {skill}
                            </Badge>
                          ))}
                        </div>
                      )}

                      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
                        <button
                          type="button"
                          aria-expanded={isExpanded}
                          onClick={() => toggleExpanded(job.id)}
                          className="inline-flex cursor-pointer items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          {isExpanded ? (
                            <>
                              Hide full description <ChevronUp aria-hidden="true" className="h-3.5 w-3.5" />
                            </>
                          ) : (
                            <>
                              Read full description <ChevronDown aria-hidden="true" className="h-3.5 w-3.5" />
                            </>
                          )}
                        </button>
                        {job.apply_url && (
                          <a
                            href={job.apply_url}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                          >
                            Apply externally <ExternalLink aria-hidden="true" className="h-3 w-3" />
                          </a>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          ) : (
            <EmptyState
              icon={Briefcase}
              title="No matching jobs found"
              description={
                queryText || remoteFilter
                  ? "Try clearing your search query or switching the work-mode filter."
                  : "No jobs have been ingested yet. Sync from Remotive, Greenhouse, Lever, or upload a CSV feed above."
              }
              action={
                (queryText || remoteFilter) && (
                  <Button
                    variant="outline"
                    onClick={() => {
                      setQueryText("");
                      setRemoteFilter("");
                    }}
                  >
                    Clear filters
                  </Button>
                )
              }
            />
          )}
        </>
      )}

      {tab === "saved" && (
        <div className="grid gap-4">
          {savedQuery.error ? (
            <AlertBanner variant="error">
              {getErrorMessage(savedQuery.error, "Unable to load saved jobs.")}
            </AlertBanner>
          ) : savedQuery.isLoading ? (
            <Skeleton className="h-36 w-full" />
          ) : savedQuery.data?.length ? (
            savedQuery.data.map((entry) => (
              <Card key={entry.id} className="surface-interactive">
                <CardHeader className="pb-2">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <CardTitle>{entry.job.title}</CardTitle>
                      <CardDescription className="mt-1 flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-medium text-foreground">{entry.job.company}</span>
                        <Badge variant="info" className="capitalize">
                          {entry.status}
                        </Badge>
                      </CardDescription>
                    </div>
                    <div className="flex items-center gap-2">
                      {entry.job.apply_url && (
                        <a
                          href={entry.job.apply_url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 rounded-lg border border-border px-3 py-1.5 text-xs font-medium text-foreground hover:bg-secondary"
                        >
                          Apply <ExternalLink aria-hidden="true" className="h-3 w-3" />
                        </a>
                      )}
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={toggleSaveMutation.isPending}
                        onClick={() =>
                          toggleSaveMutation.mutate({ jobId: entry.job_id, isSaved: true })
                        }
                      >
                        Remove
                      </Button>
                    </div>
                  </div>
                </CardHeader>
                <CardContent>
                  <p className="line-clamp-2 text-sm leading-relaxed text-muted-foreground">
                    {entry.job.description_clean}
                  </p>
                </CardContent>
              </Card>
            ))
          ) : (
            <EmptyState
              icon={Bookmark}
              title="No saved jobs yet"
              description="Bookmark roles from the All jobs tab to track opportunities and revisit them here."
              action={
                <Button variant="outline" onClick={() => setTab("all")}>
                  Browse jobs
                </Button>
              }
            />
          )}
        </div>
      )}
    </main>
  );
}
