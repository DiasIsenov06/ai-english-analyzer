import { NextResponse } from "next/server";
import { authenticateLearner as authenticate } from "@/lib/requestAuth";
import { LearningError } from "@/lib/learning-service";
import { loadVocabularyNotebook, saveCustomVocabularyWord, updateCustomVocabularyWord, updateVocabularyNotebook, type VocabularyAction } from "@/lib/learning-vocabulary";

export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "private, no-store" };
function failure(error: unknown) {
  return NextResponse.json({ error: error instanceof LearningError ? error.message : "Сөздік дәптерін сақтау мүмкін болмады. Қайта көріңіз." }, { status: error instanceof LearningError ? error.status : 500 });
}

async function readVocabularyBody(request: Request): Promise<Record<string, unknown>> {
  if (Number(request.headers.get('content-length') ?? 0) > 4096) throw new LearningError(413, 'Сұрау тым үлкен.');
  const text = await request.text();
  if (text.length > 4096) throw new LearningError(413, 'Сұрау тым үлкен.');
  let body: unknown;
  try { body = JSON.parse(text); } catch { throw new LearningError(400, 'JSON пішімі дұрыс емес.'); }
  const allowed = ['action', 'wordId', 'customWordId', 'word'];
  if (!body || typeof body !== 'object' || Array.isArray(body) || Object.keys(body).length !== 2 ||
      !Object.hasOwn(body, 'action') || Object.keys(body).some(key => !allowed.includes(key))) throw new LearningError(400, 'Сұрау өрістері дұрыс емес.');
  return body as Record<string, unknown>;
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
    const body = await readVocabularyBody(request);
    const { wordId, customWordId, word, action } = body;
    if (action === 'save-custom' && Object.hasOwn(body, 'word')) {
      return NextResponse.json(await saveCustomVocabularyWord(auth.userId, word), { headers });
    }
    if (typeof customWordId === 'string' && typeof action === 'string' && ['remove', 'review', 'reset-review'].includes(action)) {
      return NextResponse.json(await updateCustomVocabularyWord(auth.userId, customWordId, action as Exclude<VocabularyAction, 'save'>), { headers });
    }
    if (typeof wordId !== "number" || !Number.isInteger(wordId) || typeof action !== "string" || !["save", "remove", "review", "reset-review"].includes(action)) throw new LearningError(400, "Сөз немесе әрекет дұрыс емес.");
    return NextResponse.json(await updateVocabularyNotebook(auth.userId, wordId, action as VocabularyAction), { headers });
  } catch (error) { return failure(error); }
}
