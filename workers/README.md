# アカウントAPI（Cloudflare Workers + D1）

無料プラン前提。クレジットカード登録・有料プランは不要（Workers無料枠 10万リクエスト/日、D1無料枠 5GB）。

## デプロイ手順（APIトークンが来たら）

前提: Cloudflareアカウント作成済み。APIトークンは Workers Scripts 編集 + D1 編集 権限のもの。

```bash
cd workers
export CLOUDFLARE_API_TOKEN=<トークン>   # チャットやファイルに書かない
export CLOUDFLARE_ACCOUNT_ID=<アカウントID>

npx wrangler d1 create fishing-game-db
# 出力された database_id を wrangler.toml に書き込む

npx wrangler d1 execute fishing-game-db --remote --file=./schema.sql

npx wrangler secret put ADMIN_SECRET      # ランダムな長い文字列
npx wrangler secret put MASTER_PASSWORD   # マスター「らくらし」のパスワード（8文字以上）

npx wrangler deploy
# URL 例: https://fishing-game-api.<サブドメイン>.workers.dev

# マスターアカウント作成（全開放セーブ入り・ランキング対象外）
curl -X POST https://fishing-game-api.<サブドメイン>.workers.dev/api/admin/seed-master \
  -H "X-Admin-Secret: <ADMIN_SECRET>"
```

デプロイ後、ゲーム側 `index.html` の `window.FISHING_API_BASE` に Worker の URL を入れてプッシュすると、
アカウント画面・ランキング画面が有効になる（空の間は従来通り「準備中」表示）。

## 仕様メモ

- 登録: ユーザー名2〜20文字（重複拒否・大文字小文字区別なし）、パスワード8文字以上。
  パスワードは PBKDF2-SHA256（10万回）＋ソルトでハッシュ保存のみ。平文は保存しない。
- ログイン: 5回失敗で15分ロック（ロック中は正しいパスワードでも拒否）。
- セッション: ランダムトークン（90日）。サーバーには SHA-256 ハッシュのみ保存。
- セーブ: 登録時に端末内セーブを引き継ぎ、以後は変更のたびに自動保存（ゲーム側で2秒デバウンス）。
  ログインするとサーバーのセーブに切り替わる。
- ランキング: 所持金順（1匹以上釣った登録ユーザーのみ）、主の記録（大きさ順）、
  釣り場別（11か所ごと、全魚種対象で一番高く売れた魚の金額順・サイズ併記）。
  NPC・名無し・マスターは載らない。未登録時代の記録は、登録時のセーブから取り込む
  （図鑑の最大サイズから売値を推定。釣果記録に実売値があればそれを使う）。
- マスター「らくらし」: `is_master=1`。ログインのたびにサーバー生成の全開放セーブ
  （全釣り場解放・全装備所持・図鑑120種・所持金100万円）に戻る。
  公開ゲーム側にテスト/全開放機能は入れていない。クライアントからのセーブ保存は無視される。
- CORS: `https://rakurashi.github.io` とローカル確認用 localhost:8000 のみ許可。
- アクセスカウンター: 起動時に総アクセスを+1し、匿名IDの最終アクセス時刻だけを保持して直近5分の人数を数える。IPアドレス等の個人情報は保存せず、1日より古い presence は ping 時に削除する。
