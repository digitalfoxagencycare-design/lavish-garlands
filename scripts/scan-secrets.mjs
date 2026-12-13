import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const SECRET_PATTERNS = [
  { name: 'Private key block', regex: /-----BEGIN [A-Z ]*PRIVATE KEY-----/ },
  { name: 'Google API key', regex: /AIza[0-9A-Za-z_-]{35}/ },
  { name: 'GitHub token', regex: /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{20,}\b/ },
  { name: 'AWS Access Key ID', regex: /\bAKIA[0-9A-Z]{16}\b/ },
  { name: 'Razorpay live/test secret', regex: /\brzp_(?:live|test)_[A-Za-z0-9]{10,}\b/ },
  { name: 'Slack token', regex: /\bxox[baprs]-[A-Za-z0-9-]{10,}\b/ },
];

const TEXT_EXTENSIONS = new Set([
  '.html',
  '.css',
  '.js',
  '.mjs',
  '.json',
  '.yml',
  '.yaml',
  '.md',
  '.conf',
  '.snippet',
  '.example',
]);

const trackedOutput = execFileSync('git', ['ls-files'], { encoding: 'utf8' });
const files = trackedOutput.split(/\r?\n/).filter(Boolean);

for (const file of files) {
  const dot = file.lastIndexOf('.');
  const ext = dot >= 0 ? file.slice(dot) : '';
  if (!TEXT_EXTENSIONS.has(ext) && file !== 'Dockerfile') continue;
  if (file === 'scripts/scan-secrets.mjs') continue;

  const content = readFileSync(file, 'utf8');
  for (const pattern of SECRET_PATTERNS) {
    if (pattern.regex.test(content)) {
      throw new Error(`Potential secret (${pattern.name}) found in tracked file: ${file}`);
    }
  }
}

console.log(`Secret scan passed across ${files.length} tracked files.`);
