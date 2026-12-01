import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextResponse } from 'next/server';

const mocks = vi.hoisted(() => ({ authenticate: vi.fn(), overview: vi.fn() }));
vi.mock('@/lib/requestAuth', () => ({ authenticate: mocks.authenticate, authenticateLearner: mocks.authenticate }));
vi.mock('@/lib/league-service', () => ({ getLeagueOverview: mocks.overview }));

import { GET } from '@/app/api/league/route';
import { CommunityError } from '@/lib/community-store';

describe('private league route', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.authenticate.mockResolvedValue({ userId: 'signed-in-learner' });
    mocks.overview.mockResolvedValue({ leagueId: 'test-group', myWeeklyXp: 40, members: [] });
  });

  it('rejects an unauthenticated request before joining or settling any group', async () => {
    mocks.authenticate.mockResolvedValue({ response: NextResponse.json({ error: 'Кіріңіз' }, { status: 401 }) });
    const response = await GET(new Request('http://localhost/api/league'));
    expect(response.status).toBe(401);
    expect(mocks.overview).not.toHaveBeenCalled();
  });

  it('uses signed identity and server scores even when URL parameters attempt to forge both', async () => {
    const response = await GET(new Request('http://localhost/api/league?userId=victim&weeklyXp=999999&now=2100-01-01'));
    expect(mocks.overview).toHaveBeenCalledExactlyOnceWith('signed-in-learner');
    expect(await response.json()).toEqual({ leagueId: 'test-group', myWeeklyXp: 40, members: [] });
    expect(response.headers.get('Cache-Control')).toBe('private, no-store');
  });

  it('returns a safe actionable domain error without internal database details', async () => {
    mocks.overview.mockRejectedValue(new CommunityError(409, 'Лиганы қайта ашыңыз.'));
    const response = await GET(new Request('http://localhost/api/league'));
    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({ error: 'Лиганы қайта ашыңыз.' });
  });

  it('does not expose connection strings or stack traces on unexpected failure', async () => {
    mocks.overview.mockRejectedValue(new Error('postgresql://private-user:secret@host/private-db'));
    const response = await GET(new Request('http://localhost/api/league'));
    expect(response.status).toBe(500);
    const payload = JSON.stringify(await response.json());
    expect(payload).not.toContain('postgresql');
    expect(payload).not.toContain('secret');
    expect(response.headers.get('Cache-Control')).toBe('private, no-store');
  });
});
