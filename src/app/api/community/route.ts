import { authenticateLearner as authenticate } from '@/lib/requestAuth';
import { communityFailure, communityJson } from '@/lib/community-http';
import { getCommunitySummary, updateCommunityProfile } from '@/lib/community-service';
import { syncLeagueForUser } from '@/lib/league-service';
import { CommunityError } from '@/lib/community-store';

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
    const text = await request.text();
    if (text.length > 4096) throw new CommunityError(413, 'Сұрау тым үлкен.');
    let body: Record<string, unknown>;
    try { body = JSON.parse(text); } catch { throw new CommunityError(400, 'JSON пішімі дұрыс емес.'); }
    const allowed = ['displayName', 'avatarColor', 'avatar'];
    if (!body || typeof body !== 'object' || Array.isArray(body) || !Object.hasOwn(body, 'displayName') ||
        (!Object.hasOwn(body, 'avatarColor') && !Object.hasOwn(body, 'avatar')) || Object.keys(body).some(key => !allowed.includes(key))) throw new CommunityError(400, 'Сұрау өрістері дұрыс емес.');
    return communityJson(await updateCommunityProfile(auth.userId, body.displayName, body.avatarColor, undefined, body.avatar));
  } catch (error) { return communityFailure(error); }
}

