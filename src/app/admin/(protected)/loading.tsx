import { ShieldCheck } from "lucide-react";

export default function AdminSectionLoading() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex min-h-[60vh] flex-col items-center justify-center px-4 py-16"
    >
      <div className="flex flex-col items-center text-center animate-fade-up">
        <div className="relative flex items-center justify-center">
          <span
            aria-hidden="true"
            className="animate-splash-ring absolute h-11 w-11 rounded-xl border border-navy-400/40"
          />
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-navy-700 to-navy-900 text-white shadow-card">
            <ShieldCheck className="h-5 w-5" aria-hidden="true" />
          </div>
        </div>
        <div className="mt-4 h-1.5 w-36 overflow-hidden rounded-full bg-navy-100">
          <div className="animate-loading-indeterminate h-full w-2/5 rounded-full bg-gradient-to-r from-navy-600 to-navy-900" />
        </div>
        <p className="mt-2.5 text-xs font-medium text-muted-foreground">
          Memuat data dashboard...
        </p>
      </div>
    </div>
  );
}
