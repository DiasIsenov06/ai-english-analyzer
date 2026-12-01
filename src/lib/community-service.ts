import type { CommunityProfile, Friendship, Prisma } from '@prisma/client';
import { prisma } from './prisma';
import { dateKey, deriveLearningProgress, LEARNING_TIMEZONE, type LessonSessionRecord } from './learning-progress';
import { assertLearnerAccount, awardCrystals, CommunityError, ensureCommunityProfile, lockCommunityUsers } from './community-store';
import { effectiveLoginStreak, FREEZE_PRICE, friendshipStatusFor, MAX_FREEZES, MAX_FRIENDS, MAX_PENDING_REQUESTS, nextCheckIn, STREAK_BONUS_CRYSTALS, STREAK_BONUS_INTERVAL } from './community-rules';
import type { AvatarColor, CheckInResponse, CommunitySummary, FriendAction, FriendsResponse, PublicLearner, PublicProfile, ShopResponse } from './community-types';
import type { LearningAchievement, LearningProgress } from './learning-types';
import { normalizeAvatar, validateAvatar } from './avatar';
import { normalizeProfileName, profileNameKey, ProfileNameError, PROFILE_NAME_TAKEN } from './profile-name';

const transactionOptions = { isolationLevel: 'ReadCommitted' as const, maxWait: 15_000, timeout: 30_000 };
const avatarColors: AvatarColor[] = ['mint', 'purple', 'blue', 'orange'];
// A role change must immediately hide stale relationships from lists, counters and limits.
const friendshipWhere = (userId: string) => ({ OR: [{ userAId: userId }, { userBId: userId }], userA: { role: 'user' }, userB: { role: 'user' } });
const otherUser = (friendship: Friendship, userId: string) => friendship.userAId === userId ? friendship.userBId : friendship.userAId;

export async function ensureCommunityAccount(userId: string, now = new Date()) {
  return prisma.$transaction(async tx => {
    await lockCommunityUsers(tx, [userId]);
    return ensureCommunityProfile(tx, userId, now);
  }, transactionOptions);
}

async function learningForUsers(userIds: string[], now: Date): Promise<Map<string, LearningProgress>> {
  if (!userIds.length) return new Map();
  const sessions = await prisma.trainingSession.findMany({
    where: { userId: { in: userIds }, metaJson: { contains: '"source":"lesson"' } },
    select: { id: true, userId: true, status: true, metaJson: true, metricsJson: true, createdAt: true, updatedAt: true },
    orderBy: { createdAt: 'asc' },
  });
  const grouped = new Map<string, LessonSessionRecord[]>();
  for (const session of sessions) {
    const bucket = grouped.get(session.userId) ?? [];
    bucket.push(session);
    grouped.set(session.userId, bucket);
  }
  return new Map(userIds.map(userId => [userId, deriveLearningProgress(grouped.get(userId) ?? [], { now })]));
}

function publicLearner(profile: CommunityProfile, viewerId: string, progress: LearningProgress, friendship: Friendship | null, now: Date): PublicLearner {
  return {
    userId: profile.userId, handle: profile.handle, displayName: profile.displayName,
    avatarColor: avatarColors.includes(profile.avatarColor as AvatarColor) ? profile.avatarColor as AvatarColor : 'mint',
    avatar: normalizeAvatar(profile.avatarConfig),
    totalXp: progress.totalXp, streak: effectiveLoginStreak(profile, now),
    friendship: friendshipStatusFor(viewerId, profile.userId, friendship),
  };
}

async function learners(profiles: CommunityProfile[], viewerId: string, friendships: Friendship[], now: Date) {
  const progress = await learningForUsers(profiles.map(profile => profile.userId), now);
  const relations = new Map(friendships.map(friendship => [otherUser(friendship, viewerId), friendship]));
  return profiles.map(profile => publicLearner(profile, viewerId, progress.get(profile.userId)!, relations.get(profile.userId) ?? null, now));
}

