# 日本全国釣り紀行

日本全国の名所で釣りを楽しむブラウザゲーム。公開版: https://rakurashi.github.io/fishing-game/

- 11の釣り場（摩周湖、東京湾、十和田湖、奥入瀬渓流、芦ノ湖、諏訪湖、上高地・梓川、瀬戸内海、四万十川、慶良間諸島、大間）
- 120種の魚、主クラス11種、釣具64点
- 3Dの釣り場面と2Dの魚イラスト
- お金、船、装備、糸、図鑑、水槽、ランキング

データ・画像・UIトークンはスペース版原本（gameData / fishArt / itemArt / theme.css / assets/*.webp 162点）から移植。
画像は原本webpを `assets/` 配下にコピーし、配信は base64 チャンク（assets-bg.js / assets-fish.js /
assets-tackle.js / assets-spot-\<id\>.js、遅延読み込み）で行う（GitHubコネクタがバイナリ非対応のため）。
アカウント・ランキングのサーバーは準備中（端末内保存で全編遊べる）。移行方式は [MIGRATION.md](MIGRATION.md) 参照。
