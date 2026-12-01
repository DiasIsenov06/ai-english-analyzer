// One-time, idempotent upgrade for profiles created before names were unique.
// Default is read-only. After a verified backup and migrate deploy, pass --apply.
const { createRequire } = require('node:module');
const { createHash } = require('node:crypto');
const path = require('node:path');
const req = createRequire(path.join(process.cwd(), 'package.json'));
req('@next/env').loadEnvConfig(process.cwd());
req('ts-node').register({ transpileOnly: true, compilerOptions: { module: 'CommonJS', moduleResolution: 'node' } });
const { normalizeProfileName } = req(path.join(process.cwd(), 'src/lib/profile-name.ts'));
const { DEFAULT_AVATAR } = req(path.join(process.cwd(), 'src/lib/avatar.ts'));
const { PrismaClient } = req('@prisma/client');
const db = new PrismaClient();
const apply = process.argv.slice(2).includes('--apply');

function planProfiles(profiles) {
  const occupied = new Map(profiles.filter(row => row.nameKey).map(row => [row.nameKey, row.userId]));
  const changes = [];
  for (const row of profiles) {
    let normalized;
    let requiresChoice = !row.nameChosen && /^Үйренуші [A-F0-9]{4,}$/iu.test(row.displayName);
    try { normalized = normalizeProfileName(row.displayName); } catch { requiresChoice = true; }
    if (!normalized || (occupied.has(normalized.nameKey) && occupied.get(normalized.nameKey) !== row.userId)) {
      requiresChoice = true;
      const suffix = createHash('sha256').update(row.userId).digest('hex').slice(0, 16);
      normalized = normalizeProfileName('Үйренуші ' + suffix);
      if (occupied.has(normalized.nameKey) && occupied.get(normalized.nameKey) !== row.userId) throw new Error('Fallback name collision; manual review required');
    }
    occupied.set(normalized.nameKey, row.userId);
    const data = { ...normalized, nameChosen: !requiresChoice };
    if (!row.avatarConfig) data.avatarConfig = DEFAULT_AVATAR;
    if (row.nameKey !== data.nameKey || row.displayName !== data.displayName || row.nameChosen !== data.nameChosen || !row.avatarConfig) changes.push({ userId: row.userId, data, renamed: row.displayName !== data.displayName });
  }
  return changes;
}

(async () => {
  const result = await db.$transaction(async tx => {
    if (apply) {
      await tx.$executeRawUnsafe("SELECT pg_advisory_xact_lock(hashtextextended('aea:identity:backfill', 0))");
      await tx.$queryRawUnsafe('SELECT "userId" FROM "CommunityProfile" ORDER BY "userId" FOR UPDATE');
    }
    const profiles = await tx.communityProfile.findMany({ orderBy: [{ createdAt: 'asc' }, { userId: 'asc' }] });
    const changes = planProfiles(profiles);
    if (apply) for (const change of changes) await tx.communityProfile.update({ where: { userId: change.userId }, data: change.data });
    return { mode: apply ? 'applied' : 'dry-run', profiles: profiles.length, updates: changes.length, namesRequiringNewChoice: changes.filter(row => !row.data.nameChosen).length, renamedConflictingOrInvalid: changes.filter(row => row.renamed).length };
  }, { isolationLevel: 'Serializable', maxWait: 15000, timeout: 60000 });
  console.log(JSON.stringify(result, null, 2));
})().catch(error => { console.error('Identity upgrade failed:', error.code || error.name); process.exitCode = 1; }).finally(() => db.$disconnect());
