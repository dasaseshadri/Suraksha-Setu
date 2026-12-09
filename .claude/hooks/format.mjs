// PostToolUse hook: runs Prettier on edited TypeScript files under agent/. Never fails the tool call.
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';

try {
  const payload = JSON.parse(readFileSync(0, 'utf8'));
  const filePath = String(payload?.tool_input?.file_path ?? '');
  const normalized = filePath.replace(/\\/g, '/');

  if (/(^|\/)agent\/.*\.(ts|tsx)$/.test(normalized) && !filePath.includes('"')) {
    spawnSync(`npx prettier --write "${filePath}"`, { stdio: 'ignore', shell: true });
  }
} catch {
  // formatting is best effort
}
process.exit(0);
