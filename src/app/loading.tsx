import { ShieldCheck } from "lucide-react";

export default function GlobalLoading() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex min-h-[70vh] flex-col items-center justify-center bg-secondary/40 bg-hero-mesh px-6 py-16"
    >
      <div className="flex flex-col items-center text-center animate-fade-up">
        <div className="relative flex items-center justify-center">
          <span
            aria-hidden="true"
            className="animate-splash-ring absolute h-12 w-12 rounded-2xl border border-navy-400/40"
          />
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-navy-700 to-navy-900 text-white shadow-card">
            <ShieldCheck className="h-6 w-6" aria-hidden="true" />
          </div>
        </div>
        <div className="mt-5 h-1.5 w-40 overflow-hidden rounded-full bg-navy-100">
          <div className="animate-loading-indeterminate h-full w-2/5 rounded-full bg-gradient-to-r from-navy-600 to-navy-900" />
        </div>
        <p className="mt-3 text-xs font-medium text-muted-foreground">
          Memuat halaman...
        </p>
      </div>
    </div>
  );
}
