"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import {
  Activity,
  ArrowRight,
  Bot,
  Briefcase,
  Database,
  FileText,
  LineChart,
  RefreshCw,
  ShieldCheck,
  UserCheck,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { apiFetch } from "@/lib/api-client";
import { LivenessResponseSchema, ReadinessResponseSchema } from "@/lib/schemas/health";

const MODULES = [
  {
    name: "Candidate Intelligence",
    href: "/profile",
    phase: "Phase 1",
    description: "Resume PDF/DOCX ingestion, structured profile extraction, and profile editing.",
    icon: UserCheck,
  },
  {
    name: "Job Discovery & Ingestion",
    href: "/jobs",
    phase: "Phase 1–2",
    description: "Permitted API/CSV ingestion, normalization, deduplication, and saved jobs.",
    icon: Briefcase,
  },
  {
    name: "Hybrid Search & Ranking",
    href: "/recommendations",
    phase: "Phase 2",
    description: "FTS + pgvector RRF hybrid search, hard-constraint filtering, and CrossEncoder rerank.",
    icon: ShieldCheck,
  },
  {
    name: "LangGraph Career Agent",
    href: "/agent",
    phase: "Phase 3",
    description: "Stateful tool-calling agent with explicit vs. inferred preference memory.",
    icon: Bot,
  },
  {
    name: "Grounded Resume Tailoring",
    href: "/tailoring",
    phase: "Phase 4",
    description: "Skill-gap analysis and diff review with zero-fabrication guardrails & approval.",
    icon: FileText,
  },
  {
    name: "Evaluation & Observability",
    href: "/analytics",
    phase: "Phase 2–5",
    description: "Precision@K, Recall@K, NDCG@K, MRR, Langfuse traces, and agent telemetry.",
    icon: LineChart,
  },
];

export default function HomePage() {
  const healthQuery = useQuery({
    queryKey: ["healthz"],
    queryFn: () => apiFetch("/healthz", LivenessResponseSchema),
  });

  const readyQuery = useQuery({
    queryKey: ["readyz"],
    queryFn: () => apiFetch("/readyz", ReadinessResponseSchema),
  });

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-8 px-6 py-10">
      <header className="flex flex-col justify-between gap-4 border-b border-border pb-6 sm:flex-row sm:items-center">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight">CareerOS</h1>
            <Badge variant="success">v1.0 Production Ready</Badge>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            Modular AI career discovery, deterministic ranking, grounded resume tailoring, and
            stateful LangGraph agent platform.
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            void healthQuery.refetch();
            void readyQuery.refetch();
          }}
        >
          <RefreshCw className="h-4 w-4" />
          Refresh Status
        </Button>
      </header>

      <section className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Activity className="h-4 w-4 text-muted-foreground" />
                Backend API Liveness
              </CardTitle>
              <CardDescription>FastAPI modular monolith (/healthz)</CardDescription>
            </div>
            {healthQuery.isLoading ? (
              <Badge variant="secondary">Checking...</Badge>
            ) : healthQuery.isSuccess ? (
              <Badge variant="success">Online</Badge>
            ) : (
              <Badge variant="destructive">Offline</Badge>
            )}
          </CardHeader>
          <CardContent className="text-sm text-muted-foreground">
            {healthQuery.isSuccess ? (
              <div className="space-y-1 font-mono text-xs">
                <div>service: {healthQuery.data.service}</div>
                <div>environment: {healthQuery.data.environment}</div>
              </div>
            ) : (
              <p>
                Backend API is not reachable at{" "}
                <code className="font-mono text-xs">
                  {process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000"}
                </code>
                . Start the FastAPI server or Docker Compose stack to connect.
              </p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Database className="h-4 w-4 text-muted-foreground" />
                Infrastructure Readiness
              </CardTitle>
              <CardDescription>PostgreSQL + pgvector, Redis, MinIO (/readyz)</CardDescription>
            </div>
            {readyQuery.isLoading ? (
              <Badge variant="secondary">Checking...</Badge>
            ) : readyQuery.isSuccess && readyQuery.data.status === "ready" ? (
              <Badge variant="success">Ready</Badge>
            ) : (
              <Badge variant="outline">Awaiting Stack</Badge>
            )}
          </CardHeader>
          <CardContent className="text-sm text-muted-foreground">
            {readyQuery.isSuccess ? (
              <div className="grid grid-cols-3 gap-2">
                {Object.entries(readyQuery.data.dependencies).map(([name, dep]) => (
                  <div
                    key={name}
                    className="flex items-center justify-between rounded-md border border-border px-2.5 py-1.5 text-xs"
                  >
                    <span className="font-medium capitalize">{name}</span>
                    <Badge variant={dep.status === "ok" ? "success" : "destructive"}>
                      {dep.status}
                    </Badge>
                  </div>
                ))}
              </div>
            ) : (
              <p>Run Docker Compose to initialize PostgreSQL, Redis, and MinIO storage.</p>
            )}
          </CardContent>
        </Card>
      </section>

      <section className="space-y-4">
        <div>
          <h2 className="text-lg font-semibold tracking-tight">CareerOS Workspaces</h2>
          <p className="text-sm text-muted-foreground">
            Explore candidate intelligence, job discovery, deterministic recommendations, and agentic
            workflows.
          </p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {MODULES.map((mod) => {
            const Icon = mod.icon;
            return (
              <Link key={mod.name} href={mod.href} className="group block">
                <Card className="h-full transition-colors group-hover:border-primary/40">
                  <CardHeader className="pb-2">
                    <div className="flex items-center justify-between">
                      <Icon className="h-4 w-4 text-muted-foreground" />
                      <Badge variant="outline">{mod.phase}</Badge>
                    </div>
                    <CardTitle className="flex items-center justify-between pt-2">
                      <span>{mod.name}</span>
                      <ArrowRight className="h-4 w-4 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <p className="text-sm text-muted-foreground">{mod.description}</p>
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
