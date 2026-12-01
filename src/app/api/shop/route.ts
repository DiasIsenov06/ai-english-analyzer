import { authenticateLearner as authenticate } from '@/lib/requestAuth';
import { communityFailure, communityJson, readCommunityBody } from '@/lib/community-http';
import { buyFreeze, getShop } from '@/lib/community-service';
import { syncLeagueForUser } from '@/lib/league-service';
import { CommunityError } from '@/lib/community-store';

export async function GET(request: Request) {
  const auth = await authenticate(request);
  if (auth.response) return auth.response;
  try {
    await syncLeagueForUser(auth.userId);
    return communityJson(await getShop(auth.userId));
  } catch (error) { return communityFailure(error); }
}

export async function POST(request: Request) {
  const auth = await authenticate(request);
  if (auth.response) return auth.response;
  try {
    const body = await readCommunityBody(request, ['itemId', 'idempotencyKey']);
    if (body.itemId !== 'streak-freeze' || typeof body.idempotencyKey !== 'string' || !/^[A-Za-z0-9_-]{8,100}$/.test(body.idempotencyKey)) throw new CommunityError(400, 'Сатып алу сұрауы дұрыс емес.');
    await syncLeagueForUser(auth.userId);
    return communityJson(await buyFreeze(auth.userId, body.idempotencyKey));
  } catch (error) { return communityFailure(error); }
}

