// yudiahorro-sync: encrypted finance blobs + Web Push reminders (no amounts on the server).
const ORIGINS = ['https://santiagowarmi8-creator.github.io'];
const MAX = 2_000_000;
const PER_MIN = 120;
const hits = new Map();
const VAPID_PUBLIC = 'BKQ8Fz_4dYBhtQ79MNBFQG8mmWa-rDyVFVHkA3BiR06RS0cV1rLK-1if3gWRQW2ha3hWwYiMnP6xIvRrGTPQhIo';
const VAPID_SUB = 'mailto:santiagowarmi8@gmail.com';
const LABEL_MAX = 200;
const ITEMS_MAX = 400;
const te = new TextEncoder();

const b64u = {
  enc(buf) {
    const u = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
    let s = '';
    for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768));
    return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  },
  dec(s) {
    s = String(s || '').replace(/-/g, '+').replace(/_/g, '/');
    while (s.length % 4) s += '=';
    return Uint8Array.from(atob(s), c => c.charCodeAt(0));
  }
};
const concat = (...a) => { const n = a.reduce((x, y) => x + y.length, 0), o = new Uint8Array(n); let i = 0; for (const x of a) { o.set(x, i); i += x.length; } return o; };
const shaHex = async s => [...new Uint8Array(await crypto.subtle.digest('SHA-256', typeof s === 'string' ? te.encode(s) : s))].map(x => x.toString(16).padStart(2, '0')).join('');
const isFam = id => typeof id === 'string' && /^[a-f0-9]{64}$/.test(id);
const looksEndpoint = u => { try { const x = new URL(u); return x.protocol === 'https:' && /push|fcm|mozilla|notify|windows/i.test(x.host); } catch { return false; } };

