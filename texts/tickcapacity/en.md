Measures how your Paper server performs and estimates how many players it can handle: a **recommended** count (still smooth) and a **limit** (where 20 TPS can no longer be held), each with an interval and a confidence level. When there is not enough data, it says so instead of guessing.

```
━━━━ TickCapacity ━━━━
● Smooth  TPS 20.0 · load 24%
Players 12 / rec. 28 / limit 49 (medium)
✔ No problems
➤ ~2 more day(s) to high confidence [open]
```

## Two ways to an estimate

| | Real gameplay | Benchmark |
|---|---|---|
| What you do | nothing, keep the server running | `/tc bench start` while nobody is online |
| Time | a few days of normal play | about 3–6 minutes |
| Accuracy | good: your players on your world | rough: virtual players are lighter than real ones |

Real data is preferred automatically once it is good enough. The benchmark is useful before launch or to compare hardware.

## Features

- Tick time (MSPT), TPS, CPU, memory, GC, chunks and entities, sampled every 10 seconds
- Capacity from real gameplay: median per player count, weighted fit, a curved model near saturation, honest intervals
- Benchmark with virtual players in a separate world; adapts its steps, waits for the server to settle, stays within memory, never touches your worlds
- Calibration of benchmarks against real data, play style and peak hour analysis
- Bottleneck analysis with advice
- Live display in the boss bar, action bar or tab list; alerts to admins and Discord
- HTML and Markdown reports with charts
- English and Japanese

## Commands

| Command | Permission | |
|---|---|---|
| `/tc` | `tickcapacity.use` | Overview and next step |
| `/tc capacity [details]` | `tickcapacity.use` | How many players fit |
| `/tc perf` | `tickcapacity.use` | Performance, causes and advice |
| `/tc monitor [bossbar\|actionbar\|tab\|off]` | `tickcapacity.use` | Live display |
| `/tc bench start [runs]`, `stop`, `list`, `compare` | `tickcapacity.admin` | Benchmark |
| `/tc report` | `tickcapacity.admin` | Report with charts |
| `/tc admin ...` | `tickcapacity.admin` | Reload, alerts, calibration |

## Requirements

- Paper 1.20.6 – 26.x, or a fork such as Purpur. Spigot and Folia are not supported.
- Java 21+

This is a beta. Benchmark results are a rough guide; estimates from a few days of real gameplay are more reliable.

Source, method and configuration: [GitHub](https://github.com/AxAce67/TickCapacity)
