import { NextResponse } from "next/server";
import { authenticateLearner as authenticate } from "@/lib/requestAuth";
import { LearningError, readLearningBody, startLesson } from "@/lib/learning-service";

export async function POST(request: Request) {
  const auth = await authenticate(request);
  if (auth.response) return auth.response;
  try {
    const body = await readLearningBody(request, ["lessonId"]);
    if (typeof body.lessonId !== "string" || body.lessonId.length > 80 || !body.lessonId) throw new LearningError(400, "Сабақ идентификаторы дұрыс емес.");
    return NextResponse.json(await startLesson(auth.userId, body.lessonId), { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return NextResponse.json({ error: error instanceof LearningError ? error.message : "Сабақты бастау мүмкін болмады. Қайта көріңіз." }, { status: error instanceof LearningError ? error.status : 500 });
  }
}
