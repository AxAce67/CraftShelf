<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset=".github/logo-dark.svg">
  <img src=".github/logo.svg" alt="CraftShelf" height="64">
</picture>

自分で作った Minecraft のプラグインや Mod を配るサイト

[![build](https://img.shields.io/github/actions/workflow/status/AxAce67/CraftShelf/ci.yml?branch=main&label=build)](https://github.com/AxAce67/CraftShelf/actions/workflows/ci.yml) [![license](https://img.shields.io/github/license/AxAce67/CraftShelf)](LICENSE) ![Node.js](https://img.shields.io/badge/Node.js-24-5FA04E)

[English](README.md) | **日本語**

[shelf.aki.sh](https://shelf.aki.sh)

</div>

自分で作った Minecraft のプラグインや Mod を配るサイトです。作品を追加できるのは持ち主だけで、審査はありません。
必要なのは Node.js 24 だけで、他のパッケージは使いません。

## 動かす

```bash
npm run password   # 管理画面のパスワードを決める
npm start          # http://localhost:8200（管理画面は /admin）
npm test
```

ログインのメールアドレスとパスワードは、管理画面の「ログイン情報」で変えられます。メールアドレスを決めるまでは、パスワードだけでログインします。
忘れたときは `npm run password`（メールアドレスも変えるなら `npm run password -- you@example.com`）で決め直せます。

データ（作品、jar、画像、ダウンロード数）は `data/` にまとまっています。バックアップはこのフォルダだけで足ります。

毎日 1 回、データベースの控えを `data/backups/` に作り、7 日分を残します。動かしたまま `data/` をコピーするときも、この控えは必ず使えます。
戻すときは、サイトを止めて `npm run restore`（戻せる日の一覧）、`npm run restore -- 2026-12-22` を実行します。

復元前に控えの整合性と、配布ファイル・原画像の SHA-256 を検査します。検査に失敗した場合は現在のデータベースを維持します。
復元直前のデータベースは `data/backups/before-restore-…db` に残ります。復元を取り消すにはサイトを停止し、`npm run restore --` の後に表示された退避ファイル名をパスなしで指定します。
退避分は7日間の自動削除の対象外です。参照するファイルも保持されるので、不要になった退避分は手動で整理してください。


## Docker で動かす

```bash
docker build -t craftshelf .
docker run -d -p 8200:8200 -v craftshelf:/data -e SITE_URL=https://shelf.example.com craftshelf
docker exec -it <コンテナ> node scripts/password.js
```

データは `/data` に入ります。

## 設定（環境変数）

| 名前 | 内容 | 初期設定 |
|---|---|---|
| `SITE_NAME` | サイトの名前 | `CraftShelf` |
| `SITE_URL` | 公開するアドレス | `http://localhost:8200` |
| `SITE_AUTHOR` | 作者として出す名前 | `AKi` |
| `SITE_HOME` | 作者のサイト（フッターのリンク先） | `https://aki.sh` |
| `SITE_GITHUB` | GitHub のアカウント（リンク先） | `AxAce67` |
| `HOST` / `PORT` | 待ち受ける場所 | `127.0.0.1` / `8200` |
| `DATA_DIR` | データを置く場所 | `data/` |
| `CLIENT_IP_HEADER` | プロキシの後ろで、見た人のアドレスが入るヘッダー（Cloudflare なら `cf-connecting-ip`） | なし |
| `STATUS_URL` | 稼働状況のページが記録を読む [Kener](https://kener.ing) のアドレス。空ならページを出さない | `https://status.aki.sh` |
| `RELEASE_CHECK_MINUTES` | GitHub の新しいリリースを確認する間隔（分）。`0` で確認しない | `30` |
| `MAX_UPLOAD_MB` | 送れるファイルの大きさ | `200` |

## 中身

| ファイル | 役割 |
|---|---|
| `src/app.js` | アドレスごとの振り分け、ダウンロード、API |
| `src/store.js` | データベース（SQLite）とファイルの保管 |
| `src/views.js` / `src/admin.js` | 公開ページ / 管理画面 |
| `src/cards.js` / `public/card.js` | URL を共有したときの画像。持ち主が管理画面を開いたとき、足りないものをブラウザで描いて保存する |
| `src/status.js` | 稼働状況のページ。確認は別のサーバーの Kener が `/`、`/health/files`、`/health/releases` に対して行う |
| `src/jar.js` | jar の中から番号と対応サーバーを読む |
| `src/markdown.js` | 説明文の表示（HTML は動かさず、文字として出す） |
| `scripts/import.js` | 隣のフォルダのプラグインを取り込む |
| `texts/` | 説明文と変更履歴の最初の文章。空のサイトに取り込むときだけ使う（取り込んだあとは管理画面で直す） |

ダウンロード数はサーバーが送信を完了した時点で加算します。自動巡回や管理者の取得は除きます。同じ IP から同じファイルへの取得は日本時間の 1 日につき 1 回です。重複判定はメモリ内だけで行うため、再起動後は同じ日でも再度数えることがあります。

`/health/files` は各作品の最新公開版のファイルとサイズを確認します。起動時とその後 24 時間ごとに、公開中の全配布ファイルを SHA-256 で照合します。不一致を検出すると 503 を返し、10 分後に再検査します。

自動同期が有効なとき、いずれかの作品で取り込み失敗または説明の保留が 3 回連続すると、`/health/releases` は 503 を返します。管理画面で作品名と状況を確認できます。連続回数は再起動でリセットされます。

`npm test` でサーバーをテストできます。画面の通信失敗と再試行は `test/browser.html` をブラウザで開き、`PASS` の表示を確認してください。テスト用の応答だけを使います。

GitHub のリリースから自動で出す方法は [docs/releases.ja.md](docs/releases.ja.md) にあります。

## ライセンス

[MIT](LICENSE)。ロゴ（`branding/`）は CraftShelf のものなので、自分のサイトで使うときは差し替えてください。
