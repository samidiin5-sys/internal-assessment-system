"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  CheckCircle2,
  ImageIcon,
  Save,
  Trash2,
  Upload,
} from "lucide-react";
import { BrandLogo } from "@/components/shared/brand-logo";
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
import { Separator } from "@/components/ui/separator";
import type { PlatformBranding } from "@/lib/services/platform-settings";

interface SettingsFormProps {
  initialBranding: PlatformBranding;
}

const MAX_LOGO_BYTES = 2 * 1024 * 1024;
const ALLOWED_MIME = new Set(["image/png", "image/jpeg", "image/webp"]);

export function SettingsForm({ initialBranding }: SettingsFormProps) {
  const router = useRouter();
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  const [branding, setBranding] =
    React.useState<PlatformBranding>(initialBranding);
  const [platformName, setPlatformName] = React.useState(
    initialBranding.platformName,
  );
  const [selectedFile, setSelectedFile] = React.useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = React.useState<string | null>(null);

  const [savingName, setSavingName] = React.useState(false);
  const [uploadingLogo, setUploadingLogo] = React.useState(false);
  const [deletingLogo, setDeletingLogo] = React.useState(false);
  const [feedback, setFeedback] = React.useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  React.useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const handleSaveName = async (event: React.FormEvent) => {
    event.preventDefault();
    setFeedback(null);
    setSavingName(true);

    try {
      const res = await fetch("/api/admin/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ platform_name: platformName }),
      });

      const data = (await res.json()) as {
        error?: string;
        branding?: PlatformBranding;
      };
      if (!res.ok || !data.branding) {
        setFeedback({
          type: "error",
          message: data.error ?? "Gagal memperbarui nama platform.",
        });
        return;
      }

      setBranding(data.branding);
      setPlatformName(data.branding.platformName);
      setFeedback({
        type: "success",
        message: "Nama platform berhasil diperbarui.",
      });
      router.refresh();
    } catch {
      setFeedback({
        type: "error",
        message: "Gangguan jaringan saat menyimpan nama platform.",
      });
    } finally {
      setSavingName(false);
    }
  };

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    setFeedback(null);
    const file = event.target.files?.[0];
    if (!file) {
      setSelectedFile(null);
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      setPreviewUrl(null);
      return;
    }

    if (!ALLOWED_MIME.has(file.type)) {
      setFeedback({
        type: "error",
        message:
          "Format gambar tidak didukung. Pilih file PNG, JPG/JPEG, atau WEBP (SVG tidak diizinkan).",
      });
      event.target.value = "";
      return;
    }

    if (file.size > MAX_LOGO_BYTES) {
      setFeedback({
        type: "error",
        message: "Ukuran file logo maksimal 2 MB.",
      });
      event.target.value = "";
      return;
    }

    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setSelectedFile(file);
    setPreviewUrl(URL.createObjectURL(file));
  };

  const handleUploadLogo = async () => {
    if (!selectedFile) return;
    setFeedback(null);
    setUploadingLogo(true);

    try {
      const formData = new FormData();
      formData.append("file", selectedFile);

      const res = await fetch("/api/admin/settings/logo", {
        method: "POST",
        body: formData,
      });

      const data = (await res.json()) as {
        error?: string;
        branding?: PlatformBranding;
      };
      if (!res.ok || !data.branding) {
        setFeedback({
          type: "error",
          message: data.error ?? "Gagal mengunggah logo ke Supabase Storage.",
        });
        return;
      }

      setBranding(data.branding);
      setSelectedFile(null);
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      setPreviewUrl(null);
      if (fileInputRef.current) fileInputRef.current.value = "";

      setFeedback({
        type: "success",
        message:
          "Logo platform berhasil diunggah ke Supabase Storage dan logo lama telah dibersihkan.",
      });
      router.refresh();
    } catch {
      setFeedback({
        type: "error",
        message: "Gangguan jaringan saat mengunggah logo.",
      });
    } finally {
      setUploadingLogo(false);
    }
  };

  const handleDeleteLogo = async () => {
    if (!branding.logoPath) return;
    setFeedback(null);
    setDeletingLogo(true);

    try {
      const res = await fetch("/api/admin/settings/logo", {
        method: "DELETE",
      });
      const data = (await res.json()) as {
        error?: string;
        branding?: PlatformBranding;
      };
      if (!res.ok || !data.branding) {
        setFeedback({
          type: "error",
          message: data.error ?? "Gagal menghapus logo.",
        });
        return;
      }

      setBranding(data.branding);
      setFeedback({
        type: "success",
        message: "Logo platform berhasil dihapus dan kembali ke ikon bawaan.",
      });
      router.refresh();
    } catch {
      setFeedback({
        type: "error",
        message: "Gangguan jaringan saat menghapus logo.",
      });
    } finally {
      setDeletingLogo(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-navy-900">
          Pengaturan Platform
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Administrator hanya dapat mengubah nama platform dan logo perusahaan.
          Warna, tipografi, dan tata letak website tetap konsisten mengikuti
          standar korporat.
        </p>
      </div>

      {feedback ? (
        <div
          role={feedback.type === "error" ? "alert" : "status"}
          className={
            feedback.type === "error"
              ? "flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900"
              : "flex items-start gap-2.5 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900"
          }
        >
          {feedback.type === "error" ? (
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-700" />
          ) : (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
          )}
          <span>{feedback.message}</span>
        </div>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Platform Name Card */}
        <Card>
          <CardHeader className="border-b border-border/70 pb-4">
            <CardTitle className="text-base text-navy-900">
              Nama Platform
            </CardTitle>
            <CardDescription>
              Ditampilkan pada header halaman peserta, halaman login, dan
              dashboard administrator.
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-5">
            <form onSubmit={handleSaveName} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="platform-name">Nama Platform</Label>
                <Input
                  id="platform-name"
                  required
                  minLength={2}
                  maxLength={120}
                  value={platformName}
                  onChange={(e) => setPlatformName(e.target.value)}
                  placeholder="Internal Psychotest Platform"
                />
              </div>

              <div className="rounded-lg border border-border bg-secondary/40 p-4">
                <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Pratinjau Header
                </p>
                <BrandLogo
                  name={platformName.trim() || branding.platformName}
                  logoUrl={previewUrl ?? branding.logoUrl}
                />
              </div>

              <Button type="submit" disabled={savingName}>
                <Save className="h-4 w-4" />
                {savingName ? "Menyimpan..." : "Simpan Nama Platform"}
              </Button>
            </form>
          </CardContent>
        </Card>

        {/* Platform Logo Card */}
        <Card>
          <CardHeader className="border-b border-border/70 pb-4">
            <CardTitle className="text-base text-navy-900">
              Logo Platform (Supabase Storage)
            </CardTitle>
            <CardDescription>
              Unggah gambar berformat PNG, JPG/JPEG, atau WEBP dengan ukuran
              maksimum 2 MB.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 pt-5">
            <div className="flex items-center gap-4 rounded-lg border border-border bg-secondary/40 p-4">
              {previewUrl || branding.logoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={previewUrl ?? branding.logoUrl ?? ""}
                  alt="Pratinjau logo platform"
                  className="h-16 w-16 rounded-lg border border-border bg-white object-contain p-1.5"
                />
              ) : (
                <div className="flex h-16 w-16 items-center justify-center rounded-lg border border-dashed border-border bg-white text-muted-foreground">
                  <ImageIcon className="h-6 w-6" />
                </div>
              )}
              <div className="min-w-0 flex-1 text-xs">
                <p className="font-semibold text-navy-900">
                  {previewUrl
                    ? "Pratinjau Logo Baru (Belum Disimpan)"
                    : branding.logoPath
                      ? "Logo Aktif Tersimpan"
                      : "Menggunakan Ikon Bawaan"}
                </p>
                <p className="mt-0.5 truncate text-muted-foreground">
                  {selectedFile
                    ? `${selectedFile.name} (${Math.round(selectedFile.size / 1024)} KB)`
                    : branding.logoPath ?? "Belum ada file logo diunggah."}
                </p>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="logo-file">Pilih File Logo Baru</Label>
              <Input
                ref={fileInputRef}
                id="logo-file"
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={handleFileChange}
              />
            </div>

            <Separator />

            <div className="flex flex-wrap items-center justify-between gap-2">
              {branding.logoPath ? (
                <Button
                  type="button"
                  variant="outline"
                  disabled={deletingLogo || uploadingLogo}
                  onClick={() => void handleDeleteLogo()}
                  className="text-destructive hover:bg-red-50 hover:text-destructive"
                >
                  <Trash2 className="h-4 w-4" />
                  {deletingLogo ? "Menghapus..." : "Hapus Logo"}
                </Button>
              ) : (
                <span />
              )}

              <Button
                type="button"
                disabled={!selectedFile || uploadingLogo}
                onClick={() => void handleUploadLogo()}
              >
                <Upload className="h-4 w-4" />
                {uploadingLogo ? "Mengunggah..." : "Simpan Logo Baru"}
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
