import { createHash } from 'node:crypto';
import { readFileSync, cpSync, mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
const baseline = {
  'dist/about.html': 'f2c530928e48eedc4e8263535d2a6719e0deea9c',
  'dist/contact.html': '8839db5b3158b1b622fe5d875474ef8c79bb27c9',
  'dist/privacy-policy.html': '9e4f3fb22872912f898406f4b1ea6afa97aa54e7',
  'dist/refund-policy.html': '28f2d7c6cbbe7b520a6eb219fd473b807030886a',
  'dist/shipping-policy.html': '32eff83169422f9a4d734d9b983807922606f59b',
  'dist/terms-and-conditions.html': '6610de9cd2fdab26f541c7266c894423990c87ed',
  'default.conf': '6133b1c70ef2702e6604e47a81f6cf749287e1e9',
  'security-headers.snippet': '9ccd636e7f6f1d6f63dd1972aa5756d0a1e6bfe8',
};
for (const [file, sha] of Object.entries(baseline)) {
  const bytes = Buffer.from(readFileSync(file, 'utf8').replaceAll('\r\n', '\n'));
  if (
    createHash('sha1')
      .update('blob ' + bytes.length + '\0')
      .update(bytes)
      .digest('hex') !== sha
  )
    throw Error('Protected KYC or routing file changed: ' + file);
}
for (const s of ['check-syntax', 'verify-assets'])
  execFileSync(process.execPath, ['scripts/' + s + '.mjs'], { stdio: 'inherit' });
mkdirSync('build', { recursive: true });
cpSync('dist', 'build', { recursive: true });
console.log('Static release in build/. KYC, Nginx and headers match main at 7b51d46.');
