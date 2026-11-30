import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getTokenFromRequest, verifyToken } from "@/lib/auth";
import { isManagedLearningSession } from "@/lib/learning-session-guard";

type Params = { id: string };

export async function POST(
  request: Request,
  { params }: { params: Promise<Params> }
) {
  const resolvedParams = await params;
  try {
    const token = getTokenFromRequest(request);
    if (!token) {
      return NextResponse.json({ error: "Не авторизован" }, { status: 401 });
    }
    const payload = await verifyToken(token);
    if (!payload) {
      return NextResponse.json(
        { error: "Недействительный токен" },
        { status: 401 }
      );
    }

    const session = await prisma.trainingSession.findUnique({
      where: { id: resolvedParams.id },
      include: { messages: { orderBy: { createdAt: "asc" } } },
    });
    if (!session || session.userId !== payload.userId) {
      return NextResponse.json({ error: "Не найдено" }, { status: 404 });
    }
    if (isManagedLearningSession(session.metaJson)) {
      return NextResponse.json({ error: "Бұл жазба үшін өз оқу бетін қолданыңыз." }, { status: 409 });
    }
    if (session.status !== "active") return NextResponse.json({ error: "Сессия завершена" }, { status: 409 });

    const body = await request.json();
    const { content } = body as { content: string };
    if (!content || typeof content !== "string" || content.length > 4000) {
      return NextResponse.json(
        { error: "content обязателен" },
        { status: 400 }
      );
    }

    // сохраняем сообщение пользователя
    await prisma.trainingMessage.create({
      data: {
        sessionId: session.id,
        role: "user",
        content,
      },
    });

    const externalAI = body.useAI === true && process.env.AI_ENABLED !== "false";
    const geminiKey = externalAI ? process.env.GEMINI_API_KEY?.trim() : undefined;
    const openaiKey = externalAI ? process.env.OPENAI_API_KEY?.trim() : undefined;
    const useGemini = !!geminiKey;
    const apiKey = geminiKey || openaiKey;

    let assistantReply =
      "[Практика без AI] Check your sentence: does the subject agree with the verb? Underline the verb, check its tense, then write another sentence on the same topic. Это общий совет, ваш ответ не оценивался моделью.";

    if (apiKey) {
      try {
        if (useGemini) {
          // Gemini API (generativelanguage.googleapis.com)
          type GeminiMsg =
            | { role: "user"; parts: { text: string }[] }
            | { role: "model"; parts: { text: string }[] };
          const history: GeminiMsg[] = session.messages.slice(-6).map((m) =>
            m.role === "assistant"
              ? { role: "model" as const, parts: [{ text: m.content }] }
              : { role: "user" as const, parts: [{ text: m.content }] }
          );
          const contents: GeminiMsg[] = [
            ...history,
            { role: "user", parts: [{ text: content }] },
          ];

          const model = process.env.GEMINI_MODEL || "gemini-2.5-flash";
          const res = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${geminiKey}`,
            {
              method: "POST",
              signal: AbortSignal.timeout(12000),
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                systemInstruction: {
                  parts: [
                    {
                      text:
                        "You are an AI English tutor. Respond in Russian or English, concisely. " +
                        "Give feedback on grammar/vocabulary and propose the next micro-step. Be friendly and helpful.",
                    },
                  ],
                },
                contents,
                generationConfig: { temperature: 0.5 },
              }),
            }
          );

          if (res.ok) {
            const data = await res.json();
            const text =
              data.candidates?.[0]?.content?.parts?.[0]?.text;
            if (text) assistantReply = text;
          } else {
            console.error("[Daily Training] Gemini API error:", res.status);
          }
        } else {
          // OpenAI API
          const history = session.messages
            .slice(-6)
            .map((m) => ({
              role: m.role === "assistant" ? "assistant" : "user",
              content: m.content,
            }));

          const res = await fetch("https://api.openai.com/v1/chat/completions", {
            method: "POST",
              signal: AbortSignal.timeout(12000),
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${apiKey}`,
            },
            body: JSON.stringify({
              model: "gpt-4o-mini",
              messages: [
                {
                  role: "system",
                  content:
                    "You are an AI English tutor. Respond in Russian or English, concisely. " +
                    "Give feedback on grammar/vocabulary and propose the next micro-step. Be friendly and helpful.",
                },
                ...history,
                { role: "user", content },
              ],
              temperature: 0.5,
            }),
          });

          if (res.ok) {
            const data = await res.json();
            const llmContent: string | undefined =
              data.choices?.[0]?.message?.content;
            if (llmContent) assistantReply = llmContent;
          } else {
            console.error("[Daily Training] OpenAI API error:", res.status);
          }
        }
      } catch (e) {
        console.error("[Daily Training] LLM request failed; using local practice.");
      }
    } else {
      console.warn(
        "[Daily Training] Neither GEMINI_API_KEY nor OPENAI_API_KEY set — using fallback. Add one to .env and restart."
      );
    }

    await prisma.trainingMessage.create({
      data: {
        sessionId: session.id,
        role: "assistant",
        content: assistantReply,
      },
    });

    const updated = await prisma.trainingSession.findUnique({
      where: { id: session.id },
      include: { messages: { orderBy: { createdAt: "asc" } } },
    });

    return NextResponse.json(updated);
  } catch (e) {
    console.error(e);
    return NextResponse.json(
      { error: "Ошибка отправки сообщения" },
      { status: 500 }
    );
  }
}
