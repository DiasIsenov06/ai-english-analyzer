import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { authenticate } from '@/lib/requestAuth';
import { normalizeProfileName, ProfileNameError, PROFILE_NAME_TAKEN } from '@/lib/profile-name';

// A bounded per-worker limit protects this public availability lookup without
// collecting IP addresses or exposing email/account identifiers.
let windowStarted = 0;
let requests = 0;

export async function GET(request: Request) {
  try {
    const name = normalizeProfileName(new URL(request.url).searchParams.get('name'));
    const now = Date.now();
    if (now - windowStarted >= 60_000) { windowStarted = now; requests = 0; }
    if (++requests > 300) return NextResponse.json({ error: 'Іздеу сұраулары тым көп. Бір минуттан кейін қайталаңыз.' }, { status: 429, headers: { 'Retry-After': '60', 'Cache-Control': 'no-store' } });
    let ownUserId: string | undefined;
    if (request.headers.has('authorization')) {
      const auth = await authenticate(request);
      if (auth.response) return auth.response;
      ownUserId = auth.userId;
    }
    const existing = await prisma.communityProfile.findUnique({ where: { nameKey: name.nameKey }, select: { userId: true } });
    const available = !existing || existing.userId === ownUserId;
    return NextResponse.json({ available, displayName: name.displayName, message: available ? 'Бұл атты таңдауға болады.' : PROFILE_NAME_TAKEN }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) {
    return NextResponse.json({ error: error instanceof ProfileNameError ? error.message : 'Аттың қолжетімділігін қазір тексеру мүмкін емес.' }, { status: error instanceof ProfileNameError ? 400 : 503 });
  }
}
