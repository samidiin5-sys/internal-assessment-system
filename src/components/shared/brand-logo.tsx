import { ShieldCheck } from "lucide-react";
import { cn } from "@/lib/utils";

interface BrandLogoProps {
  name: string;
  logoUrl?: string | null;
  className?: string;
}

/**
 * Displays the configured platform logo and name.
 * In Phase 3, logoUrl and name will be hydrated from Supabase platform_settings.
 */
export function BrandLogo({ name, logoUrl, className }: BrandLogoProps) {
  return (
    <div className={cn("inline-flex items-center gap-3", className)}>
      {logoUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={logoUrl}
          alt={`${name} logo`}
          className="h-9 w-9 rounded-lg border border-border object-contain bg-white p-1"
        />
      ) : (
        <div
          aria-hidden="true"
          className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-subtle"
        >
          <ShieldCheck className="h-5 w-5" />
        </div>
      )}
      <div className="flex flex-col">
        <span className="text-sm font-semibold tracking-tight text-foreground sm:text-base">
          {name}
        </span>
        <span className="text-xs text-muted-foreground">
          Internal Assessment Portal
        </span>
      </div>
    </div>
  );
}
