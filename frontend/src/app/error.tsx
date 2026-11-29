"use client";

import * as React from "react";
import Link from "next/link";
import { AlertCircle, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function ErrorBoundary({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main className="mx-auto flex w-full max-w-lg flex-1 flex-col items-center justify-center px-6 py-16 text-center">
      <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl border border-rose-500/30 bg-rose-500/10 text-rose-600 dark:text-rose-400">
        <AlertCircle aria-hidden="true" className="h-6 w-6" />
      </div>
      <h1 className="text-xl font-bold tracking-tight text-foreground">
        Unable to load this view
      </h1>
      <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
        {error.message || "An unexpected client error occurred while rendering this route."}
      </p>
      <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
        <Button onClick={reset}>
          <RotateCcw aria-hidden="true" className="h-4 w-4" />
          Try again
        </Button>
        <Link href="/">
          <Button variant="outline">Back to overview</Button>
        </Link>
      </div>
    </main>
  );
}
