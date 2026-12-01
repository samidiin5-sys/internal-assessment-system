"use client";

import * as React from "react";
import { usePathname } from "next/navigation";
import { ShieldCheck } from "lucide-react";
import { cn } from "@/lib/utils";

interface PageSplashLoaderProps {
  platformName: string;
  children: React.ReactNode;
}

type SplashPhase = "showing" | "exiting" | "done";

/**
 * Branded Deep Navy splash loader synchronized with a soft shade/blur reveal:
 * 1. Holds page elements hidden while the blue splash screen plays.
 * 2. Begins fading the blue splash out smoothly.
 * 3. Triggers staggered shade-in reveal across the page right after the splash starts clearing.
 */
export function PageSplashLoader({
  platformName,
  children,
}: PageSplashLoaderProps) {
  const pathname = usePathname();
  const isFirstRenderRef = React.useRef(true);

  const [phase, setPhase] = React.useState<SplashPhase>("showing");
  const [revealReady, setRevealReady] = React.useState(false);
  const [isInitialLoad, setIsInitialLoad] = React.useState(true);
  const [transitionKey, setTransitionKey] = React.useState(0);

  React.useEffect(() => {
    const prefersReducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (prefersReducedMotion) {
      isFirstRenderRef.current = false;
      setPhase("done");
      setRevealReady(true);
      return;
    }

    const initial = isFirstRenderRef.current;
    isFirstRenderRef.current = false;

    setIsInitialLoad(initial);
    setPhase("showing");
    setRevealReady(false);
    setTransitionKey((prev) => prev + 1);

    // 1) Splash holds cleanly while progress bar completes
    const holdMs = initial ? 750 : 380;
    // 2) Shortly after splash starts fading out, release page elements so they bloom from shade -> clear
    const revealOffsetMs = initial ? 180 : 120;
    // 3) Remove splash from DOM after fade finishes
    const exitDurationMs = initial ? 500 : 350;

    const exitTimer = window.setTimeout(() => {
      setPhase("exiting");
    }, holdMs);

    const revealTimer = window.setTimeout(() => {
      setRevealReady(true);
    }, holdMs + revealOffsetMs);

    const doneTimer = window.setTimeout(() => {
      setPhase("done");
    }, holdMs + exitDurationMs);

    return () => {
      window.clearTimeout(exitTimer);
      window.clearTimeout(revealTimer);
      window.clearTimeout(doneTimer);
    };
  }, [pathname]);

  return (
    <>
      {phase !== "done" ? (
        <div
          role="status"
          aria-live="polite"
          aria-label="Memuat halaman"
          className={cn(
            "fixed inset-0 z-[100] flex flex-col items-center justify-center overflow-hidden bg-gradient-to-br from-navy-950 via-navy-900 to-navy-800 px-6 text-white transition-all ease-out",
            isInitialLoad ? "duration-500" : "duration-300",
            phase === "exiting"
              ? "pointer-events-none scale-[1.03] opacity-0"
              : "scale-100 opacity-100",
          )}
        >
          {/* Subtle architectural grid & ambient glow */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-dot-pattern-dark opacity-45"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute h-72 w-72 rounded-full bg-navy-400/20 blur-3xl"
          />

          {/* Center Emblem + Brand + Progress */}
          <div
            key={transitionKey}
            className="relative z-10 flex flex-col items-center text-center"
          >
            <div className="relative flex items-center justify-center">
              <span
                aria-hidden="true"
                className="animate-splash-ring absolute h-16 w-16 rounded-2xl border border-white/30"
              />
              <div className="animate-scale-in flex h-16 w-16 items-center justify-center rounded-2xl border border-white/20 bg-white/10 text-white shadow-elevated backdrop-blur-md">
                <ShieldCheck className="h-8 w-8" aria-hidden="true" />
              </div>
            </div>

            <div className="mt-5 space-y-1">
              <p className="text-lg font-semibold tracking-tight text-white sm:text-xl">
                {platformName}
              </p>
              <p className="text-xs font-medium uppercase tracking-wider text-navy-200/80">
                Internal Assessment Portal
              </p>
            </div>

            {/* Smooth animated progress bar */}
            <div className="mt-7 w-52 sm:w-60">
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/15 p-[1px]">
                <div
                  className={cn(
                    "h-full rounded-full bg-gradient-to-r from-navy-200 via-white to-sky-200",
                    isInitialLoad
                      ? "animate-splash-progress"
                      : "animate-splash-progress-fast",
                  )}
                />
              </div>
              <p className="mt-2.5 text-[11px] font-medium text-navy-200/75">
                {isInitialLoad
                  ? "Menyiapkan tampilan..."
                  : "Membuka halaman..."}
              </p>
            </div>
          </div>
        </div>
      ) : null}

      {/* Page tree waits in soft-hidden state, then cascades into view once splash fades */}
      <div
        data-page-reveal={revealReady ? "visible" : "hidden"}
        className="min-h-screen"
      >
        {children}
      </div>
    </>
  );
}
