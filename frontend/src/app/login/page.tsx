"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, LockKeyhole, ShieldCheck, Sparkles } from "lucide-react";
import { useAuth } from "@/components/auth-provider";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

export default function LoginPage() {
  const router = useRouter();
  const { login } = useAuth();
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await login(email, password);
      router.push("/profile");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to sign in.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="mx-auto flex w-full max-w-4xl flex-1 items-center px-6 py-12">
      <div className="animate-fade-in-up grid w-full gap-6 lg:grid-cols-5">
        <div className="hidden flex-col justify-between rounded-3xl border border-border/80 bg-gradient-to-br from-indigo-600 via-violet-600 to-indigo-800 p-8 text-white shadow-lg lg:col-span-2 lg:flex">
          <div className="space-y-4">
            <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-white/15 backdrop-blur-sm">
              <Sparkles className="h-5 w-5" />
            </div>
            <h2 className="text-2xl font-bold tracking-tight">Welcome back to CareerOS</h2>
            <p className="text-sm text-indigo-100/90">
              Pick up your hybrid job search, persistent preference memory, and grounded resume
              tailoring drafts.
            </p>
          </div>
          <div className="space-y-2.5 text-xs text-indigo-100/90">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-emerald-300" />
              <span>Deterministic ranking + zero-fabrication tailoring</span>
            </div>
            <div className="flex items-center gap-2">
              <LockKeyhole className="h-4 w-4 text-emerald-300" />
              <span>User-isolated profiles, resumes, and memory</span>
            </div>
          </div>
        </div>

        <Card className="lg:col-span-3">
          <CardHeader className="pb-4">
            <CardTitle className="text-xl">Sign in to your workspace</CardTitle>
            <CardDescription>
              Access your candidate profile, resumes, Career Agent, and saved jobs.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-sm font-medium" htmlFor="email">
                  Email address
                </label>
                <Input
                  id="email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-sm font-medium" htmlFor="password">
                  Password
                </label>
                <Input
                  id="password"
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                />
              </div>
              {error && (
                <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs font-medium text-rose-600 dark:text-rose-400">
                  {error}
                </div>
              )}
              <Button className="w-full" variant="gradient" size="lg" type="submit" disabled={submitting}>
                {submitting ? "Signing in..." : "Sign in"}
                <ArrowRight className="h-4 w-4" />
              </Button>
            </form>
            <p className="mt-5 text-center text-sm text-muted-foreground">
              New to CareerOS?{" "}
              <Link href="/register" className="font-semibold text-primary hover:underline">
                Create an account
              </Link>
            </p>
          </CardContent>
        </Card>
      </div>
    </main>
  );
}
