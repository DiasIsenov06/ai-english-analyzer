import { latestAssessmentRequest, submitAssessmentRequest } from "@/lib/assessment";

/** Compatibility URL: submissions now require raw answers and are always graded on the server. */
export const dynamic = "force-dynamic";
export const GET = latestAssessmentRequest;
export const POST = submitAssessmentRequest;
