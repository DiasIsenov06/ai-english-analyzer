import type { Prisma } from '@prisma/client';
import { prisma } from './prisma';
import { CommunityError, lockCommunityUsers } from './community-store';
import { deriveLearningProgress, dateKey, LEARNING_TIMEZONE, type LessonSessionRecord } from './learning-progress';
import { effectiveLoginStreak } from './community-rules';
import { leagueWeek, summarizeLeagueXp, shiftLeagueDay } from './league-rules';
import { curriculum, LEVELS } from '@/data/curriculum';
import type { AdminAccount, AdminAuditEntry, AdminOverview, AdminUserDetail, AdminUsers } from './admin-types';

const accountSelection = {
  id: true, email: true, role: true, isSuspended: true, suspensionReason: true, createdAt: true,
  communityProfile: { select: { displayName: true, handle: true, crystals: true, freezes: true, loginStreak: true, lastCheckInDate: true } },
} satisfies Prisma.UserSelect;
type AccountRecord = Prisma.UserGetPayload<{ select: typeof accountSelection }>;
const sessionSelection = { id: true, userId: true, status: true, metaJson: true, metricsJson: true, createdAt: true, updatedAt: true } satisfies Prisma.TrainingSessionSelect;
type SessionRecord = LessonSessionRecord & { userId: string };
const auditSelection = {
  id: true, action: true, reason: true, createdAt: true, targetUserId: true,
  actor: { select: { email: true, communityProfile: { select: { displayName: true } } } },
} satisfies Prisma.AdminAuditSelect;

function sessionsByUser(sessions: SessionRecord[]) {
  const groups = new Map<string, LessonSessionRecord[]>();
  for (const session of sessions) {
    const records = groups.get(session.userId) ?? [];
    records.push(session); groups.set(session.userId, records);
  }
  return groups;
}
function accountDto(record: AccountRecord, sessions: LessonSessionRecord[], now: Date): AdminAccount {
  const progress = deriveLearningProgress(sessions, { now });
  const profile = record.communityProfile;
  return {
    id: record.id, email: record.email, displayName: profile?.displayName ?? 'Профиль әлі толтырылмаған', handle: profile?.handle ?? null,
    role: record.role === 'admin' ? 'admin' : 'user', isSuspended: record.isSuspended, suspensionReason: record.suspensionReason,
    createdAt: record.createdAt.toISOString(), totalXp: progress.totalXp,
    weeklyXp: summarizeLeagueXp(sessions, leagueWeek(now).weekStart, now).weeklyXp,
    completedLessons: progress.completedLessonIds.length, loginStreak: profile ? effectiveLoginStreak(profile, now) : 0,
    crystals: profile?.crystals ?? 0, freezes: profile?.freezes ?? 0,
  };
}
async function auditDto(rows: Prisma.AdminAuditGetPayload<{ select: typeof auditSelection }>[]): Promise<AdminAuditEntry[]> {
  const ids = [...new Set(rows.flatMap(row => row.targetUserId ? [row.targetUserId] : []))];
  const targets = ids.length ? await prisma.user.findMany({ where: { id: { in: ids } }, select: { id: true, email: true, communityProfile: { select: { displayName: true } } } }) : [];
  const targetNames = new Map(targets.map(target => [target.id, target.communityProfile?.displayName ?? target.email]));
  return rows.map(row => ({ id: row.id, action: row.action, reason: row.reason, createdAt: row.createdAt.toISOString(),
    actor: row.actor.communityProfile?.displayName ?? row.actor.email, targetUserId: row.targetUserId,
    targetName: row.targetUserId ? targetNames.get(row.targetUserId) ?? 'Бұрынғы аккаунт' : null }));
}

