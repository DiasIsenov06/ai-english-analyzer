import { authenticateAdmin } from '@/lib/admin-auth';
import { getAdminOverview } from '@/lib/admin-service';
import { communityFailure, communityJson } from '@/lib/community-http';

export async function GET(request: Request) {
  const auth = await authenticateAdmin(request);
  if (auth.response) return auth.response;
  try { return communityJson(await getAdminOverview()); } catch (error) { return communityFailure(error); }
}
