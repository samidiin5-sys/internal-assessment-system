"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { AlertCircle, ArrowRight, Calendar } from "lucide-react";
import { AssessmentShell } from "@/components/participant/assessment-shell";
import { EmptyState } from "@/components/shared/state-feedback";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useParticipantSession } from "@/lib/state/participant-session-context";
import {
  participantIdentitySchema,
  type ParticipantIdentityFormValues,
} from "@/lib/validators/participant";
import { cn } from "@/lib/utils";
import type { GenderOption } from "@/types/assessment";

interface IdentityFormProps {
  /** Authoritative server business date YYYY-MM-DD (Asia/Jakarta) */
  serverTestDate: string;
  formattedTestDateLabel: string;
  activeAssessmentsCount: number;
}

const GENDER_OPTIONS: { value: GenderOption; label: string }[] = [
  { value: "Laki-laki", label: "Laki-laki" },
  { value: "Perempuan", label: "Perempuan" },
];

function createClientIdempotencyKey(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `reg_${Date.now()}_${Math.random().toString(36).slice(2, 12)}`;
}

export function IdentityForm({
  serverTestDate,
  formattedTestDateLabel,
  activeAssessmentsCount,
}: IdentityFormProps) {
  const router = useRouter();
  const { registerParticipant } = useParticipantSession();
  const [submitError, setSubmitError] = React.useState<string | null>(null);
  const idempotencyKeyRef = React.useRef<string>(createClientIdempotencyKey());

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<ParticipantIdentityFormValues>({
    resolver: zodResolver(participantIdentitySchema),
    mode: "onBlur",
    defaultValues: {
      fullName: "",
      age: undefined as unknown as number,
      gender: undefined as unknown as GenderOption,
      jobPosition: "",
      testDate: serverTestDate,
    },
  });

  const selectedGender = watch("gender");

  if (activeAssessmentsCount === 0) {
    return (
      <AssessmentShell currentStep="identity" maxWidthClassName="max-w-2xl">
        <EmptyState
          title="Belum Ada Assessment Aktif"
          description="Saat ini belum ada rangkaian assessment yang aktif dan dipublikasikan oleh administrator perusahaan. Silakan hubungi tim HRD untuk informasi lebih lanjut."
          action={
            <Button asChild variant="outline">
              <Link href="/">Kembali ke Beranda</Link>
            </Button>
          }
        />
      </AssessmentShell>
    );
  }

  const onSubmit = async (values: ParticipantIdentityFormValues) => {
    setSubmitError(null);

    const result = await registerParticipant(
      {
        fullName: values.fullName,
        age: values.age,
        gender: values.gender,
        jobPosition: values.jobPosition,
      },
      idempotencyKeyRef.current,
    );

    if (!result.ok) {
      setSubmitError(
        result.error ?? "Gagal memproses data diri peserta. Silakan coba lagi.",
      );
      return;
    }

    router.push(result.targetPath ?? "/assessment/instructions");
  };

  return (
    <AssessmentShell currentStep="identity" maxWidthClassName="max-w-2xl">
      <Card>
        <CardHeader className="border-b border-border/70 pb-5">
          <CardTitle className="text-xl text-navy-900">
            Data Diri Peserta
          </CardTitle>
          <CardDescription>
            Lengkapi lima informasi berikut secara akurat sebelum membaca
            panduan dan memulai rangkaian assessment.
          </CardDescription>
        </CardHeader>

        <CardContent className="pt-6">
          <form
            onSubmit={handleSubmit(onSubmit)}
            noValidate
            className="space-y-5"
          >
            {/* 1. Nama Lengkap */}
            <div className="space-y-2">
              <Label htmlFor="fullName">
                Nama Lengkap <span className="text-destructive">*</span>
              </Label>
              <Input
                id="fullName"
                type="text"
                autoComplete="name"
                disabled={isSubmitting}
                placeholder="Masukkan nama lengkap sesuai identitas"
                aria-invalid={Boolean(errors.fullName)}
                aria-describedby={
                  errors.fullName ? "fullName-error" : undefined
                }
                {...register("fullName")}
              />
              {errors.fullName ? (
                <p
                  id="fullName-error"
                  role="alert"
                  className="text-xs font-medium text-destructive"
                >
                  {errors.fullName.message}
                </p>
              ) : null}
            </div>

            {/* 2. Usia & 3. Jenis Kelamin */}
            <div className="grid gap-5 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="age">
                  Usia (Tahun) <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="age"
                  type="number"
                  inputMode="numeric"
                  min={17}
                  max={75}
                  disabled={isSubmitting}
                  placeholder="Contoh: 28"
                  aria-invalid={Boolean(errors.age)}
                  aria-describedby={errors.age ? "age-error" : undefined}
                  {...register("age", {
                    setValueAs: (val: string) =>
                      val === "" ? undefined : Number(val),
                  })}
                />
                {errors.age ? (
                  <p
                    id="age-error"
                    role="alert"
                    className="text-xs font-medium text-destructive"
                  >
                    {errors.age.message}
                  </p>
                ) : null}
              </div>

              <div className="space-y-2">
                <Label id="gender-label">
                  Jenis Kelamin <span className="text-destructive">*</span>
                </Label>
                <div
                  role="radiogroup"
                  aria-labelledby="gender-label"
                  aria-invalid={Boolean(errors.gender)}
                  aria-describedby={errors.gender ? "gender-error" : undefined}
                  className="grid grid-cols-2 gap-2.5"
                >
                  {GENDER_OPTIONS.map((option) => {
                    const isSelected = selectedGender === option.value;
                    return (
                      <button
                        key={option.value}
                        type="button"
                        role="radio"
                        disabled={isSubmitting}
                        aria-checked={isSelected}
                        onClick={() =>
                          setValue("gender", option.value, {
                            shouldValidate: true,
                            shouldDirty: true,
                          })
                        }
                        className={cn(
                          "flex h-10 items-center justify-center rounded-md border px-3 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 disabled:opacity-50",
                          isSelected
                            ? "border-primary bg-navy-50 text-navy-900 shadow-subtle"
                            : "border-input bg-white text-foreground hover:bg-secondary/60",
                        )}
                      >
                        {option.label}
                      </button>
                    );
                  })}
                </div>
                {errors.gender ? (
                  <p
                    id="gender-error"
                    role="alert"
                    className="text-xs font-medium text-destructive"
                  >
                    {errors.gender.message}
                  </p>
                ) : null}
              </div>
            </div>

            {/* 4. Jabatan */}
            <div className="space-y-2">
              <Label htmlFor="jobPosition">
                Jabatan <span className="text-destructive">*</span>
              </Label>
              <Input
                id="jobPosition"
                type="text"
                autoComplete="organization-title"
                disabled={isSubmitting}
                placeholder="Contoh: Outlet Manager, Supervisor Operasional, Staff HR"
                aria-invalid={Boolean(errors.jobPosition)}
                aria-describedby={
                  errors.jobPosition ? "jobPosition-error" : undefined
                }
                {...register("jobPosition")}
              />
              {errors.jobPosition ? (
                <p
                  id="jobPosition-error"
                  role="alert"
                  className="text-xs font-medium text-destructive"
                >
                  {errors.jobPosition.message}
                </p>
              ) : null}
            </div>

            {/* 5. Tanggal Tes (Read-only, Server Asia/Jakarta) */}
            <div className="space-y-2">
              <Label htmlFor="testDateDisplay">Tanggal Tes</Label>
              <div className="relative">
                <Calendar
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                  aria-hidden="true"
                />
                <Input
                  id="testDateDisplay"
                  type="text"
                  readOnly
                  value={`${formattedTestDateLabel} (WIB / Asia/Jakarta)`}
                  aria-describedby="testDate-hint"
                  className="cursor-default bg-secondary/70 pl-9 text-foreground/90"
                />
                <input type="hidden" {...register("testDate")} />
              </div>
              <p id="testDate-hint" className="text-xs text-muted-foreground">
                Tanggal tes ditetapkan secara otomatis oleh server mengikuti
                zona waktu Asia/Jakarta.
              </p>
            </div>

            {submitError ? (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50/90 px-3.5 py-3 text-xs leading-relaxed text-red-900"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-700" />
                <span>{submitError}</span>
              </div>
            ) : null}

            <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:items-center sm:justify-between">
              <Button
                type="button"
                variant="outline"
                disabled={isSubmitting}
                onClick={() => router.push("/")}
              >
                Kembali ke Beranda
              </Button>
              <Button
                type="submit"
                size="lg"
                disabled={isSubmitting}
                className="w-full sm:w-auto sm:min-w-[180px]"
              >
                {isSubmitting ? "Menyimpan..." : "Lanjutkan"}
                <ArrowRight className="h-4 w-4" />
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </AssessmentShell>
  );
}