async function summaryFromProfile(profile: CommunityProfile, now: Date): Promise<CommunitySummary> {
  const userId = profile.userId;
  const [progress, incomingRequests] = await Promise.all([
    learningForUsers([userId], now),
    prisma.friendship.count({ where: { ...friendshipWhere(userId), status: 'pending', requestedById: { not: userId } } }),
  ]);
  const streak = effectiveLoginStreak(profile, now);
  return {
    profile: publicLearner(profile, userId, progress.get(userId)!, null, now),
    crystals: profile.crystals, freezes: profile.freezes, maxFreezes: MAX_FREEZES,
    streak, longestStreak: profile.longestLoginStreak, totalCheckInDays: profile.totalCheckInDays,
    checkedInToday: profile.lastCheckInDate === dateKey(now), lastCheckInDate: profile.lastCheckInDate,
    nextBonusIn: STREAK_BONUS_INTERVAL - streak % STREAK_BONUS_INTERVAL,
    bonusAmount: STREAK_BONUS_CRYSTALS, incomingRequests, timezone: LEARNING_TIMEZONE,
    needsProfileName: !profile.nameChosen,
  };
}

export async function getCommunitySummary(userId: string, now?: Date): Promise<CommunitySummary> {
  const profile = await ensureCommunityAccount(userId, now ?? new Date());
  return summaryFromProfile(profile, now ?? new Date());
}

/** The caller holds User; receipt, freeze consumption, reward and counters share its transaction. */
async function checkInTransaction(tx: Prisma.TransactionClient, userId: string, now: Date): Promise<CheckInResponse['checkIn']> {
  const profile = await ensureCommunityProfile(tx, userId, now);
  const existing = await tx.dailyCheckIn.findUnique({ where: { userId_dayKey: { userId, dayKey: dateKey(now) } } });
  const next = nextCheckIn(profile, now);
  if (existing || next.alreadyCheckedIn) return { alreadyCheckedIn: true, crystalsAwarded: 0, freezesUsed: 0, streakReset: false };
  await tx.communityProfile.update({ where: { userId }, data: {
    lastCheckInDate: next.dayKey, loginStreak: next.streakAfter, longestLoginStreak: next.longestStreakAfter,
    freezes: { decrement: next.freezesUsed }, totalCheckInDays: { increment: 1 },
  } });
  if (next.crystalsAwarded) await awardCrystals(tx, userId, 'streak:' + userId + ':' + next.dayKey, next.crystalsAwarded, 'streak-bonus', now);
  await tx.dailyCheckIn.create({ data: {
    userId, dayKey: next.dayKey, streakAfter: next.streakAfter, crystalsAwarded: next.crystalsAwarded,
    freezesUsed: next.freezesUsed, streakReset: next.streakReset, createdAt: now,
  } });
  return { alreadyCheckedIn: false, crystalsAwarded: next.crystalsAwarded, freezesUsed: next.freezesUsed, streakReset: next.streakReset };
}

export async function checkIn(userId: string, now?: Date): Promise<CheckInResponse> {
  const receipt = await prisma.$transaction(async tx => {
    await lockCommunityUsers(tx, [userId]);
    // A contended request may cross midnight while waiting for this lock.
    return checkInTransaction(tx, userId, now ?? new Date());
  }, transactionOptions);
  return { summary: await getCommunitySummary(userId, now), checkIn: receipt };
}

