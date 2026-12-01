import { NextResponse } from "next/server";
import { authenticateLearner as authenticate } from "@/lib/requestAuth";
import { LearningError, readLearningBody, submitLesson } from "@/lib/learning-service";

export async function POST(request: Request) {
  const auth = await authenticate(request);
  if (auth.response) return auth.response;
  try {
    const body = await readLearningBody(request, ["attemptId", "answers"]);
    if (typeof body.attemptId !== "string" || !body.attemptId || body.attemptId.length > 128 || !Array.isArray(body.answers) ||
        body.answers.length === 0 || body.answers.length > 100 || body.answers.some((answer) => typeof answer !== "string" || !answer.trim() || answer.length > 1000)) {
      throw new LearningError(400, "Әр тапсырмаға бос емес жауап беріңіз.");
    }
    return NextResponse.json(await submitLesson(auth.userId, body.attemptId, body.answers), { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return NextResponse.json({ error: error instanceof LearningError ? error.message : "Нәтиже сақталмады. Сол әрекетті қайта жіберіңіз." }, { status: error instanceof LearningError ? error.status : 500 });
  }
}