export async function getAdminOverview(now = new Date()): Promise<AdminOverview> {
  const weekStart = leagueWeek(now).weekStart;
  const firstDay = shiftLeagueDay(dateKey(now), -6);
  const [users, admins, suspended, active, sessions, balances, weekGroups, auditRows] = await Promise.all([
    prisma.user.count(), prisma.user.count({ where: { role: 'admin' } }), prisma.user.count({ where: { isSuspended: true } }),
    prisma.dailyCheckIn.findMany({ where: { user: { role: 'user' }, dayKey: { gte: firstDay, lte: dateKey(now) } }, distinct: ['userId'], select: { userId: true } }),
    prisma.trainingSession.findMany({ where: { user: { role: 'user' }, status: 'completed', metaJson: { contains: '"source":"lesson"' } }, select: sessionSelection }),
    prisma.communityProfile.aggregate({ where: { user: { role: 'user' } }, _sum: { crystals: true } }),
    prisma.leagueGroup.count({ where: { weekStart, memberships: { some: { user: { role: 'user' } } } } }),
    prisma.adminAudit.findMany({ orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: 40, select: auditSelection }),
  ]);
  let totalXp = 0, weeklyXp = 0, completedLessons = 0;
  for (const records of sessionsByUser(sessions).values()) {
    const progress = deriveLearningProgress(records, { now });
    totalXp += progress.totalXp; completedLessons += progress.completedLessonIds.length;
    weeklyXp += summarizeLeagueXp(records, weekStart, now).weeklyXp;
  }
  return { generatedAt: now.toISOString(), weekStart, timezone: LEARNING_TIMEZONE,
    stats: { users, admins, suspended, active7Days: active.length, totalXp, weeklyXp, completedLessons, crystalsInCirculation: balances._sum.crystals ?? 0, weekGroups },
    system: { database: 'ok', aiEnabled: Boolean((process.env.AI_ENABLED !== 'false' && (process.env.GEMINI_API_KEY?.trim() || process.env.OPENAI_API_KEY?.trim())) || (process.env.GROQ_TUTOR_ENABLED === 'true' && process.env.GROQ_API_KEY?.trim())), externalAiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim() || process.env.OPENAI_API_KEY?.trim() || process.env.GROQ_API_KEY?.trim()) },
    curriculum: LEVELS.map(level => { const lessons = curriculum.filter(lesson => lesson.level === level); return { level, lessons: lessons.length,
      exercises: lessons.reduce((sum, lesson) => sum + lesson.exercises.length, 0), items: lessons.map(lesson => ({ id: lesson.id, title: lesson.title, exercises: lesson.exercises.length })) }; }),
    audit: await auditDto(auditRows),
  };
}

export async function listAdminUsers(query: string, page: number, status: string, now = new Date()): Promise<AdminUsers> {
  const q = query.trim();
  if (q.length > 80 || /[\p{Cc}\p{Cf}]/u.test(q) || !Number.isSafeInteger(page) || page < 1 || page > 100000 || !['all', 'active', 'suspended'].includes(status)) throw new CommunityError(400, 'Іздеу параметрлері дұрыс емес.');
  const pageSize = 20;
  const where: Prisma.UserWhereInput = { ...(status === 'all' ? {} : { isSuspended: status === 'suspended' }), ...(q ? { OR: [
    { email: { contains: q, mode: 'insensitive' } }, { communityProfile: { is: { OR: [{ displayName: { contains: q, mode: 'insensitive' } }, { handle: { contains: q.replace(/^@/, ''), mode: 'insensitive' } }] } } },
  ] } : {}) };
  const [total, records] = await prisma.$transaction([
    prisma.user.count({ where }),
    prisma.user.findMany({ where, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], skip: (page - 1) * pageSize, take: pageSize, select: accountSelection }),
  ]);
  const sessions = await prisma.trainingSession.findMany({ where: { userId: { in: records.map(user => user.id) }, status: 'completed', metaJson: { contains: '"source":"lesson"' } }, select: sessionSelection });
  const grouped = sessionsByUser(sessions);
  return { users: records.map(user => accountDto(user, grouped.get(user.id) ?? [], now)), total, page, pageSize, pages: Math.max(1, Math.ceil(total / pageSize)) };
}