export async function updateCommunityProfile(userId: string, displayName: unknown, avatarColor?: unknown, now?: Date, avatar?: unknown): Promise<CommunitySummary> {
  let name: ReturnType<typeof normalizeProfileName>;
  try { name = normalizeProfileName(displayName); }
  catch (error) { if (error instanceof ProfileNameError) throw new CommunityError(400, error.message); throw error; }
  if (avatarColor !== undefined && (typeof avatarColor !== 'string' || !avatarColors.includes(avatarColor as AvatarColor))) throw new CommunityError(400, 'Профиль түсін таңдаңыз.');
  const avatarConfig = avatar === undefined ? undefined : validateAvatar(avatar);
  if (avatarConfig === null) throw new CommunityError(400, 'Аватар нұсқалары дұрыс емес. Қайта таңдаңыз.');
  try {
    await prisma.$transaction(async tx => {
      await lockCommunityUsers(tx, [userId]);
      await ensureCommunityProfile(tx, userId, now ?? new Date());
      const taken = await tx.communityProfile.findUnique({ where: { nameKey: name.nameKey }, select: { userId: true } });
      if (taken && taken.userId !== userId) throw new CommunityError(409, PROFILE_NAME_TAKEN);
      await tx.communityProfile.update({ where: { userId }, data: {
        ...name, nameChosen: true,
        ...(avatarColor === undefined ? {} : { avatarColor: avatarColor as AvatarColor }),
        ...(avatarConfig === undefined ? {} : { avatarConfig: { ...avatarConfig } }),
      } });
    }, transactionOptions);
  } catch (error) {
    if ((error as { code?: string })?.code === 'P2002') throw new CommunityError(409, PROFILE_NAME_TAKEN);
    throw error;
  }
  return getCommunitySummary(userId, now);
}

export async function getFriends(userId: string, now = new Date()): Promise<FriendsResponse> {
  await ensureCommunityAccount(userId, now);
  const friendships = await prisma.friendship.findMany({ where: friendshipWhere(userId), orderBy: { updatedAt: 'desc' } });
  const profiles = await prisma.communityProfile.findMany({ where: { userId: { in: friendships.map(friendship => otherUser(friendship, userId)) }, user: { role: 'user' } } });
  const people = new Map((await learners(profiles, userId, friendships, now)).map(person => [person.userId, person]));
  const result: FriendsResponse = { friends: [], incoming: [], outgoing: [] };
  for (const friendship of friendships) {
    const person = people.get(otherUser(friendship, userId));
    if (!person) continue;
    if (person.friendship === 'friends') result.friends.push(person);
    else if (person.friendship === 'incoming') result.incoming.push(person);
    else if (person.friendship === 'outgoing') result.outgoing.push(person);
  }
  return result;
}

