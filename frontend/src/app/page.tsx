"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import {
  Activity,
  ArrowRight,
  Bot,
  Briefcase,
  CheckCircle2,
  Database,
  FileText,
  LineChart,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  UserCheck,
} from "lucide-react";
import { useAuth } from "@/components/auth-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { apiFetch } from "@/lib/api-client";
import { LivenessResponseSchema, ReadinessResponseSchema } from "@/lib/schemas/health";

const MODULES = [
  {
    name: "Candidate Intelligence",
    href: "/profile",
    phase: "Profile & Resume",
    accent: "from-indigo-500 to-blue-500",
    description:
      "Upload PDF/DOCX resumes to MinIO, extract structured skills & experience, and curate your profile.",
    icon: UserCheck,
  },
  {
    name: "Job Discovery & Ingestion",
    href: "/jobs",
    phase: "Public APIs & CSV",
    accent: "from-sky-500 to-cyan-500",
    description:
      "Sync permitted APIs (Remotive, Greenhouse, Lever) or CSV feeds with content-hash deduplication.",
    icon: Briefcase,
  },
  {
    name: "Hybrid Search & Ranking",
    href: "/recommendations",
    phase: "FTS + pgvector",
    accent: "from-violet-500 to-purple-500",
    description:
      "Reciprocal Rank Fusion search, deterministic hard-constraint filters, and CrossEncoder reranking.",
    icon: ShieldCheck,
  },
  {
    name: "LangGraph Career Agent",
    href: "/agent",
    phase: "Stateful Tools",
    accent: "from-fuchsia-500 to-pink-500",
    description:
      "Conversational AI copilot with durable checkpoints, tool execution, and explicit vs. inferred memory.",
    icon: Bot,
  },
  {
    name: "Grounded Resume Tailoring",
    href: "/tailoring",
    phase: "Zero Fabrication",
    accent: "from-emerald-500 to-teal-500",
    description:
      "Side-by-side original vs. tailored diffs with grounding verification and mandatory approval.",
    icon: FileText,
  },
  {
    name: "Evaluation & Observability",
    href: "/analytics",
    phase: "IR + Telemetry",
    accent: "from-amber-500 to-orange-500",
    description:
      "Benchmark Precision@K, Recall@K, NDCG@K, MRR, tool success rates, and agent latency.",
    icon: LineChart,
  },
];

