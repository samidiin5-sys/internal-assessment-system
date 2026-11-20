import { redirect } from "next/navigation";

export default async function AdminAssessmentDetailRedirect({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  redirect(`/admin/assessments/${id}/edit`);
}
