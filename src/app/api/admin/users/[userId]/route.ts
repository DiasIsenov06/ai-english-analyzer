import { authenticateAdmin } from '@/lib/admin-auth';
import { getAdminUser, changeAccountStatus } from '@/lib/admin-service';
import { communityFailure, communityJson, readCommunityBody, validUserId } from '@/lib/community-http';
import { CommunityError } from '@/lib/community-store';
type Context = { params: Promise<{ userId: string }> };

export async function GET(request: Request, context: Context) {
  const auth = await authenticateAdmin(request);
  if (auth.response) return auth.response;
  try {
    const { userId } = await context.params;
    if (!validUserId(userId)) throw new CommunityError(400, 'Аккаунт идентификаторы дұрыс емес.');
    return communityJson(await getAdminUser(userId));
  } catch (error) { return communityFailure(error); }
}
export async function POST(request: Request, context: Context) {
  const auth = await authenticateAdmin(request);
  if (auth.response) return auth.response;
  try {
    const { userId } = await context.params;
    if (!validUserId(userId)) throw new CommunityError(400, 'Аккаунт идентификаторы дұрыс емес.');
    const body = await readCommunityBody(request, ['action', 'reason']);
    return communityJson(await changeAccountStatus(auth.userId, userId, body.action, body.reason));
  } catch (error) { return communityFailure(error); }
}
