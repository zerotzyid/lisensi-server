/**
 * Storage: in-memory Map (works locally & on Vercel per-instance),
 * with optional Upstash Redis (recommended for Vercel persistence).
 *
 * Env:
 *   UPSTASH_REDIS_REST_URL
 *   UPSTASH_REDIS_REST_TOKEN
 */
const mem = new Map();

const USE_UPSTASH = !!(process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN);

async function upstashCmd(args) {
  const url = `${process.env.UPSTASH_REDIS_REST_URL.replace(/\/$/, '')}/pipeline`;
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${process.env.UPSTASH_REDIS_REST_TOKEN}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(args),
  });
  if (!res.ok) throw new Error(`Upstash error ${res.status}`);
  return res.json();
}

async function get(key) {
  if (USE_UPSTASH) {
    const r = await upstashCmd([['GET', key]]);
    const v = r?.[0]?.result;
    return v == null ? null : JSON.parse(v);
  }
  return mem.get(key) || null;
}

async function set(key, value) {
  if (USE_UPSTASH) {
    await upstashCmd([['SET', key, JSON.stringify(value)]]);
    return;
  }
  mem.set(key, value);
}

async function del(key) {
  if (USE_UPSTASH) {
    await upstashCmd([['DEL', key]]);
    return;
  }
  mem.delete(key);
}

async function keys(prefix) {
  if (USE_UPSTASH) {
    const r = await upstashCmd([['KEYS', `${prefix}*`]]);
    return r?.[0]?.result || [];
  }
  return [...mem.keys()].filter((k) => k.startsWith(prefix));
}

module.exports = { get, set, del, keys, USE_UPSTASH };