import type { Metadata } from "next";
import { AssessmentsManager } from "@/components/admin/assessments-manager";
import { listAssessmentsWithVersions } from "@/lib/services/admin-assessments";

export const metadata: Metadata = {
  title: "Assessment & Bank Soal",
};

export const dynamic = "force-dynamic";

export default async function AdminAssessmentsPage() {
  const assessments = await listAssessmentsWithVersions();
  return <AssessmentsManager initialAssessments={assessments} />;
}
