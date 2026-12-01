import { createHash } from 'node:crypto';
import type { Prisma } from '@prisma/client';
import { normalizeProfileName } from './profile-name';
import { DEFAULT_AVATAR } from './avatar';

export class CommunityError extends Error {
  constructor(public readonly status: number, message: string) { super(message); }
}

/** Admin accounts have an internal name but are never learners or social participants. */
export async function assertLearnerAccount(db: Pick<Prisma.TransactionClient, 'user'>, userId: string, status: 403 | 404 = 403) {
  const account = await db.user.findUnique({ where: { id: userId }, select: { id: true, role: true } });
  if (!account || account.role !== 'user') throw new CommunityError(status, status === 404 ? 'Профиль табылмады.' : 'Әкімші аккаунты тек басқару панелін қолданады.');
}

/** Every multi-user operation takes this same ordered set of row locks. */
export async function lockCommunityUsers(tx: Prisma.TransactionClient, userIds: string[]) {
  for (const userId of [...new Set(userIds)].sort()) {
    const rows = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM "User" WHERE id = ${userId} FOR UPDATE`;
    if (!rows.length) throw new CommunityError(404, 'Пайдаланушы табылмады.');
  }
}

/** Call only while holding the corresponding User row lock. Handles never derive from private email. */
export async function ensureCommunityProfile(tx: Prisma.TransactionClient, userId: string, now = new Date()) {
  await assertLearnerAccount(tx, userId);
  const existing = await tx.communityProfile.findUnique({ where: { userId } });
  if (existing) return existing;
  const handle = 'barys_' + createHash('sha256').update(userId).digest('hex').slice(0, 16);
  return tx.communityProfile.create({ data: {
    userId, handle, ...normalizeProfileName('Үйренуші ' + handle.slice(6).toUpperCase()),
    nameChosen: false, avatarConfig: { ...DEFAULT_AVATAR }, createdAt: now,
  } });
}

/** Positive reward and ledger write are atomic; the caller already holds the user's lock. */
export async function awardCrystals(tx: Prisma.TransactionClient, userId: string, reference: string, amount: number, reason: string, now = new Date()) {
  if (!Number.isSafeInteger(amount) || amount <= 0) throw new CommunityError(400, 'Сыйлық мөлшері дұрыс емес.');
  await assertLearnerAccount(tx, userId);
  const previous = await tx.crystalTransaction.findUnique({ where: { reference } });
  if (previous) {
    if (previous.userId !== userId || previous.amount !== amount || previous.reason !== reason) throw new CommunityError(409, 'Операция кілті басқа әрекетке тиесілі.');
    return previous;
  }
  await ensureCommunityProfile(tx, userId, now);
  const profile = await tx.communityProfile.update({ where: { userId }, data: { crystals: { increment: amount } } });
  return tx.crystalTransaction.create({ data: { userId, reference, reason, amount, balanceAfter: profile.crystals, createdAt: now } });
}
