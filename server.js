require('dotenv').config();

const path = require('path');
const express = require('express');
const cors = require('cors');
const crypto = require('crypto');

const { createToken, verifyToken, matchesDomain } = require('./lib/license');
const store = require('./lib/store');

const app = express();
app.use(cors());
app.use(express.json({ limit: '64kb' }));
app.use(express.static(path.join(__dirname, 'public')));

const ADMIN_TOKEN = process.env.ADMIN_TOKEN || '';
const keyFor = (sub) => `lic:${String(sub || '').toLowerCase()}`;

function requireAdmin(req, res) {
  const provided = req.header('x-admin-token') || (req.header('authorization') || '').replace(/^Bearer\s+/i, '');
  if (!ADMIN_TOKEN) {
    res.status(500).json({ valid: false, reason: 'admin_token_not_set' });
    return false;
  }
  if (provided !== ADMIN_TOKEN) {
    res.status(401).json({ valid: false, reason: 'unauthorized' });
    return false;
  }
  return true;
}

app.get('/', (req, res) => {
  res.json({
    service: 'atrium-license-server',
    ok: true,
    storage: store.USE_UPSTASH ? 'upstash' : 'memory',
    require_domain: String(process.env.REQUIRE_DOMAIN || 'true') === 'true',
    ui: '/admin',
  });
});

app.get('/admin', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.post('/api/license/validate', async (req, res) => {
  try {
    const { token, domain } = req.body || {};
    const result = verifyToken(token);
    if (!result.valid) return res.json({ valid: false, reason: result.reason });

    if (!matchesDomain(result.data, domain)) {
      return res.json({ valid: false, reason: 'domain' });
    }

    const record = await store.get(keyFor(result.data.sub || domain));
    if (record && record.revoked) {
      return res.json({ valid: false, reason: 'revoked' });
    }

    return res.json({ valid: true, reason: 'ok', exp: result.data.exp || 0 });
  } catch (e) {
    return res.status(500).json({ valid: false, reason: 'server_error' });
  }
});

app.post('/api/license/activate', async (req, res) => {
  try {
    const { token, domain } = req.body || {};
    const result = verifyToken(token);
    if (!result.valid) return res.json({ valid: false, reason: result.reason });

    if (!matchesDomain(result.data, domain)) {
      return res.json({ valid: false, reason: 'domain' });
    }

    const key = keyFor(result.data.sub || domain);
    const record = (await store.get(key)) || {};
    if (record.revoked) return res.json({ valid: false, reason: 'revoked' });

    if (!record.activated_at) {
      record.activated_at = new Date().toISOString();
      record.domain = domain || record.domain;
      await store.set(key, record);
    }

    return res.json({ valid: true, reason: 'ok', exp: result.data.exp || 0 });
  } catch (e) {
    return res.status(500).json({ valid: false, reason: 'server_error' });
  }
});

app.post('/api/license/create', async (req, res) => {
  if (!requireAdmin(req, res)) return;
  try {
    const { sub, exp, note } = req.body || {};
    if (!sub) return res.status(400).json({ valid: false, reason: 'sub_required' });

    const token = createToken({
      sub: String(sub).toLowerCase(),
      exp: Number(exp) || 0,
      note,
    });

    const key = keyFor(sub);
    const record = (await store.get(key)) || {};
    record.revoked = false;
    record.note = note || record.note;
    record.exp = Number(exp) || 0;
    record.created_at = record.created_at || new Date().toISOString();
    await store.set(key, record);

    return res.json({ valid: true, token, sub: String(sub).toLowerCase(), exp: Number(exp) || 0 });
  } catch (e) {
    return res.status(500).json({ valid: false, reason: e.message });
  }
});

app.post('/api/license/revoke', async (req, res) => {
  if (!requireAdmin(req, res)) return;
  try {
    const { sub } = req.body || {};
    if (!sub) return res.status(400).json({ valid: false, reason: 'sub_required' });
    const key = keyFor(sub);
    const record = (await store.get(key)) || {};
    record.revoked = true;
    await store.set(key, record);
    return res.json({ valid: true, revoked: true, sub: String(sub).toLowerCase() });
  } catch (e) {
    return res.status(500).json({ valid: false, reason: e.message });
  }
});

app.get('/api/license/list', async (req, res) => {
  if (!requireAdmin(req, res)) return;
  try {
    const keys = await store.keys('lic:');
    const items = [];
    for (const k of keys) {
      const rec = await store.get(k);
      if (rec) items.push({ sub: k.replace(/^lic:/, ''), ...rec });
    }
    return res.json({ valid: true, items });
  } catch (e) {
    return res.status(500).json({ valid: false, reason: e.message });
  }
});

if (require.main === module) {
  const port = process.env.PORT || 3000;
  app.listen(port, () => console.log(`[license-server] listening on :${port}`));
}

module.exports = app;