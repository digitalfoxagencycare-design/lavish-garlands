import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { database } from './db.js';
import { hash, check } from './security.js';
const catalogFile = new URL('../dist/api/v1/catalog.json', import.meta.url);
const catalog = existsSync(catalogFile)
  ? JSON.parse(readFileSync(catalogFile, 'utf8').replace(/^\uFEFF/, ''))
  : { settings: {}, products: [] };
export async function seed(db, demo = false) {
  check(!demo || process.env.NODE_ENV !== 'production', 'Demo disabled');
  const phone = demo ? '9000000099' : process.env.ADMIN_PHONE;
  const password = demo ? randomBytes(15).toString('base64url') : process.env.ADMIN_PASSWORD;
  check(/^[6-9]\d{9}$/.test(phone) && password?.length >= 14, 'Set strong admin credentials');
  return db.run(async (r) => {
    if (!(await r.one('StoreSettings', { key: 'store' })))
      await r.save('StoreSettings', { ...catalog.settings, key: 'store' });
    for (const [name, unit, minQty] of [
      ['Red Roses', 'bunches', 3],
      ['Jasmine / Mallepoola', 'kg', 1],
      ['Marigold', 'kg', 2],
      ['Lotus', 'pcs', 10],
      ['Gypsy', 'bunches', 2],
      ['Ribbon & Packing', 'pcs', 10],
    ]) {
      if (!(await r.one('FlowerInventoryItem', { name })))
        await r.save('FlowerInventoryItem', { name, unit, minQty, currentQty: 0 });
    }
    for (const p of catalog.products)
      if (!(await r.one('Product', { slug: p.slug }))) await r.save('Product', p);
    const existing = await r.one('User', { phone });
    if (existing) {
      check(existing.role === 'admin', 'Phone belongs to a customer');
      return null;
    }
    await r.save('User', {
      name: 'Lavish Garlands',
      phone,
      passwordHash: await hash(password),
      role: 'admin',
    });
    return demo ? { phone, password } : null;
  });
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const db = await database('prod');
  try {
    await seed(db);
    console.log('Catalog and admin ready. Existing credentials unchanged.');
  } finally {
    await db.close();
  }
}
