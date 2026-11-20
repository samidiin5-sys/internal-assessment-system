import type { Metadata } from "next";
import { ReportsFoundationView } from "@/components/admin/reports-foundation-view";
import { getReportsFoundationData } from "@/lib/services/admin-reports";

export const metadata: Metadata = {
  title: "Laporan",
};

export const dynamic = "force-dynamic";

export default async function AdminReportsPage({
  searchParams,
}: {
  searchParams: Promise<{
    assessmentId?: string;
    status?: string;
    startDate?: string;
    endDate?: string;
  }>;
}) {
  const params = await searchParams;

  const data = await getReportsFoundationData({
    assessmentId: params.assessmentId,
    status: params.status,
    startDate: params.startDate,
    endDate: params.endDate,
  });

  return (
    <ReportsFoundationView
      data={data}
      initialFilters={{
        assessmentId: params.assessmentId ?? "all",
        status: params.status ?? "all",
        startDate: params.startDate ?? "",
        endDate: params.endDate ?? "",
      }}
    />
  );
}
