import * as React from "react";
import type { LucideIcon } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

export function StatTile({
  label,
  value,
  detail,
  icon: Icon,
  loading = false,
  className,
}: {
  label: string;
  value: React.ReactNode;
  detail?: React.ReactNode;
  icon: LucideIcon;
  loading?: boolean;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "rounded-xl border border-border bg-card p-5 shadow-2xs",
        className
      )}
    >
      <div className="flex items-center justify-between gap-2 text-xs font-medium text-muted-foreground">
        <span>{label}</span>
        <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-secondary text-muted-foreground">
          <Icon aria-hidden="true" className="h-3.5 w-3.5" />
        </span>
      </div>
      {loading ? (
        <div className="mt-3 space-y-2">
          <Skeleton className="h-7 w-24" />
          <Skeleton className="h-4 w-32" />
        </div>
      ) : (
        <>
          <div className="tabular-nums mt-2 text-2xl font-bold tracking-tight text-foreground">
            {value}
          </div>
          {detail && <div className="mt-1 text-xs text-muted-foreground">{detail}</div>}
        </>
      )}
    </div>
  );
}
