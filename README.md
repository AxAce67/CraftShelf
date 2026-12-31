<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset=".github/logo-dark.svg">
  <img src=".github/logo.svg" alt="CraftShelf" height="64">
</picture>

A site for publishing the Minecraft plugins and mods you make

[![build](https://img.shields.io/github/actions/workflow/status/AxAce67/CraftShelf/ci.yml?branch=main&label=build)](https://github.com/AxAce67/CraftShelf/actions/workflows/ci.yml) [![license](https://img.shields.io/github/license/AxAce67/CraftShelf)](LICENSE) ![Node.js](https://img.shields.io/badge/Node.js-24-5FA04E)

**English** | [日本語](README.ja.md)

[shelf.aki.sh](https://shelf.aki.sh)

</div>

A site for publishing the Minecraft plugins and mods you make. Only the owner can add works, and there is no review.
It needs Node.js 24 and no other packages.

## Run it

```bash
npm run password   # set the password for the admin pages
npm start          # http://localhost:8200 (admin pages at /admin)
npm test
```

The email and password for signing in can be changed on the admin pages, under "ログイン情報". Until an email is set, the password alone is enough.
If you forget them, set them again with `npm run password` (with a new email too: `npm run password -- you@example.com`).

All data (works, jars, pictures, download counts) is in `data/`. Exclude `data/download-history/` from backups.

Once a day a copy of the database is made in `data/backups/`, and 7 days are kept. If you copy `data/` while the site is running, this copy is always usable.
To go back, stop the site and run `npm run restore` (lists the days) or `npm run restore -- 2026-12-22`.

Before switching databases, the restore command checks the copy and verifies the SHA-256 of every distribution file and original image. If a check fails, the current database stays in place.
To undo a restore, stop the site and run `npm run restore --` followed by the exact `before-restore-…db` filename printed during the restore, without the directory.
These rollback copies and the files they reference stay outside the seven-day rotation. Remove the rollback copies manually when you no longer need them.


## Run it with Docker

```bash
docker build -t craftshelf .
docker run -d -p 8200:8200 -v craftshelf:/data -e SITE_URL=https://shelf.example.com craftshelf
docker exec -it <container> node scripts/password.js
```

The data is in `/data`.

## Settings (environment variables)

| Name | What | Default |
|---|---|---|
| `SITE_NAME` | Name of the site | `CraftShelf` |
| `SITE_URL` | Public address | `http://localhost:8200` |
| `SITE_AUTHOR` | Name shown as the author | `AKi` |
| `SITE_HOME` | The author's own site (linked in the footer) | `https://aki.sh` |
| `SITE_GITHUB` | GitHub account (link) | `AxAce67` |
| `HOST` / `PORT` | Where to listen | `127.0.0.1` / `8200` |
| `DATA_DIR` | Where the data is kept | `data/` |
| `CLIENT_IP_HEADER` | Behind a proxy, the header with the visitor's address (`cf-connecting-ip` for Cloudflare) | none |
| `STATUS_URL` | The [Kener](https://kener.ing) whose records the status page shows. Empty: no status page | `https://status.aki.sh` |
| `RELEASE_CHECK_MINUTES` | How often to look for new GitHub releases (`0`: never) | `30` |
| `MAX_UPLOAD_MB` | Largest file that can be sent | `200` |

## What is inside

| File | Role |
|---|---|
| `src/app.js` / `src/http.js` | Page routing, form parsing and HTTP responses |
| `src/api.js` | Project API, uploads and release edits |
| `src/catalog.js` | Public project cache, filters and compatible file selection |
| `src/downloads.js` | Streaming images and downloads, counting each visitor once |
| `src/store.js` | Database (SQLite) and file storage |
| `src/views.js` / `src/admin.js` | Public pages / admin pages (Japanese) |
| `src/cards.js` / `public/card.js` | Pictures for shared links. The owner's browser draws and saves missing ones while logged in |
| `src/status.js` | The status page. A Kener on another server checks `/`, `/health/files` and `/health/releases` |
| `src/jar.js` | Reads the version and supported servers from a jar |
| `src/markdown.js` | Shows descriptions (HTML in them is shown as text, not run) |
| `scripts/import.js` | Takes in the plugins from the folders next to this one |
| `texts/` | The first descriptions and changelogs. Only used to fill an empty site; after that they are edited in the admin pages |

### Download statistics

Public counts include completed browser downloads from the site and direct links. Each IP and file counts once per day in Japan. Duplicate checks use memory only and reset on restart. Browser detection relies on request headers, so counts are estimates, not unique users or installations. Earlier totals remain in a separate legacy column.

The admin statistics page lists CraftMCP, other tools and verification requests separately, outside the public count. Each category deduplicates independently. Admin sessions, HEAD, 304, interrupted transfers and detected crawlers are excluded. Use `X-CraftShelf-Purpose: verify` when fetching files for automated verification.

The owner can refresh external metrics on demand. GitHub release asset downloads, Modrinth project downloads and the latest bStats server counts for Bukkit and Velocity are separate. Set the optional server environment variable `MODRINTH_READ_TOKEN` to a read-only token for projects unavailable through the public API. See `src/statistics.js` for repository mappings.

The owner can inspect file GET requests under /admin/downloads. A separate download-log.db retains IPs, timestamps, file details, client families, referring hosts and decisions for 30 days. The history directory has a CACHEDIR.TAG for tools such as restic with --exclude-caches. Trust proxy headers only behind a restricted origin. With cf-connecting-ip configured, CF-IPCountry and optional CF-ASN are hints. Review flags cover ten distinct files per IP in ten minutes or twelve files across three versions of one project in an hour. Flags leave public counts unchanged. For a correction to a tracked download, specify source as site or browser in each manifest entry.

Back up the database before correcting counts. Set `DATA_DIR` and run `node scripts/reclassify.js check YYYY-MM-DD manifest.json` with a reviewed JSON array of entries containing `slug`, `number`, `name`, `sha256` and `delta` (1). Replace `check` with `apply` to move one count per file and the corresponding daily totals into the suspected verification bucket. Run `node scripts/reclassify.js undo YYYY-MM-DD` to restore them. Only one batch per day is allowed.


`/health/files` checks the presence and size of files in the latest public releases. At startup and every 24 hours, a background task verifies SHA-256 for all public downloads. A mismatch makes the endpoint return 503 until a clean scan. Failed scans retry after 10 minutes.

With automatic sync enabled, `/health/releases` returns 503 after three consecutive import failures or three consecutive description holds for any project. See the admin page for details. A restart clears the streaks.

Run `npm test` for server tests. Open `test/browser.html` in a browser and look for `PASS` to check failed requests and retries with local fixtures.

To publish from GitHub releases automatically, see [docs/releases.md](docs/releases.md).

## Load testing

Run `npm run load` with Node.js 24. It starts a separate server on loopback with a temporary database. The fixture has 12 projects, 110 releases and 364 file records sharing synthetic bytes. The mix includes lists, detail pages, version history, API calls, images of about 64 KiB and 1 MiB downloads.

- `npm run load -- --distinct` counts each download as a different visitor. The default repeats downloads from one visitor.
- `npm run load -- --stress --distinct` sends 12,000 requests with 256 concurrent clients. The default runs 1,200 requests each at 1, 16, 64 and 128 clients.
- The first 600 requests warm up the server. The driver checks response content, image and file hashes, and download totals. It reports requests per second (`rps`) and response times in milliseconds, including the 95th percentile (`p95Ms`).

## License

[MIT](LICENSE). The logo (`branding/`) belongs to CraftShelf, so please replace it on your own site.
