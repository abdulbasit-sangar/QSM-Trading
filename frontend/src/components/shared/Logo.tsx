import { cn } from "@/lib/utils";

interface LogoProps {
  variant?: "dark" | "light";
  compact?: boolean;
  className?: string;
}

export function Logo({ variant = "dark", compact = false, className }: LogoProps) {
  return (
    <div className={cn("flex items-center gap-3", className)}>
      <div
        aria-hidden="true"
        className={cn(
          "flex h-10 w-10 shrink-0 items-center justify-center rounded-control text-base font-bold",
          variant === "light" ? "bg-mint text-forest" : "bg-forest text-mint",
        )}
      >
        Q
      </div>
      {!compact && (
        <div className="leading-tight">
          <p
            className={cn(
              "text-base font-bold tracking-tight",
              variant === "light" ? "text-white" : "text-forest",
            )}
          >
            QSM Trading
          </p>
          <p className={cn("text-xs", variant === "light" ? "text-mint/80" : "text-secondary")}>
            Inventory &amp; Accounting
          </p>
        </div>
      )}
    </div>
  );
}
