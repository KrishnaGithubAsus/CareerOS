"use client";

import * as React from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Copy, FileCheck2, ShieldCheck, Sparkles, X } from "lucide-react";
import { z } from "zod";
import { useAuth } from "@/components/auth-provider";
import { AlertBanner } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { Select } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { apiFetch } from "@/lib/api-client";
import { JobListResponseSchema } from "@/lib/schemas/jobs";
import { TailoredResumeSchema, type TailoredResume } from "@/lib/schemas/tailoring";
import { getErrorMessage } from "@/lib/utils";

export default function TailoringPage() {
  const { user, isLoading: authLoading } = useAuth();
  const queryClient = useQueryClient();
  const [selectedJobId, setSelectedJobId] = React.useState<string>("");
  const [activeDraft, setActiveDraft] = React.useState<TailoredResume | null>(null);
  const [copied, setCopied] = React.useState(false);

  const jobsQuery = useQuery({
    queryKey: ["jobs", "tailor-options"],
    queryFn: () => apiFetch("/api/v1/jobs?limit=30", JobListResponseSchema),
    enabled: Boolean(user),
  });

  const draftsQuery = useQuery({
    queryKey: ["tailoring", "drafts"],
    queryFn: () => apiFetch("/api/v1/tailoring", z.array(TailoredResumeSchema)),
    enabled: Boolean(user),
  });

  const analyzeMutation = useMutation({
    mutationFn: (jobId: string) =>
      apiFetch("/api/v1/tailoring/analyze", TailoredResumeSchema, {
        method: "POST",
        body: JSON.stringify({ job_id: jobId }),
      }),
    onSuccess: (draft) => {
      setActiveDraft(draft);
      void queryClient.invalidateQueries({ queryKey: ["tailoring", "drafts"] });
    },
  });

  const decisionMutation = useMutation({
    mutationFn: ({ id, decision }: { id: string; decision: "approved" | "rejected" }) =>
      apiFetch(`/api/v1/tailoring/${id}/decision`, TailoredResumeSchema, {
        method: "POST",
        body: JSON.stringify({ decision }),
      }),
    onSuccess: (draft) => {
      setActiveDraft(draft);
      void queryClient.invalidateQueries({ queryKey: ["tailoring", "drafts"] });
    },
  });

  if (authLoading) {
    return (
      <main className="mx-auto w-full max-w-6xl space-y-6 px-4 py-8 sm:px-6">
        <Skeleton className="h-20 w-full" />
        <Skeleton className="h-40 w-full" />
        <Skeleton className="h-64 w-full" />
      </main>
    );
  }

  if (!user) {
    return (
      <main className="mx-auto flex w-full max-w-2xl flex-1 items-center px-4 py-16 sm:px-6">
        <EmptyState
          className="w-full"
          icon={FileCheck2}
          title="Sign in to tailor your resume"
          description="Run skill-gap analysis against a target job, compare original vs. proposed edits, and explicitly approve grounded diffs."
          action={
            <Link href="/login">
              <Button>Sign in</Button>
            </Link>
          }
        />
      </main>
    );
  }

  const displayedDraft = activeDraft ?? draftsQuery.data?.[0] ?? null;
  const effectiveJobId = selectedJobId || jobsQuery.data?.items[0]?.id || "";
  const drafts = draftsQuery.data ?? [];

  async function handleCopyMarkdown(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 px-4 py-8 sm:px-6">
      <PageHeader
        title="Grounded Resume Tailoring"
        description="Compare your verified profile against a target job, review original vs. proposed diffs, and approve edits with zero fabrication."
        actions={
          drafts.length > 1 && displayedDraft && (
            <Select
              aria-label="Switch saved tailoring draft"
              value={displayedDraft.id}
              onChange={(e) => {
                const match = drafts.find((d) => d.id === e.target.value) ?? null;
                setActiveDraft(match);
              }}
            >
              {drafts.map((d, idx) => (
                <option key={d.id} value={d.id}>
                  Draft #{idx + 1} ({d.status}) — {d.id.slice(0, 8)}
                </option>
              ))}
            </Select>
          )
        }
      />

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2">
            <Sparkles aria-hidden="true" className="h-4 w-4 text-primary" />
            Generate Tailoring Draft
          </CardTitle>
          <CardDescription>
            Zero-fabrication verifier blocks any unverified skills or invented numeric metrics.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <Select
              aria-label="Select target job for tailoring"
              className="min-w-[260px] flex-1"
              value={effectiveJobId}
              onChange={(e) => setSelectedJobId(e.target.value)}
            >
              {jobsQuery.data?.items.length ? (
                jobsQuery.data.items.map((j) => (
                  <option key={j.id} value={j.id}>
                    {j.title} — {j.company} ({j.remote_type})
                  </option>
                ))
              ) : (
                <option value="">No jobs ingested yet</option>
              )}
            </Select>
            <Button
              size="lg"
              disabled={!effectiveJobId || analyzeMutation.isPending}
              onClick={() => analyzeMutation.mutate(effectiveJobId)}
            >
              <FileCheck2 aria-hidden="true" className="h-4 w-4" />
              {analyzeMutation.isPending ? "Analyzing..." : "Analyze & draft tailoring"}
            </Button>
          </div>

          {analyzeMutation.error && (
            <AlertBanner variant="error">
              {getErrorMessage(analyzeMutation.error, "Unable to generate tailoring draft.")}
            </AlertBanner>
          )}
          {decisionMutation.error && (
            <AlertBanner variant="error">
              {getErrorMessage(decisionMutation.error, "Unable to record approval decision.")}
            </AlertBanner>
          )}
        </CardContent>
      </Card>

      {draftsQuery.isLoading ? (
        <Skeleton className="h-64 w-full" />
      ) : displayedDraft ? (
        <div className="space-y-5">
          <Card>
            <CardHeader className="pb-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <CardTitle>Skill Alignment & Approval Gate</CardTitle>
                  <CardDescription className="font-mono text-xs">
                    Draft {displayedDraft.id}
                  </CardDescription>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge
                    variant={
                      displayedDraft.status === "approved"
                        ? "success"
                        : displayedDraft.status === "rejected"
                        ? "destructive"
                        : "warning"
                    }
                    className="capitalize"
                  >
                    {displayedDraft.status}
                  </Badge>
                  {displayedDraft.status === "draft" && (
                    <>
                      <Button
                        size="sm"
                        variant="success"
                        disabled={decisionMutation.isPending}
                        onClick={() =>
                          decisionMutation.mutate({
                            id: displayedDraft.id,
                            decision: "approved",
                          })
                        }
                      >
                        <Check aria-hidden="true" className="h-3.5 w-3.5" /> Approve draft
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={decisionMutation.isPending}
                        onClick={() =>
                          decisionMutation.mutate({
                            id: displayedDraft.id,
                            decision: "rejected",
                          })
                        }
                      >
                        <X aria-hidden="true" className="h-3.5 w-3.5" /> Reject
                      </Button>
                    </>
                  )}
                </div>
              </div>
            </CardHeader>
            <CardContent className="flex flex-wrap gap-1.5">
              {displayedDraft.matched_skills.map((s) => (
                <Badge key={s} variant="success">
                  Matched: {s}
                </Badge>
              ))}
              {displayedDraft.skill_gaps.map((s) => (
                <Badge key={s} variant="outline">
                  Gap (not fabricated): {s}
                </Badge>
              ))}
            </CardContent>
          </Card>

          <div className="grid gap-4">
            {displayedDraft.sections_diff.map((diff, idx) => (
              <Card key={idx}>
                <CardHeader className="pb-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <CardTitle>{diff.section}</CardTitle>
                    <Badge variant={diff.verified_grounded ? "success" : "destructive"}>
                      <ShieldCheck aria-hidden="true" className="h-3 w-3" />
                      {diff.verified_grounded ? "Verified grounded" : "Grounding guard triggered"}
                    </Badge>
                  </div>
                  <CardDescription>{diff.rationale}</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4 text-sm">
                  {diff.grounding_warnings.length > 0 && (
                    <AlertBanner variant="warning" title="Grounding verification warning">
                      {diff.grounding_warnings.join(" · ")}
                    </AlertBanner>
                  )}
                  <div className="grid gap-4 md:grid-cols-2">
                    <div className="rounded-lg border border-border bg-secondary/40 p-4">
                      <div className="mb-1.5 text-xs font-semibold text-muted-foreground">
                        Original
                      </div>
                      <p className="whitespace-pre-wrap leading-relaxed text-muted-foreground">
                        {diff.original}
                      </p>
                    </div>
                    <div className="rounded-lg border border-primary/25 bg-accent/40 p-4">
                      <div className="mb-1.5 text-xs font-semibold text-primary">
                        Proposed revision
                      </div>
                      <p className="whitespace-pre-wrap leading-relaxed text-foreground">
                        {diff.modified}
                      </p>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>

          {displayedDraft.status === "approved" && (
            <Card className="border-emerald-600/35">
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-emerald-700 dark:text-emerald-300">
                  Approved Resume Export (Markdown)
                </CardTitle>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => void handleCopyMarkdown(displayedDraft.tailored_markdown)}
                >
                  <Copy aria-hidden="true" className="h-3.5 w-3.5" />
                  {copied ? "Copied" : "Copy markdown"}
                </Button>
              </CardHeader>
              <CardContent>
                <pre className="overflow-x-auto whitespace-pre-wrap rounded-lg border border-border bg-secondary/40 p-4 font-mono text-xs leading-relaxed text-foreground">
                  {displayedDraft.tailored_markdown}
                </pre>
              </CardContent>
            </Card>
          )}
        </div>
      ) : (
        <EmptyState
          icon={FileCheck2}
          title="No tailoring drafts yet"
          description="Select an ingested job above and run Analyze & draft tailoring to compare grounded resume edits side by side."
        />
      )}
    </main>
  );
}
