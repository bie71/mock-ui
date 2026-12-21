import { join } from 'node:path';

const root = join(import.meta.dir, '..');

const server = Bun.spawn(['bun', '--watch', 'server/index.ts'], {
  cwd: root,
  stdout: 'inherit',
  stderr: 'inherit',
  env: { ...process.env },
});

const web = Bun.spawn(['bunx', 'vite'], {
  cwd: root,
  stdout: 'inherit',
  stderr: 'inherit',
  env: { ...process.env },
});

function shutdown() {
  server.kill();
  web.kill();
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

await Promise.race([server.exited, web.exited]);
shutdown();
