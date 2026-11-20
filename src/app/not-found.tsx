import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background px-6 text-center">
      <p className="text-xs font-semibold uppercase tracking-widest text-navy-700">
        404
      </p>
      <h1 className="mt-2 text-2xl font-semibold tracking-tight text-navy-900">
        Halaman Tidak Ditemukan
      </h1>
      <p className="mt-2 max-w-md text-sm text-muted-foreground">
        Tautan yang Anda tuju tidak tersedia atau sudah tidak berlaku.
      </p>
      <Button asChild className="mt-6">
        <Link href="/">
          <ArrowLeft className="h-4 w-4" />
          Kembali ke Beranda
        </Link>
      </Button>
    </div>
  );
}
