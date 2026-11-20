import type { Metadata } from "next";
import { InstructionsStep } from "@/components/participant/instructions-step";

export const metadata: Metadata = {
  title: "Panduan Pengerjaan",
};

export default function AssessmentInstructionsPage() {
  return <InstructionsStep />;
}