export function sdParts(ms) {
  const d = new Date(ms - 4 * 3600 * 1000); // America/Santo_Domingo is UTC-4 year-round
  return { date: d.toISOString().slice(0, 10), hour: d.getUTCHours(), minute: d.getUTCMinutes() };
}
export function addDays(dateStr, n) {
  const d = new Date(dateStr + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
export function slotMinutes(time) {
  const [h, m] = String(time || '00:00').split(':').map(Number);
  const mm = Math.round((m || 0) / 15) * 15;
  const hh = Math.max(0, Math.min(23, h || 0)) + (mm === 60 ? 1 : 0);
  return (hh % 24) * 60 + (mm === 60 ? 0 : mm);
}
export function dueItems(items, pref, now) {
  const auto = [], custom = [];
  if (!pref || pref.enabled === false) return { auto, custom };
  const early = pref.early ? 1 : 0;
  const target = addDays(now.date, early);
  const kinds = pref.kinds || {};
  const nowMin = now.hour * 60 + now.minute;
  for (const it of items || []) {
    if (!it) continue;
    if (it.kind === 'custom') {
      if (it.date !== now.date) continue;
      const itemMin = slotMinutes(it.time);
      if (nowMin >= itemMin && nowMin < itemMin + 15) custom.push(it);
      continue;
    }
    if (now.hour !== (pref.hour ?? 8)) continue;
    if (it.date === target && kinds[it.kind] !== false) auto.push(it);
  }
  return { auto, custom };
}
export function noticeText(items, early) {
  const when = early ? 'mañana' : 'hoy';
  if (!items.length) return '';
  if (items.length === 1) {
    const it = items[0], n = it.label || '';
    if (it.kind === 'rifa') return early ? (n ? `Mañana es el sorteo: ${n}` : 'Mañana es el sorteo de una rifa') : (n ? `Hoy es el sorteo: ${n}` : 'Hoy es el sorteo de una rifa');
    if (it.kind === 'deuda') return early ? (n ? `Mañana se vence una cuota: ${n}` : 'Tienes una cuota mañana') : (n ? `Hoy se vence una cuota: ${n}` : 'Hoy se vence una cuota');
    return early ? (n ? `Tienes un pago mañana: ${n}` : 'Tienes un pago mañana') : (n ? `Hoy se vence: ${n}` : 'Tienes un pago hoy');
  }
  const names = items.map(i => i.label).filter(Boolean).slice(0, 4).join(', ');
  return `Tienes ${items.length} recordatorios ${when}${names ? ': ' + names : ''}`;
}

async function hkdf(ikm, salt, info, len) {
  const key = await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, key, len * 8));
}
async function vapidJwt(privJwk, aud, exp) {
  const head = b64u.enc(te.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const pay = b64u.enc(te.encode(JSON.stringify({ aud, exp, sub: VAPID_SUB })));
  const data = `${head}.${pay}`;
  const key = await crypto.subtle.importKey('jwk', privJwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, te.encode(data));
  return `${data}.${b64u.enc(sig)}`;
}
async function encryptPayload(plain, uaPublicB64, authB64) {
  const uaPublic = b64u.dec(uaPublicB64), auth = b64u.dec(authB64);
  const as = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const asPub = new Uint8Array(await crypto.subtle.exportKey('raw', as.publicKey));
  const uaKey = await crypto.subtle.importKey('raw', uaPublic, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: uaKey }, as.privateKey, 256));
  const ikm = await hkdf(shared, auth, concat(te.encode('WebPush: info\0'), uaPublic, asPub), 32);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(ikm, salt, te.encode('Content-Encoding: aes128gcm\0'), 16);
  const nonce = await hkdf(ikm, salt, te.encode('Content-Encoding: nonce\0'), 12);
  const aes = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, aes, concat(te.encode(plain), new Uint8Array([2]))));
  const rs = 4096, hdr = new Uint8Array(21 + asPub.length);
  hdr.set(salt, 0);
  hdr[16] = (rs >>> 24) & 255; hdr[17] = (rs >>> 16) & 255; hdr[18] = (rs >>> 8) & 255; hdr[19] = rs & 255;
  hdr[20] = asPub.length; hdr.set(asPub, 21);
  return concat(hdr, ct);
}
function privJwk(env) {
  const t = env.VAPID_PRIVATE;
  if (!t) throw new Error('missing VAPID');
  return typeof t === 'string' ? JSON.parse(t) : t;
}
async function sendPush(env, sub, payload) {
  const body = JSON.stringify(payload);
  const bin = await encryptPayload(body, sub.p256dh, sub.auth);
  const aud = new URL(sub.endpoint).origin;
  const jwt = await vapidJwt(privJwk(env), aud, Math.floor(Date.now() / 1000) + 12 * 3600);
  const res = await fetch(sub.endpoint, {
    method: 'POST',
    headers: {
      Authorization: `vapid t=${jwt}, k=${VAPID_PUBLIC}`,
      TTL: '86400',
      Urgency: 'normal',
      'Content-Encoding': 'aes128gcm',
      'Content-Type': 'application/octet-stream'
    },
    body: bin
  });
  return res;
}

async function ensureTables(env) {
  await env.DB.prepare(`CREATE TABLE IF NOT EXISTS push_subs (
    id TEXT PRIMARY KEY, family TEXT NOT NULL, endpoint TEXT NOT NULL,
    p256dh TEXT NOT NULL, auth TEXT NOT NULL, enabled INTEGER DEFAULT 1,
    kinds TEXT, early INTEGER DEFAULT 1, hour INTEGER DEFAULT 8, updated INTEGER
  )`).run();
  await env.DB.prepare(`CREATE TABLE IF NOT EXISTS push_sched (family TEXT PRIMARY KEY, items TEXT NOT NULL, updated INTEGER)`).run();
  await env.DB.prepare(`CREATE TABLE IF NOT EXISTS push_sent (id TEXT PRIMARY KEY, sent_at INTEGER)`).run();
}