export async function getAdminUser(userId: string, now = new Date()): Promise<AdminUserDetail> {
  const record = await prisma.user.findUnique({ where: { id: userId }, select: accountSelection });
  if (!record) throw new CommunityError(404, 'Аккаунт табылмады.');
  const [sessions, wallet, leagues, auditRows] = await Promise.all([
    prisma.trainingSession.findMany({ where: { userId, status: 'completed', metaJson: { contains: '"source":"lesson"' } }, select: sessionSelection }),
    prisma.crystalTransaction.findMany({ where: { userId }, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: 20, select: { id: true, reason: true, amount: true, balanceAfter: true, createdAt: true } }),
    prisma.leagueMembership.findMany({ where: { userId }, orderBy: { weekStart: 'desc' }, take: 12, select: { weekStart: true, finalRank: true, finalXp: true, prize: true, league: { select: { ordinal: true } } } }),
    prisma.adminAudit.findMany({ where: { targetUserId: userId }, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: 20, select: auditSelection }),
  ]);
  const progress = deriveLearningProgress(sessions, { now });
  return { user: accountDto(record, sessions, now),
    learning: { accuracy: progress.accuracy, practiceDays: progress.practiceDays, levels: progress.levels,
      recentAttempts: progress.recentAttempts.map(({ title, level, accuracy, xpEarned, completedAt }) => ({ title, level, accuracy, xpEarned, completedAt })) },
    wallet: wallet.map(row => ({ ...row, createdAt: row.createdAt.toISOString() })),
    leagues: leagues.map(({ league, ...row }) => ({ ...row, groupNumber: league.ordinal })), audit: await auditDto(auditRows) };
}

export async function changeAccountStatus(actorId: string, targetUserId: string, action: unknown, reason: unknown) {
  if (typeof action !== 'string' || !['suspend', 'restore'].includes(action) || typeof reason !== 'string' || reason.trim().length < 5 || reason.trim().length > 300 || /[\p{Cc}\p{Cf}]/u.test(reason)) throw new CommunityError(400, 'Әрекетті таңдап, 5–300 таңбалы себебін жазыңыз.');
  if (actorId === targetUserId) throw new CommunityError(409, 'Өз аккаунтыңызға шектеу қоя алмайсыз.');
  await prisma.$transaction(async tx => {
    await lockCommunityUsers(tx, [actorId, targetUserId]);
    // Recheck authorization after locks, including a concurrent suspension/demotion.
    const actor = await tx.user.findUnique({ where: { id: actorId }, select: { role: true, isSuspended: true } });
    if (actor?.role !== 'admin' || actor.isSuspended) throw new CommunityError(403, 'Әкімші рұқсаты жоқ.');
    const target = await tx.user.findUnique({ where: { id: targetUserId }, select: { role: true, isSuspended: true } });
    if (!target) throw new CommunityError(404, 'Аккаунт табылмады.');
    if (target.role === 'admin') throw new CommunityError(409, 'Әкімші аккаунты бұл панельден шектелмейді.');
    const isSuspended = action === 'suspend';
    const wasSuspended = target.isSuspended;
    if (wasSuspended === isSuspended) return; // A repeated request is not a second action.
    await tx.user.update({ where: { id: targetUserId }, data: { isSuspended, suspensionReason: isSuspended ? reason.trim() : null } });
    await tx.adminAudit.create({ data: { actorId, targetUserId, action: isSuspended ? 'account-suspended' : 'account-restored', reason: reason.trim(), detailsJson: JSON.stringify({ wasSuspended, isSuspended }) } });
  }, { isolationLevel: 'ReadCommitted', maxWait: 15000, timeout: 20000 });
  return getAdminUser(targetUserId);
}
