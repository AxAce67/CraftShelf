# Publish from GitHub releases automatically

1. Make a key under "API の鍵" (API keys) in the admin pages.
2. Add it to the plugin's repository as the secret `SHELF_TOKEN`.
3. Put the file below at `.github/workflows/shelf.yml` and change `SHELF`, `SLUG` and `MC`.

Making a release sends the jars and publishes them at once. Supported servers are read from the jar.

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

Reading needs no key.

| Call | What |
|---|---|
| `GET /api/v1/projects` | Published works |
| `GET /api/v1/projects/<name>` | A work and its latest version |
| `GET /api/v1/projects/<name>/versions` | All versions |
| `GET /api/v1/projects/<name>/latest?mc=26.3&on=paper` | The newest file for that setup (for update checks) |
| `PUT /api/v1/projects/<name>/versions/<number>/files/<file name>` | Adds a file (needs a key). Takes `mc`, `loaders` and `channel` |
| `PATCH /api/v1/projects/<name>/versions/<number>` | Changes `changelog_ja`, `changelog_en`, `channel`, `published` (needs a key) |

A published file cannot be swapped for a different one with the same name. Raise the version number instead.
