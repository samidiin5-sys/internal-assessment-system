import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";
import { AssessmentPreviewRunner } from "@/components/admin/assessment-preview-runner";
import {
  getAssessmentEditorPayload,
  mapDbVersionToPreviewDefinition,
} from "@/lib/services/admin-assessments";

export const metadata: Metadata = {
  title: "Preview Assessment",
};

export const dynamic = "force-dynamic";

export default async function AdminAssessmentPreviewPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ versionId?: string }>;
}) {
  const { id } = await params;
  const query = await searchParams;

  if (!z.string().uuid().safeParse(id).success) {
    notFound();
  }

  const versionId =
    query.versionId && z.string().uuid().safeParse(query.versionId).success
      ? query.versionId
      : undefined;

  const payload = await getAssessmentEditorPayload(id, versionId);
  if (!payload) {
    notFound();
  }

  const previewDefinition = mapDbVersionToPreviewDefinition(payload);

  return (
    <AssessmentPreviewRunner
      assessmentId={payload.assessment.id}
      versionId={payload.selectedVersion.id}
      previewDefinition={previewDefinition}
    />
  );
}
