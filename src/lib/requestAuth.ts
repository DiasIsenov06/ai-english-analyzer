import { NextResponse } from "next/server";
import { getTokenFromRequest, verifyToken } from "./auth";
import { prisma } from "./prisma";

/** Identity comes only from the signed session, never from a URL or request body. */
export async function authenticate(request: Request) {
  const token = getTokenFromRequest(request);
  const payload = token ? await verifyToken(token) : null;
  if (!payload) return { response: NextResponse.json({ error: "Не авторизован" }, { status: 401 }) };
  try {
    // Roles and suspensions are current database facts, never trusted JWT claims.
    const user = await prisma.user.findUnique({ where: { id: payload.userId }, select: { id: true, role: true, isSuspended: true } });
    if (!user) return { response: NextResponse.json({ error: "Аккаунт табылмады. Қайта кіріңіз." }, { status: 401 }) };
    if (user.isSuspended) return { response: NextResponse.json({ error: "Аккаунтыңызға уақытша шектеу қойылған. Әкімшіге хабарласыңыз." }, { status: 403 }) };
    return { userId: user.id, role: user.role === 'admin' ? 'admin' as const : 'user' as const };
  } catch {
    return { response: NextResponse.json({ error: "Аккаунтты тексеру уақытша қолжетімсіз. Қайта көріңіз." }, { status: 503 }) };
  }
}

/** Management accounts cannot enter learner APIs, even using a previously issued token. */
export async function authenticateLearner(request: Request) {
  const auth = await authenticate(request);
  if (auth.response) return auth;
  if (auth.role !== 'user') return { response: NextResponse.json({ error: 'Әкімші аккаунты тек басқару панеліне арналған.' }, { status: 403 }) };
  return auth;
}
