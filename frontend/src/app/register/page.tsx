"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Bot, FileCheck2, Sparkles } from "lucide-react";
import { useAuth } from "@/components/auth-provider";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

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
      setError(err instanceof Error ? err.message : "Failed to register.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="mx-auto flex w-full max-w-4xl flex-1 items-center px-6 py-12">
      <div className="animate-fade-in-up grid w-full gap-6 lg:grid-cols-5">
        <div className="hidden flex-col justify-between rounded-3xl border border-border/80 bg-gradient-to-br from-violet-600 via-indigo-600 to-cyan-600 p-8 text-white shadow-lg lg:col-span-2 lg:flex">
          <div className="space-y-4">
            <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-white/15 backdrop-blur-sm">
              <Sparkles className="h-5 w-5" />
            </div>
            <h2 className="text-2xl font-bold tracking-tight">Build your CareerOS profile</h2>
            <p className="text-sm text-indigo-100/90">
              Upload your resume once and let hybrid search, deterministic ranking, and our
              LangGraph copilot do the heavy lifting.
            </p>
          </div>
          <div className="space-y-2.5 text-xs text-indigo-100/90">
            <div className="flex items-center gap-2">
              <Bot className="h-4 w-4 text-cyan-200" />
              <span>Stateful AI agent with explicit preference memory</span>
            </div>
            <div className="flex items-center gap-2">
              <FileCheck2 className="h-4 w-4 text-cyan-200" />
              <span>Human-approved resume diffs with zero fabrication</span>
            </div>
          </div>
        </div>

        <Card className="lg:col-span-3">
          <CardHeader className="pb-4">
            <CardTitle className="text-xl">Create your account</CardTitle>
            <CardDescription>
              Set up your structured candidate profile and job discovery workspace.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-sm font-medium" htmlFor="full-name">
                  Full name
                </label>
                <Input
                  id="full-name"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Alex Rivera"
                />
              </div>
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
                  placeholder="alex@example.com"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-sm font-medium" htmlFor="password">
                  Password (8+ characters)
                </label>
                <Input
                  id="password"
                  type="password"
                  minLength={8}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 8 characters"
                />
              </div>
              {error && (
                <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs font-medium text-rose-600 dark:text-rose-400">
                  {error}
                </div>
              )}
              <Button className="w-full" variant="gradient" size="lg" type="submit" disabled={submitting}>
                {submitting ? "Creating account..." : "Create account"}
                <ArrowRight className="h-4 w-4" />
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
