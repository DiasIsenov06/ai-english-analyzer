import { authenticateLearner as authenticate } from '@/lib/requestAuth';
import { communityFailure, communityJson, readCommunityBody } from '@/lib/community-http';
import { checkIn } from '@/lib/community-service';
import { syncLeagueForUser } from '@/lib/league-service';

export async function POST(request: Request) {
  const auth = await authenticate(request);
  if (auth.response) return auth.response;
  try {
    await readCommunityBody(request, []);
    // League synchronization finishes before any check-in User row lock is held.
    await syncLeagueForUser(auth.userId);
    return communityJson(await checkIn(auth.userId));
  } catch (error) { return communityFailure(error); }
}

