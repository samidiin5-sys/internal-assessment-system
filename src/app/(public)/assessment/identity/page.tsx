import type { Metadata } from "next";
import { IdentityForm } from "@/components/participant/identity-form";
import { getAppTimezone, isSupabasePrivilegedConfigured } from "@/lib/config/env";
import { getCurrentBusinessDate } from "@/lib/security/timezone";
import { getActivePublishedAssessmentsCount } from "@/lib/services/participant-engine";

export const metadata: Metadata = {
  title: "Data Diri Peserta",
};

export const dynamic = "force-dynamic";

export default async function AssessmentIdentityPage() {
  const now = new Date();
  const serverTestDate = getCurrentBusinessDate(now);
  const formattedTestDateLabel = new Intl.DateTimeFormat("id-ID", {
    timeZone: getAppTimezone(),
    day: "2-digit",
    month: "long",
    year: "numeric",
  }).format(now);

  let activeAssessmentsCount = 0;
  if (isSupabasePrivilegedConfigured()) {
    try {
      const active = await getActivePublishedAssessmentsCount();
      activeAssessmentsCount = active.count;
    } catch {
      activeAssessmentsCount = 0;
    }
  }

  return (
    <IdentityForm
      serverTestDate={serverTestDate}
      formattedTestDateLabel={formattedTestDateLabel}
      activeAssessmentsCount={activeAssessmentsCount}
    />
  );
}
