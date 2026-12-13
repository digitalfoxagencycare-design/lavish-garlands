import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, posix } from 'node:path';

const DIST_DIR = 'dist';
const TEXT_EXTENSIONS = new Set(['.html', '.css', '.js', '.svg']);
const FORBIDDEN_TERMS = ['alina', 'irani', 'hatikvah', 'novapos', 'nova-platform'];

const REQUIRED_STRINGS = [
  'https://www.facebook.com/people/Lavish-Garlands/61597671862495/',
  'https://www.instagram.com/lavishgarlands/reposts/?hl=en',
  '919133886666',
];

function walkDist(dir, prefix = '') {
  const files = [];
  for (const entry of readdirSync(dir)) {
    const abs = join(dir, entry);
    const rel = prefix ? posix.join(prefix, entry) : entry;
    if (statSync(abs).isDirectory()) {
      files.push(...walkDist(abs, rel));
    } else {
      files.push(rel);
    }
  }
  return files;
}

const allDistFiles = walkDist(DIST_DIR);
const textContents = new Map();

for (const rel of allDistFiles) {
  const ext = rel.slice(rel.lastIndexOf('.'));
  if (TEXT_EXTENSIONS.has(ext)) {
    const buf = readFileSync(join(DIST_DIR, rel));
    const decoder = new TextDecoder('utf-8', { fatal: true });
    const text = decoder.decode(buf);
    textContents.set(rel, text);

    const lower = text.toLowerCase();
    for (const term of FORBIDDEN_TERMS) {
      if (lower.includes(term)) {
        throw new Error(`Forbidden unrelated reference "${term}" found in ${rel}`);
      }
    }
  }
}

const combinedText = Array.from(textContents.values()).join('\n');

for (const reqStr of REQUIRED_STRINGS) {
  if (!combinedText.includes(reqStr)) {
    throw new Error(`Required brand string missing from dist/: ${reqStr}`);
  }
}

// Verify all local href/src references across every HTML page
const htmlRefs = [];
for (const [rel, htmlContent] of textContents.entries()) {
  if (!rel.endsWith('.html')) continue;
  for (const match of htmlContent.matchAll(/(?:src|href)="([^"]+)"/g)) {
    const ref = match[1];
    if (
      ref.startsWith('http://') ||
      ref.startsWith('https://') ||
      ref.startsWith('mailto:') ||
      ref.startsWith('tel:') ||
      ref.startsWith('#') ||
      ref.startsWith('/#')
    ) {
      continue;
    }
    const cleanRef = ref.split(/[?#]/)[0];
    if (cleanRef === '/') {
      htmlRefs.push('index.html');
      continue;
    }
    const normalized = cleanRef.startsWith('/') ? cleanRef.slice(1) : cleanRef;
    if (
      !existsSync(join(DIST_DIR, normalized)) &&
      existsSync(join(DIST_DIR, `${normalized}.html`))
    ) {
      htmlRefs.push(`${normalized}.html`);
    } else {
      htmlRefs.push(normalized);
    }
  }
}

// Verify image and module references inside JS files
const jsRefs = [];
for (const [rel, content] of textContents.entries()) {
  if (!rel.startsWith('js/')) continue;
  for (const match of content.matchAll(/['"](images\/[^'"]+)['"]/g)) {
    jsRefs.push(match[1]);
  }
  for (const match of content.matchAll(/from\s+['"]\.\/([^'"]+)['"]/g)) {
    jsRefs.push(posix.join('js', match[1].split(/[?#]/)[0]));
  }
}

const referencedAssets = new Set([...htmlRefs, ...jsRefs]);

for (const asset of referencedAssets) {
  if (!existsSync(join(DIST_DIR, asset))) {
    throw new Error(`Missing referenced asset in dist/: ${asset}`);
  }
}

for (const file of allDistFiles) {
  if (file === 'index.html') continue;
  if (!referencedAssets.has(file)) {
    throw new Error(`Unused asset detected in dist/: ${file}`);
  }
}

console.log(
  `Asset & link verification passed: ${allDistFiles.length} files in dist/, ${referencedAssets.size} verified references, 0 unused assets.`
);
