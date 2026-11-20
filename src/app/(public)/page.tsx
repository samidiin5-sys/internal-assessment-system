import Link from "next/link";
import { ArrowRight, Clock, Lock, RotateCcw, ShieldCheck } from "lucide-react";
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
      <section className="border-b border-border/80 bg-secondary/50">
        <div className="container py-14 sm:py-20 lg:py-24">
          <div className="mx-auto max-w-2xl text-center">
            <div className="mb-6 flex justify-center">
              <div className="inline-flex flex-col items-center gap-3">
                <BrandLogo
                  name={branding.platformName}
                  logoUrl={branding.logoUrl}
                  className="justify-center"
                />
                <Badge
                  variant="secondary"
                  className="border-navy-200 bg-navy-50 px-3 py-1 text-xs font-medium text-navy-800"
                >
                  Employee Assessment
                </Badge>
              </div>
            </div>

            <h1 className="text-3xl font-semibold tracking-tight text-navy-900 sm:text-4xl lg:text-[2.65rem] lg:leading-[1.16]">
              Kenali Gaya Kerja dan Karakteristik Diri Anda
            </h1>

            <p className="mx-auto mt-5 max-w-xl text-sm leading-relaxed text-muted-foreground sm:text-base">
              Selamat datang di platform assessment internal perusahaan. Silakan
              ikuti rangkaian assessment sesuai petunjuk yang tersedia.
            </p>

            <div className="mt-9 flex flex-col items-center justify-center gap-3 sm:flex-row sm:gap-4">
              <Button
                asChild
                size="lg"
                className="h-11 w-full sm:w-auto sm:min-w-[215px]"
              >
                <Link href="/assessment/identity">
                  Mulai Assessment
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </Button>

              <Button
                asChild
                variant="outline"
                size="lg"
                className="h-11 w-full bg-white sm:w-auto sm:min-w-[215px]"
              >
                <Link href="/assessment/resume">
                  <RotateCcw className="h-4 w-4" />
                  Lanjutkan Tes Sebelumnya
                </Link>
              </Button>
            </div>
          </div>
        </div>
      </section>

      {/* Ringkasan Kemudahan, Penyimpanan Progres & Privasi */}
      <section className="container py-12 sm:py-16">
        <div className="mx-auto grid max-w-5xl gap-5 md:grid-cols-3">
          {CORE_ASSURANCES.map((item) => {
            const Icon = item.icon;
            return (
              <Card
                key={item.title}
                className="border-border/80 bg-white transition-shadow duration-200 hover:shadow-elevated"
              >
                <CardHeader className="pb-2.5">
                  <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-lg bg-navy-50 text-navy-800">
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
