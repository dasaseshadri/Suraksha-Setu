// PreToolUse guard: blocks edits to secrets, lockfiles and .git/.
// Reads the hook payload from stdin; exit code 2 blocks the tool call and shows stderr to Claude.
import { readFileSync } from 'node:fs';

let payload = {};
try {
  payload = JSON.parse(readFileSync(0, 'utf8'));
} catch {
  process.exit(0);
}

const filePath = String(payload?.tool_input?.file_path ?? '').replace(/\\/g, '/');
if (!filePath) process.exit(0);

const rules = [
  {
    test: (p) => /(^|\/)\.env(\.[^/]+)?$/.test(p) && !/(^|\/)\.env\.example$/.test(p),
    reason: 'environment/secret files (.env*) must be edited manually by the user',
  },
  {
    test: (p) => /(^|\/)package-lock\.json$/.test(p),
    reason: 'lockfiles are managed by npm, do not edit them directly',
  },
  {
    test: (p) => /(^|\/)\.git\//.test(p),
    reason: 'the .git directory must not be edited',
  },
];

const hit = rules.find((rule) => rule.test(filePath));
if (hit) {
  console.error(`Blocked: ${filePath}. ${hit.reason}. Ask the user to make this change manually.`);
  process.exit(2);
}
process.exit(0);
