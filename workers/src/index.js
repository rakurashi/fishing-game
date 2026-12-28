/* 日本全国釣り紀行 アカウントAPI（Cloudflare Workers + D1、無料プラン前提）
 *
 * エンドポイント:
 *   POST /api/register        {username,password,save?}  登録（今のセーブ引き継ぎ）
 *   POST /api/login           {username,password}        ログイン（5回失敗で15分ロック）
 *   POST /api/logout          （Bearer）                 ログアウト
 *   GET  /api/me              （Bearer）                 自分のアカウント情報
 *   GET  /api/save            （Bearer）                 セーブ取得
 *   PUT  /api/save            （Bearer）{save}           セーブ保存（ランキング・主記録も更新）
 *   GET  /api/ranking/money                              所持金ランキング（登録ユーザーのみ）
 *   GET  /api/ranking/boss                               主の記録（登録ユーザーのみ）
 *   GET  /api/ranking/spots                              釣り場別・最高売値（11か所まとめて、サイズ併記）
 *   GET  /api/ranking/spot/:spotId                       釣り場別・最高売値（1か所、サイズ併記）
 *   POST /api/access/ping     {visitorId,countVisit}    アクセス記録（総数＋直近5分の人数）
 *   GET  /api/access                                     アクセス数取得
 *   POST /api/admin/seed-master（X-Admin-Secret）        マスター「らくらし」作成/更新
 *
 * 秘密情報は wrangler secret で入れる（コードに書かない）:
 *   ADMIN_SECRET     … seed-master 用
 *   MASTER_PASSWORD  … マスターアカウントのパスワード
 * マスターは is_master=1。全開放はサーバーが用意したセーブを渡す方式で、
 * 公開ゲーム側にテスト/全開放機能は入れない。ランキングからは除外する。
 */
import { FISH_MAX, FISH_INFO, SPOT_IDS, GEAR_IDS, BOSSES } from './master-data.js';

const ALLOWED_ORIGINS = [
  'https://rakurashi.github.io',
  'http://localhost:8000',
  'http://127.0.0.1:8000',
];
const SESSION_DAYS = 90;
const LOCK_THRESHOLD = 5;
const LOCK_MS = 15 * 60 * 1000;
const PBKDF2_ITERATIONS = 100000;
const MAX_SAVE_BYTES = 512 * 1024;
const MASTER_USERNAME = 'らくらし';
const ACCESS_WINDOW_MS = 5 * 60 * 1000;
const ACCESS_RETENTION_MS = 24 * 60 * 60 * 1000;

/* ---------- ユーティリティ ---------- */
const enc = new TextEncoder();
const b64 = buf => btoa(String.fromCharCode(...new Uint8Array(buf)));
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const hex = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');

function corsHeaders(req) {
  const origin = req.headers.get('Origin') || '';
  const allow = ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0];
  return {
    'Access-Control-Allow-Origin': allow,
    'Access-Control-Allow-Methods': 'GET,POST,PUT,OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type,Authorization,X-Admin-Secret',
    'Access-Control-Max-Age': '86400',
    'Vary': 'Origin',
  };
}
function json(req, status, obj) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', ...corsHeaders(req) },
  });
}
const err = (req, status, message) => json(req, status, { ok: false, error: message });

async function readBody(req) {
  const text = await req.text();
  if (text.length > MAX_SAVE_BYTES + 65536) throw new Error('too-large');
  try { return JSON.parse(text || '{}'); } catch { throw new Error('bad-json'); }
}

