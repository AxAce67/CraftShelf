# Publish from GitHub releases automatically

CraftShelf looks at GitHub every 30 minutes (`RELEASE_CHECK_MINUTES`, `0` turns it off) and adds new releases by itself. The plugin's repository needs no setup.

- The work's source code URL must be a public repository of the account in `SITE_GITHUB`.
- Every `.jar` and `.mrpack` of the release is taken and checked against the SHA-256 that GitHub gives.
- Supported servers and Minecraft versions follow the same file of the version before. A name ending in `+1.21.1.jar` means that version only.
- With nothing to follow, such as a first version, the release becomes a draft. Check the Minecraft versions in the admin pages and publish it.
- Changes come from `CHANGELOG.md` at the release's tag, or else from the release notes. Japanese is the part of the notes under a `### 日本語` heading.
- A prerelease becomes a beta. A version deleted on the site does not come back.
- "GitHub のリリース" in the admin pages shows the last check and any problem, and can check at once.

## Descriptions and pictures

The same check also takes the texts from the `main` branch, if the repository has `docs/description/ja.md` or `en.md`.

- The descriptions are `docs/description/ja.md` and `en.md`.
- The one-line descriptions come from `README.ja.md` and `README.md`: the line that ends like "(Minecraft plugin, Paper / Purpur)".
- Pictures from the repository in a description (such as `../images/menu.png`) are added to the work's pictures. When the file at that place changes, the picture on the site changes too.
- While the newest version in `CHANGELOG.md` is not on the site yet (`Unreleased`, for example), the texts wait, so nothing is described before it can be downloaded.
- On the admin page of a work, under "説明", this can be turned off to write the texts there.

## Send from GitHub Actions instead

For repositories of another account, or to publish without the wait.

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

## Pictures by language

Use matching filenames such as `../images/shop-ja.gif` and `../images/shop-en.gif` in the two descriptions. The gallery, list and link preview use the matching picture at the position of the first member of the pair. If the translation is missing, the gallery uses `shop.gif` if present, then the other language.

In the picture editor you can also restrict an image to Japanese or English, show it in both, or hide it from the gallery. These choices leave direct image links in the description intact.
