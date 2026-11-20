import type { Metadata } from "next";
import { ReviewSubmissionView } from "@/components/participant/review-submission-view";

export const metadata: Metadata = {
  title: "Tinjauan Jawaban",
};

export default function AssessmentReviewPage() {
  return <ReviewSubmissionView />;
}
