"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Compass, LockKeyhole, ShieldCheck } from "lucide-react";
import { useAuth } from "@/components/auth-provider";
import { AlertBanner } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { getErrorMessage } from "@/lib/utils";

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
      setError(getErrorMessage(err, "Invalid email or password."));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="mx-auto flex w-full max-w-4xl flex-1 items-center px-4 py-12 sm:px-6">
      <div className="grid w-full gap-6 lg:grid-cols-5">
        <aside className="hidden flex-col justify-between rounded-xl border border-slate-800 bg-slate-900 p-7 text-slate-100 lg:col-span-2 lg:flex">
          <div className="space-y-4">
            <div className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-blue-600 text-white">
              <Compass aria-hidden="true" className="h-5 w-5" />
            </div>
            <h1 className="text-2xl font-bold tracking-tight">Sign in to CareerOS</h1>
            <p className="text-sm leading-relaxed text-slate-300">
              Continue managing your structured candidate profile, preference memory, and grounded
              resume tailoring drafts.
            </p>
          </div>
          <ul className="space-y-3 border-t border-slate-800 pt-5 text-xs text-slate-300">
            <li className="flex items-start gap-2.5">
              <ShieldCheck aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
              <span>Deterministic hard-constraint ranking and zero-fabrication verification</span>
            </li>
            <li className="flex items-start gap-2.5">
              <LockKeyhole aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-blue-400" />
              <span>Per-user isolated resumes, sessions, and evaluation logs</span>
            </li>
          </ul>
        </aside>

        <Card className="lg:col-span-3">
          <CardHeader>
            <CardTitle className="text-xl">Sign in</CardTitle>
            <CardDescription>
              Access your CareerOS workspace with your email and password.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-4" noValidate={false}>
              <div className="space-y-1.5">
                <label className="block text-sm font-medium text-foreground" htmlFor="login-email">
                  Email address
                </label>
                <Input
                  id="login-email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                />
              </div>
              <div className="space-y-1.5">
                <label className="block text-sm font-medium text-foreground" htmlFor="login-password">
                  Password
                </label>
                <Input
                  id="login-password"
                  type="password"
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                />
              </div>

              {error && <AlertBanner variant="error">{error}</AlertBanner>}

              <Button className="w-full" size="lg" type="submit" disabled={submitting}>
                {submitting ? "Signing in..." : "Sign in"}
                <ArrowRight aria-hidden="true" className="h-4 w-4" />
              </Button>
            </form>

            <p className="mt-5 text-center text-sm text-muted-foreground">
              Need an account?{" "}
              <Link href="/register" className="font-semibold text-primary hover:underline">
                Create one
              </Link>
            </p>
          </CardContent>
        </Card>
      </div>
    </main>
  );
}