export async function changeFriendship(userId: string, targetUserId: string, action: FriendAction, now = new Date()): Promise<FriendsResponse> {
  if (userId === targetUserId) throw new CommunityError(400, 'Өзіңізді достарға қосу мүмкін емес.');
  const [userAId, userBId] = [userId, targetUserId].sort();
  await prisma.$transaction(async tx => {
    await lockCommunityUsers(tx, [userAId, userBId]);
    await ensureCommunityProfile(tx, userId, now);
    await assertLearnerAccount(tx, targetUserId, 404);
    const target = await tx.communityProfile.findUnique({ where: { userId: targetUserId } });
    if (!target) throw new CommunityError(404, 'Бұл пайдаланушының ортақ профилі әлі ашылмаған.');
    const existing = await tx.friendship.findUnique({ where: { userAId_userBId: { userAId, userBId } } });
    if (action === 'send') {
      if (existing?.status === 'accepted' || existing?.requestedById === userId) return;
      if (existing) throw new CommunityError(409, 'Бұл адамнан сұрау келіп тұр. Оны қабылдаңыз немесе қабылдамаңыз.');
      for (const member of [userAId, userBId]) {
        const [pending, accepted] = await Promise.all([
          tx.friendship.count({ where: { ...friendshipWhere(member), status: 'pending' } }),
          tx.friendship.count({ where: { ...friendshipWhere(member), status: 'accepted' } }),
        ]);
        if (pending >= MAX_PENDING_REQUESTS) throw new CommunityError(409, 'Күтіп тұрған достық сұраулары тым көп. Алдымен оларды реттеңіз.');
        if (accepted >= MAX_FRIENDS) throw new CommunityError(409, 'Достар санының шегіне жеттіңіз.');
      }
      await tx.friendship.create({ data: { userAId, userBId, requestedById: userId, createdAt: now } });
      return;
    }
    if (!existing) throw new CommunityError(404, 'Достық сұрауы табылмады.');
    if (action === 'accept') {
      if (existing.requestedById === userId) throw new CommunityError(403, 'Өзіңіз жіберген сұрауды қабылдай алмайсыз.');
      if (existing.status === 'accepted') return;
      for (const member of [userAId, userBId]) {
        if (await tx.friendship.count({ where: { ...friendshipWhere(member), status: 'accepted' } }) >= MAX_FRIENDS) throw new CommunityError(409, 'Достар санының шегіне жеттіңіз.');
      }
      await tx.friendship.update({ where: { id: existing.id }, data: { status: 'accepted' } });
      return;
    }
    if (action === 'remove') {
      if (existing.status !== 'accepted') throw new CommunityError(409, 'Бұл адам әлі досыңыз емес.');
    } else {
      if (existing.status !== 'pending') throw new CommunityError(409, 'Сұрау бұған дейін қабылданған.');
      if (action === 'cancel' && existing.requestedById !== userId) throw new CommunityError(403, 'Тек өз сұрауыңызды қайтара аласыз.');
      if (action === 'decline' && existing.requestedById === userId) throw new CommunityError(403, 'Тек келген сұрауды қабылдамауға болады.');
    }
    await tx.friendship.delete({ where: { id: existing.id } });
  }, transactionOptions);
  return getFriends(userId, now);
}

export async function searchPeople(userId: string, query: string, now = new Date()): Promise<PublicLearner[]> {
  const q = query.trim().replace(/^@/, '');
  if ([...q].length < 2 || [...q].length > 40 || /[\p{Cc}\p{Cf}]/u.test(q)) throw new CommunityError(400, 'Іздеуге 2–40 таңба енгізіңіз.');
  await ensureCommunityAccount(userId, now);
  const profiles = await prisma.communityProfile.findMany({
    where: { userId: { not: userId }, user: { role: 'user' }, OR: [{ handle: { contains: q, mode: 'insensitive' } }, { displayName: { contains: q, mode: 'insensitive' } }, ...(profileNameKey(q) ? [{ nameKey: { contains: profileNameKey(q) } }] : [])] },
    orderBy: [{ displayName: 'asc' }, { userId: 'asc' }], take: 20,
  });
  const friendships = await prisma.friendship.findMany({ where: { ...friendshipWhere(userId), AND: { OR: [{ userAId: { in: profiles.map(profile => profile.userId) } }, { userBId: { in: profiles.map(profile => profile.userId) } }] } } });
  return learners(profiles, userId, friendships, now);
}

