import { NextResponse } from "next/server";
import { authenticate } from "@/lib/requestAuth";
import { LearningError, readLearningBody } from "@/lib/learning-service";
import { loadVocabularyNotebook, updateVocabularyNotebook, type VocabularyAction } from "@/lib/learning-vocabulary";

export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "private, no-store" };
function failure(error: unknown) {
  return NextResponse.json({ error: error instanceof LearningError ? error.message : "Сөздік дәптерін сақтау мүмкін болмады. Қайта көріңіз." }, { status: error instanceof LearningError ? error.status : 500 });
}

export async function GET(request: Request) {
  const auth = await authenticate(request);
  if (auth.response) return auth.response;
  try { return NextResponse.json(await loadVocabularyNotebook(auth.userId), { headers }); }
  catch (error) { return failure(error); }
}

export async function POST(request: Request) {
  const auth = await authenticate(request);
  if (auth.response) return auth.response;
  try {
    const { wordId, action } = await readLearningBody(request, ["wordId", "action"]);
    if (typeof wordId !== "number" || !Number.isInteger(wordId) || typeof action !== "string" || !["save", "remove", "review", "reset-review"].includes(action)) throw new LearningError(400, "Сөз немесе әрекет дұрыс емес.");
    return NextResponse.json(await updateVocabularyNotebook(auth.userId, wordId, action as VocabularyAction), { headers });
  } catch (error) { return failure(error); }
}