function cleanItems(arr) {
  if (!Array.isArray(arr)) return [];
  const out = [];
  for (const it of arr.slice(0, ITEMS_MAX)) {
    if (!it || typeof it !== 'object') continue;
    const date = String(it.date || '');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;
    const kind = ['pago', 'deuda', 'rifa', 'custom'].includes(it.kind) ? it.kind : 'pago';
    const label = String(it.label || '').replace(/\s+/g, ' ').trim().slice(0, LABEL_MAX);
    if (!label) continue;
    const key = String(it.key || `${kind}:${date}:${label}`).slice(0, 120);
    const path = ['pagos', 'deudas', 'rifas', 'resumen', 'ajustes'].includes(it.path) ? it.path : (kind === 'rifa' ? 'rifas' : kind === 'deuda' ? 'deudas' : kind === 'custom' ? 'ajustes' : 'pagos');
    let time;
    if (kind === 'custom') {
      const [h, m] = String(it.time || '08:00').split(':').map(Number);
      let mm = Math.round((m || 0) / 15) * 15, hh = Math.max(0, Math.min(23, h || 0));
      if (mm === 60) { hh = (hh + 1) % 24; mm = 0; }
      time = String(hh).padStart(2, '0') + ':' + String(mm).padStart(2, '0');
    }
    out.push(time ? { key, date, kind, label, path, time } : { key, date, kind, label, path });
  }
  return out;
}
function cleanPref(b) {
  const kinds = b && b.kinds && typeof b.kinds === 'object' ? b.kinds : {};
  return {
    enabled: b && b.enabled === false ? 0 : 1,
    kinds: JSON.stringify({ pago: kinds.pago !== false, deuda: kinds.deuda !== false, rifa: kinds.rifa !== false }),
    early: b && Number(b.early) === 0 ? 0 : 1,
    hour: Math.max(0, Math.min(23, Number.isFinite(+b?.hour) ? +b.hour : 8))
  };
}

