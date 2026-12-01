import type { Prisma } from '@prisma/client';
import { prisma } from './prisma';
import { LEARNING_TIMEZONE, type LessonSessionRecord } from './learning-progress';
import { CommunityError, assertLearnerAccount, awardCrystals, ensureCommunityProfile, lockCommunityUsers } from './community-store';
import { effectiveLoginStreak, friendshipStatusFor } from './community-rules';
import type { AvatarColor, LeagueResponse, LeagueRow } from './community-types';
import { normalizeAvatar } from './avatar';
import { availableLeagueSeat, LEAGUE_CAPACITY, LEAGUE_PRIZES, leagueWeek, leagueWindow, rankLeague, summarizeLeagueXp, type LeagueScore } from './league-rules';

const transactionOptions = { isolationLevel: 'ReadCommitted' as const, maxWait: 20_000, timeout: 30_000 };

async function leagueLock(tx: Prisma.TransactionClient, key: string) {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${key}, 0))`;
}

async function scoresFor(db: Pick<Prisma.TransactionClient, 'trainingSession'>, userIds: string[], weekStart: string, now: Date) {
  const sessions = await db.trainingSession.findMany({
    where: { userId: { in: userIds }, status: 'completed', metaJson: { contains: '"source":"lesson"' } },
    select: { userId: true, id: true, status: true, metaJson: true, metricsJson: true, createdAt: true, updatedAt: true },
  });
  const byUser = new Map<string, LessonSessionRecord[]>(userIds.map(userId => [userId, []]));
  for (const session of sessions) byUser.get(session.userId)?.push(session);
  return new Map<string, LeagueScore>(userIds.map(userId => [userId, summarizeLeagueXp(byUser.get(userId) ?? [], weekStart, now)]));
}

/** Called without a User lock. Completed weekly standings and rewards commit together. */
export async function settleLeagueIfEnded(leagueId: string, now?: Date): Promise<boolean> {
  return prisma.$transaction(async tx => {
    await leagueLock(tx, 'aea:league:settle:' + leagueId);
    const header = await tx.leagueGroup.findUnique({ where: { id: leagueId }, select: { weekStart: true, settledAt: true } });
    const settledAt = now ?? new Date();
    if (!header || header.settledAt || Date.parse(leagueWindow(header.weekStart).endsAt) > settledAt.getTime()) return false;
    // Include a membership transaction that began just before the closing boundary.
    await leagueLock(tx, 'aea:league:assign:' + header.weekStart);
    const group = await tx.leagueGroup.findUnique({ where: { id: leagueId }, include: { memberships: true } });
    if (!group || group.settledAt) return false;
    // Lesson submission uses the same User lock. Wait for any in-flight lesson to commit
    // before computing its ended-week score; lock all users in the common sorted order.
    await lockCommunityUsers(tx, group.memberships.map(member => member.userId));
    // An older membership may belong to an account that is now an administrator.
    // Check current roles after the locks: administrators never affect rank or rewards.
    const participants = await tx.user.findMany({
      where: { id: { in: group.memberships.map(member => member.userId) }, role: 'user' },
      select: { id: true },
    });
    const scores = await scoresFor(tx, participants.map(member => member.id), group.weekStart, settledAt);
    const ranked = rankLeague(participants.map(member => ({ userId: member.id, ...scores.get(member.id)! })));
    for (const row of ranked) {
      await tx.leagueMembership.update({
        where: { userId_weekStart: { userId: row.userId, weekStart: group.weekStart } },
        data: { finalXp: row.weeklyXp, finalRank: row.rank, prize: row.prize },
      });
      if (row.prize > 0) await awardCrystals(tx, row.userId, 'league:' + group.id + ':' + row.userId, row.prize, 'league-prize', settledAt);
    }
    await tx.leagueGroup.update({ where: { id: group.id }, data: { settledAt } });
    return true;
  }, transactionOptions);
}

class WeekRolledOver extends Error {}

async function joinCurrentWeek(userId: string, now?: Date) {
  // Production requests may wait across Monday midnight; retry against the new week.
  for (let retry = 0; retry < 3; retry++) {
    try {
      return await prisma.$transaction(async tx => {
        const weekStart = leagueWeek(now ?? new Date()).weekStart;
        await leagueLock(tx, 'aea:league:assign:' + weekStart);
        // Keep lock order consistent with settlement: league first, then User.
        // A role change between community sync and assignment must not admit an admin.
        await lockCommunityUsers(tx, [userId]);
        await assertLearnerAccount(tx, userId);
        const joinedAt = now ?? new Date();
        if (leagueWeek(joinedAt).weekStart !== weekStart) throw new WeekRolledOver();
        const existing = await tx.leagueMembership.findUnique({ where: { userId_weekStart: { userId, weekStart } } });
        if (existing) return existing;
        const last = await tx.leagueGroup.findFirst({
          where: { weekStart }, orderBy: { ordinal: 'desc' },
          include: { memberships: { select: { seat: true } } },
        });
        // Occupied DB seats remain reserved even if an old admin membership is hidden.
        // The one-time cleanup releases those seats; filtering them here would collide
        // with the unique (leagueId, seat) constraint before cleanup has run.
        let seat = last && !last.settledAt ? availableLeagueSeat(last.memberships.map(member => member.seat)) : null;
        let groupId = last?.id;
        if (seat === null) {
          const group = await tx.leagueGroup.create({ data: { weekStart, ordinal: (last?.ordinal ?? 0) + 1, createdAt: joinedAt } });
          groupId = group.id;
          seat = 1;
        }
        return tx.leagueMembership.create({ data: { userId, weekStart, leagueId: groupId!, seat, joinedAt } });
      }, transactionOptions);
    } catch (error) {
      if (!(error instanceof WeekRolledOver)) throw error;
    }
  }
  throw new CommunityError(409, 'Жаңа апта басталды. Лиганы қайта ашыңыз.');
}

/** Lazy automatic settlement makes rewards available on the first visit after a week ends. */
export async function syncLeagueForUser(userId: string, now?: Date) {
  // This transaction must COMMIT before obtaining any league lock (avoids lock inversion).
  await prisma.$transaction(async tx => {
    await lockCommunityUsers(tx, [userId]);
    await ensureCommunityProfile(tx, userId, now ?? new Date());
  }, transactionOptions);
  const currentWeek = leagueWeek(now ?? new Date()).weekStart;
  const settlePrevious = async (beforeWeek: string) => {
    const previous = await prisma.leagueMembership.findMany({
      where: { userId, weekStart: { lt: beforeWeek }, league: { settledAt: null } },
      select: { leagueId: true }, orderBy: { weekStart: 'asc' },
    });
    for (const group of previous) await settleLeagueIfEnded(group.leagueId, now);
  };
  await settlePrevious(currentWeek);
  const membership = await joinCurrentWeek(userId, now);
  // A request crossing Monday must also pay the just-ended week on this visit.
  if (membership.weekStart !== currentWeek) await settlePrevious(membership.weekStart);
  return membership;
}

export async function getLeagueOverview(userId: string, now?: Date): Promise<LeagueResponse> {
  const membership = await syncLeagueForUser(userId, now);
  const snapshotTime = now ?? new Date();
  return prisma.$transaction(async tx => {
    await assertLearnerAccount(tx, userId);
    const group = await tx.leagueGroup.findUnique({ where: { id: membership.leagueId }, include: { memberships: { where: { user: { role: 'user' } } } } });
    if (!group) throw new CommunityError(404, 'Лига табылмады. Бетті жаңартыңыз.');
    const userIds = group.memberships.map(member => member.userId);
    const [scores, profiles, friendships, past] = await Promise.all([
      scoresFor(tx, userIds, group.weekStart, snapshotTime),
      tx.communityProfile.findMany({ where: { userId: { in: userIds } } }),
      tx.friendship.findMany({ where: { OR: [
        { userAId: userId, userBId: { in: userIds } }, { userBId: userId, userAId: { in: userIds } },
      ] } }),
      tx.leagueMembership.findMany({
        where: { userId, weekStart: { lt: group.weekStart }, finalRank: { not: null }, league: { settledAt: { not: null } } },
        orderBy: { weekStart: 'desc' }, take: 12,
        include: { league: { select: { _count: { select: { memberships: { where: { user: { role: 'user' } } } } } } } },
      }),
    ]);
    const profileMap = new Map(profiles.map(profile => [profile.userId, profile]));
    const membershipMap = new Map(group.memberships.map(member => [member.userId, member]));
    const ranked = rankLeague(userIds.map(memberId => ({ userId: memberId, ...scores.get(memberId)! })));
    const members: LeagueRow[] = ranked.map(row => {
      const profile = profileMap.get(row.userId);
      if (!profile) throw new CommunityError(409, 'Лига қатысушылары жаңартылды. Қайта көріңіз.');
      const friend = friendships.find(item => item.userAId === row.userId || item.userBId === row.userId) ?? null;
      const final = membershipMap.get(row.userId)!;
      return {
        userId: profile.userId, handle: profile.handle, displayName: profile.displayName,
        avatarColor: (['mint', 'purple', 'blue', 'orange'].includes(profile.avatarColor) ? profile.avatarColor : 'mint') as AvatarColor,
        avatar: normalizeAvatar(profile.avatarConfig),
        totalXp: row.totalXp, streak: effectiveLoginStreak(profile, snapshotTime),
        friendship: friendshipStatusFor(userId, row.userId, friend), isMe: row.userId === userId,
        weeklyXp: group.settledAt ? final.finalXp ?? row.weeklyXp : row.weeklyXp,
        rank: group.settledAt ? final.finalRank ?? row.rank : row.rank,
        prize: group.settledAt ? final.prize : row.prize,
      };
    }).sort((a, b) => a.rank - b.rank);
    const mine = members.find(member => member.isMe);
    if (!mine) throw new CommunityError(409, 'Лигадағы орныңыз жаңартылды. Қайта көріңіз.');
    return {
      leagueId: group.id, weekStart: group.weekStart, endsAt: leagueWindow(group.weekStart).endsAt,
      timezone: LEARNING_TIMEZONE, capacity: LEAGUE_CAPACITY, groupNumber: group.ordinal,
      members, myRank: mine.rank, myWeeklyXp: mine.weeklyXp, prizes: LEAGUE_PRIZES.map(prize => ({ ...prize })),
      history: past.map(item => ({
        leagueId: item.leagueId, weekStart: item.weekStart, rank: item.finalRank!, weeklyXp: item.finalXp ?? 0,
        prize: item.prize, groupSize: item.league._count.memberships,
      })),
    };
  }, { ...transactionOptions, isolationLevel: 'RepeatableRead' });
}
