import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

function npm(args) {
  const command = process.platform === 'win32' ? 'npm.cmd' : 'npm';
  const result = spawnSync(command, args, { stdio: 'inherit', shell: process.platform === 'win32' });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}

const marker = 'node_modules/.service-pulse-lock';
const lockHash = createHash('sha256').update(readFileSync('package-lock.json')).digest('hex');
if (!existsSync(marker) || readFileSync(marker, 'utf8') !== lockHash ||
    !existsSync('node_modules/vite/package.json')) {
  npm(['ci', '--include=dev', '--no-audit', '--no-fund', '--prefer-offline']);
  writeFileSync(marker, lockHash);
}

npm(['run', 'build']);
await import('../server.js');
