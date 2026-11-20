"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { AlertCircle, Eye, EyeOff, Lock, ShieldAlert } from "lucide-react";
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
import {
  adminLoginSchema,
  type AdminLoginValues,
} from "@/lib/validators/admin-auth";

interface AdminLoginFormProps {
  supabaseConfigured: boolean;
  reason?: string;
}

export function AdminLoginForm({
  supabaseConfigured,
  reason,
}: AdminLoginFormProps) {
  const router = useRouter();
  const [submitError, setSubmitError] = React.useState<string | null>(null);
  const [showPassword, setShowPassword] = React.useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<AdminLoginValues>({
    resolver: zodResolver(adminLoginSchema),
    defaultValues: {
      email: "",
      password: "",
    },
  });

  const onSubmit = async (values: AdminLoginValues) => {
    if (!supabaseConfigured) return;
    setSubmitError(null);

    try {
      const response = await fetch("/api/admin/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      });

      const data = (await response.json()) as { error?: string };
      if (!response.ok) {
        setSubmitError(data.error ?? "Gagal masuk sebagai administrator.");
        return;
      }

      router.push("/admin");
      router.refresh();
    } catch {
      setSubmitError("Terjadi gangguan jaringan saat menghubungi server.");
    }
  };

  return (
    <Card className="w-full max-w-md">
      <CardHeader className="border-b border-border/70 pb-5">
        <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-lg bg-navy-50 text-navy-800">
          <Lock className="h-5 w-5" />
        </div>
        <CardTitle className="text-xl text-navy-900">
          Masuk Administrator
        </CardTitle>
        <CardDescription>
          Akses terbatas bagi administrator internal yang terdaftar. Tidak
          tersedia pendaftaran akun publik.
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-5 pt-6">
        {!supabaseConfigured ? (
          <div
            role="status"
            className="flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50 p-3.5 text-xs leading-relaxed text-amber-950"
          >
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
            <div>
              <p className="font-semibold">Supabase Belum Dikonfigurasi</p>
              <p className="mt-1 text-amber-900/90">
                Fondasi autentikasi administrator telah disiapkan, namun
                variabel lingkungan Supabase belum terhubung. Tidak ada mode
                login simulasi demi menjaga keamanan.
              </p>
            </div>
          </div>
        ) : null}

        {reason === "forbidden" ? (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 p-3.5 text-xs leading-relaxed text-red-900"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-700" />
            <span>
              Akun yang digunakan tidak memiliki profil administrator terdaftar.
            </span>
          </div>
        ) : null}

        <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="admin-email">Email Administrator</Label>
            <Input
              id="admin-email"
              type="email"
              autoComplete="email"
              disabled={!supabaseConfigured || isSubmitting}
              placeholder="admin@perusahaan.com"
              aria-invalid={Boolean(errors.email)}
              {...register("email")}
            />
            {errors.email ? (
              <p role="alert" className="text-xs font-medium text-destructive">
                {errors.email.message}
              </p>
            ) : null}
          </div>

          <div className="space-y-2">
            <Label htmlFor="admin-password">Kata Sandi</Label>
            <div className="relative">
              <Input
                id="admin-password"
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                disabled={!supabaseConfigured || isSubmitting}
                placeholder="••••••••"
                aria-invalid={Boolean(errors.password)}
                className="pr-10"
                {...register("password")}
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                disabled={!supabaseConfigured || isSubmitting}
                aria-label={
                  showPassword
                    ? "Sembunyikan kata sandi"
                    : "Tampilkan kata sandi"
                }
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
              </button>
            </div>
            {errors.password ? (
              <p role="alert" className="text-xs font-medium text-destructive">
                {errors.password.message}
              </p>
            ) : null}
          </div>

          {submitError ? (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-900"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-700" />
              <span>{submitError}</span>
            </div>
          ) : null}

          <Button
            type="submit"
            size="lg"
            disabled={!supabaseConfigured || isSubmitting}
            className="w-full"
          >
            {isSubmitting ? "Memverifikasi..." : "Masuk ke Dashboard"}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
