import { authenticateLearner as authenticate } from '@/lib/requestAuth';
import { communityFailure, communityJson, readCommunityBody, validUserId } from '@/lib/community-http';
import { changeFriendship, getFriends } from '@/lib/community-service';
import { CommunityError } from '@/lib/community-store';
import type { FriendAction } from '@/lib/community-types';

const actions: FriendAction[] = ['send', 'accept', 'decline', 'cancel', 'remove'];
export async function GET(request: Request) {
  const auth = await authenticate(request);
  if (auth.response) return auth.response;
  try { return communityJson(await getFriends(auth.userId)); } catch (error) { return communityFailure(error); }
}
export async function POST(request: Request) {
  const auth = await authenticate(request);
  if (auth.response) return auth.response;
  try {
    const body = await readCommunityBody(request, ['action', 'targetUserId']);
    if (typeof body.action !== 'string' || !actions.includes(body.action as FriendAction) || !validUserId(body.targetUserId)) throw new CommunityError(400, 'Достық әрекеті дұрыс емес.');
    return communityJson(await changeFriendship(auth.userId, body.targetUserId, body.action as FriendAction));
  } catch (error) { return communityFailure(error); }
}

