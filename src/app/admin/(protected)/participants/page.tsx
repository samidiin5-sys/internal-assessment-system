import type { Metadata } from "next";
import { ParticipantsManager } from "@/components/admin/participants-manager";
import {
  listApprovalRequests,
  listParticipantsWithAttempts,
} from "@/lib/services/admin-participants";

export const metadata: Metadata = {
  title: "Peserta",
};

export const dynamic = "force-dynamic";

export default async function AdminParticipantsPage({
  searchParams,
}: {
  searchParams: Promise<{
    tab?: string;
    search?: string;
    jobPosition?: string;
    assessmentId?: string;
    status?: string;
    page?: string;
  }>;
}) {
  const params = await searchParams;
  const initialTab = params.tab === "approvals" ? "approvals" : "list";
  const page = Math.max(1, Number(params.page) || 1);

  const [participantsData, approvals] = await Promise.all([
    listParticipantsWithAttempts({
      search: params.search,
      jobPosition: params.jobPosition,
      assessmentId: params.assessmentId,
      status: params.status,
      page,
      pageSize: 15,
    }),
    listApprovalRequests(),
  ]);

  return (
    <ParticipantsManager
      data={participantsData}
      approvals={approvals}
      initialTab={initialTab}
      initialFilters={{
        search: params.search ?? "",
        jobPosition: params.jobPosition ?? "all",
        assessmentId: params.assessmentId ?? "all",
        status: params.status ?? "all",
      }}
    />
  );
}
