"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import {
  Activity,
  ArrowRight,
  Bookmark,
  Bot,
  Briefcase,
  CheckCircle2,
  Database,
  FileText,
  LineChart,
  RefreshCw,
  ShieldCheck,
  UserCheck,
} from "lucide-react";
import { z } from "zod";
import { useAuth } from "@/components/auth-provider";
import { AlertBanner } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { StatTile } from "@/components/ui/stat-tile";
import { apiFetch } from "@/lib/api-client";
import { CandidateProfileSchema } from "@/lib/schemas/candidate";
import { LivenessResponseSchema, ReadinessResponseSchema } from "@/lib/schemas/health";
import { JobListResponseSchema, SavedJobSchema } from "@/lib/schemas/jobs";
import { TailoredResumeSchema } from "@/lib/schemas/tailoring";

const MODULES = [
  {
    name: "Profile & Resumes",
    href: "/profile",
    category: "Candidate data",
    description:
      "Upload PDF or DOCX resumes, extract structured skills and achievements, and maintain your 384-d profile embedding.",
    icon: UserCheck,
  },
  {
    name: "Jobs & Discovery",
    href: "/jobs",
    category: "Ingestion pipeline",
    description:
      "Sync permitted APIs (Remotive, Greenhouse, Lever) or import CSV feeds with content-hash deduplication.",
    icon: Briefcase,
  },
  {
    name: "Search & Recommendations",
    href: "/recommendations",
    category: "Hybrid retrieval",
    description:
      "Compare FTS keyword, pgvector, and RRF hybrid search alongside deterministic constraint-checked ranking.",
    icon: ShieldCheck,
  },
  {
    name: "Career Agent",
    href: "/agent",
    category: "Stateful copilot",
    description:
      "Converse with a LangGraph copilot backed by typed search tools, durable checkpoints, and explicit memory.",
    icon: Bot,
  },
  {
    name: "Resume Tailoring",
    href: "/tailoring",
    category: "Grounding guard",
    description:
      "Inspect side-by-side original vs. proposed resume revisions with zero-fabrication checks before approving.",
    icon: FileText,
  },
  {
    name: "Evaluation & Telemetry",
    href: "/analytics",
    category: "Observability",
    description:
      "Review Precision@K, Recall@K, NDCG@K, MRR ablation runs alongside agent latency and token telemetry.",
    icon: LineChart,
  },
];

const WORKFLOW_STEPS = [
  { step: "1", label: "Upload resume", href: "/profile" },
  { step: "2", label: "Ingest jobs", href: "/jobs" },
  { step: "3", label: "Rank matches", href: "/recommendations" },
  { step: "4", label: "Consult agent", href: "/agent" },
  { step: "5", label: "Tailor & approve", href: "/tailoring" },
];

