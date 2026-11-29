"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import {
  Bot,
  Briefcase,
  FileText,
  LayoutDashboard,
  LineChart,
  LogOut,
  Menu,
  Sparkles,
  UserCheck,
  X,
} from "lucide-react";
import { useAuth } from "@/components/auth-provider";
import { ThemeToggle } from "@/components/theme-toggle";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { apiFetch } from "@/lib/api-client";
import { LivenessResponseSchema } from "@/lib/schemas/health";
import { cn } from "@/lib/utils";

const NAV_GROUPS = [
  {
    label: "Workspace",
    items: [
      { href: "/", label: "Overview", icon: LayoutDashboard },
      { href: "/agent", label: "Career Agent", icon: Bot, badge: "AI" },
      { href: "/recommendations", label: "Recommendations", icon: Sparkles },
    ],
  },
  {
    label: "Career Assets",
    items: [
      { href: "/profile", label: "Profile & Resumes", icon: UserCheck },
      { href: "/jobs", label: "Jobs & Discovery", icon: Briefcase },
      { href: "/tailoring", label: "Resume Tailoring", icon: FileText },
    ],
  },
  {
    label: "Observability",
    items: [{ href: "/analytics", label: "Evaluation & Telemetry", icon: LineChart }],
  },
];

const PAGE_TITLES: Record<string, string> = {
  "/": "Command Center",
  "/agent": "Conversational Career Agent",
  "/recommendations": "Hybrid Search & Ranked Matches",
  "/profile": "Candidate Profile & Resumes",
  "/jobs": "Job Discovery & Ingestion",
  "/tailoring": "Grounded Resume Tailoring",
  "/analytics": "Evaluation & Observability",
  "/login": "Sign In",
  "/register": "Create Account",
};

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, logout } = useAuth();
  const [mobileOpen, setMobileOpen] = React.useState(false);

  const healthQuery = useQuery({
    queryKey: ["healthz", "shell"],
    queryFn: () => apiFetch("/healthz", LivenessResponseSchema),
    staleTime: 30_000,
    retry: false,
  });

  const initials = user
    ? user.full_name
        .split(" ")
        .map((p) => p[0])
        .join("")
        .slice(0, 2)
        .toUpperCase()
    : "?";

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between p-4">
      <div className="space-y-6">
        <Link
          href="/"
          onClick={() => setMobileOpen(false)}
          className="group flex items-center gap-3 rounded-xl px-2 py-1.5 transition-colors hover:bg-secondary/60"
        >
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white shadow-md shadow-indigo-500/25 transition-transform group-hover:scale-105">
            <Sparkles className="h-4 w-4" />
          </div>
          <div>
            <div className="text-sm font-bold tracking-tight">CareerOS</div>
            <div className="text-[11px] text-muted-foreground">AI Career Intelligence</div>
          </div>
        </Link>

        <div className="space-y-5">
          {NAV_GROUPS.map((group) => (
            <div key={group.label} className="space-y-1">
              <div className="px-2.5 text-[10px] font-semibold uppercase tracking-widest text-muted-foreground/80">
                {group.label}
              </div>
              <div className="space-y-0.5">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const active = pathname === item.href;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setMobileOpen(false)}
                      className={cn(
                        "relative flex items-center justify-between rounded-xl px-3 py-2 text-sm font-medium transition-all duration-150",
                        active
                          ? "bg-accent text-accent-foreground shadow-xs"
                          : "text-muted-foreground hover:bg-secondary/80 hover:text-foreground"
                      )}
                    >
                      {active && (
                        <span className="absolute left-0 top-1/2 h-5 w-1 -translate-y-1/2 rounded-r-full bg-primary" />
                      )}
                      <span className="flex items-center gap-2.5">
                        <Icon className={cn("h-4 w-4", active && "text-primary")} />
                        {item.label}
                      </span>
                      {"badge" in item && item.badge && (
                        <Badge
                          variant="default"
                          className="bg-gradient-to-r from-indigo-600 to-violet-600 px-1.5 py-0 text-[10px] text-white"
                        >
                          {item.badge}
                        </Badge>
                      )}
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="border-t border-border/80 pt-4">
        {user ? (
          <div className="space-y-2.5">
            <div className="flex items-center gap-2.5 rounded-xl border border-border/60 bg-secondary/50 p-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-indigo-600 to-violet-600 text-xs font-semibold text-white">
                {initials}
              </div>
              <div className="min-w-0 flex-1">
                <div className="truncate text-xs font-semibold">{user.full_name}</div>
                <div className="truncate text-[11px] text-muted-foreground">{user.email}</div>
              </div>
            </div>
            <Button
              variant="outline"
              size="sm"
              className="w-full justify-start"
              onClick={() => {
                logout();
                setMobileOpen(false);
                router.push("/login");
              }}
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign out
            </Button>
          </div>
        ) : (
          <div className="grid gap-2">
            <Link href="/login" onClick={() => setMobileOpen(false)}>
              <Button variant="outline" size="sm" className="w-full">
                Sign in
              </Button>
            </Link>
            <Link href="/register" onClick={() => setMobileOpen(false)}>
              <Button variant="gradient" size="sm" className="w-full">
                Create account
              </Button>
            </Link>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen w-full">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 border-r border-border/80 bg-card/85 backdrop-blur-md lg:block">
        <div className="sticky top-0 h-screen overflow-y-auto">{sidebarContent}</div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 w-64 border-r border-border bg-card shadow-xl">
            <button
              type="button"
              aria-label="Close menu"
              onClick={() => setMobileOpen(false)}
              className="absolute right-3 top-4 rounded-md p-1 text-muted-foreground hover:bg-secondary"
            >
              <X className="h-4 w-4" />
            </button>
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-border/80 bg-card/75 px-4 backdrop-blur-md sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              aria-label="Open navigation"
              onClick={() => setMobileOpen(true)}
              className="rounded-lg p-1.5 text-muted-foreground hover:bg-secondary lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <span className="text-sm font-semibold tracking-tight">
              {PAGE_TITLES[pathname] ?? "CareerOS"}
            </span>
          </div>

          <div className="flex items-center gap-2.5">
            <div className="flex items-center gap-2 rounded-full border border-border/80 bg-card/90 px-3 py-1 text-xs shadow-2xs">
              <span className="relative flex h-2 w-2">
                {healthQuery.isSuccess && (
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                )}
                <span
                  className={cn(
                    "relative inline-flex h-2 w-2 rounded-full",
                    healthQuery.isSuccess ? "bg-emerald-500" : "bg-rose-500"
                  )}
                />
              </span>
              <span className="font-medium text-muted-foreground">
                {healthQuery.isSuccess ? "API Online" : "API Offline"}
              </span>
            </div>
            <ThemeToggle />
            <Link href="/agent" className="hidden sm:block">
              <Button size="sm" variant="gradient">
                <Bot className="h-3.5 w-3.5" />
                Ask Agent
              </Button>
            </Link>
          </div>
        </header>

        <div className="flex flex-1 flex-col">{children}</div>
      </div>
    </div>
  );
}
