import type { Metadata } from "next";
import { AutoResumeView } from "@/components/participant/auto-resume-view";

export const metadata: Metadata = {
  title: "Lanjutkan Tes Sebelumnya",
};

export const dynamic = "force-dynamic";

export default function AssessmentResumePage() {
  return <AutoResumeView />;
}