export async function getPublicProfile(viewerId: string, targetUserId: string, now = new Date()): Promise<PublicProfile> {
  await ensureCommunityAccount(viewerId, now);
  const profile = await prisma.communityProfile.findUnique({ where: { userId: targetUserId, user: { role: 'user' } } });
  if (!profile) throw new CommunityError(404, 'Профиль табылмады.');
  const [userAId, userBId] = [viewerId, targetUserId].sort();
  const [progressMap, relationship, friendCount, leaguePrizes] = await Promise.all([
    learningForUsers([targetUserId], now),
    viewerId === targetUserId ? Promise.resolve(null) : prisma.friendship.findUnique({ where: { userAId_userBId: { userAId, userBId } } }),
    prisma.friendship.count({ where: { ...friendshipWhere(targetUserId), status: 'accepted' } }),
    prisma.leagueMembership.count({ where: { userId: targetUserId, prize: { gt: 0 } } }),
  ]);
  const progress = progressMap.get(targetUserId)!;
  const achievements: LearningAchievement[] = [...progress.achievements,
    { id: 'login-five', title: 'Бес күндік жалын', description: 'Бес рет үзілмеген кіру сериясын сақтаңыз', icon: 'flame', current: Math.min(profile.longestLoginStreak, 5), target: 5, earned: profile.longestLoginStreak >= 5 },
    { id: 'first-friend', title: 'Қолдау тобы', description: 'Кемінде бір қабылданған достық байланыс болсын', icon: 'spark', current: Math.min(friendCount, 1), target: 1, earned: friendCount > 0 },
    { id: 'league-podium', title: 'Лига жүлдегері', description: 'Апталық лигада жүлделі орын иеленіңіз', icon: 'crown', current: Math.min(leaguePrizes, 1), target: 1, earned: leaguePrizes > 0 },
  ];
  return {
    ...publicLearner(profile, viewerId, progress, relationship, now),
    longestStreak: profile.longestLoginStreak, completedLessons: progress.completedLessonIds.length,
    totalLessons: progress.totalLessons, achievements, joinedAt: profile.createdAt.toISOString(),
  };
}

export async function getShop(userId: string, now?: Date): Promise<ShopResponse> {
  // Wallet and its history are one snapshot even when another tab buys or earns a reward.
  const { profile, transactions } = await prisma.$transaction(async tx => {
    await lockCommunityUsers(tx, [userId]);
    const profile = await ensureCommunityProfile(tx, userId, now ?? new Date());
    const transactions = await tx.crystalTransaction.findMany({ where: { userId }, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: 30, select: { id: true, reason: true, amount: true, balanceAfter: true, createdAt: true } });
    return { profile, transactions };
  }, transactionOptions);
  const summary = await summaryFromProfile(profile, now ?? new Date());
  return {
    summary,
    items: [{ id: 'streak-freeze', name: 'Отты мұздату', description: 'Өткізіп алған бір күнде серияны сақтайды. Қорда ең көбі екі мұздатқыш болады.', price: FREEZE_PRICE }],
    transactions: transactions.map(transaction => ({ ...transaction, createdAt: transaction.createdAt.toISOString() })),
  };
}

export async function buyFreeze(userId: string, idempotencyKey: string, now?: Date): Promise<ShopResponse> {
  if (!/^[A-Za-z0-9_-]{8,100}$/.test(idempotencyKey)) throw new CommunityError(400, 'Сатып алу кілті дұрыс емес.');
  await prisma.$transaction(async tx => {
    await lockCommunityUsers(tx, [userId]);
    const operationNow = now ?? new Date();
    await checkInTransaction(tx, userId, operationNow);
    const reference = 'shop:' + userId + ':' + idempotencyKey;
    const previous = await tx.crystalTransaction.findUnique({ where: { reference } });
    if (previous) {
      if (previous.userId !== userId || previous.reason !== 'freeze-purchase' || previous.amount !== -FREEZE_PRICE) throw new CommunityError(409, 'Сатып алу кілті басқа әрекетке тиесілі.');
      return;
    }
    const profile = await ensureCommunityProfile(tx, userId, operationNow);
    if (profile.freezes >= MAX_FREEZES) throw new CommunityError(409, 'Қорда екі мұздатқыш бар. Алдымен біреуі қолданылсын.');
    if (profile.crystals < FREEZE_PRICE) throw new CommunityError(409, 'Кристалл жеткіліксіз. Кіру сериясы немесе лига арқылы жинаңыз.');
    const updated = await tx.communityProfile.update({ where: { userId }, data: { crystals: { decrement: FREEZE_PRICE }, freezes: { increment: 1 } } });
    await tx.crystalTransaction.create({ data: { userId, reference, reason: 'freeze-purchase', amount: -FREEZE_PRICE, balanceAfter: updated.crystals, createdAt: operationNow } });
  }, transactionOptions);
  return getShop(userId, now);
}

