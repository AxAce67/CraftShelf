**CraftMCP** connects your Minecraft server to the AI assistant you already use: Claude, ChatGPT, Gemini, Cursor, VS Code or any other app that speaks [MCP](https://modelcontextprotocol.io). Ask in plain language, and the AI uses CraftMCP's tools on your server to look into it and do the work, only as far as you allow.

Works on **Paper, Purpur, Folia, Velocity, Fabric and NeoForge**. Paper, Fabric and NeoForge have the same tools. Free while in preview, open source (MIT).

## Things you can ask

- "The server has been lagging since this morning. Find out why."
- "Which of my plugins are out of date? Update them."
- "Someone broke the spawn last night. Who was it?"
- "Raise the view distance to 12 and lower the simulation distance to 6."
- "Restart the server at 4 am and warn players 10 minutes before."
- "Back up the world, then put the area around 0, 0 back to yesterday."
- "Give Steve 64 torches and teleport him to me."
- "Why does Alex not have permission to use /home?"

## What the AI can do

**Performance**
- TPS, tick times of the last 100 ticks, memory, garbage collection, CPU and threads
- A profiler that samples the server and shows the time per plugin or mod, per kind of work and the hottest methods
- Entities and block entities by type, the busiest chunks, and the settings that matter for lag
- On Folia: TPS of each region, and the region threads in the profiler

**Configs, logs and plugins**
- Read and search logs, including archived `.log.gz` files, with errors and stack traces
- Read and edit config files in `plugins/`, `config/`, `server.properties` and similar. The old file is backed up first, invalid YAML or JSON is refused, and every change can be undone.
- List plugins or mods with their commands, permissions and dependencies, find newer versions on Modrinth and install them (hash checked, the old jar kept)

**Players and moderation**
- Online players, and any player's last login, play time, position and health, plus whether they are an operator, whitelisted or banned
- Inventories and ender chests of online players
- The whitelist, operators and bans
- Warn, kick, ban (for a while or for good) and unban
- With **LuckPerms**: groups and their permissions and members, a player's groups and whether they have a permission
- Who broke, placed or used which blocks, where and when: from **CoreProtect** if it is installed, otherwise from CraftMCP's own block log (on Fabric and NeoForge too)

**In game**
- Messages to everyone or one player; items; teleports
- Time, weather, difficulty, game rules and the world border
- Console commands with their output
- Commands later or on a schedule, with countdown warnings to players. Kept across restarts.

**Worlds**
- Zip backups while the server runs, on request or every day, keeping the newest few
- Copies to S3-compatible storage: AWS S3, Cloudflare R2, Backblaze B2, Wasabi, MinIO, …
- Put a world back from a backup, or only an area of it (on Fabric and NeoForge, in one dimension). It happens at the next start, before the worlds load. The world as it was is kept.

**Velocity networks**
- The proxy's players, plugins and permissions, and for each backend server whether it answers, its version, players and latency
- Messages across the network, moving players between servers, kicks
- The proxy's memory, garbage collection, CPU and threads, and a profiler with the time per plugin
- Each backend server is paired on its own, so the AI sees the whole network

## Safe by default

- **Levels.** Every tool has a level: read, modify, command or dangerous. Only read and modify are on by default; you switch on more in `config.yml`.
- **Approval.** Dangerous actions wait for someone with permission to approve: op, stop, ban, fill, execute, permission and rollback commands, plugin installs and world restores. Approve with a click in chat, in the console or on the dashboard, and get notified on Discord or by email. No answer in time (90 seconds by default) means no.
- **Scope.** Files outside the server folder, links, jars, worlds and CraftMCP's own settings are never touched through the file tools.
- **Secrets.** Passwords, tokens, keys and webhooks in config files are shown to the AI as `<hidden>` and kept as they are when the file is written.
- **Records.** Backups before every change, a rate limit, and an audit log of every call on the server.
- **No open port.** The server connects out to the relay. You can also run the relay yourself.

## Dashboard

At [craftmcp.aki.sh](https://craftmcp.aki.sh):
- Your servers and their tools
- A live view of the AI's calls as they happen
- Approvals waiting for an answer
- World backups: back up now, put a world back, cancel a planned restore
- Which AI apps are connected
- Projects such as production and testing, each AI app limited to the projects you choose

The hosted service stores your email, your servers' names and versions, and which tool was used when. It does not store file contents, command output or your conversations, and the activity log is kept for 90 days.

## Setup (about 5 minutes)

1. Put the jar into `plugins/` and start the server. On Fabric or NeoForge, pick the jar for your Minecraft version and put it into `mods/` (on Fabric together with Fabric API).
2. Run `/craftmcp pair` and open the link. Sign in with Discord or an emailed code.
3. Add `https://craftmcp.aki.sh/mcp` to your AI app as a remote MCP server. It signs in by itself.
   For example, in Claude Code: `claude mcp add --transport http craftmcp https://craftmcp.aki.sh/mcp`

## Commands

| Command | |
|---|---|
| `/craftmcp status` | Connection, account, allowed levels, a planned world restore |
| `/craftmcp pair` | Connect the server to your account |
| `/craftmcp approve <id>`, `/craftmcp deny <id>` | Answer an approval (or click the buttons in chat) |
| `/craftmcp backup [world]` | Back up worlds now |
| `/craftmcp reload` | Reload the config |

Alias: `/cmcp`. Permissions: `craftmcp.admin` and `craftmcp.approve` (operators by default). On Velocity, give `craftmcp.approve` with a permission plugin. On Fabric and NeoForge, operators of level 4 can use `/craftmcp`, and those of level 3 can approve.

## Requirements

| Server | Versions | Java | Jar |
|---|---|---|---|
| Paper, Purpur, Folia | 1.20.6 – 26.x | 21+ | `CraftMCP-Paper` |
| Velocity | 3.4+ (4.x included) | 21+ (4.x: 25) | `CraftMCP-Velocity` |
| Fabric | Minecraft 1.21.1, 1.21.11, 26.1.2, 26.2, 26.3, with Fabric API | 21+ (26.x: 25) | `CraftMCP-Fabric-…+<minecraft>` |
| NeoForge | Minecraft 1.21.1, 1.21.11, 26.1.2, 26.2, 26.3 | 21+ (26.x: 25) | `CraftMCP-NeoForge-…+<minecraft>` |

The mods come as one jar per Minecraft version; choose your version and server under Download above to get the right one. On Fabric and NeoForge a world is one folder with all its dimensions, so a backup holds the whole world.

Every change is tested on real Paper, Folia, Velocity, Fabric and NeoForge servers (the mods on every supported Minecraft version) by an AI client: pairing, every tool, approvals, backups and restores across restarts, hidden secrets and more.

Docs: [craftmcp.aki.sh/docs](https://craftmcp.aki.sh/docs) · Source and changelog: [GitHub](https://github.com/AxAce67/CraftMCP) · Issues: [GitHub Issues](https://github.com/AxAce67/CraftMCP/issues)
