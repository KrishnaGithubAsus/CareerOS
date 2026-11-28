"use client";

import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bookmark, BookmarkCheck, Download, ExternalLink, Search, Upload } from "lucide-react";
import { z } from "zod";
import { useAuth } from "@/components/auth-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { apiFetch, apiUpload } from "@/lib/api-client";
import {
  JobIngestionRunSchema,
  JobListResponseSchema,
  SavedJobSchema,
} from "@/lib/schemas/jobs";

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
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Job Discovery & Ingestion</h1>
          <p className="text-sm text-muted-foreground">
            Normalize, deduplicate, filter, and bookmark roles from permitted APIs and CSV feeds.
          </p>
        </div>
        <div className="flex gap-2">
          <Button
            variant={tab === "all" ? "default" : "outline"}
            size="sm"
            onClick={() => setTab("all")}
          >
            All Jobs ({jobsQuery.data?.total ?? 0})
          </Button>
          {user && (
            <Button
              variant={tab === "saved" ? "default" : "outline"}
              size="sm"
              onClick={() => setTab("saved")}
            >
              Saved ({savedQuery.data?.length ?? 0})
            </Button>
          )}
        </div>
      </div>

      {user && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle>Ingest Job Postings</CardTitle>
            <CardDescription>
              Sync from permitted public APIs (Remotive, Greenhouse, Lever) or import a CSV feed.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <select
                className="h-9 rounded-md border border-input bg-background px-3 text-sm"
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
                disabled={syncMutation.isPending}
                onClick={() => syncMutation.mutate()}
              >
                <Download className="h-4 w-4" />
                {syncMutation.isPending ? "Syncing..." : "Sync Jobs"}
              </Button>

              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-border px-3 py-1.5 text-sm font-medium hover:bg-accent">
                <Upload className="h-4 w-4" />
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
            {ingestionStatus && <p className="text-xs text-muted-foreground">{ingestionStatus}</p>}
          </CardContent>
        </Card>
      )}

      {tab === "all" && (
        <>
          <div className="flex flex-wrap gap-3">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                className="pl-9"
                placeholder="Search title, company, or description..."
                value={queryText}
                onChange={(e) => setQueryText(e.target.value)}
              />
            </div>
            <select
              className="h-9 rounded-md border border-input bg-background px-3 text-sm"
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
            {jobsQuery.data?.items.length ? (
              jobsQuery.data.items.map((job) => {
                const isSaved = savedJobIds.has(job.id);
                return (
                  <Card key={job.id}>
                    <CardHeader className="pb-3">
                      <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-start">
                        <div>
                          <CardTitle>{job.title}</CardTitle>
                          <CardDescription>
                            {job.company} • {job.location ?? "Location unspecified"}
                          </CardDescription>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge variant="outline">{job.remote_type}</Badge>
                          <Badge variant="secondary">{job.experience_level}</Badge>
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
                      <p className="line-clamp-3 text-sm text-muted-foreground">
                        {job.description_clean}
                      </p>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap gap-1.5">
                          {job.required_skills.slice(0, 8).map((skill) => (
                            <Badge key={skill} variant="secondary">
                              {skill}
                            </Badge>
                          ))}
                        </div>
                        {job.apply_url && (
                          <a
                            href={job.apply_url}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-xs font-medium underline"
                          >
                            Apply <ExternalLink className="h-3 w-3" />
                          </a>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                );
              })
            ) : (
              <Card>
                <CardContent className="py-8 text-center text-sm text-muted-foreground">
                  No jobs match your current filters. Sync from a public API or import a CSV feed.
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
              <Card key={entry.id}>
                <CardHeader className="pb-2">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <CardTitle>{entry.job.title}</CardTitle>
                      <CardDescription>
                        {entry.job.company} • Status: {entry.status}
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
              <CardContent className="py-8 text-center text-sm text-muted-foreground">
                You have not saved any jobs yet.
              </CardContent>
            </Card>
          )}
        </div>
      )}
    </main>
  );
}
