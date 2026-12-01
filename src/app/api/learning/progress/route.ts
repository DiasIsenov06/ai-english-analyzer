import { NextResponse } from "next/server";
import { authenticateLearner as authenticate } from "@/lib/requestAuth";
import { LearningError, loadLearningProgress } from "@/lib/learning-service";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await authenticate(request);
  if (auth.response) return auth.response;
  try {
    return NextResponse.json(await loadLearningProgress(auth.userId), { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return NextResponse.json({ error: error instanceof LearningError ? error.message : "Прогресті жүктеу мүмкін болмады. Қайта көріңіз." }, { status: error instanceof LearningError ? error.status : 500 });
  }
}
