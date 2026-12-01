import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextResponse } from 'next/server';

const mocks = vi.hoisted(() => ({
  auth: vi.fn(),
  db: { $transaction: vi.fn(), $queryRaw: vi.fn(),
    user: { findUnique: vi.fn(), findMany: vi.fn(), update: vi.fn(), count: vi.fn() },
    trainingSession: { findMany: vi.fn() }, crystalTransaction: { findMany: vi.fn() },
    leagueMembership: { findMany: vi.fn() }, adminAudit: { findMany: vi.fn(), create: vi.fn() },
  },
}));
vi.mock('@/lib/requestAuth', () => ({ authenticate: mocks.auth }));
vi.mock('@/lib/prisma', () => ({ prisma: mocks.db }));
import { changeAccountStatus, getAdminUser, listAdminUsers } from '@/lib/admin-service';
import { GET as overview } from '@/app/api/admin/route';
import { GET as list } from '@/app/api/admin/users/route';
import { GET as detail, POST as mutate } from '@/app/api/admin/users/[userId]/route';

type Account = { id: string; email: string; role: string; isSuspended: boolean; suspensionReason: string | null; createdAt: Date; communityProfile: null; password: string };
const accounts = new Map<string, Account>();
const audit: Record<string, unknown>[] = [];
function request(body?: unknown) { return new Request('http://localhost/api/admin/users/student', { method: body === undefined ? 'GET' : 'POST', ...(body === undefined ? {} : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }) }); }
const params = { params: Promise.resolve({ userId: 'student' }) };
beforeEach(() => {
  vi.clearAllMocks(); accounts.clear(); audit.length = 0;
  for (const [id, role] of [['admin', 'admin'], ['student', 'user'], ['other-admin', 'admin']]) accounts.set(id, { id, email: id + '@example.invalid', role, isSuspended: false, suspensionReason: null, createdAt: new Date('2026-01-01'), communityProfile: null, password: 'NEVER_EXPOSE_HASH' });
  mocks.auth.mockResolvedValue({ userId: 'admin', role: 'admin' });
  mocks.db.$transaction.mockImplementation(async callback => typeof callback === 'function' ? callback(mocks.db) : Promise.all(callback));
  mocks.db.$queryRaw.mockImplementation(async (_query, id) => accounts.has(id) ? [{ id }] : []);
  mocks.db.user.findUnique.mockImplementation(async ({ where }) => accounts.get(where.id) ?? null);
  mocks.db.user.findMany.mockImplementation(async ({ where }) => [...accounts.values()].filter(account => !where?.id?.in || where.id.in.includes(account.id)));
  mocks.db.user.count.mockResolvedValue(3);
  mocks.db.user.update.mockImplementation(async ({ where, data }) => Object.assign(accounts.get(where.id)!, data));
  mocks.db.trainingSession.findMany.mockResolvedValue([]);
  mocks.db.crystalTransaction.findMany.mockResolvedValue([]);
  mocks.db.leagueMembership.findMany.mockResolvedValue([]);
  mocks.db.adminAudit.findMany.mockImplementation(async ({ where }) => audit.filter(entry => !where?.targetUserId || entry.targetUserId === where.targetUserId));
  mocks.db.adminAudit.create.mockImplementation(async ({ data }) => {
    const entry = { id: 'audit-' + audit.length, ...data, createdAt: new Date(), actor: { email: 'admin@example.invalid', communityProfile: null } };
    audit.push(entry); return entry;
  });
});

