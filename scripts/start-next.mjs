import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { constants } from 'node:os';

const require = createRequire(import.meta.url);
// Use the certificates already trusted by the OS, while retaining TLS verification.
// Older Node releases without this flag keep their normal certificate behavior.
const trustFlags = process.allowedNodeEnvironmentFlags.has('--use-system-ca')
  ? ['--use-system-ca']
  : [];
const child = spawn(process.execPath, [
  ...process.execArgv,
  ...trustFlags,
  require.resolve('next/dist/bin/next'),
  ...process.argv.slice(2),
], { stdio: 'inherit', env: process.env });

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, () => { if (!child.killed) child.kill(signal); });
}
child.once('error', () => {
  console.error('Next.js could not start. Check the Node installation and project dependencies.');
  process.exitCode = 1;
});
child.once('exit', (code, signal) => {
  process.exitCode = code ?? (signal ? 128 + (constants.signals[signal] ?? 1) : 1);
});
