/* Operator-only: creates a dedicated administrator without touching any existing account. */
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
require('@next/env').loadEnvConfig(process.cwd());
require('ts-node').register({ transpileOnly: true, compilerOptions: { module: 'CommonJS', moduleResolution: 'node' } });
const { normalizeProfileName } = require('../src/lib/profile-name.ts');
const { DEFAULT_AVATAR } = require('../src/lib/avatar.ts');
const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcryptjs');
const db = new PrismaClient();

const email = process.argv[2] || 'admin@barys.local';
const outputFile = process.argv[3];
const displayName = process.argv[4] || 'Барыс әкімшісі';
(async () => {
  if (!outputFile || !path.isAbsolute(outputFile)) throw new Error('Usage: node scripts/admin-create.cjs <email> <absolute-private-credential-file> [display-name]');
  const relative = path.relative(process.cwd(), outputFile);
  if (!relative.startsWith('..' + path.sep) && relative !== '..' && !path.isAbsolute(relative)) throw new Error('Credential file must be outside the repository');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) throw new Error('Invalid email');
  if (fs.existsSync(outputFile)) throw new Error('Credential file already exists; refusing to overwrite it');
  if (await db.user.findUnique({ where: { email }, select: { id: true } })) throw new Error('Account already exists; no password or role was changed');
  const name = normalizeProfileName(displayName);
  if (await db.communityProfile.findUnique({ where: { nameKey: name.nameKey }, select: { userId: true } })) throw new Error('Display name is already in use; choose another name');
  const password = crypto.randomBytes(24).toString('base64url');
  const hashed = await bcrypt.hash(password, 12);
  fs.mkdirSync(path.dirname(outputFile), { recursive: true });
  // Reserve the private destination before any DB write. Never print plaintext credentials.
  const fd = fs.openSync(outputFile, 'wx', 0o600);
  let created;
  try {
    // Persist the generated secret before committing an account so a disk failure
    // cannot create an administrator whose password was never recoverable.
    fs.writeFileSync(fd, JSON.stringify({ email, password, displayName: name.displayName, loginUrl: 'http://localhost:3000/login', adminUrl: 'http://localhost:3000/admin' }, null, 2) + '\n', 'utf8');
    fs.fsyncSync(fd);
    created = await db.$transaction(async tx => {
      const user = await tx.user.create({ data: { email, password: hashed, role: 'admin', hasCompletedOnboarding: true } });
      const handle = 'barys_' + crypto.createHash('sha256').update(user.id).digest('hex').slice(0, 16);
      await tx.communityProfile.create({ data: { userId: user.id, handle, ...name, nameChosen: true, avatarConfig: DEFAULT_AVATAR } });
      await tx.adminAudit.create({ data: { actorId: user.id, targetUserId: user.id, action: 'admin-created', reason: 'Жоба иесінің сұрауы бойынша жеке әкімші аккаунты құрылды.' } });
      return user;
    });
  } finally { fs.closeSync(fd); }
  console.log(JSON.stringify({ created: true, userId: created.id, email, credentialFile: outputFile }));
})().catch(error => { console.error(error.code ? 'Administrator creation failed (' + error.code + '). No credentials are printed.' : error.message); process.exitCode = 1; }).finally(() => db.$disconnect());
