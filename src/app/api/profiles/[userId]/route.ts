import { authenticateLearner as authenticate } from '@/lib/requestAuth';
import { communityFailure, communityJson, validUserId } from '@/lib/community-http';
import { getPublicProfile } from '@/lib/community-service';
import { CommunityError } from '@/lib/community-store';

export async function GET(request: Request, context: { params: Promise<{ userId: string }> }) {
  const auth = await authenticate(request);
  if (auth.response) return auth.response;
  try {
    const { userId } = await context.params;
    if (!validUserId(userId)) throw new CommunityError(400, 'Профиль мекенжайы дұрыс емес.');
    return communityJson({ profile: await getPublicProfile(auth.userId, userId) });
  } catch (error) { return communityFailure(error); }
}

