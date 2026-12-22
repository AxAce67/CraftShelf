A server selector for Paper. Players pick a server from a menu and are moved there with Minecraft's transfer packet (1.20.5+). No proxy is needed.

## Features

- Menu with each server's online status, player count and ping
- Countdown before the move, cancelled by moving or taking damage; cooldown between moves
- Refuses to send players to a server that does not answer
- `/st <server>` and `/st send <player|@a> <server>` for direct moves, e.g. from NPCs or command blocks
- Optional hotbar item that opens the menu
- Add, remove and arrange servers in game
- MiniMessage or `&` colour codes; English and Japanese, per player

## Setup

**Every target server needs `accepts-transfers=true` in `server.properties`**, otherwise the player is disconnected with an error. The server running this plugin does not need it.

1. Put the jar in `plugins/` and start the server.
2. Hold the item you want as the icon and add a server: `/st add lobby lobby.example.com`
3. Type `/st` to open the menu. Arrange it with `/st edit`; change names and lore in `config.yml`, then `/st reload`.

Players arrive on the target as a new connection. Addresses are sent as written, so SRV records, proxies (Velocity with `accepts-transfers = true`) and hosts that route by hostname work.

## Commands

| Command | Permission | |
|---|---|---|
| `/st` | `servertransfer.use` | Open the menu |
| `/st <server>` | `servertransfer.use` | Move to a server |
| `/st list` | `servertransfer.use` | Servers with status; click to join |
| `/st send <player\|@a> <server>` | `servertransfer.admin` | Send players (no countdown) |
| `/st add <id> <address> [slot]` | `servertransfer.admin` | Add a server |
| `/st remove <server>` | `servertransfer.admin` | Remove a server |
| `/st edit [rows]` | `servertransfer.admin` | Arrange the menu by dragging |
| `/st reload` | `servertransfer.admin` | Reload config and messages |

`servertransfer.bypass` skips the countdown and cooldown. A server with a `permission` is hidden from players without it.

## Requirements

- Paper 1.20.5 – 26.x, or a fork such as Purpur. Spigot and Folia are not supported.
- Java 21+

Upgrading from 1.0: replace the jar. The old config is converted on first start and kept as `config-1.x.yml`.

Source, full configuration and changelog: [GitHub](https://github.com/AxAce67/ServerTransfer)
