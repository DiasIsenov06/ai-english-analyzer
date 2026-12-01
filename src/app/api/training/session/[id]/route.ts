import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { authenticateLearner as authenticate } from "@/lib/requestAuth";

type Params = { id: string };

export async function GET(
  request: Request,
  { params }: { params: Promise<Params> }
) {
  const resolvedParams = await params;
  try {
    const payload = await authenticate(request);
    if (payload.response) return payload.response;

    const session = await prisma.trainingSession.findUnique({
      where: { id: resolvedParams.id },
      include: { messages: { orderBy: { createdAt: "asc" } } },
    });

    if (!session || session.userId !== payload.userId) {
      return NextResponse.json({ error: "Не найдено" }, { status: 404 });
    }

    return NextResponse.json(session);
  } catch (e) {
    console.error(e);
    return NextResponse.json(
      { error: "Ошибка загрузки сессии" },
      { status: 500 }
    );
  }
}
