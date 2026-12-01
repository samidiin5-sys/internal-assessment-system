import Link from "next/link";
import {
  ArrowRight,
  BookOpenCheck,
  CheckCircle2,
  ClipboardEdit,
  Clock,
  Lock,
  RotateCcw,
  ShieldCheck,
  UserCheck,
} from "lucide-react";
import { BrandLogo } from "@/components/shared/brand-logo";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { getPlatformBranding } from "@/lib/services/platform-settings";

export const dynamic = "force-dynamic";

const JOURNEY_STEPS = [
  {
    step: "01",
    icon: UserCheck,
    title: "Data Diri",
    subtitle: "Isi identitas & jabatan",
  },
  {
    step: "02",
    icon: BookOpenCheck,
    title: "Panduan",
    subtitle: "Pahami aturan tes",
  },
  {
    step: "03",
    icon: ClipboardEdit,
    title: "Pengerjaan",
    subtitle: "Autosave otomatis",
  },
  {
    step: "04",
    icon: CheckCircle2,
    title: "Selesai",
    subtitle: "Terkirim aman ke HRD",
  },
] as const;

const CORE_ASSURANCES = [
  {
    icon: ShieldCheck,
    title: "Pengerjaan Mudah & Terpandu",
    description:
      "Dapat diakses langsung melalui tautan resmi perusahaan tanpa perlu membuat akun, lengkap dengan panduan sebelum memulai.",
  },
  {
    icon: Clock,
    title: "Penyimpanan Progres Otomatis",
    description:
      "Jawaban disimpan secara berkala sehingga Anda dapat melanjutkan tes yang tertunda secara otomatis pada browser yang sama.",
  },
  {
    icon: Lock,
    title: "Privasi & Kerahasiaan Terjaga",
    description:
      "Seluruh jawaban hanya dapat ditinjau oleh pihak HRD atau administrator berwenang dan tidak ditampilkan secara publik.",
  },
] as const;

export default async function LandingPage() {
  const branding = await getPlatformBranding();

  return (
    <div className="bg-background">
      {/* Hero Section */}
      <section className="relative overflow-hidden border-b border-border/80 bg-secondary/45 bg-hero-mesh">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-dot-pattern opacity-60 [mask-image:radial-gradient(ellipse_at_center,black_45%,transparent_80%)]"
        />

        <div className="container relative py-14 sm:py-20 lg:py-24">
          <div className="mx-auto max-w-2xl text-center">
            <div className="mb-6 flex justify-center animate-fade-up">
              <div className="inline-flex flex-col items-center gap-3">
                <BrandLogo
                  name={branding.platformName}
                  logoUrl={branding.logoUrl}
                  className="justify-center"
                />
                <Badge
                  variant="secondary"
                  className="gap-2 border-navy-200/90 bg-white/90 px-3.5 py-1 text-xs font-medium text-navy-800 shadow-subtle backdrop-blur-sm"
                >
                  <span
                    className="h-1.5 w-1.5 rounded-full bg-navy-600"
                    aria-hidden="true"
                  />
                  Employee Assessment Portal
                </Badge>
              </div>
            </div>

            <h1 className="animate-fade-up-delay-1 bg-gradient-to-b from-navy-950 via-navy-900 to-navy-700 bg-clip-text text-3xl font-bold tracking-tight text-transparent sm:text-4xl lg:text-[2.75rem] lg:leading-[1.15]">
              Kenali Gaya Kerja dan Karakteristik Diri Anda
            </h1>

            <p className="animate-fade-up-delay-1 mx-auto mt-5 max-w-xl text-sm leading-relaxed text-muted-foreground sm:text-base">
              Selamat datang di platform assessment internal perusahaan. Silakan
              ikuti rangkaian assessment secara tenang, jujur, dan sesuai
              petunjuk yang tersedia.
            </p>

            <div className="animate-fade-up-delay-2 mt-9 flex flex-col items-center justify-center gap-3 sm:flex-row sm:gap-4">
              <Button
                asChild
                size="lg"
                className="group h-12 w-full px-6 text-sm font-semibold sm:w-auto sm:min-w-[225px]"
              >
                <Link href="/assessment/identity">
                  Mulai Assessment
                  <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-1" />
                </Link>
              </Button>

              <Button
                asChild
                variant="outline"
                size="lg"
                className="group h-12 w-full bg-white/95 px-6 text-sm font-medium sm:w-auto sm:min-w-[225px]"
              >
                <Link href="/assessment/resume">
                  <RotateCcw className="h-4 w-4 transition-transform duration-300 group-hover:-rotate-45" />
                  Lanjutkan Tes Sebelumnya
                </Link>
              </Button>
            </div>
          </div>

          {/* Alur Singkat Pengerjaan */}
          <div className="mx-auto mt-12 max-w-4xl animate-fade-up-delay-3">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {JOURNEY_STEPS.map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.step}
                    className="group relative flex flex-col items-start gap-2 rounded-xl border border-border/80 bg-white/85 p-3.5 shadow-subtle backdrop-blur-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-navy-200 hover:bg-white hover:shadow-card sm:p-4"
                  >
                    <div className="flex w-full items-center justify-between">
                      <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-navy-50 text-navy-800 transition-colors duration-200 group-hover:bg-navy-800 group-hover:text-white">
                        <Icon className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <span className="text-[11px] font-bold tabular-nums tracking-wider text-navy-300 transition-colors group-hover:text-navy-600">
                        {item.step}
                      </span>
                    </div>
                    <div>
                      <p className="text-xs font-semibold text-navy-900 sm:text-sm">
                        {item.title}
                      </p>
                      <p className="mt-0.5 text-[11px] leading-snug text-muted-foreground">
                        {item.subtitle}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* Ringkasan Kemudahan, Penyimpanan Progres & Privasi */}
      <section className="container py-12 sm:py-16">
        <div className="mx-auto mb-8 max-w-2xl text-center">
          <p className="text-xs font-semibold uppercase tracking-widest text-navy-600">
            Standar Pelaksanaan
          </p>
          <h2 className="mt-1.5 text-xl font-semibold tracking-tight text-navy-900 sm:text-2xl">
            Dirancang Nyaman, Aman, dan Terstruktur
          </h2>
        </div>

        <div className="mx-auto grid max-w-5xl gap-5 md:grid-cols-3 animate-fade-up-delay-3">
          {CORE_ASSURANCES.map((item) => {
            const Icon = item.icon;
            return (
              <Card
                key={item.title}
                className="group relative overflow-hidden border-border/80 bg-white transition-all duration-200 hover:-translate-y-1 hover:border-navy-200 hover:shadow-elevated"
              >
                <div
                  aria-hidden="true"
                  className="h-1 w-full bg-gradient-to-r from-navy-800 via-navy-600 to-navy-400 opacity-80 transition-opacity duration-200 group-hover:opacity-100"
                />
                <CardHeader className="pb-2.5">
                  <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-navy-50 text-navy-800 ring-1 ring-navy-100 transition-all duration-200 group-hover:scale-105 group-hover:bg-navy-800 group-hover:text-white group-hover:shadow-subtle">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <CardTitle className="text-base text-navy-900">
                    {item.title}
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <CardDescription className="text-sm leading-relaxed">
                    {item.description}
                  </CardDescription>
                </CardContent>
              </Card>
            );
          })}
        </div>
      </section>
    </div>
  );
}
