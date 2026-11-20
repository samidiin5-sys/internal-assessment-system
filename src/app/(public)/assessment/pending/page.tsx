import type { Metadata } from "next";
import { PendingVerificationView } from "@/components/participant/pending-verification-view";

export const metadata: Metadata = {
  title: "Menunggu Verifikasi",
};

export const dynamic = "force-dynamic";

export default function AssessmentPendingPage() {
  return <PendingVerificationView />;
}
