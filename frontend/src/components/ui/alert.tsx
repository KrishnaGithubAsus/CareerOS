import * as React from "react";
import { AlertCircle, AlertTriangle, CheckCircle2, Info } from "lucide-react";
import { cn } from "@/lib/utils";

type AlertVariant = "error" | "success" | "warning" | "info";

const ALERT_STYLES: Record<AlertVariant, { container: string; icon: typeof Info }> = {
  error: {
    container:
      "border-rose-500/30 bg-rose-500/8 text-rose-800 dark:border-rose-500/35 dark:bg-rose-500/12 dark:text-rose-200",
    icon: AlertCircle,
  },
  success: {
    container:
      "border-emerald-600/30 bg-emerald-500/8 text-emerald-800 dark:border-emerald-500/35 dark:bg-emerald-500/12 dark:text-emerald-200",
    icon: CheckCircle2,
  },
  warning: {
    container:
      "border-amber-600/30 bg-amber-500/8 text-amber-900 dark:border-amber-500/35 dark:bg-amber-500/12 dark:text-amber-200",
    icon: AlertTriangle,
  },
  info: {
    container:
      "border-blue-600/25 bg-blue-500/8 text-blue-900 dark:border-blue-500/35 dark:bg-blue-500/12 dark:text-blue-200",
    icon: Info,
  },
};

export function AlertBanner({
  variant = "info",
  title,
  children,
  action,
  className,
}: {
  variant?: AlertVariant;
  title?: string;
  children: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}) {
  const { container, icon: Icon } = ALERT_STYLES[variant];
  return (
    <div
      role={variant === "error" || variant === "warning" ? "alert" : "status"}
      className={cn(
        "flex flex-col gap-2 rounded-xl border px-4 py-3 text-sm sm:flex-row sm:items-center sm:justify-between",
        container,
        className
      )}
    >
      <div className="flex items-start gap-2.5">
        <Icon aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
        <div className="space-y-0.5 leading-relaxed">
          {title && <div className="font-semibold">{title}</div>}
          <div className="text-xs sm:text-sm">{children}</div>
        </div>
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}
