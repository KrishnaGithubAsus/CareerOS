"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import {
  Bot,
  Briefcase,
  Compass,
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
      { href: "/agent", label: "Career Agent", icon: Bot, tag: "Copilot" },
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
  "/": "Overview",
  "/agent": "Career Agent",
  "/recommendations": "Search & Recommendations",
  "/profile": "Profile & Resumes",
  "/jobs": "Jobs & Discovery",
  "/tailoring": "Resume Tailoring",
  "/analytics": "Evaluation & Telemetry",
  "/login": "Sign In",
  "/register": "Create Account",
};

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, logout } = useAuth();
  const [mobileOpen, setMobileOpen] = React.useState(false);

  React.useEffect(() => {
    if (!mobileOpen) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setMobileOpen(false);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileOpen]);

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
          className="flex items-center gap-2.5 rounded-lg px-2 py-1.5 transition-colors hover:bg-secondary/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-2xs">
            <Compass aria-hidden="true" className="h-4 w-4" />
          </div>
          <div>
            <div className="text-sm font-bold tracking-tight text-foreground">CareerOS</div>
            <div className="text-[11px] text-muted-foreground">Career Intelligence</div>
          </div>
        </Link>

        <nav aria-label="Primary navigation" className="space-y-5">
          {NAV_GROUPS.map((group) => (
            <div key={group.label} className="space-y-1">
              <div className="px-2.5 text-[11px] font-medium text-muted-foreground">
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
                      aria-current={active ? "page" : undefined}
                      onClick={() => setMobileOpen(false)}
                      className={cn(
                        "relative flex items-center justify-between rounded-lg px-3 py-2 text-sm font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                        active
                          ? "bg-accent text-accent-foreground"
                          : "text-muted-foreground hover:bg-secondary/80 hover:text-foreground"
                      )}
                    >
                      {active && (
                        <span
                          aria-hidden="true"
                          className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r-full bg-primary"
                        />
                      )}
                      <span className="flex items-center gap-2.5">
                        <Icon
                          aria-hidden="true"
                          className={cn("h-4 w-4 shrink-0", active && "text-primary")}
                        />
                        {item.label}
                      </span>
                      {"tag" in item && item.tag && (
                        <Badge variant="info" className="px-1.5 py-0 text-[10px]">
                          {item.tag}
                        </Badge>
                      )}
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>
      </div>

      <div className="border-t border-border pt-4">
        {user ? (
          <div className="space-y-2.5">
            <div className="flex items-center gap-2.5 rounded-lg border border-border bg-secondary/40 p-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-primary/12 text-xs font-semibold text-primary">
                {initials}
              </div>
              <div className="min-w-0 flex-1">
                <div className="truncate text-xs font-semibold text-foreground">
                  {user.full_name}
                </div>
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
              <LogOut aria-hidden="true" className="h-3.5 w-3.5" />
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
              <Button variant="default" size="sm" className="w-full">
                Create account
              </Button>
            </Link>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen w-full bg-background">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 border-r border-border bg-card lg:block">
        <div className="sticky top-0 h-screen overflow-y-auto">{sidebarContent}</div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden" role="dialog" aria-modal="true" aria-label="Navigation menu">
          <div
            className="fixed inset-0 bg-slate-950/50"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 w-64 border-r border-border bg-card shadow-xl">
            <button
              type="button"
              aria-label="Close navigation menu"
              onClick={() => setMobileOpen(false)}
              className="absolute right-3 top-4 cursor-pointer rounded-md p-1.5 text-muted-foreground hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <X aria-hidden="true" className="h-4 w-4" />
            </button>
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-border bg-card px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              aria-label="Open navigation menu"
              aria-expanded={mobileOpen}
              onClick={() => setMobileOpen(true)}
              className="cursor-pointer rounded-lg p-2 text-muted-foreground hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring lg:hidden"
            >
              <Menu aria-hidden="true" className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-2 text-sm">
              <span className="hidden text-muted-foreground sm:inline">CareerOS</span>
              <span aria-hidden="true" className="hidden text-muted-foreground/50 sm:inline">
                /
              </span>
              <span className="font-semibold tracking-tight text-foreground">
                {PAGE_TITLES[pathname] ?? "Workspace"}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <div
              role="status"
              aria-live="polite"
              className="flex items-center gap-2 rounded-full border border-border bg-secondary/50 px-3 py-1 text-xs"
            >
              <span
                aria-hidden="true"
                className={cn(
                  "h-2 w-2 rounded-full",
                  healthQuery.isSuccess
                    ? "bg-emerald-500"
                    : healthQuery.isLoading
                    ? "bg-amber-500"
                    : "bg-rose-500"
                )}
              />
              <span className="font-medium text-muted-foreground">
                {healthQuery.isSuccess
                  ? "API Online"
                  : healthQuery.isLoading
                  ? "Checking API"
                  : "API Offline"}
              </span>
            </div>
            <ThemeToggle />
          </div>
        </header>

        <div className="flex-1">{children}</div>
      </div>
    </div>
  );
}
