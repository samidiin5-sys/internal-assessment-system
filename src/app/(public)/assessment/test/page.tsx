import type { Metadata } from "next";
import { TestWorkspace } from "@/components/participant/test-workspace";

export const metadata: Metadata = {
  title: "Pengerjaan Assessment",
};

export default function AssessmentTestPage() {
  return <TestWorkspace />;
}
