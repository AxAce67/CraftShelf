# CraftShelf

自分で作った Minecraft のプラグインや Mod を配るサイトです。作品を足せるのは持ち主だけで、審査はありません。
必要なのは Node.js 24 だけで、ほかのパッケージは使いません。

## 動かす

```bash
npm run password   # 管理画面のパスワードを決める
npm start          # http://localhost:8200（管理画面は /admin）
npm test
```

データ（作品、jar、画像、ダウンロード数）は `data/` にまとまっています。バックアップはこのフォルダだけで足ります。

毎日 1 回、データベースの控えを `data/backups/` に作り、7 日分を残します。動かしたまま `data/` をコピーするときも、この控えは必ず使えます。
戻すときは、サイトを止めて `npm run restore`（戻せる日の一覧）、`npm run restore -- 2026-12-22` を実行します。

## 設定（環境変数）

| 名前 | 内容 | 標準 |
|---|---|---|
| `SITE_NAME` | サイトの名前 | `CraftShelf` |
| `SITE_URL` | 公開するアドレス | `http://localhost:8200` |
| `SITE_AUTHOR` | 作者として出す名前 | `AKi` |
| `SITE_HOME` | 作者のサイト（フッターのリンク先） | `https://aki.sh` |
| `SITE_GITHUB` | GitHub のアカウント（リンク先） | `AxAce67` |
| `SITE_MODRINTH` | Modrinth のアカウント（リンク先） | `Aki2957` |
| `HOST` / `PORT` | 待ち受ける場所 | `127.0.0.1` / `8200` |
| `DATA_DIR` | データを置く場所 | `data/` |
| `CLIENT_IP_HEADER` | プロキシの後ろで、見た人のアドレスが入るヘッダー（Cloudflare なら `cf-connecting-ip`） | なし |
| `MAX_UPLOAD_MB` | 送れるファイルの大きさ | `200` |

## 中身

| ファイル | 役割 |
|---|---|
| `src/app.js` | アドレスごとの振り分け、ダウンロード、API |
| `src/store.js` | データベース（SQLite）とファイルの保管 |
| `src/views.js` / `src/admin.js` | 公開ページ / 管理画面 |
| `src/cards.js` / `public/card.js` | URL を共有したときの画像。持ち主が管理画面を開いたとき、足りないものをブラウザで描いて保存する |
| `src/jar.js` | jar の中から番号と対応サーバーを読む |
| `src/markdown.js` | 説明文の表示（HTML は動かさず、文字として出す） |
| `scripts/import.js` | 隣のフォルダのプラグインを取り込む |
| `texts/` | 説明文と変更履歴の最初の文章。空のサイトに取り込むときだけ使う（取り込んだあとは管理画面で直す） |

ダウンロード数は、同じ人が同じファイルを 1 日に何度落としても 1 回と数えます。
GitHub のリリースから自動で出す方法は [docs/自動で公開する.md](docs/自動で公開する.md) にあります。
