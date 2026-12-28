-- 日本全国釣り紀行 アカウントAPI D1スキーマ
-- 適用: wrangler d1 execute fishing-game-db --remote --file=./schema.sql

CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL,              -- 表示名（登録時の表記そのまま）
  username_norm TEXT NOT NULL UNIQUE,  -- 重複判定用（小文字化）
  password_hash TEXT NOT NULL,         -- PBKDF2-SHA256 のハッシュ（base64）。平文は保存しない
  password_salt TEXT NOT NULL,         -- ソルト（base64）
  is_master INTEGER NOT NULL DEFAULT 0,-- 1=マスターアカウント（全開放セーブ・ランキング対象外）
  failed_count INTEGER NOT NULL DEFAULT 0,
  locked_until INTEGER NOT NULL DEFAULT 0, -- epoch ms。5回失敗で15分ロック
  created_at INTEGER NOT NULL,
  last_login_at INTEGER
);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,         -- セッショントークンの SHA-256（hex）。トークン本体は保存しない
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);

CREATE TABLE IF NOT EXISTS saves (
  user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  save_json TEXT NOT NULL,             -- ゲームのセーブ全体（JSON）
  money INTEGER NOT NULL DEFAULT 0,    -- ランキング用に抜き出した所持金
  total_catches INTEGER NOT NULL DEFAULT 0,
  dex_count INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_saves_money ON saves(money DESC);

-- 主の記録（ボス）。ユーザー×魚ごとに最大サイズ1件だけ保持
CREATE TABLE IF NOT EXISTS boss_records (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  fish_id TEXT NOT NULL,
  fish_name TEXT NOT NULL,
  spot_id TEXT NOT NULL,
  size_cm REAL NOT NULL,
  caught_at INTEGER NOT NULL,          -- epoch ms（未登録時代の記録は登録時刻）
  PRIMARY KEY (user_id, fish_id)
);
CREATE INDEX IF NOT EXISTS idx_boss_size ON boss_records(size_cm DESC);

-- 釣り場ごとの最高売値記録（全魚種）。ユーザー×釣り場ごとに売値が一番高い1件だけ保持
CREATE TABLE IF NOT EXISTS catch_records (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  spot_id TEXT NOT NULL,
  fish_id TEXT NOT NULL,
  fish_name TEXT NOT NULL,
  size_cm REAL NOT NULL,
  price_yen INTEGER NOT NULL DEFAULT 0, -- 売値（円）。ランキングはこの順
  caught_at INTEGER NOT NULL,          -- epoch ms（未登録時代の記録は登録時刻）
  PRIMARY KEY (user_id, spot_id)
);
CREATE INDEX IF NOT EXISTS idx_catch_spot_price ON catch_records(spot_id, price_yen DESC);

-- アクセスカウンター。総数は1行だけ保持し、個人情報・IPアドレスは保存しない
CREATE TABLE IF NOT EXISTS access_counter (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  total INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL DEFAULT 0
);
INSERT OR IGNORE INTO access_counter (id, total, updated_at) VALUES (1, 0, 0);

-- リアルタイム表示用。端末側で作る匿名IDと最終アクセス時刻だけを保持し、古い行は間引く
CREATE TABLE IF NOT EXISTS access_presence (
  visitor_id TEXT PRIMARY KEY,
  last_seen_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_access_presence_last_seen ON access_presence(last_seen_at);
