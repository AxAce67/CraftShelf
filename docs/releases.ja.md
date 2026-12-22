# GitHub のリリースから自動で公開する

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
| `PATCH /api/v1/projects/<名前>/versions/<番号>` | `changelog_ja`・`changelog_en`・`channel`・`published` を変える（鍵が必要） |

公開したファイルを、同じ名前の別のファイルに差し替えることはできません。直したときは番号を上げます。
