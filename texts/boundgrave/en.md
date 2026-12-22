When a player dies, their head is placed where they died with a hologram above it, and the items and experience go into it instead of scattering on the ground.

## Features

- **Right click** to get everything back; armour is put on, and what does not fit stays in the grave
- **Sneak and right click** to look inside without taking anything
- **Break** it to drop everything on the spot
- Only the owner can open it at first; after a set time anyone can
- Safe from explosions, pistons, water and lava, and mobs
- Placed on a free spot: out of lava and water, beside a wall, onto solid ground after the void. Spots where the player could not build (WorldGuard, GriefPrevention and other protection plugins) are avoided.
- A **grave compass** after respawning, `/graves tp` (optional, for experience levels)
- Expiry: the items drop or are deleted. Kept across restarts.
- A **death log** for admins: see what players had and give it back
- Ignored items, disabled worlds, any block instead of the head
- Works with [BoundPack](/en/p/boundpack): backpack contents go into the grave
- English and Japanese, per player

## Commands

| Command | |
|---|---|
| `/graves` | Your graves, coordinates and time left |
| `/graves compass [number]` | A compass to a grave |
| `/graves tp [number]` | Teleport to your grave (when enabled) |
| `/graves list`, `/graves tp <player>`, `/graves deaths`, `/graves restore`, `/graves reload` | Admin |

Permissions: `boundgrave.use` (everyone), `boundgrave.admin` (operators).

## Requirements

- Paper 1.20.6 – 26.x, or a fork such as Purpur. Spigot and Folia are not supported.
- Java 21+

Every change is tested by bots on real servers: creation, protection, collecting, restarts, expiry, the compass, the death log and more.

Source, configuration and changelog: [GitHub](https://github.com/AxAce67/BoundGrave)
