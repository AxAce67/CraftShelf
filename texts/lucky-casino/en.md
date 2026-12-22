Casino games that stand in your world: slot machines with spinning reels, card tables with a dealer who deals from the card box, a roulette wheel the ball runs round, dice in a shaker, a money wheel, a race track and a keno lounge. The same games are in chest menus too. Bets and wins go through your economy plugin (Vault), so it works with Ballast Economy, EssentialsX and others.

## Games

- **Slots**: right-click a machine to spin, left-click to change the bet. A progressive jackpot grows from every spin
- **Blackjack**: three seats per table; hit, stand, double and split. The dealer stands on soft 17 and blackjack pays 3:2
- **Roulette**: a European wheel (one zero), every number and the outside bets; everyone at the table bets on the same spin
- **Baccarat**: player, banker, tie and the two pairs, with the usual third-card rules
- **Sic bo**: three dice and all 52 bets
- **Big six**: a 54-segment money wheel with a clapper
- **Casino hold'em**: you against the dealer: ante, see the flop, then call or fold
- **Craps**: a long table with the same layout at both ends: pass and come, odds, the field, place bets, hardways and one-roll bets
- **Horse racing**: five horses run down a track on the table
- **Keno**: mark 1 to 10 of 80 numbers, 20 are drawn from a ball blower and light up on a big board

## Features

- **Tables in the world and menus**: put a game on the floor with `/casino place <game>`, or open it anywhere with `/casino`
- **One bet for every game**: sneak and right-click at any table to pick your chip
- **Clear results**: every result starts with the win or loss and what it did to your money (`Win +¥3,000 | You 20, dealer 18`), and the action bar shows your money after. How-to hints show once per player
- **Result boards** over the roulette, baccarat and sic bo tables
- **Leaderboards**: this week's biggest winners and the biggest wins, on a board in the world with the top three's heads
- **Player records** and **VIP ranks** earned by the total bet, each giving back a share of a week's net loss
- **Big wins told to everyone**, in chat and on Discord through a webhook
- **Responsible play**: daily bet and loss caps for the server; players can set their own loss limit or take a break
- **Fair and open**: `/casino odds` shows the exact return and the chance of each pay. The result is decided when you play
- **Safe with money**: the bet is taken first and the win paid at the end; leaving or a restart mid-round pays at once
- **Play log**: every round in a CSV file per day; `/casino log <player>` looks a player up
- **PlaceholderAPI**: the jackpot, a player's results and the leaderboards
- **No mods needed**: the tables are built from display entities. A resource pack, handed out by the plugin itself, adds 3D models and pictures; players who decline it still play on tables built from blocks
- **Yours to change**: reels, pays, rules, bets and pictures are all in the config
- English and Japanese, per player

In-game money only. Selling chips or spins for real money breaks the Minecraft EULA.

## House edge (default settings)

| Game | House edge |
|---|---|
| Slots | 4.2% (95.8% return), plus the progressive jackpot |
| Blackjack | about 0.4% with perfect play |
| Roulette | 2.7% |
| Baccarat | banker 1.06%, player 1.24% |
| Sic bo | small and big 2.78% |
| Casino hold'em | about 2.2% of the ante |
| Craps | pass 1.41%, odds 0% |
| Horse racing | 7.0% |
| Keno | about 10% to 12% |

## Commands

| Command | |
|---|---|
| `/casino` | The main menu: every game, your bet, record, leaderboards, VIP, odds and limits |
| `/casino <game>` | A game in a menu |
| `/casino bet [amount]` | The amount you bet, the same at every game |
| `/casino odds`, `/casino top`, `/casino stats`, `/casino vip` | Odds, leaderboards, your record, VIP rank and rebate |
| `/casino limit`, `/casino pause` | Your own daily loss limit, or a break from betting |
| `/casino place <game>`, `/casino remove` | Admin: put up or take away a table |
| `/casino log <player>`, `/casino reload` | Admin: the play log, reload the config |

## Requirements

- Paper 1.21.8 or newer, or Purpur. In CI, bots play every game on Paper 1.21.8 and 26.1.2, and the plugin is started on newer Paper and on Purpur. Spigot and Folia are not supported.
- Java 21 or newer
- Vault or VaultUnlocked, and an economy plugin
- Open port 8174 (TCP) so players can download the resource pack, or host the pack yourself with `pack.url`

Full documentation, the config and the source are on [GitHub](https://github.com/AxAce67/LuckyCasino).
