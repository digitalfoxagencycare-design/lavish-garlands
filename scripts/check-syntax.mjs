import { execFileSync } from 'node:child_process';
import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const roots = ['dist/js', 'scripts', 'tests'];
const targets = ['eslint.config.mjs', 'playwright.config.mjs'];

function collectFiles(dir) {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) {
      collectFiles(full);
    } else if (full.endsWith('.js') || full.endsWith('.mjs')) {
      targets.push(full);
    }
  }
}

for (const root of roots) {
  collectFiles(root);
}

for (const file of targets) {
  execFileSync(process.execPath, ['--check', file], { stdio: 'inherit' });
}

console.log(`Syntax check passed for ${targets.length} JavaScript files.`);
