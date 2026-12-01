import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({
  hash: vi.fn(), token: vi.fn(), auth: vi.fn(),
  db: {
    $transaction: vi.fn(),
    user: { findUnique: vi.fn(), create: vi.fn() },
    communityProfile: { findUnique: vi.fn(), create: vi.fn() },
  },
}));
vi.mock('@/lib/prisma', () => ({ prisma: mocks.db }));
vi.mock('@/lib/auth', () => ({ hashPassword: mocks.hash, createToken: mocks.token }));
vi.mock('@/lib/requestAuth', () => ({ authenticate: mocks.auth, authenticateLearner: mocks.auth }));
import { POST as register } from '@/app/api/auth/register/route';
import { GET as availability } from '@/app/api/profile-name/route';
import { DEFAULT_AVATAR } from '@/lib/avatar';
import { profileNameKey } from '@/lib/profile-name';

const payload = { email: 'identity-fixture@example.invalid', password: 'SyntheticPassword42!', displayName: '  Есқат  ', level: 'A1' };
const request = (body: unknown) => new Request('http://localhost/api/auth/register', { method: 'POST', body: JSON.stringify(body) });
beforeEach(() => {
  vi.clearAllMocks();
  mocks.db.$transaction.mockImplementation(async fn => fn(mocks.db));
  mocks.db.user.findUnique.mockResolvedValue(null);
  mocks.db.communityProfile.findUnique.mockResolvedValue(null);
  mocks.db.user.create.mockResolvedValue({ id: 'new-user', email: payload.email, level: 'A1', goal: null, role: 'user', hasCompletedOnboarding: false });
  mocks.db.communityProfile.create.mockResolvedValue({});
  mocks.hash.mockResolvedValue('synthetic-hash');
  mocks.token.mockResolvedValue('synthetic-token');
  mocks.auth.mockResolvedValue({ userId: 'mine' });
});
afterEach(() => vi.useRealTimers());

describe('registration with a unique public name', () => {
  it('requires a chosen name and rejects privilege/XP fields before touching storage', async () => {
    for (const body of [{ email: payload.email, password: payload.password }, { ...payload, role: 'admin' }, { ...payload, isSuspended: false }, { ...payload, crystals: 999 }, { ...payload, displayName: 'x' }]) expect((await register(request(body))).status).toBe(400);
    expect(mocks.db.$transaction).not.toHaveBeenCalled();
    expect(mocks.hash).not.toHaveBeenCalled();
  });
  it('creates the user and chosen name/default avatar as one atomic nested write', async () => {
    const response = await register(request(payload));
    expect(response.status).toBe(200);
    expect(mocks.db.user.create).toHaveBeenCalledOnce();
    expect(mocks.db.$transaction).not.toHaveBeenCalled();
    expect(mocks.db.communityProfile.create).not.toHaveBeenCalled();
    expect(mocks.db.user.create.mock.calls[0][0].data).toMatchObject({ role: 'user', isSuspended: false, password: 'synthetic-hash' });
    expect(mocks.db.user.create.mock.calls[0][0].data.communityProfile.create).toMatchObject({ displayName: 'Есқат', nameKey: profileNameKey('Есқат'), nameChosen: true, avatarConfig: DEFAULT_AVATAR });
    const data = await response.json();
    expect(data.user).toMatchObject({ displayName: 'Есқат', role: 'user' });
    expect(data.user).not.toHaveProperty('password');
    expect(data.user).not.toHaveProperty('nameKey');
  });
  it('rejects existing normalized names before expensive password work', async () => {
    mocks.db.communityProfile.findUnique.mockResolvedValue({ userId: 'someone-else' });
    expect((await register(request({ ...payload, displayName: 'ЕСҚАТ' }))).status).toBe(409);
    expect(mocks.hash).not.toHaveBeenCalled();
    expect(mocks.db.user.create).not.toHaveBeenCalled();
  });
  it('returns a name conflict for the database winner of a concurrent registration', async () => {
    mocks.db.user.create.mockRejectedValue({ code: 'P2002', meta: { target: ['nameKey'] } });
    const response = await register(request(payload));
    expect(response.status).toBe(409);
    expect((await response.json()).error).toContain('ат');
    expect(mocks.token).not.toHaveBeenCalled();
  });
  it('keeps duplicate email conflicts distinct and never returns internal errors', async () => {
    mocks.db.user.create.mockRejectedValue({ code: 'P2002', meta: { target: ['email'] } });
    const response = await register(request(payload));
    expect(response.status).toBe(409);
    expect((await response.json()).error).toContain('email');
    expect(mocks.token).not.toHaveBeenCalled();
  });
  it('handles malformed and oversized request bodies without creating accounts', async () => {
    expect((await register(new Request('http://localhost', { method: 'POST', body: '{' }))).status).toBe(400);
    expect((await register(new Request('http://localhost', { method: 'POST', body: 'x'.repeat(4097) }))).status).toBe(413);
    expect(mocks.db.user.create).not.toHaveBeenCalled();
  });
  it('logs only a safe error code and class when storage fails', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    try {
      mocks.db.user.create.mockRejectedValue({ code: 'P2028', name: 'PrismaClientKnownRequestError', message: 'private database URL, email and password payload', meta: { email: payload.email, password: payload.password } });
      expect((await register(request(payload))).status).toBe(500);
      expect(log).toHaveBeenCalledExactlyOnceWith('Registration failed', { code: 'P2028', name: 'PrismaClientKnownRequestError' });
      expect(JSON.stringify(log.mock.calls)).not.toContain(payload.email);
      expect(JSON.stringify(log.mock.calls)).not.toContain(payload.password);
    } finally { log.mockRestore(); }
  });
});

describe('public name availability', () => {
  it('reveals availability only, with the same normalized key as registration', async () => {
    mocks.db.communityProfile.findUnique.mockResolvedValue({ userId: 'private-owner-id' });
    const response = await availability(new Request('http://localhost/api/profile-name?name=D%D1%96as'));
    const data = await response.json();
    expect(data).toMatchObject({ available: false, displayName: 'Dіas' });
    expect(mocks.db.communityProfile.findUnique).toHaveBeenCalledWith({ where: { nameKey: profileNameKey('Dias') }, select: { userId: true } });
    expect(JSON.stringify(data)).not.toContain('private-owner-id');
  });
  it('allows retaining your own name but only after signed authentication', async () => {
    mocks.db.communityProfile.findUnique.mockResolvedValue({ userId: 'mine' });
    const response = await availability(new Request('http://localhost/api/profile-name?name=Esqat', { headers: { Authorization: 'Bearer synthetic' } }));
    expect((await response.json()).available).toBe(true);
    mocks.auth.mockResolvedValue({ response: new Response('{}', { status: 401 }) });
    expect((await availability(new Request('http://localhost/api/profile-name?name=Esqat', { headers: { Authorization: 'Bearer invalid' } }))).status).toBe(401);
  });
  it('bounds public lookup traffic and starts a fresh window after one minute', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2030-01-01T00:00:00Z'));
    for (let n = 0; n < 300; n++) expect((await availability(new Request('http://localhost/api/profile-name?name=Available'))).status).toBe(200);
    expect((await availability(new Request('http://localhost/api/profile-name?name=Available'))).status).toBe(429);
    vi.advanceTimersByTime(60_001);
    expect((await availability(new Request('http://localhost/api/profile-name?name=Available'))).status).toBe(200);
  });
});
