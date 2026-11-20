import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";
import { QuestionBankEditor } from "@/components/admin/question-bank-editor";
import {
  getAssessmentEditorPayload,
  parseVersionInstructions,
} from "@/lib/services/admin-assessments";

export const metadata: Metadata = {
  title: "Editor Bank Soal",
};

export const dynamic = "force-dynamic";

export default async function AdminAssessmentEditPage({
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

  const initialInstructions = parseVersionInstructions(
    payload.selectedVersion.instructions,
  );

  return (
    <QuestionBankEditor
      payload={payload}
      initialInstructions={initialInstructions}
    />
  );
}
