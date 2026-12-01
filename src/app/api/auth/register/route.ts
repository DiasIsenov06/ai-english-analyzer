import { createHash, randomUUID } from 'node:crypto';
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { hashPassword, createToken } from '@/lib/auth';
import { validCredentials } from '@/lib/validation';
import { normalizeProfileName, ProfileNameError, PROFILE_NAME_TAKEN } from '@/lib/profile-name';
import { DEFAULT_AVATAR } from '@/lib/avatar';

export async function POST(request: Request) {
  try {
    const text = await request.text();
    if (text.length > 4096) return NextResponse.json({ error: 'Сұрау тым үлкен.' }, { status: 413 });
    let body: Record<string, unknown>;
    try { body = JSON.parse(text); } catch { return NextResponse.json({ error: 'JSON пішімі дұрыс емес.' }, { status: 400 }); }
    const allowed = ['email', 'password', 'displayName', 'level', 'goal'];
    if (!body || typeof body !== 'object' || Array.isArray(body) || Object.keys(body).some(key => !allowed.includes(key))) return NextResponse.json({ error: 'Тіркелу өрістері дұрыс емес.' }, { status: 400 });
    const { email, password, displayName, level, goal } = body;
    if (!validCredentials(email, password)) return NextResponse.json({ error: 'Email және кемінде 8 таңбалы құпиясөз қажет (ең көбі 72 байт).' }, { status: 400 });
    const name = normalizeProfileName(displayName);
    if ((level != null && level !== '' && (typeof level !== 'string' || !['A1', 'A2', 'B1', 'B2', 'C1', 'C2'].includes(level))) ||
        (goal != null && (typeof goal !== 'string' || goal.length > 80))) return NextResponse.json({ error: 'Деңгей немесе оқу мақсаты дұрыс көрсетілмеген.' }, { status: 400 });
    const [existingEmail, existingName] = await Promise.all([
      prisma.user.findUnique({ where: { email: email as string }, select: { id: true } }),
      prisma.communityProfile.findUnique({ where: { nameKey: name.nameKey }, select: { userId: true } }),
    ]);
    if (existingEmail) return NextResponse.json({ error: 'Бұл email-мен аккаунт бұрын тіркелген. Кіру бетін пайдаланыңыз.' }, { status: 409 });
    if (existingName) return NextResponse.json({ error: PROFILE_NAME_TAKEN }, { status: 409 });
    const hashed = await hashPassword(password as string);
    const userId = randomUUID();
    const handle = 'barys_' + createHash('sha256').update(userId).digest('hex').slice(0, 16);
    // Nested writes commit both records atomically inside Prisma. There is no
    // interactive callback/connection waiting while concurrent bcrypt work runs
    // on the Node event loop, and a duplicate name rolls back the entire user.
    const user = await prisma.user.create({ data: {
      id: userId, email: email as string, password: hashed,
      level: (level as string) || null, goal: (goal as string) || null,
      role: 'user', isSuspended: false,
      communityProfile: { create: { handle, ...name, nameChosen: true, avatarConfig: { ...DEFAULT_AVATAR } } },
    } });
    const token = await createToken({ userId: user.id, email: user.email });
    return NextResponse.json({ token, user: {
      id: user.id, email: user.email, level: user.level, goal: user.goal,
      hasCompletedOnboarding: user.hasCompletedOnboarding, displayName: name.displayName, role: user.role,
    } }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error: unknown) {
    if (error instanceof ProfileNameError) return NextResponse.json({ error: error.message }, { status: 400 });
    if ((error as { code?: string })?.code === 'P2002') {
      const target = (error as { meta?: { target?: unknown } }).meta?.target;
      const isEmail = Array.isArray(target) && target.includes('email');
      return NextResponse.json({ error: isEmail ? 'Бұл email-мен аккаунт бұрын тіркелген.' : PROFILE_NAME_TAKEN }, { status: 409 });
    }
    const diagnostic = error as { code?: unknown; name?: unknown };
    console.error('Registration failed', {
      code: typeof diagnostic?.code === 'string' && /^P\d{4}$/.test(diagnostic.code) ? diagnostic.code : 'unknown',
      name: typeof diagnostic?.name === 'string' && /^[A-Za-z]{1,60}$/.test(diagnostic.name) ? diagnostic.name : 'Error',
    });
    return NextResponse.json({ error: 'Тіркелу уақытша қолжетімсіз. Қайта байқап көріңіз.' }, { status: 500 });
  }
}
