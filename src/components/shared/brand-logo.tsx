import { ShieldCheck } from "lucide-react";
import { cn } from "@/lib/utils";

interface BrandLogoProps {
  name: string;
  logoUrl?: string | null;
  className?: string;
  variant?: "default" | "light";
}

/**
 * Displays the configured platform logo and name.
 * Supports both light surfaces ("default") and dark navy surfaces ("light").
 */
export function BrandLogo({
  name,
  logoUrl,
  className,
  variant = "default",
}: BrandLogoProps) {
  const isLight = variant === "light";

  return (
    <div className={cn("inline-flex items-center gap-3", className)}>
      {logoUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={logoUrl}
          alt={`${name} logo`}
          className={cn(
            "h-9 w-9 shrink-0 rounded-xl object-contain p-1 transition-transform duration-200 group-hover:scale-105",
            isLight
              ? "border border-white/15 bg-white shadow-sm"
              : "border border-border/80 bg-white shadow-subtle",
          )}
        />
      ) : (
        <div
          aria-hidden="true"
          className={cn(
            "flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition-transform duration-200 group-hover:scale-105",
            isLight
              ? "bg-white/15 text-white ring-1 ring-white/20 backdrop-blur-sm"
              : "bg-gradient-to-br from-navy-700 to-navy-900 text-primary-foreground shadow-subtle",
          )}
        >
          <ShieldCheck className="h-5 w-5" />
        </div>
      )}
      <div className="flex min-w-0 flex-col">
        <span
          className={cn(
            "truncate text-sm font-semibold tracking-tight sm:text-base",
            isLight ? "text-white" : "text-foreground",
          )}
        >
          {name}
        </span>
        <span
          className={cn(
            "truncate text-[11px] font-medium",
            isLight ? "text-navy-200/80" : "text-muted-foreground",
          )}
        >
          Internal Assessment Portal
        </span>
      </div>
    </div>
  );
}
