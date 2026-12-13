import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import sharp from 'sharp';
const derive = promisify(scrypt);
export function check(ok, message = 'Invalid input', status = 400) {
  if (!ok) throw Object.assign(Error(message), { status });
}
export function text(v, max = 100, required = true) {
  check(
    typeof v === 'string' &&
      v.trim().length <= max &&
      (!required || v.trim()) &&
      ![...v].some((c) => c.charCodeAt(0) < 32 && !['\n', '\t'].includes(c)),
    'Please check the required fields'
  );
  return v.trim();
}
export function num(v, max = 1000000, min = 0) {
  check(Number.isSafeInteger(v) && v >= min && v <= max, 'Invalid numeric value');
  return v;
}
export const hash = async (value, salt = randomBytes(16).toString('hex')) =>
  salt + ':' + (await derive(value, salt, 64, { N: 32768, maxmem: 67108864 })).toString('hex');
export async function verify(value, encoded) {
  const guess = await hash(value, encoded?.split(':')[0]);
  return !!encoded && timingSafeEqual(Buffer.from(guess), Buffer.from(encoded));
}
export async function photo(buf) {
  check(Buffer.isBuffer(buf) && buf.length <= 250 * 1024 && buf.length > 12, 'Invalid image size');
  const fmt = buf.subarray(0, 3).equals(Buffer.from('ffd8ff', 'hex'))
    ? 'jpeg'
    : buf.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'))
      ? 'png'
      : buf.toString('latin1', 0, 4) === 'RIFF' && buf.toString('latin1', 8, 12) === 'WEBP'
        ? 'webp'
        : null;
  check(
    fmt && !/<\s*(?:svg|html|script|iframe|!doctype|body|head|img)\b/i.test(buf.toString('latin1')),
    'JPEG, PNG or WebP only',
    415
  );
  try {
    const img = sharp(buf, { limitInputPixels: 16000000, failOn: 'warning' });
    const meta = await img.metadata();
    if (meta.format !== fmt || meta.pages > 1) throw Error();
    const out = await img
      .rotate()
      .resize(1200, 1200, { fit: 'inside', withoutEnlargement: true })
      .jpeg({ quality: 82 })
      .toBuffer();
    check(out.length <= 250 * 1024, 'Reduce image dimensions', 413);
    return out.toString('base64');
  } catch (e) {
    if (e.status) throw e;
    check(false, 'Invalid image data', 415);
  }
}