describe('admin authorization boundary', () => {
  it('requires authentication for all admin endpoints before reading or writing', async () => {
    mocks.auth.mockResolvedValue({ response: NextResponse.json({ error: 'Login' }, { status: 401 }) });
    for (const response of [await overview(request()), await list(request()), await detail(request(), params), await mutate(request({ action: 'suspend', reason: 'Valid reason' }), params)]) expect(response.status).toBe(401);
    expect(mocks.db.user.findMany).not.toHaveBeenCalled(); expect(mocks.db.$transaction).not.toHaveBeenCalled();
  });
  it('denies ordinary users even when the request asks for an admin action', async () => {
    mocks.auth.mockResolvedValue({ userId: 'student', role: 'user' });
    for (const response of [await overview(request()), await list(request()), await detail(request(), params), await mutate(request({ action: 'suspend', reason: 'Valid reason' }), params)]) expect(response.status).toBe(403);
    expect(mocks.db.$transaction).not.toHaveBeenCalled();
  });
  it('rejects extra role and identity fields on status mutations', async () => {
    expect((await mutate(request({ action: 'suspend', reason: 'Valid reason', role: 'admin' }), params)).status).toBe(400);
    expect((await mutate(request({ action: 'suspend', reason: 'Valid reason', actorId: 'other-admin' }), params)).status).toBe(400);
    expect(mocks.db.$transaction).not.toHaveBeenCalled();
  });
});
describe('account moderation', () => {
  it('changes only account access, preserves the account and writes a reasoned audit atomically', async () => {
    const result = await changeAccountStatus('admin', 'student', 'suspend', 'Repeated abusive requests');
    expect(result.user.isSuspended).toBe(true);
    expect(mocks.db.user.update).toHaveBeenCalledExactlyOnceWith({ where: { id: 'student' }, data: { isSuspended: true, suspensionReason: 'Repeated abusive requests' } });
    expect(mocks.db.adminAudit.create).toHaveBeenCalledExactlyOnceWith({ data: { actorId: 'admin', targetUserId: 'student', action: 'account-suspended', reason: 'Repeated abusive requests', detailsJson: JSON.stringify({ wasSuspended: false, isSuspended: true }) } });
    expect(mocks.db.$transaction).toHaveBeenCalledOnce(); expect(accounts.has('student')).toBe(true);
  });
  it('repeated status requests do not create duplicate actions; restore keeps a history', async () => {
    await changeAccountStatus('admin', 'student', 'suspend', 'Repeated abusive requests');
    await changeAccountStatus('admin', 'student', 'suspend', 'Repeated abusive requests');
    expect(audit).toHaveLength(1);
    const restored = await changeAccountStatus('admin', 'student', 'restore', 'Issue resolved after review');
    expect(restored.user).toMatchObject({ isSuspended: false, suspensionReason: null });
    expect(audit).toHaveLength(2); expect(audit[1].action).toBe('account-restored');
  });
  it('protects both the current admin and other admins', async () => {
    await expect(changeAccountStatus('admin', 'admin', 'suspend', 'Valid reason')).rejects.toMatchObject({ status: 409 });
    await expect(changeAccountStatus('admin', 'other-admin', 'suspend', 'Valid reason')).rejects.toMatchObject({ status: 409 });
    expect(mocks.db.user.update).not.toHaveBeenCalled();
  });
  it('rechecks a revoked or suspended admin role after acquiring row locks', async () => {
    accounts.get('admin')!.role = 'user';
    await expect(changeAccountStatus('admin', 'student', 'suspend', 'Valid reason')).rejects.toMatchObject({ status: 403 });
    accounts.get('admin')!.role = 'admin'; accounts.get('admin')!.isSuspended = true;
    await expect(changeAccountStatus('admin', 'student', 'restore', 'Valid reason')).rejects.toMatchObject({ status: 403 });
    expect(mocks.db.user.update).not.toHaveBeenCalled();
  });
  it.each([['delete', 'Valid reason'], ['suspend', ''], ['suspend', 'x'.repeat(301)], ['restore', 'Bad\u0000reason']])('rejects unsupported action or invalid reason (%s)', async (action, reason) => {
    await expect(changeAccountStatus('admin', 'student', action, reason)).rejects.toMatchObject({ status: 400 });
    expect(mocks.db.$transaction).not.toHaveBeenCalled();
  });
  it('never treats a non-string action as a restore request', async () => {
    accounts.get('student')!.isSuspended = true;
    await expect(changeAccountStatus('admin', 'student', ['suspend'], 'Valid reason')).rejects.toMatchObject({ status: 400 });
    expect(mocks.db.$transaction).not.toHaveBeenCalled();
  });
  it('returns only bounded safe detail fields, never password or answer history', async () => {
    const detail = await getAdminUser('student');
    expect(JSON.stringify(detail)).not.toContain('NEVER_EXPOSE_HASH');
    expect(detail.user.email).toBe('student@example.invalid');
    expect(detail.learning).toMatchObject({ accuracy: null, practiceDays: 0, recentAttempts: [] });
    expect('review' in detail.learning).toBe(false);
    expect(mocks.db.crystalTransaction.findMany.mock.calls[0][0].take).toBe(20);
    expect(mocks.db.leagueMembership.findMany.mock.calls[0][0].take).toBe(12);
  });
  it.each([['x'.repeat(81), 1, 'all'], ['ok', -1, 'all'], ['ok', 1.5, 'all'], ['ok', 1, 'admin']])('rejects unbounded list filters', async (q, page, status) => {
    await expect(listAdminUsers(String(q), Number(page), String(status))).rejects.toMatchObject({ status: 400 });
  });
});
