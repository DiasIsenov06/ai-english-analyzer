import { authenticateLearner as authenticate } from '@/lib/requestAuth';
import { communityFailure, communityJson } from '@/lib/community-http';
import { searchPeople } from '@/lib/community-service';

export async function GET(request: Request) {
  const auth = await authenticate(request);
  if (auth.response) return auth.response;
  try { return communityJson({ users: await searchPeople(auth.userId, new URL(request.url).searchParams.get('q') ?? '') }); }
  catch (error) { return communityFailure(error); }
}

