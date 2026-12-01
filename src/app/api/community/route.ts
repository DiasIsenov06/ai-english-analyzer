import { authenticate } from '@/lib/requestAuth';
import { communityFailure, communityJson, readCommunityBody } from '@/lib/community-http';
import { getCommunitySummary, updateCommunityProfile } from '@/lib/community-service';
import { syncLeagueForUser } from '@/lib/league-service';

export async function GET(request: Request) {
  const auth = await authenticate(request);
  if (auth.response) return auth.response;
  try {
    await syncLeagueForUser(auth.userId);
    return communityJson(await getCommunitySummary(auth.userId));
  } catch (error) { return communityFailure(error); }
}

export async function PATCH(request: Request) {
  const auth = await authenticate(request);
  if (auth.response) return auth.response;
  try {
    const body = await readCommunityBody(request, ['displayName', 'avatarColor']);
    return communityJson(await updateCommunityProfile(auth.userId, body.displayName, body.avatarColor));
  } catch (error) { return communityFailure(error); }
}

