import mongoose from 'mongoose';
import { existsSync } from 'node:fs';
import { makeModels } from './models.js';
if (existsSync('.env')) process.loadEnvFile();
const copy = (x) => JSON.parse(JSON.stringify(x));
export function validateUri(uri, test) {
  const name = test ? 'lavish_test' : 'lavish_garlands_prod';
  let url;
  try {
    url = new URL(uri);
  } catch {
    throw Error('Invalid isolated Atlas configuration');
  }
  if (
    url.protocol !== 'mongodb+srv:' ||
    url.pathname !== '/' + name ||
    !url.hostname.endsWith('.mongodb.net') ||
    [...url.searchParams.keys()].some((k) => !['retryWrites', 'w', 'appName'].includes(k)) ||
    url.hash
  )
    throw Error('Use an isolated Atlas URI for ' + name);
  return name;
}
export async function database(mode) {
  const memory = mode === 'memory',
    test = mode === 'test';
  if ((memory || test) && process.env.NODE_ENV === 'production') throw Error('Test modes disabled');
  const conn = mongoose.createConnection();
  if (!memory) {
    const uri = test ? process.env.LAVISH_TEST_URI : process.env.MONGODB_URI;
    if (!uri) throw Error((test ? 'LAVISH_TEST_URI' : 'MONGODB_URI') + ' is required');
    const dbName = validateUri(uri, test);
    try {
      await conn.openUri(uri, { dbName, serverSelectionTimeoutMS: 9000, autoIndex: true });
    } catch (error) {
      await conn.close().catch(() => {});
      const reason = ['ENOTFOUND', 'ECONNREFUSED', 'EAI_AGAIN', 'ETIMEOUT', 'ETIMEDOUT'].includes(
        error.code
      )
        ? error.code
        : 'connection failed';
      throw Error('Atlas ' + dbName + ' ' + reason);
    }
    if (test && (await conn.db.listCollections().toArray()).length) {
      await conn.close();
      throw Error('lavish_test must be empty and dedicated to this run');
    }
  }
  const models = makeModels(conn);
  if (!memory) await Promise.all(Object.values(models).map((m) => m.init()));
  let tables = Object.fromEntries(Object.keys(models).map((k) => [k, []])),
    queue = Promise.resolve();
  const matches = (x, q) => Object.entries(q).every(([k, v]) => x[k] === v);
  // Read existing documents without a destructive migration.
  function defaults(k, row) {
    if (!row) return row;
    if (k === 'Order') {
      row.source ??= 'online';
      row.paymentMethod ??= row.paymentMode === 'COD' ? 'cash' : 'razorpay';
      if (row.paymentStatus === 'failed') row.paymentStatus = 'pending';
    }
    if (k === 'Product') {
      row.stockQty ??= 50;
      row.lowStockThreshold ??= 5;
      row.trackStock ??= true;
    }
    return row;
  }
  function repo(session) {
    return {
      async find(k, q = {}) {
        const rows = memory
          ? copy(tables[k].filter((x) => matches(x, q)))
          : copy(await models[k].find(q).session(session).lean());
        return rows.map((x) => defaults(k, x));
      },
      async one(k, q) {
        return defaults(
          k,
          memory
            ? copy(tables[k].find((x) => matches(x, q)) ?? null)
            : copy(await models[k].findOne(q).session(session).lean())
        );
      },
      async save(k, v, guard = {}) {
        const M = models[k];
        if (!memory) {
          const row = v._id
            ? await M.findOneAndReplace({ _id: v._id, ...guard }, v, {
                session,
                new: true,
                runValidators: true,
              })
            : (await M.create([v], { session }))[0];
          if (!row) throw Object.assign(Error('Refresh stale record'), { status: 409 });
          return copy(row);
        }
        const doc = new M({ ...v, createdAt: v.createdAt ?? new Date(), updatedAt: new Date() });
        await doc.validate();
        const row = copy(doc),
          list = tables[k];
        for (const [fields, opts] of M.schema.indexes())
          if (
            opts.unique &&
            (!opts.sparse || Object.keys(fields).every((k) => row[k] != null)) &&
            (!opts.partialFilterExpression || !!row.courierTrackingId) &&
            list.some((x) => x._id !== row._id && Object.keys(fields).every((f) => x[f] === row[f]))
          )
            throw Object.assign(Error('Duplicate'), { code: 11000 });
        const i = list.findIndex((x) => x._id === row._id);
        if (v._id && (i < 0 || !matches(list[i], guard)))
          throw Object.assign(Error('Refresh stale record'), { status: 409 });
        if (i < 0) list.push(row);
        else list[i] = row;
        return copy(row);
      },
    };
  }
  return {
    async run(fn) {
      if (!memory) return conn.transaction((s) => fn(repo(s)));
      const work = queue.then(async () => {
        const before = structuredClone(tables);
        try {
          return await fn(repo());
        } catch (e) {
          tables = before;
          throw e;
        }
      });
      queue = work.catch(() => {});
      return work;
    },
    async close(passed = false) {
      try {
        if (test && passed && conn.name === 'lavish_test') {
          const expected = new Set(Object.values(models).map((m) => m.collection.name));
          const collections = await conn.db.listCollections().toArray();
          if (collections.some((c) => !expected.has(c.name)))
            throw Error('Unexpected collection. Refusing cleanup.');
          await conn.dropDatabase();
        }
      } finally {
        await conn.close();
      }
    },
  };
}
