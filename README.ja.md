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

データ（作品、jar、画像、ダウンロード数）は `data/` にまとまっています。バックアップでは `data/download-history/` を除外してください。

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
| `src/app.js` / `src/http.js` | ページの振り分け、フォームと HTTP 応答 |
| `src/api.js` | 配布 API と管理用の登録・更新 |
| `src/catalog.js` | 公開作品の読み込み、検索、対応ファイルの選択 |
| `src/downloads.js` | 画像・ファイルの配信とダウンロード数の重複除外 |
| `src/store.js` | データベース（SQLite）とファイルの保管 |
| `src/views.js` / `src/admin.js` | 公開ページ / 管理画面 |
| `src/cards.js` / `public/card.js` | URL を共有したときの画像。持ち主が管理画面を開いたとき、足りないものをブラウザで描いて保存する |
| `src/status.js` | 稼働状況のページ。確認は別のサーバーの Kener が `/`、`/health/files`、`/health/releases` に対して行う |
| `src/jar.js` | jar の中から番号と対応サーバーを読む |
| `src/markdown.js` | 説明文の表示（HTML は動かさず、文字として出す） |
| `scripts/import.js` | 隣のフォルダのプラグインを取り込む |
| `texts/` | 説明文と変更履歴の最初の文章。空のサイトに取り込むときだけ使う（取り込んだあとは管理画面で直す） |

### ダウンロードの集計

公開カウントは、ブラウザから配布ファイルを開き、サーバーが送信を完了した回数です。サイト内からの取得と、直リンクなどのブラウザ取得を含みます。同じ IP・ファイルは日本時間で 1 日 1 回まで。重複判定はメモリ内だけで行うので、再起動後はもう一度数える場合があります。ブラウザの判定はリクエストヘッダーに基づく推定で、人数やインストール数を表しません。経路を記録する前の件数は旧集計として残ります。

管理画面の「配布統計」で CraftMCP、その他のツール、検証を別々に確認できます。これらは公開カウントの対象外です。種類ごとに同じ重複除外を行います。管理者のログイン中の取得、HEAD、304、途中切断、検出したクローラーは加算しません。自動検証で実ファイルを取得するときは `X-CraftShelf-Purpose: verify` を付けます。

外部統計は管理者が取得ボタンを押したときに読み込みます。GitHub のリリース配布物、Modrinth の作品別ダウンロード、bStats の Bukkit・Velocity の最新サーバー数は別々に表示します。公開 API で読めない作品には必要に応じてサーバー側の環境変数 `MODRINTH_READ_TOKEN` に閲覧用の鍵を設定します。設定なしでも公開データを取得できます。対応表は `src/statistics.js` にあります。

管理画面の「配布統計」からダウンロード履歴を開けます。ファイル取得の IP、日時、版・ファイル、環境、参照元ホスト、判定を download-log.db に30日間保存します。このディレクトリは CACHEDIR.TAG を置いて restic の --exclude-caches の対象にしています。プロキシのヘッダーは接続元を制限した環境でのみ使用してください。cf-connecting-ip 設定時は CF-IPCountry と任意の CF-ASN を参考表示します。10分で同じ IP から10種類以上、または1時間で同じ作品の3版以上・12種類以上を取得すると要確認になります。自動減算はしません。経路記録後の補正では各項目に source（site または browser）を指定してください。

誤集計を補正するときは先に DB をバックアップします。`DATA_DIR` を指定し、`node scripts/reclassify.js check YYYY-MM-DD manifest.json` で差分を確認します。入力は `slug`、`number`、`name`、`sha256`、`delta`（1）の配列です。`check` を `apply` に変えると各ファイルから 1 件ずつ日別集計と一緒に検証疑いへ移し、`node scripts/reclassify.js undo YYYY-MM-DD` で戻せます。日ごとに 1 回だけ適用できます。


`/health/files` は各作品の最新公開版のファイルとサイズを確認します。起動時とその後 24 時間ごとに、公開中の全配布ファイルを SHA-256 で照合します。不一致を検出すると 503 を返し、10 分後に再検査します。

自動同期が有効なとき、いずれかの作品で取り込み失敗または説明の保留が 3 回連続すると、`/health/releases` は 503 を返します。管理画面で作品名と状況を確認できます。連続回数は再起動でリセットされます。

`npm test` でサーバーをテストできます。画面の通信失敗と再試行は `test/browser.html` をブラウザで開き、`PASS` の表示を確認してください。テスト用の応答だけを使います。

GitHub のリリースから自動で出す方法は [docs/releases.ja.md](docs/releases.ja.md) にあります。

## 負荷試験

Node.js 24 で `npm run load` を実行すると、一時 DB とローカル専用のサーバーを作ります。実際の作品や本番サイトは使いません。12 作品・110 版・364 ファイル分のサンプルで、一覧・詳細・版一覧・API・画像・配布を組み合わせて測ります。転送する画像は 64 KiB 程度、配布ファイルは 1 MiB で、同じ内容を使い回します。

- `npm run load -- --distinct` ではダウンロードを毎回別の訪問者として集計します。指定しない場合は同じ訪問者の再取得です。
- `npm run load -- --stress --distinct` では同時 256 件で計 12,000 件を送ります。通常は同時 1、16、64、128 件でそれぞれ 1,200 件です。
- いずれも最初の 600 件は計測外です。応答内容、配布データと画像のハッシュ、ダウンロード集計を検査します。結果の `rps` は毎秒の処理件数、`p95Ms` は 95% のリクエストが完了するまでのミリ秒です。

## ライセンス

[MIT](LICENSE)。ロゴ（`branding/`）は CraftShelf のものなので、自分のサイトで使うときは差し替えてください。
