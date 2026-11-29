"use client";

import * as React from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Copy, FileCheck2, ShieldCheck, Sparkles, X } from "lucide-react";
import { z } from "zod";
import { useAuth } from "@/components/auth-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { apiFetch } from "@/lib/api-client";
import { JobListResponseSchema } from "@/lib/schemas/jobs";
import { TailoredResumeSchema, type TailoredResume } from "@/lib/schemas/tailoring";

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
      <main className="mx-auto w-full max-w-6xl space-y-4 p-6">
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-72 w-full" />
      </main>
    );
  }

  if (!user) {
    return (
      <main className="mx-auto flex max-w-lg flex-1 flex-col items-center justify-center gap-4 px-6 py-16 text-center">
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-accent text-primary">
          <FileCheck2 className="h-6 w-6" />
        </div>
        <h1 className="text-xl font-semibold">Sign in to tailor your resume</h1>
        <p className="text-sm text-muted-foreground">
          Run skill-gap analysis, compare original vs. modified diffs, and approve grounded edits.
        </p>
        <Link href="/login">
          <Button variant="gradient">Sign in</Button>
        </Link>
      </main>
    );
  }

  const displayedDraft = activeDraft ?? draftsQuery.data?.[0] ?? null;
  const effectiveJobId = selectedJobId || jobsQuery.data?.items[0]?.id || "";

  async function handleCopyMarkdown(text: string) {
    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 px-6 py-8">
      <div className="animate-fade-in-up">
        <h1 className="text-2xl font-bold tracking-tight">Grounded Resume Tailoring</h1>
        <p className="text-sm text-muted-foreground">
          Compare your verified resume against a target job, inspect original vs. modified diffs, and
          explicitly approve before finalizing.
        </p>
      </div>

      <Card className="animate-fade-in-up border-primary/15">
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-primary" />
            Generate Tailoring Draft
          </CardTitle>
          <CardDescription>
            Zero-fabrication verifier blocks any unverified skills or invented numeric metrics.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center gap-3">
          <select
            className="h-10 min-w-[260px] flex-1 rounded-lg border border-input bg-background px-3 text-sm"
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
          </select>
          <Button
            variant="gradient"
            size="lg"
            disabled={!effectiveJobId || analyzeMutation.isPending}
            onClick={() => analyzeMutation.mutate(effectiveJobId)}
          >
            <FileCheck2 className="h-4 w-4" />
            {analyzeMutation.isPending ? "Analyzing..." : "Analyze & Draft Tailoring"}
          </Button>
        </CardContent>
      </Card>

      {displayedDraft && (
        <div className="animate-fade-in-up space-y-5">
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
                        variant="gradient"
                        onClick={() =>
                          decisionMutation.mutate({
                            id: displayedDraft.id,
                            decision: "approved",
                          })
                        }
                      >
                        <Check className="h-3.5 w-3.5" /> Approve Draft
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          decisionMutation.mutate({
                            id: displayedDraft.id,
                            decision: "rejected",
                          })
                        }
                      >
                        <X className="h-3.5 w-3.5" /> Reject
                      </Button>
                    </>
                  )}
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <div className="flex flex-wrap gap-1.5">
                {displayedDraft.matched_skills.map((s) => (
                  <Badge key={s} variant="success">
                    Matched: {s}
                  </Badge>
                ))}
                {displayedDraft.skill_gaps.map((s) => (
                  <Badge key={s} variant="outline">
                    Gap (Not Fabricated): {s}
                  </Badge>
                ))}
              </div>
            </CardContent>
          </Card>

          <div className="grid gap-4">
            {displayedDraft.sections_diff.map((diff, idx) => (
              <Card key={idx}>
                <CardHeader className="pb-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <CardTitle>{diff.section}</CardTitle>
                    <Badge variant={diff.verified_grounded ? "success" : "destructive"}>
                      <ShieldCheck className="mr-1 h-3 w-3" />
                      {diff.verified_grounded ? "Verified Grounded" : "Grounding Guard Triggered"}
                    </Badge>
                  </div>
                  <CardDescription>{diff.rationale}</CardDescription>
                </CardHeader>
                <CardContent className="grid gap-4 text-sm md:grid-cols-2">
                  <div className="rounded-xl border border-border bg-secondary/45 p-4">
                    <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                      Original
                    </div>
                    <p className="whitespace-pre-wrap leading-relaxed text-muted-foreground">
                      {diff.original}
                    </p>
                  </div>
                  <div className="rounded-xl border border-primary/25 bg-accent/35 p-4">
                    <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-primary">
                      Modified Draft
                    </div>
                    <p className="whitespace-pre-wrap leading-relaxed">{diff.modified}</p>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>

          {displayedDraft.status === "approved" && (
            <Card className="border-emerald-500/35">
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-emerald-700 dark:text-emerald-300">
                  Approved Finalized Resume (Markdown)
                </CardTitle>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => void handleCopyMarkdown(displayedDraft.tailored_markdown)}
                >
                  <Copy className="h-3.5 w-3.5" />
                  {copied ? "Copied!" : "Copy Markdown"}
                </Button>
              </CardHeader>
              <CardContent>
                <pre className="overflow-x-auto whitespace-pre-wrap rounded-xl border border-border bg-secondary/40 p-4 font-mono text-xs leading-relaxed">
                  {displayedDraft.tailored_markdown}
                </pre>
              </CardContent>
            </Card>
          )}
        </div>
      )}
    </main>
  );
}