export default function HomePage() {
  const { user } = useAuth();

  const healthQuery = useQuery({
    queryKey: ["healthz"],
    queryFn: () => apiFetch("/healthz", LivenessResponseSchema),
  });

  const readyQuery = useQuery({
    queryKey: ["readyz"],
    queryFn: () => apiFetch("/readyz", ReadinessResponseSchema),
  });

  const jobsTotalQuery = useQuery({
    queryKey: ["jobs", "overview-count"],
    queryFn: () => apiFetch("/api/v1/jobs?limit=1", JobListResponseSchema),
  });

  const profileQuery = useQuery({
    queryKey: ["candidate", "me"],
    queryFn: () => apiFetch("/api/v1/candidates/me", CandidateProfileSchema),
    enabled: Boolean(user),
  });

  const savedQuery = useQuery({
    queryKey: ["jobs", "saved"],
    queryFn: () => apiFetch("/api/v1/jobs/saved", z.array(SavedJobSchema)),
    enabled: Boolean(user),
  });

  const draftsQuery = useQuery({
    queryKey: ["tailoring", "drafts"],
    queryFn: () => apiFetch("/api/v1/tailoring", z.array(TailoredResumeSchema)),
    enabled: Boolean(user),
  });

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-8 px-4 py-8 sm:px-6">
      <PageHeader
        title={user ? `Welcome back, ${user.full_name}` : "Career Intelligence Workspace"}
        description="Discover matching roles through hybrid FTS and vector search, enforce transparent hard constraints, and tailor resumes with zero fabrication."
        actions={
          <>
            <Link href="/agent">
              <Button>
                <Bot aria-hidden="true" className="h-4 w-4" />
                Open Career Agent
              </Button>
            </Link>
            <Link href="/recommendations">
              <Button variant="outline">
                Explore matches
                <ArrowRight aria-hidden="true" className="h-4 w-4" />
              </Button>
            </Link>
          </>
        }
      />

      {!user && (
        <AlertBanner
          variant="info"
          title="Sign in to unlock personalized workspace features"
          action={
            <div className="flex flex-wrap gap-2">
              <Link href="/login">
                <Button size="sm">Sign in</Button>
              </Link>
              <Link href="/register">
                <Button size="sm" variant="outline">
                  Create account
                </Button>
              </Link>
            </div>
          }
        >
          Public job search and system health are available right away. Sign in to upload resumes,
          run personalized ranking, use Career Agent, and tailor drafts.
        </AlertBanner>
      )}

      {/* Live Workspace Metrics (Real API data only) */}
      <section aria-label="Workspace summary" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatTile
          label="Indexed jobs"
          icon={Briefcase}
          loading={jobsTotalQuery.isLoading}
          value={jobsTotalQuery.data ? jobsTotalQuery.data.total : "—"}
          detail={
            <Link href="/jobs" className="font-medium text-primary hover:underline">
              Browse & ingest roles
            </Link>
          }
        />
        <StatTile
          label="Profile skills"
          icon={UserCheck}
          loading={Boolean(user) && profileQuery.isLoading}
          value={user ? (profileQuery.data ? profileQuery.data.skills.length : "—") : "Sign in"}
          detail={
            user ? (
              <Link href="/profile" className="font-medium text-primary hover:underline">
                Manage resume & skills
              </Link>
            ) : (
              "Available after sign in"
            )
          }
        />
        <StatTile
          label="Saved opportunities"
          icon={Bookmark}
          loading={Boolean(user) && savedQuery.isLoading}
          value={user ? (savedQuery.data ? savedQuery.data.length : "—") : "Sign in"}
          detail={
            user ? (
              <Link href="/jobs" className="font-medium text-primary hover:underline">
                Review bookmarked roles
              </Link>
            ) : (
              "Bookmark roles to track"
            )
          }
        />
        <StatTile
          label="Tailoring drafts"
          icon={FileText}
          loading={Boolean(user) && draftsQuery.isLoading}
          value={user ? (draftsQuery.data ? draftsQuery.data.length : "—") : "Sign in"}
          detail={
            user ? (
              <Link href="/tailoring" className="font-medium text-primary hover:underline">
                Inspect & approve diffs
              </Link>
            ) : (
              "Zero-fabrication diffs"
            )
          }
        />
      </section>

      {/* Recommended Workflow */}
      <section aria-label="Workflow steps" className="rounded-xl border border-border bg-card p-5 shadow-2xs">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-foreground">Recommended Workflow</h2>
          <span className="text-xs text-muted-foreground">End-to-end sequence</span>
        </div>
        <ol className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
          {WORKFLOW_STEPS.map((item) => (
            <li key={item.step}>
              <Link
                href={item.href}
                className="flex items-center gap-2.5 rounded-lg border border-border bg-background/70 px-3 py-2.5 text-sm font-medium text-foreground transition-colors hover:border-primary/40 hover:bg-accent/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <span className="tabular-nums flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-primary/10 text-xs font-semibold text-primary">
                  {item.step}
                </span>
                <span className="truncate">{item.label}</span>
              </Link>
            </li>
          ))}
        </ol>
      </section>

      {/* Domain Modules */}
      <section aria-label="Workspace modules" className="space-y-4">
        <div>
          <h2 className="text-lg font-semibold tracking-tight text-foreground">Workspaces</h2>
          <p className="text-sm text-muted-foreground">
            Open any domain module directly.
          </p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {MODULES.map((mod) => {
            const Icon = mod.icon;
            return (
              <Link
                key={mod.name}
                href={mod.href}
                className="group block rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <Card className="surface-interactive h-full">
                  <CardHeader className="pb-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-secondary text-foreground transition-colors group-hover:border-primary/30 group-hover:bg-accent group-hover:text-primary">
                        <Icon aria-hidden="true" className="h-4 w-4" />
                      </div>
                      <Badge variant="outline">{mod.category}</Badge>
                    </div>
                    <CardTitle className="mt-3 flex items-center justify-between text-base">
                      <span>{mod.name}</span>
                      <ArrowRight
                        aria-hidden="true"
                        className="h-4 w-4 text-muted-foreground transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-primary"
                      />
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <p className="text-sm leading-relaxed text-muted-foreground">
                      {mod.description}
                    </p>
                  </CardContent>
                </Card>
              </Link>
            );
          })}
        </div>
      </section>

      {/* Live Infrastructure & API Health */}
      <section aria-label="System health" className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
            <div>
              <CardTitle className="flex items-center gap-2 text-sm font-semibold">
                <Activity aria-hidden="true" className="h-4 w-4 text-primary" />
                Backend API Liveness
              </CardTitle>
              <CardDescription className="text-xs">FastAPI service (/healthz)</CardDescription>
            </div>
            <div className="flex items-center gap-2">
              {healthQuery.isLoading ? (
                <Badge variant="secondary">Checking</Badge>
              ) : healthQuery.isSuccess ? (
                <Badge variant="success">Online</Badge>
              ) : (
                <Badge variant="destructive">Offline</Badge>
              )}
              <Button
                variant="ghost"
                size="icon"
                aria-label="Refresh backend status"
                onClick={() => {
                  void healthQuery.refetch();
                  void readyQuery.refetch();
                }}
              >
                <RefreshCw aria-hidden="true" className="h-3.5 w-3.5" />
              </Button>
            </div>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            {healthQuery.isLoading ? (
              <Skeleton className="h-10 w-full" />
            ) : healthQuery.isSuccess ? (
              <div className="grid grid-cols-2 gap-2 font-mono">
                <div className="rounded-lg border border-border bg-secondary/40 px-3 py-2">
                  <span className="text-muted-foreground">service:</span>{" "}
                  <span className="font-medium text-foreground">{healthQuery.data.service}</span>
                </div>
                <div className="rounded-lg border border-border bg-secondary/40 px-3 py-2">
                  <span className="text-muted-foreground">env:</span>{" "}
                  <span className="font-medium text-foreground">
                    {healthQuery.data.environment}
                  </span>
                </div>
              </div>
            ) : (
              <p className="leading-relaxed">
                API unreachable at{" "}
                <code className="rounded bg-secondary px-1.5 py-0.5 font-mono text-foreground">
                  {process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000"}
                </code>
                . Start Docker Compose to connect.
              </p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
            <div>
              <CardTitle className="flex items-center gap-2 text-sm font-semibold">
                <Database aria-hidden="true" className="h-4 w-4 text-primary" />
                Infrastructure Readiness
              </CardTitle>
              <CardDescription className="text-xs">
                PostgreSQL + pgvector, Redis, MinIO (/readyz)
              </CardDescription>
            </div>
            {readyQuery.isLoading ? (
              <Badge variant="secondary">Checking</Badge>
            ) : readyQuery.isSuccess && readyQuery.data.status === "ready" ? (
              <Badge variant="success">
                <CheckCircle2 aria-hidden="true" className="h-3 w-3" />
                Ready
              </Badge>
            ) : (
              <Badge variant="warning">Unavailable</Badge>
            )}
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            {readyQuery.isLoading ? (
              <Skeleton className="h-10 w-full" />
            ) : readyQuery.isSuccess ? (
              <div className="grid grid-cols-3 gap-2">
                {Object.entries(readyQuery.data.dependencies).map(([name, dep]) => (
                  <div
                    key={name}
                    className="flex items-center justify-between rounded-lg border border-border bg-secondary/40 px-2.5 py-2"
                  >
                    <span className="font-medium capitalize text-foreground">{name}</span>
                    <Badge variant={dep.status === "ok" ? "success" : "destructive"}>
                      {dep.status}
                    </Badge>
                  </div>
                ))}
              </div>
            ) : (
              <p className="leading-relaxed">
                Run{" "}
                <code className="rounded bg-secondary px-1.5 py-0.5 font-mono text-foreground">
                  docker compose up -d
                </code>{" "}
                to initialize dependencies.
              </p>
            )}
          </CardContent>
        </Card>
      </section>
    </main>
  );
}
