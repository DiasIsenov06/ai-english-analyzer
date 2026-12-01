// Run after deploying the administrator/learner boundary. Default is read-only.
// Only stale administrator friendship and league rows are removed; learner data,
// private admin identity, check-in history and wallet ledgers remain untouched.
require('@next/env').loadEnvConfig(process.cwd());
const { PrismaClient } = require('@prisma/client');
const db = new PrismaClient();
const apply = process.argv.slice(2).includes('--apply');
(async () => {
  const report = await db.$transaction(async tx => {
    const admins = await tx.user.findMany({ where: { role: 'admin' }, select: { id: true }, orderBy: { id: 'asc' } });
    if (apply) for (const admin of admins) await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${admin.id} FOR UPDATE`;
    // Recheck after acquiring locks; never detach an account that is now a learner.
    const current = await tx.user.findMany({ where: { id: { in: admins.map(row => row.id) }, role: 'admin' }, select: { id: true } });
    const ids = current.map(row => row.id);
    const memberships = { userId: { in: ids } };
    const friendships = { OR: [{ userAId: { in: ids } }, { userBId: { in: ids } }] };
    const counts = { administrators: ids.length, leagueMemberships: await tx.leagueMembership.count({ where: memberships }), friendships: await tx.friendship.count({ where: friendships }) };
    if (apply) {
      await tx.leagueMembership.deleteMany({ where: memberships });
      await tx.friendship.deleteMany({ where: friendships });
    }
    return { mode: apply ? 'applied' : 'dry-run', ...counts };
  }, { maxWait: 15000, timeout: 30000 });
  console.log(JSON.stringify(report));
})().catch(error => { console.error('Administrator participation cleanup failed:', error.code || error.name); process.exitCode = 1; }).finally(() => db.$disconnect());
