import type { Metadata } from "next";
import { CompleteView } from "@/components/participant/complete-view";

export const metadata: Metadata = {
  title: "Assessment Selesai",
};

export default function AssessmentCompletePage() {
  return <CompleteView />;
}
