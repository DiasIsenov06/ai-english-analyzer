import { NextResponse } from 'next/server';
import { authenticateLearner as authenticate } from '@/lib/requestAuth';
import { CommunityError } from '@/lib/community-store';
import { getLeagueOverview } from '@/lib/league-service';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const auth = await authenticate(request);
  if (auth.response) return auth.response;
  try {
    return NextResponse.json(await getLeagueOverview(auth.userId), { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) {
    return NextResponse.json({ error: error instanceof CommunityError ? error.message : 'Лиганы жүктеу мүмкін болмады. Қайта көріңіз.' }, {
      status: error instanceof CommunityError ? error.status : 500,
      headers: { 'Cache-Control': 'private, no-store' },
    });
  }
}
