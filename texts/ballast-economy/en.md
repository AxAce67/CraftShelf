One plugin for a server's whole economy: money, jobs that pay for playing, a market, auctions, buy orders, chest shops, face-to-face trades and land to buy and rent out. You set a few targets (how much an hour of work should earn, what land should cost), and everything else is worked out from them. Ballast then measures what players really earn and how prices move, and tells you, or keeps it on target itself.

## Features

- **Money**: `/pay`, `/baltop`, a full history of every change, and Vault / VaultUnlocked for other plugins
- **Jobs**: 13 jobs (mining, farming, fishing, building, brewing, …), levels, daily and weekly quests, and pay events
- **Trading**: a market (`/ah`), auctions, buy orders, a mailbox for items, chest shops, and a two-player trade window
- **Land**: claim with a golden shovel, roles and flags, weekly tax, selling land and renting out plots, shown on BlueMap
- **Keeps itself balanced**: pay, land prices and fees can follow the targets a little each day; every change is logged and can be rolled back
- **Web pages**: balance, history, market (buy, list, take down), land and quests for players; tuning and a price index for admins. Sign in with `/web`, no passwords.
- **Several servers**: one economy over many servers with PostgreSQL or MySQL, and Redis or Velocity to pass news in tens of milliseconds
- **More**: PlaceholderAPI, Discord notifications, money lost on death (optional), import from another economy plugin
- English and Japanese, per player

## Keeping the economy balanced

Every day Ballast measures, over the last 14 days, what each job really pays per hour, how much land costs against income, and how fast market prices rise. `/ballast tune` shows how far each value is from its target.

- **Manual (default)**: nothing changes on its own. Admins are told when something is more than 15% off.
- **`/ballast tune auto`**: pay, land prices and fees move a little each day (at most 5%), within the limits in `config.yml`.
- **`/ballast tune fix`** keeps the current values. Every change is a version you can roll back to.

## Commands

| Command | |
|---|---|
| `/balance`, `/pay`, `/baltop` | Money |
| `/jobs` | Jobs, levels and quests |
| `/ah`, `/auction`, `/orders`, `/mail` | Market, auctions, buy orders, mailbox |
| `/shop` | Chest shops |
| `/trade <player>` | Trade face to face |
| `/land` | Land |
| `/web` | A sign-in link for the web pages |
| `/ballast` | Admin: balances, history, tuning, pay events, import, reload |

All player commands are open to everyone; admin commands to operators. Full list with permissions on [GitHub](https://github.com/AxAce67/BallastEconomy#commands).

## Requirements

- Paper 1.21.8 or newer, or a fork such as Purpur. Spigot and Folia are not supported.
- Java 21+
- Works out of the box with SQLite. Optional: MySQL / PostgreSQL, Redis, Velocity, Vault, PlaceholderAPI, BlueMap

## How it stays safe

- Money is whole numbers in the database, and every change is one transaction with its record. Two servers spending the same balance at the same time cannot both succeed.
- Items for sale are held by the plugin until they are sold or come back, so nothing is lost or duplicated.
- Tested with bots on real servers: every command, and a load test of 60 players making 17,745 payments across two servers in a minute, with the total money unchanged to the last coin.

Source, configuration and documentation: [GitHub](https://github.com/AxAce67/BallastEconomy)
