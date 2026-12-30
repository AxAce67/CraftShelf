# GitHub のリリースから自動で公開する

CraftShelf が 30 分ごとに GitHub を見て、新しいリリースを自動で載せます（間隔は `RELEASE_CHECK_MINUTES`、`0` で止まります）。プラグインのリポジトリ側の準備はいりません。

- 作品の「ソースコード」の URL が、`SITE_GITHUB` のアカウントの公開リポジトリになっている必要があります。
- リリースの `.jar` と `.mrpack` をすべて受け取り、GitHub が示す SHA-256 と同じか確かめます。
- 対応サーバーは今回の JAR から判定します。Minecraft のバージョンは JAR の情報、ファイル名の `+1.21.1.jar` などの指定、過去の版の順に確認します。
- 対応環境が分からない版は下書きになります。手動アップロードでも判定できない項目は空欄です。管理画面で指定して保存するか、API の `loaders` と `mc` で指定してから公開してください。
- GitHub の一覧は最後のページまで確認します。登録済みの版でファイルの追加・削除やサイズ、ハッシュの変更を検出すると管理画面に表示します。自動で差し替えることはありません。
- 変更内容は、リリースのタグの `CHANGELOG.md` から取ります。なければリリースの説明文を使います。日本語は、説明文の `### 日本語` の見出しより下です。
- プレリリースはベータになります。サイトで消した版は、また載ることはありません。
- 管理画面の「GitHub のリリース」で、最後の確認と問題がわかり、すぐに確認することもできます。

タグの取り込みに失敗しても、後続のタグを確認します。前の版から対応環境を推測する必要がある場合は下書きに留めます。取得中に同じ番号の版を手動で作成した場合は、そちらを優先します。
本文と画像はまとめて反映します。取得中に同期を停止したり本文を手動で変更したりすると、その回の反映を見送ります。

## 説明文と画像

同じ確認のときに、リポジトリの `main` から説明文も取り込みます。リポジトリに `docs/description/ja.md` か `en.md` があるときだけです。

- 説明は `docs/description/ja.md` と `en.md` です。
- 一行の説明は `README.ja.md` と `README.md` から取ります。「（Minecraft プラグイン、Paper / Purpur）」のように終わる行です。
- 説明の中にリポジトリの画像（例: `../images/menu.png`）があれば、画像の一覧に加えます。同じ場所の画像が変わると、サイトの画像も入れ替わります。
- `CHANGELOG.md` の一番上の版がまだ載っていない間（`Unreleased` など）は待ちます。まだ使えない機能の説明が先に出ないようにするためです。
- 管理画面の作品の「説明」で、取り込みを止めて自分で書くようにできます。

## GitHub Actions から送る場合

別のアカウントのリポジトリや、待たずに公開したいときに使います。

1. 管理画面の「API の鍵」で鍵を作ります。
2. プラグインのリポジトリに、シークレット `SHELF_TOKEN` として入れます。
3. 下のファイルを `.github/workflows/shelf.yml` に置き、`SHELF`・`SLUG`・`MC` を書き換えます。

リリースを作ると jar が送られ、そのまま公開されます。対応サーバーは jar から読み取ります。

```yaml
name: shelf
on:
  release:
    types: [published]
permissions:
  contents: read
jobs:
  publish:
    runs-on: ubuntu-latest
    env:
      SHELF: https://shelf.aki.sh/api/v1/projects
      SLUG: boundpack
      MC: 1.20.6-26.3
      TAG: ${{ github.event.release.tag_name }}
      NOTES: ${{ github.event.release.body }}
      CHANNEL: ${{ github.event.release.prerelease && 'beta' || 'release' }}
      GH_TOKEN: ${{ github.token }}
      SHELF_TOKEN: ${{ secrets.SHELF_TOKEN }}
    steps:
      - run: |
          set -euo pipefail
          version="${TAG#v}"
          gh release download "$TAG" -R "$GITHUB_REPOSITORY" -p '*.jar' -D jars
          for jar in jars/*.jar; do
            curl -fsS -X PUT -H "Authorization: Bearer $SHELF_TOKEN" --data-binary "@$jar" \
              "$SHELF/$SLUG/versions/$version/files/$(basename "$jar")?mc=$MC&channel=$CHANNEL"
          done
          jq -n --arg n "$NOTES" --arg c "$CHANNEL" '{changelog_en: $n, channel: $c, published: true}' |
            curl -fsS -X PATCH -H "Authorization: Bearer $SHELF_TOKEN" --data-binary @- "$SHELF/$SLUG/versions/$version"
```

## API

読むだけなら鍵は要りません。

| 呼び方 | 内容 |
|---|---|
| `GET /api/v1/projects` | 公開中の作品 |
| `GET /api/v1/projects/<名前>` | 作品と最新版 |
| `GET /api/v1/projects/<名前>/versions` | すべての版 |
| `GET /api/v1/projects/<名前>/latest?mc=26.3&on=paper` | その環境で使える一番新しいファイル（更新の確認用） |
| `PUT /api/v1/projects/<名前>/versions/<番号>/files/<ファイル名>` | ファイルを足す（鍵が必要）。`mc`・`loaders`・`channel` を付けられます |
| `PATCH /api/v1/projects/<名前>/versions/<番号>` | `changelog_ja`・`changelog_en`・`date`・`channel`・`published` を変える（鍵が必要） |

公開したファイルを、同じ名前の別のファイルに差し替えることはできません。直したときは番号を上げます。

`published` は JSON の真偽値で指定します。`date` は時差を含む日時を推奨します。保存時に UTC に統一します。公開中の版の最後のファイルを削除するには、先にその版を下書きに戻してください。

## Modrinth からの移行

`scripts/import.js` は `listed` の版だけを対象にし、作品の公開設定は変更しません。新規作品は下書きです。ファイルが不足していたら、そろえてから再実行してください。既存の版に不足がある場合は、表示されたファイル名を確認して手動で追加してください。

## 言語別の画像

日本語の説明には `../images/shop-ja.gif`、英語の説明には `../images/shop-en.gif` のように、同じ名前と拡張子で末尾を変えた画像を指定します。説明、画像一覧、作品一覧の表紙、共有用の画像にその言語の素材が使われます。画像一覧の順序はペアのうち先に置いた方にそろいます。

ギャラリーでは、翻訳がまだなければ共通の `shop.gif`、それもなければもう片方の画像を使います。管理画面の「画像」で、個別に日本語のみ、英語のみ、両方、一覧に出さない、を指定できます。本文で直接指定した画像はこの設定に関係なくその場所に表示されます。