const WORKFLOW_STEPS = [
  { step: "1", label: "Upload Resume", href: "/profile" },
  { step: "2", label: "Ingest Jobs", href: "/jobs" },
  { step: "3", label: "Rank Matches", href: "/recommendations" },
  { step: "4", label: "Ask Agent", href: "/agent" },
  { step: "5", label: "Tailor & Approve", href: "/tailoring" },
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

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-8 px-6 py-8">
      {/* Hero Banner */}
      <section className="animate-fade-in-up relative overflow-hidden rounded-3xl border border-border/80 bg-card/90 p-7 shadow-sm sm:p-9">
        <div className="pointer-events-none absolute -right-20 -top-20 h-64 w-64 rounded-full bg-indigo-500/15 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-20 left-1/3 h-56 w-56 rounded-full bg-emerald-500/10 blur-3xl" />

        <div className="relative flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
          <div className="max-w-2xl space-y-3">
            <div className="inline-flex items-center gap-2 rounded-full border border-primary/25 bg-accent/80 px-3 py-1 text-xs font-medium text-accent-foreground">
              <Sparkles className="h-3.5 w-3.5 text-primary" />
              <span>CareerOS v1.0 • Hybrid Retrieval + Stateful LangGraph</span>
            </div>
            <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
              {user ? (
                <>
                  Welcome back, <span className="gradient-text">{user.full_name}</span>
                </>
              ) : (
                <>
                  Your Intelligent <span className="gradient-text">AI Career Command Center</span>
                </>
              )}
            </h1>
            <p className="text-sm leading-relaxed text-muted-foreground sm:text-base">
              Discover matching roles through FTS + pgvector hybrid search, rank them with
              transparent deterministic constraints, converse with a stateful LangGraph agent, and
              tailor resumes with zero fabrication.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Link href="/agent">
              <Button variant="gradient" size="lg">
                <Bot className="h-4 w-4" />
                Launch Career Agent
              </Button>
            </Link>
            <Link href="/recommendations">
              <Button variant="outline" size="lg">
                Explore Matches
                <ArrowRight className="h-4 w-4" />
              </Button>
            </Link>
          </div>
        </div>

        {/* Guided 5-step workflow strip */}
        <div className="relative mt-7 flex flex-wrap items-center gap-2 border-t border-border/70 pt-5">
          <span className="mr-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Quick Flow:
          </span>
          {WORKFLOW_STEPS.map((item, idx) => (
            <Link
              key={item.step}
              href={item.href}
              className="inline-flex items-center gap-1.5 rounded-full border border-border/80 bg-background/80 px-3 py-1 text-xs font-medium transition-colors hover:border-primary/40 hover:bg-accent"
            >
              <span className="flex h-4 w-4 items-center justify-center rounded-full bg-primary text-[10px] font-bold text-primary-foreground">
                {item.step}
              </span>
              <span>{item.label}</span>
              {idx < WORKFLOW_STEPS.length - 1 && (
                <ArrowRight className="ml-1 h-3 w-3 text-muted-foreground/60" />
              )}
            </Link>
          ))}
        </div>
      </section>

      {/* Live Health & Infrastructure */}
      <section className="grid gap-4 md:grid-cols-2">
        <Card className="animate-fade-in-up">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Activity className="h-4 w-4 text-primary" />
                Backend API Liveness
              </CardTitle>
              <CardDescription>FastAPI modular monolith (/healthz)</CardDescription>
            </div>
            <div className="flex items-center gap-2">
              {healthQuery.isLoading ? (
                <Badge variant="secondary">Checking...</Badge>
              ) : healthQuery.isSuccess ? (
                <Badge variant="success">Online</Badge>
              ) : (
                <Badge variant="destructive">Offline</Badge>
              )}
              <Button
                variant="ghost"
                size="icon"
                aria-label="Refresh system status"
                onClick={() => {
                  void healthQuery.refetch();
                  void readyQuery.refetch();
                }}
              >
                <RefreshCw className="h-3.5 w-3.5" />
              </Button>
            </div>
          </CardHeader>
          <CardContent className="text-sm text-muted-foreground">
            {healthQuery.isLoading ? (
              <Skeleton className="h-10 w-full" />
            ) : healthQuery.isSuccess ? (
              <div className="grid grid-cols-2 gap-2 font-mono text-xs">
                <div className="rounded-xl border border-border/70 bg-secondary/40 px-3 py-2">
                  <span className="text-muted-foreground">service:</span>{" "}
                  <span className="font-semibold text-foreground">{healthQuery.data.service}</span>
                </div>
                <div className="rounded-xl border border-border/70 bg-secondary/40 px-3 py-2">
                  <span className="text-muted-foreground">env:</span>{" "}
                  <span className="font-semibold text-foreground">
                    {healthQuery.data.environment}
                  </span>
                </div>
              </div>
            ) : (
              <p className="text-xs">
                Backend API is not reachable at{" "}
                <code className="rounded bg-secondary px-1.5 py-0.5 font-mono">
                  {process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000"}
                </code>
                . Start Docker Compose to connect.
              </p>
            )}
          </CardContent>
        </Card>

        <Card className="animate-fade-in-up">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Database className="h-4 w-4 text-primary" />
                Infrastructure Readiness
              </CardTitle>
              <CardDescription>PostgreSQL + pgvector, Redis, MinIO (/readyz)</CardDescription>
            </div>
            {readyQuery.isLoading ? (
              <Badge variant="secondary">Checking...</Badge>
            ) : readyQuery.isSuccess && readyQuery.data.status === "ready" ? (
              <Badge variant="success">
                <CheckCircle2 className="mr-1 h-3 w-3" />
                All Systems Ready
              </Badge>
            ) : (
              <Badge variant="warning">Awaiting Stack</Badge>
            )}
          </CardHeader>
          <CardContent className="text-sm text-muted-foreground">
            {readyQuery.isLoading ? (
              <Skeleton className="h-10 w-full" />
            ) : readyQuery.isSuccess ? (
              <div className="grid grid-cols-3 gap-2">
                {Object.entries(readyQuery.data.dependencies).map(([name, dep]) => (
                  <div
                    key={name}
                    className="flex items-center justify-between rounded-xl border border-border/70 bg-secondary/40 px-3 py-2 text-xs"
                  >
                    <span className="font-medium capitalize text-foreground">{name}</span>
                    <Badge variant={dep.status === "ok" ? "success" : "destructive"}>
                      {dep.status}
                    </Badge>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs">
                Run <code className="rounded bg-secondary px-1.5 py-0.5 font-mono">docker compose up -d</code> to initialize PostgreSQL, Redis, and MinIO.
              </p>
            )}
          </CardContent>
        </Card>
      </section>

      {/* Workspaces Bento Grid */}
      <section className="space-y-4">
        <div className="flex items-end justify-between">
          <div>
            <h2 className="text-lg font-semibold tracking-tight">CareerOS Workspaces</h2>
            <p className="text-sm text-muted-foreground">
              Jump directly into any domain module.
            </p>
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {MODULES.map((mod) => {
            const Icon = mod.icon;
            return (
              <Link key={mod.name} href={mod.href} className="group block">
                <Card className="card-interactive h-full hover:border-primary/40">
                  <CardHeader className="pb-2">
                    <div className="flex items-center justify-between">
                      <div
                        className={`flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br ${mod.accent} text-white shadow-sm`}
                      >
                        <Icon className="h-5 w-5" />
                      </div>
                      <Badge variant="outline">{mod.phase}</Badge>
                    </div>
                    <CardTitle className="flex items-center justify-between pt-3">
                      <span>{mod.name}</span>
                      <ArrowRight className="h-4 w-4 text-muted-foreground transition-transform duration-150 group-hover:translate-x-1 group-hover:text-primary" />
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
    </main>
  );
}
