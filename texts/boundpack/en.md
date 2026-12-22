A personal backpack for every player. Open it with `/bp` or the backpack item (a bundle), and move items in and out like a chest.

## Features

- 1 to 6 rows and up to 10 pages, per permission or bought with `/bp upgrade`
- The contents are saved **in the player's own data**, together with the inventory. A crash rolls both back together, so items cannot be duplicated, and there is no database to set up.
- Works across servers with HuskSync (tested with 4.1.0): the backpack travels with the player data
- The backpack item cannot be dropped or stored and is kept on death. Copies are worthless, because the contents belong to the player. Craftable: leather around, string on top, a chest in the middle.
- `/bp sort`, optional auto-pickup when the inventory is full (`/bp pickup`)
- Blocked items and shulker boxes; keep or drop the contents on death
- Can be kept closed in chosen worlds and for a few seconds after fighting another player
- Resource pack friendly: custom model data, and item models from 1.21.4
- Works with [BoundGrave](/en/p/boundgrave): backpack contents go into the grave
- English and Japanese, per player

## Commands

| Command | |
|---|---|
| `/bp` | Open your backpack |
| `/bp sort` | Sort it |
| `/bp pickup [on\|off]` | Auto-pickup into the backpack |
| `/bp upgrade [confirm]` | Make it larger (when upgrades are on) |
| `/bp give`, `/bp open <player>`, `/bp reload` | Admin |

Permissions: `boundpack.use` (everyone), `boundpack.admin` (operators), `boundpack.rows.<n>`, `boundpack.pages.<n>`.

## Requirements

- Paper 1.20.6 – 26.x, or a fork such as Purpur. Spigot and Folia are not supported.
- Java 21+

Every change is tested by bots on real servers: saving, no duplication after killing the server, two viewers, death drops, pages and more.

Source, configuration and changelog: [GitHub](https://github.com/AxAce67/BoundPack)