async function hashPassword(password, saltB64) {
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt: unb64(saltB64), iterations: PBKDF2_ITERATIONS }, key, 256);
  return b64(bits);
}
function timingSafeEqual(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
async function sha256Hex(text) {
  return hex(await crypto.subtle.digest('SHA-256', enc.encode(text)));
}
function newToken() {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return b64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function validateCredentials(username, password) {
  if (typeof username !== 'string' || typeof password !== 'string') return 'ユーザー名とパスワードを入力してください';
  const name = username.trim();
  if (name.length < 2 || name.length > 20) return 'ユーザー名は2〜20文字で入力してください';
  if (/[\u0000-\u001f\u007f]/.test(name)) return 'ユーザー名に使えない文字が含まれています';
  if (password.length < 8) return 'パスワードは8文字以上で入力してください';
  if (password.length > 128) return 'パスワードが長すぎます';
  return null;
}
const normName = name => name.trim().toLowerCase();

/* ---------- セーブ検証・集計 ---------- */
// クライアント申告のセーブをそのまま信じず、範囲だけは常識内に丸める（趣味ゲーム前提の軽い対策）
function sanitizeSave(save) {
  if (!save || typeof save !== 'object' || Array.isArray(save)) return null;
  const money = Number.isFinite(save.money) ? Math.max(0, Math.min(100000000, Math.round(save.money))) : 0;
  const total = Number.isFinite(save.total) ? Math.max(0, Math.min(1000000, Math.round(save.total))) : 0;
  const dex = (save.dex && typeof save.dex === 'object') ? save.dex : {};
  const dexCount = Object.keys(dex).filter(id => FISH_MAX[id] && dex[id] > 0).length;
  return { save, money, total, dexCount };
}

// セーブから主の記録を抽出（dexの最大サイズ＋bossRecordsの日時があれば使う）
function bossRecordsFromSave(save) {
  const out = [];
  const dex = (save && save.dex) || {};
  const dated = {};
  if (Array.isArray(save && save.bossRecords)) {
    for (const r of save.bossRecords) {
      if (r && typeof r.fishId === 'string' && Number.isFinite(r.size)) {
        if (!dated[r.fishId] || r.size > dated[r.fishId].size) dated[r.fishId] = r;
      }
    }
  }
  for (const boss of BOSSES) {
    const size = Math.max(Number(dex[boss.id]) || 0, dated[boss.id] ? dated[boss.id].size : 0);
    if (size > 0) {
      out.push({
        fishId: boss.id, fishName: boss.name, spotId: boss.spot,
        sizeCm: Math.min(size, boss.max),
        caughtAt: dated[boss.id] && Number.isFinite(dated[boss.id].at) ? dated[boss.id].at : Date.now(),
      });
    }
  }
  return out;
}

// 売値の目安（ゲーム側の計算式：基準売値×(0.7+0.6×サイズ比)。取り込みボーナスは含まない）
function estimatePrice(info, sizeCm) {
  const ratio = info.max > info.min ? Math.max(0, Math.min(1, (sizeCm - info.min) / (info.max - info.min))) : 0.5;
  return Math.round(info.base * (0.7 + 0.6 * ratio));
}

// セーブから釣り場ごとの最高売値記録を抽出（全魚種。dexの最大サイズから売値を推定＋
// catchRecordsに実売値と日時があればそれを使う）。未登録時代の記録も、登録時の
// セーブ引き継ぎでここから取り込まれる（主の記録と同じ扱い）
function spotRecordsFromSave(save) {
  const best = {}; // spotId -> {fishId, fishName, spotId, sizeCm, priceYen, caughtAt, dated}
  const consider = (fishId, size, price, at, dated) => {
    const info = FISH_INFO[fishId];
    if (!info || !Number.isFinite(size) || size <= 0) return;
    const sizeCm = Math.min(size, info.max);
    // 実売値は取り込みボーナス込みでも基準売値×1.56が上限。それ以上は丸める
    const cap = Math.ceil(info.base * 1.56);
    const priceYen = Number.isFinite(price) && price > 0
      ? Math.min(Math.round(price), cap) : estimatePrice(info, sizeCm);
    const cur = best[info.spot];
    if (!cur || priceYen > cur.priceYen
        || (priceYen === cur.priceYen && (sizeCm > cur.sizeCm || (sizeCm === cur.sizeCm && dated && !cur.dated)))) {
      best[info.spot] = {
        fishId, fishName: info.name, spotId: info.spot, sizeCm, priceYen,
        caughtAt: dated && Number.isFinite(at) ? at : Date.now(), dated: !!dated,
      };
    }
  };
  const dex = (save && save.dex) || {};
  for (const [fishId, size] of Object.entries(dex)) consider(fishId, Number(size), null, null, false);
  if (Array.isArray(save && save.catchRecords)) {
    for (const r of save.catchRecords) {
      if (r && typeof r.fishId === 'string') consider(r.fishId, Number(r.size), Number(r.price), r.at, true);
    }
  }
  return Object.values(best);
}

async function storeSave(env, userId, save) {
  const s = sanitizeSave(save);
  if (!s) throw new Error('bad-save');
  const now = Date.now();
  const stmts = [
    env.DB.prepare(
      `INSERT INTO saves (user_id, save_json, money, total_catches, dex_count, updated_at)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6)
       ON CONFLICT(user_id) DO UPDATE SET save_json=?2, money=?3, total_catches=?4, dex_count=?5, updated_at=?6`
    ).bind(userId, JSON.stringify(s.save), s.money, s.total, s.dexCount, now),
  ];
  for (const r of bossRecordsFromSave(s.save)) {
    stmts.push(env.DB.prepare(
      `INSERT INTO boss_records (user_id, fish_id, fish_name, spot_id, size_cm, caught_at)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6)
       ON CONFLICT(user_id, fish_id) DO UPDATE SET size_cm=?5, caught_at=?6
       WHERE excluded.size_cm > boss_records.size_cm`
    ).bind(userId, r.fishId, r.fishName, r.spotId, r.sizeCm, r.caughtAt));
  }
  for (const r of spotRecordsFromSave(s.save)) {
    stmts.push(env.DB.prepare(
      `INSERT INTO catch_records (user_id, spot_id, fish_id, fish_name, size_cm, price_yen, caught_at)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)
       ON CONFLICT(user_id, spot_id) DO UPDATE SET fish_id=?3, fish_name=?4, size_cm=?5, price_yen=?6, caught_at=?7
       WHERE excluded.price_yen > catch_records.price_yen
          OR (excluded.price_yen = catch_records.price_yen AND excluded.size_cm > catch_records.size_cm)`
    ).bind(userId, r.spotId, r.fishId, r.fishName, r.sizeCm, r.priceYen, r.caughtAt));
  }
  await env.DB.batch(stmts);
  return s;
}

/* ---------- マスター用 全開放セーブ（サーバー側で生成） ---------- */
function masterSave() {
  const dex = {}, dexCount = {};
  for (const [id, max] of Object.entries(FISH_MAX)) { dex[id] = max; dexCount[id] = 1; }
  return {
    money: 1000000,
    owned: [...GEAR_IDS],
    equip: { rod: 'rod-maguro', reel: 'reel-maguro', line: 'line-maguro', tackle: 'tackle-maguro-jig', flyrod: 'fly-tenryu-6' },
    dur: {}, dex, dexCount,
    tank: [], tankCap: 30, tankLabel: '巨大水槽', filter: 2,
    total: 999, quality: 'auto', sound: true, vibe: true,
    volAmb: .8, volBgm: .35, volSfx: .9,
    history: [], repairTickets: 99, bossRecords: [],
  };
}

/* ---------- 認証 ---------- */
async function createSession(env, userId) {
  const token = newToken();
  const now = Date.now();
  await env.DB.prepare(
    'INSERT INTO sessions (token_hash, user_id, created_at, expires_at) VALUES (?1, ?2, ?3, ?4)'
  ).bind(await sha256Hex(token), userId, now, now + SESSION_DAYS * 86400000).run();
  return token;
}
async function authUser(env, req) {
  const m = /^Bearer\s+(.+)$/.exec(req.headers.get('Authorization') || '');
  if (!m) return null;
  const row = await env.DB.prepare(
    `SELECT u.id, u.username, u.is_master FROM sessions s JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = ?1 AND s.expires_at > ?2`
  ).bind(await sha256Hex(m[1]), Date.now()).first();
  return row || null;
}
async function getSave(env, userId) {
  const row = await env.DB.prepare('SELECT save_json, updated_at FROM saves WHERE user_id = ?1')
    .bind(userId).first();
  if (!row) return null;
  try { return { save: JSON.parse(row.save_json), updatedAt: row.updated_at }; } catch { return null; }
}


/* ---------- アクセスカウンター ---------- */
// IPアドレス等の個人情報は保存しない。端末側の匿名IDと最終アクセス時刻だけを使う。
async function accessStats(env, now = Date.now()) {
  const counter = await env.DB.prepare('SELECT total FROM access_counter WHERE id = 1').first();
  const presence = await env.DB.prepare(
    'SELECT COUNT(*) AS online FROM access_presence WHERE last_seen_at >= ?1'
  ).bind(now - ACCESS_WINDOW_MS).first();
  return {
    ok: true,
    total: counter ? counter.total : 0,
    online: presence ? presence.online : 0,
    windowMinutes: ACCESS_WINDOW_MS / 60000,
  };
}
async function handleAccessPing(env, req) {
  const body = await readBody(req);
  const visitorId = typeof body.visitorId === 'string' ? body.visitorId : '';
  if (!/^[A-Za-z0-9_-]{16,64}$/.test(visitorId)) return err(req, 400, 'visitorId が不正です');
  const now = Date.now();
  const stmts = [
    env.DB.prepare(
      `INSERT INTO access_presence (visitor_id, last_seen_at) VALUES (?1, ?2)
       ON CONFLICT(visitor_id) DO UPDATE SET last_seen_at = ?2`
    ).bind(visitorId, now),
    env.DB.prepare('DELETE FROM access_presence WHERE last_seen_at < ?1')
      .bind(now - ACCESS_RETENTION_MS),
  ];
  if (body.countVisit === true) {
    stmts.push(env.DB.prepare(
      `INSERT INTO access_counter (id, total, updated_at) VALUES (1, 1, ?1)
       ON CONFLICT(id) DO UPDATE SET total = total + 1, updated_at = ?1`
    ).bind(now));
  }
  await env.DB.batch(stmts);
  return json(req, 200, await accessStats(env, now));
}

/* ---------- ルート ---------- */
async function handleRegister(env, req) {
  const body = await readBody(req);
  const invalid = validateCredentials(body.username, body.password);
  if (invalid) return err(req, 400, invalid);
  const username = body.username.trim();
  if (normName(username) === normName(MASTER_USERNAME)) return err(req, 409, 'そのユーザー名は使えません');
  const salt = b64(crypto.getRandomValues(new Uint8Array(16)));
  const hash = await hashPassword(body.password, salt);
  let userId;
  try {
    const res = await env.DB.prepare(
      `INSERT INTO users (username, username_norm, password_hash, password_salt, is_master, created_at)
       VALUES (?1, ?2, ?3, ?4, 0, ?5)`
    ).bind(username, normName(username), hash, salt, Date.now()).run();
    userId = res.meta.last_row_id;
  } catch (e) {
    if (String(e && e.message).includes('UNIQUE')) return err(req, 409, 'そのユーザー名はすでに使われています');
    throw e;
  }
  // 今の端末内セーブを引き継ぐ（無ければ初期セーブはクライアント側で作る）
  if (body.save) await storeSave(env, userId, body.save);
  const token = await createSession(env, userId);
  const stored = await getSave(env, userId);
  return json(req, 201, { ok: true, token, username, master: false, save: stored ? stored.save : null });
}

async function handleLogin(env, req) {
  const body = await readBody(req);
  const invalid = validateCredentials(body.username, body.password);
  if (invalid) return err(req, 400, invalid);
  const user = await env.DB.prepare('SELECT * FROM users WHERE username_norm = ?1')
    .bind(normName(body.username)).first();
  const now = Date.now();
  if (user && user.locked_until > now) {
    const min = Math.ceil((user.locked_until - now) / 60000);
    return err(req, 423, `ログインがロックされています。あと約${min}分待ってください`);
  }
  // ユーザーが居ない場合も同じ時間をかけて、存在の有無を漏らさない
  const salt = user ? user.password_salt : b64(new Uint8Array(16));
  const hash = await hashPassword(body.password, salt);
  if (!user || !timingSafeEqual(hash, user.password_hash)) {
    if (user) {
      const failed = user.failed_count + 1;
      const lockedUntil = failed >= LOCK_THRESHOLD ? now + LOCK_MS : 0;
      await env.DB.prepare('UPDATE users SET failed_count = ?1, locked_until = ?2 WHERE id = ?3')
        .bind(lockedUntil ? 0 : failed, lockedUntil, user.id).run();
      if (lockedUntil) return err(req, 423, 'パスワードを5回間違えたため、15分間ロックされました');
    }
    return err(req, 401, 'ユーザー名かパスワードが違います');
  }
  await env.DB.prepare('UPDATE users SET failed_count = 0, locked_until = 0, last_login_at = ?1 WHERE id = ?2')
    .bind(now, user.id).run();
  // マスターはログインのたびに全開放セーブへ戻す（確認用データが汚れない）
  if (user.is_master) await storeSave(env, user.id, masterSave());
  const token = await createSession(env, user.id);
  const stored = await getSave(env, user.id);
  return json(req, 200, {
    ok: true, token, username: user.username, master: !!user.is_master,
    save: stored ? stored.save : null,
  });
}

async function handleSeedMaster(env, req) {
  if (!env.ADMIN_SECRET || !env.MASTER_PASSWORD) return err(req, 500, 'ADMIN_SECRET / MASTER_PASSWORD が未設定です');
  if (!timingSafeEqual(req.headers.get('X-Admin-Secret') || '', env.ADMIN_SECRET)) return err(req, 403, 'forbidden');
  const salt = b64(crypto.getRandomValues(new Uint8Array(16)));
  const hash = await hashPassword(env.MASTER_PASSWORD, salt);
  const now = Date.now();
  const existing = await env.DB.prepare('SELECT id FROM users WHERE username_norm = ?1')
    .bind(normName(MASTER_USERNAME)).first();
  let userId;
  if (existing) {
    userId = existing.id;
    await env.DB.prepare(
      'UPDATE users SET password_hash = ?1, password_salt = ?2, is_master = 1, failed_count = 0, locked_until = 0 WHERE id = ?3'
    ).bind(hash, salt, userId).run();
  } else {
    const res = await env.DB.prepare(
      `INSERT INTO users (username, username_norm, password_hash, password_salt, is_master, created_at)
       VALUES (?1, ?2, ?3, ?4, 1, ?5)`
    ).bind(MASTER_USERNAME, normName(MASTER_USERNAME), hash, salt, now).run();
    userId = res.meta.last_row_id;
  }
  await storeSave(env, userId, masterSave());
  return json(req, 200, { ok: true, username: MASTER_USERNAME, master: true });
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    const path = url.pathname.replace(/\/+$/, '') || '/';
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: corsHeaders(req) });
    try {
      if (path === '/' && req.method === 'GET') return json(req, 200, { ok: true, service: 'fishing-game-api' });
      if (path === '/api/register' && req.method === 'POST') return await handleRegister(env, req);
      if (path === '/api/login' && req.method === 'POST') return await handleLogin(env, req);
      if (path === '/api/admin/seed-master' && req.method === 'POST') return await handleSeedMaster(env, req);
      if (path === '/api/access/ping' && req.method === 'POST') return await handleAccessPing(env, req);
      if (path === '/api/access' && req.method === 'GET') return json(req, 200, await accessStats(env));

      if (path === '/api/ranking/money' && req.method === 'GET') {
        const { results } = await env.DB.prepare(
          `SELECT u.username, s.money, s.total_catches, s.dex_count, s.updated_at
           FROM saves s JOIN users u ON u.id = s.user_id
           WHERE u.is_master = 0 AND s.total_catches > 0
           ORDER BY s.money DESC, s.updated_at ASC LIMIT 50`
        ).all();
        return json(req, 200, { ok: true, ranking: results });
      }
      if (path === '/api/ranking/boss' && req.method === 'GET') {
        const { results } = await env.DB.prepare(
          `SELECT u.username, b.fish_id, b.fish_name, b.spot_id, b.size_cm, b.caught_at
           FROM boss_records b JOIN users u ON u.id = b.user_id
           WHERE u.is_master = 0
           ORDER BY b.size_cm DESC, b.caught_at ASC LIMIT 100`
        ).all();
        return json(req, 200, { ok: true, ranking: results });
      }

      if (path === '/api/ranking/spots' && req.method === 'GET') {
        const { results } = await env.DB.prepare(
          `SELECT u.username, c.spot_id, c.fish_id, c.fish_name, c.size_cm, c.price_yen, c.caught_at
           FROM catch_records c JOIN users u ON u.id = c.user_id
           WHERE u.is_master = 0
           ORDER BY c.spot_id ASC, c.price_yen DESC, c.size_cm DESC, c.caught_at ASC`
        ).all();
        const ranking = {};
        for (const spotId of SPOT_IDS) ranking[spotId] = [];
        for (const r of results) {
          if (ranking[r.spot_id] && ranking[r.spot_id].length < 50) ranking[r.spot_id].push(r);
        }
        return json(req, 200, { ok: true, ranking });
      }
      const spotMatch = /^\/api\/ranking\/spot\/([a-z]+)$/.exec(path);
      if (spotMatch && req.method === 'GET') {
        if (!SPOT_IDS.includes(spotMatch[1])) return err(req, 404, 'その釣り場はありません');
        const { results } = await env.DB.prepare(
          `SELECT u.username, c.spot_id, c.fish_id, c.fish_name, c.size_cm, c.price_yen, c.caught_at
           FROM catch_records c JOIN users u ON u.id = c.user_id
           WHERE u.is_master = 0 AND c.spot_id = ?1
           ORDER BY c.price_yen DESC, c.size_cm DESC, c.caught_at ASC LIMIT 50`
        ).bind(spotMatch[1]).all();
        return json(req, 200, { ok: true, spot_id: spotMatch[1], ranking: results });
      }

      // ここから先は要ログイン
      const user = await authUser(env, req);
      if (!user) return err(req, 401, 'ログインが必要です');

      if (path === '/api/me' && req.method === 'GET') {
        return json(req, 200, { ok: true, username: user.username, master: !!user.is_master });
      }
      if (path === '/api/logout' && req.method === 'POST') {
        const m = /^Bearer\s+(.+)$/.exec(req.headers.get('Authorization') || '');
        if (m) await env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?1')
          .bind(await sha256Hex(m[1])).run();
        return json(req, 200, { ok: true });
      }
      if (path === '/api/save' && req.method === 'GET') {
        const stored = await getSave(env, user.id);
        return json(req, 200, { ok: true, save: stored ? stored.save : null, updatedAt: stored ? stored.updatedAt : null });
      }
      if (path === '/api/save' && req.method === 'PUT') {
        const body = await readBody(req);
        // マスターのセーブはサーバー管理（全開放を維持）。クライアント保存は受け付けない
        if (user.is_master) return json(req, 200, { ok: true, master: true, ignored: true });
        await storeSave(env, user.id, body.save);
        return json(req, 200, { ok: true, updatedAt: Date.now() });
      }
      return err(req, 404, 'not found');
    } catch (e) {
      if (e && e.message === 'too-large') return err(req, 413, 'データが大きすぎます');
      if (e && (e.message === 'bad-json' || e.message === 'bad-save')) return err(req, 400, 'データの形式が正しくありません');
      console.error(e);
      return err(req, 500, 'サーバーエラーが発生しました');
    }
  },
};
