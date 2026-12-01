import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { authenticateLearner as authenticate } from "@/lib/requestAuth";

export async function POST(request: Request) {
  try {
    const payload = await authenticate(request);
    if (payload.response) return payload.response;

    const existing = await prisma.trainingSession.findFirst({
      where: { userId: payload.userId, status: "active", metaJson: { contains: '"source":"adhoc"' } },
      orderBy: { createdAt: "desc" },
      include: { messages: { orderBy: { createdAt: "asc" } } },
    });

    if (existing) {
      return NextResponse.json(existing);
    }

    const session = await prisma.trainingSession.create({
      data: {
        userId: payload.userId,
        status: "active",
        metaJson: JSON.stringify({
          source: "adhoc",
          createdFrom: "dashboard",
        }),
      },
    });

    const intro =
      "Hi! I'm your AI English tutor. Today we'll do a short daily training: warm-up, grammar micro-lesson, vocabulary and a mini-task. Ready?";

    await prisma.trainingMessage.create({
      data: {
        sessionId: session.id,
        role: "assistant",
        content: intro,
      },
    });

    const withMessages = await prisma.trainingSession.findUnique({
      where: { id: session.id },
      include: { messages: { orderBy: { createdAt: "asc" } } },
    });

    return NextResponse.json(withMessages);
  } catch (e) {
    console.error(e);
    return NextResponse.json(
      { error: "Ошибка старта сессии" },
      { status: 500 }
    );
  }
}

