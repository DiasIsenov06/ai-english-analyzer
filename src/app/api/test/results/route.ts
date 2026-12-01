import { NextResponse } from "next/server";
import { submitAssessmentRequest } from "@/lib/assessment";
import { prisma } from "@/lib/prisma";
import { authenticateLearner as authenticate } from "@/lib/requestAuth";

export const POST = submitAssessmentRequest;

export async function GET(request: Request) {
  try {
    const payload = await authenticate(request);
    if (payload.response) return payload.response;
    const results = await prisma.testResult.findMany({
      where: { userId: payload.userId },
      orderBy: { createdAt: "desc" },
      take: 10,
    });
    return NextResponse.json(results, { headers: { "Cache-Control": "private, no-store" } });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: "Ошибка загрузки" }, { status: 500 });
  }
}