async function handlePush(req, env, url, cors) {
  const j = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { ...cors, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
  await ensureTables(env);
  const path = url.pathname;

  if (req.method === 'GET' && path === '/v1/push/vapid') return j({ publicKey: VAPID_PUBLIC });

  let body = {};
  if (req.method !== 'GET') {
    const t = await req.text();
    if (t.length > 80_000) return j({ error: 'too large' }, 413);
    try { body = t ? JSON.parse(t) : {}; } catch { return j({ error: 'bad json' }, 400); }
  }

  if (path === '/v1/push/subscribe' && (req.method === 'PUT' || req.method === 'POST')) {
    const family = body.family, sub = body.subscription || {};
    if (!isFam(family) || !looksEndpoint(sub.endpoint) || !sub.keys?.p256dh || !sub.keys?.auth) return j({ error: 'bad body' }, 400);
    const id = await shaHex(sub.endpoint);
    const p = cleanPref(body);
    await env.DB.prepare(`INSERT INTO push_subs (id, family, endpoint, p256dh, auth, enabled, kinds, early, hour, updated)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET family=excluded.family, endpoint=excluded.endpoint, p256dh=excluded.p256dh, auth=excluded.auth,
        enabled=excluded.enabled, kinds=excluded.kinds, early=excluded.early, hour=excluded.hour, updated=excluded.updated`)
      .bind(id, family, sub.endpoint, sub.keys.p256dh, sub.keys.auth, p.enabled, p.kinds, p.early, p.hour, Date.now()).run();
    return j({ ok: true, id });
  }

  if (path === '/v1/push/subscribe' && req.method === 'DELETE') {
    const family = body.family, endpoint = body.endpoint || (body.subscription && body.subscription.endpoint);
    if (!isFam(family) || !endpoint) return j({ error: 'bad body' }, 400);
    const id = await shaHex(endpoint);
    await env.DB.prepare('DELETE FROM push_subs WHERE id = ? AND family = ?').bind(id, family).run();
    const left = await env.DB.prepare('SELECT COUNT(*) AS n FROM push_subs WHERE family = ?').bind(family).first();
    if (!left || !left.n) await env.DB.prepare('DELETE FROM push_sched WHERE family = ?').bind(family).run();
    return j({ ok: true });
  }

  if (path === '/v1/push/schedule' && (req.method === 'PUT' || req.method === 'POST')) {
    if (!isFam(body.family)) return j({ error: 'bad body' }, 400);
    const items = cleanItems(body.items);
    await env.DB.prepare('INSERT INTO push_sched (family, items, updated) VALUES (?, ?, ?) ON CONFLICT(family) DO UPDATE SET items=excluded.items, updated=excluded.updated')
      .bind(body.family, JSON.stringify(items), Date.now()).run();
    return j({ ok: true, n: items.length });
  }

  if (path === '/v1/push/schedule' && req.method === 'DELETE') {
    if (!isFam(body.family)) return j({ error: 'bad body' }, 400);
    await env.DB.prepare('DELETE FROM push_sched WHERE family = ?').bind(body.family).run();
    return j({ ok: true });
  }

  if (path === '/v1/push/test' && req.method === 'POST') {
    const family = body.family, endpoint = body.endpoint || (body.subscription && body.subscription.endpoint);
    if (!isFam(family) || !endpoint) return j({ error: 'bad body' }, 400);
    const id = await shaHex(endpoint);
    const row = await env.DB.prepare('SELECT * FROM push_subs WHERE id = ? AND family = ?').bind(id, family).first();
    if (!row) return j({ error: 'not subscribed' }, 404);
    const payload = { title: 'Yudiahorro', body: 'Prueba de notificaciones. Si ves esto, ya están activas ✅', url: '/yudiahorro/#ajustes' };
    const res = await sendPush(env, row, payload);
    if (res.status === 404 || res.status === 410) { await env.DB.prepare('DELETE FROM push_subs WHERE id = ?').bind(id).run(); return j({ error: 'expired', status: res.status }, 410); }
    if (!res.ok) return j({ error: 'push failed', status: res.status, detail: (await res.text()).slice(0, 200) }, 502);
    return j({ ok: true, status: res.status });
  }

  return j({ error: 'not found' }, 404);
}

export async function runCron(env, nowMs = Date.now()) {
  await ensureTables(env);
  const now = sdParts(nowMs);
  const fams = await env.DB.prepare('SELECT family, items FROM push_sched').all();
  const subs = await env.DB.prepare('SELECT * FROM push_subs WHERE enabled = 1').all();
  const byFam = {};
  for (const s of (subs.results || [])) { (byFam[s.family] = byFam[s.family] || []).push(s); }
  let sent = 0, gone = 0;
  for (const f of (fams.results || [])) {
    let items = []; try { items = JSON.parse(f.items); } catch { continue; }
    const devices = byFam[f.family] || [];
    for (const sub of devices) {
      let kinds = {}; try { kinds = JSON.parse(sub.kinds || '{}'); } catch { kinds = { pago: true, deuda: true, rifa: true }; }
      const pref = { enabled: true, kinds, early: sub.early ? 1 : 0, hour: sub.hour };
      const { auto, custom } = dueItems(items, pref, now);
      const sendOne = async (fireKey, payload) => {
        const already = await env.DB.prepare('SELECT id FROM push_sent WHERE id = ?').bind(fireKey).first();
        if (already) return 'dup';
        const res = await sendPush(env, sub, payload);
        if (res.status === 404 || res.status === 410) { await env.DB.prepare('DELETE FROM push_subs WHERE id = ?').bind(sub.id).run(); return 'gone'; }
        if (!res.ok) return 'fail';
        await env.DB.prepare('INSERT OR REPLACE INTO push_sent (id, sent_at) VALUES (?, ?)').bind(fireKey, nowMs).run();
        return 'ok';
      };
      try {
        if (auto.length) {
          const path = auto[0].path || 'pagos';
          const r = await sendOne(`${sub.id}|auto|${now.date}|${pref.early}`, { title: 'Yudiahorro', body: noticeText(auto, pref.early), url: '/yudiahorro/#' + path });
          if (r === 'gone') { gone++; continue; }
          if (r === 'ok') sent++;
        }
        for (const it of custom) {
          const r = await sendOne(`${sub.id}|${it.key}`, { title: 'Yudiahorro', body: it.label, url: '/yudiahorro/#ajustes' });
          if (r === 'gone') { gone++; break; }
          if (r === 'ok') sent++;
        }
      } catch { /* keep going */ }
    }
  }
  await env.DB.prepare('DELETE FROM push_sent WHERE sent_at < ?').bind(nowMs - 14 * 864e5).run();
  return { sent, gone, date: now.date, hour: now.hour };
}

export default {
  async fetch(req, env) {
    const origin = req.headers.get('Origin') || '';
    const cors = { 'Access-Control-Allow-Origin': ORIGINS.includes(origin) ? origin : ORIGINS[0], 'Access-Control-Allow-Methods': 'GET,PUT,POST,DELETE,OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Max-Age': '86400', Vary: 'Origin' };
    const j = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { ...cors, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    if (origin && !ORIGINS.includes(origin)) return j({ error: 'origin not allowed' }, 403);
    const url = new URL(req.url);
    if (url.pathname === '/' || url.pathname === '/health') return j({ ok: true, service: 'yudiahorro-sync' });
    const now = Date.now(), ip = req.headers.get('CF-Connecting-IP') || 'x', k = ip + ':' + Math.floor(now / 60000);
    const c = (hits.get(k) || 0) + 1; hits.set(k, c); if (hits.size > 5000) hits.clear();
    if (c > PER_MIN) return j({ error: 'rate limited' }, 429);
    if (url.pathname.startsWith('/v1/push/')) return handlePush(req, env, url, cors);
    const m = url.pathname.match(/^\/v1\/blob\/([a-f0-9]{64})$/);
    if (!m) return j({ error: 'not found' }, 404);
    const id = m[1];
    if (req.method === 'GET') {
      const have = url.searchParams.get('have');
      if (have) { const v = await env.DB.prepare('SELECT ver FROM blobs WHERE id = ?').bind(id).first(); if (v && String(v.ver) === have) return j({ ver: v.ver, same: true }); }
      const r = await env.DB.prepare('SELECT ver, data, updated FROM blobs WHERE id = ?').bind(id).first();
      return j(r ? { ver: r.ver, data: r.data, updated: r.updated } : { ver: 0, data: null });
    }
    if (req.method === 'PUT') {
      if (+(req.headers.get('Content-Length') || 0) > MAX) return j({ error: 'too large' }, 413);
      const t = await req.text(); if (t.length > MAX) return j({ error: 'too large' }, 413);
      let b; try { b = JSON.parse(t); } catch { return j({ error: 'bad json' }, 400); }
      if (typeof b.data !== 'string' || !Number.isInteger(b.ver) || b.ver < 0) return j({ error: 'bad body' }, 400);
      let r;
      if (b.ver === 0) r = await env.DB.prepare('INSERT INTO blobs (id, ver, data, updated) VALUES (?, 1, ?, ?) ON CONFLICT(id) DO NOTHING').bind(id, b.data, now).run();
      else r = await env.DB.prepare('UPDATE blobs SET ver = ver + 1, data = ?, updated = ? WHERE id = ? AND ver = ?').bind(b.data, now, id, b.ver).run();
      if (!r.meta.changes) return j({ error: 'version conflict' }, 409);
      return j({ ver: b.ver + 1, updated: now });
    }
    return j({ error: 'method not allowed' }, 405);
  },
  async scheduled(event, env, ctx) {
    ctx.waitUntil(runCron(env));
  }
};
