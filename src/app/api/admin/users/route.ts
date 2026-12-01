import { authenticateAdmin } from '@/lib/admin-auth';
import { listAdminUsers } from '@/lib/admin-service';
import { communityFailure, communityJson } from '@/lib/community-http';

export async function GET(request: Request) {
  const auth = await authenticateAdmin(request);
  if (auth.response) return auth.response;
  try {
    const search = new URL(request.url).searchParams;
    return communityJson(await listAdminUsers(search.get('q') ?? '', Number(search.get('page') ?? 1), search.get('status') ?? 'all'));
  } catch (error) { return communityFailure(error); }
}
