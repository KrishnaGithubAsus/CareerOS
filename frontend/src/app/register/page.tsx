"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Bot, Compass, FileCheck2 } from "lucide-react";
import { useAuth } from "@/components/auth-provider";
import { AlertBanner } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { getErrorMessage } from "@/lib/utils";

export default function RegisterPage() {
  const router = useRouter();
  const { register } = useAuth();
  const [fullName, setFullName] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await register(fullName, email, password);
      router.push("/profile");
    } catch (err) {
      setError(getErrorMessage(err, "Unable to create account."));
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
            <h1 className="text-2xl font-bold tracking-tight">Create your CareerOS account</h1>
            <p className="text-sm leading-relaxed text-slate-300">
              Index your resume once to unlock hybrid search, constraint-checked matches, and
              grounded tailoring.
            </p>
          </div>
          <ul className="space-y-3 border-t border-slate-800 pt-5 text-xs text-slate-300">
            <li className="flex items-start gap-2.5">
              <Bot aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-blue-400" />
              <span>Stateful LangGraph agent with explicit vs. inferred preference memory</span>
            </li>
            <li className="flex items-start gap-2.5">
              <FileCheck2 aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
              <span>Human-approved resume diffs guarded against unverified claims</span>
            </li>
          </ul>
        </aside>

        <Card className="lg:col-span-3">
          <CardHeader>
            <CardTitle className="text-xl">Create account</CardTitle>
            <CardDescription>
              Set up your workspace to manage resumes, saved roles, and AI recommendations.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <label className="block text-sm font-medium text-foreground" htmlFor="reg-full-name">
                  Full name
                </label>
                <Input
                  id="reg-full-name"
                  autoComplete="name"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Alex Rivera"
                />
              </div>
              <div className="space-y-1.5">
                <label className="block text-sm font-medium text-foreground" htmlFor="reg-email">
                  Email address
                </label>
                <Input
                  id="reg-email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="alex@example.com"
                />
              </div>
              <div className="space-y-1.5">
                <label className="block text-sm font-medium text-foreground" htmlFor="reg-password">
                  Password
                </label>
                <Input
                  id="reg-password"
                  type="password"
                  autoComplete="new-password"
                  minLength={8}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 8 characters"
                />
                <p className="text-xs text-muted-foreground">Must be at least 8 characters.</p>
              </div>

              {error && <AlertBanner variant="error">{error}</AlertBanner>}

              <Button className="w-full" size="lg" type="submit" disabled={submitting}>
                {submitting ? "Creating account..." : "Create account"}
                <ArrowRight aria-hidden="true" className="h-4 w-4" />
              </Button>
            </form>

            <p className="mt-5 text-center text-sm text-muted-foreground">
              Already have an account?{" "}
              <Link href="/login" className="font-semibold text-primary hover:underline">
                Sign in
              </Link>
            </p>
          </CardContent>
        </Card>
      </div>
    </main>
  );
}
