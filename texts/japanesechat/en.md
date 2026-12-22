Adds the Japanese reading to chat typed in romaji:

```
<Steve> kyou ha ii tenki (今日はいい天気)
```

Formerly **JapanizeChat**.

## Features

- IME-style romaji to kana (`konnichiha`, `minna`, `gakkou`, `kyou`, `ra-men`, ...), then kanji
- English is left alone. Words with capital letters, URLs and player names stay as they are (`kore OK desu` → `これ OK です`), and so do a few English words in a romaji sentence (`kyou no event tanoshimi` → `今日の event 楽しみ`)
- Keeps the chat format of other plugins; the conversion is added after the message
- Players choose whether their messages are converted and whether they see conversions
- English and Japanese messages, per player

## Kanji and privacy

Kanji come from Google Input Tools, an unofficial Google service. For each converted message the kana are sent to Google; nothing else is. The plugin waits at most 2 seconds and caches results; without an answer the kana are shown. Set `kanji.enabled: false` to send nothing and show kana only. Waiting never stops the server.

## Commands

| Command | Permission | |
|---|---|---|
| `/jp` | `japanesechat.use` | Your settings and help |
| `/jp on`, `/jp off` | `japanesechat.use` | Convert your own messages or not |
| `/jp view [on\|off]` | `japanesechat.use` | Show conversions of other players' messages or not |
| `/jp test <text>` | `japanesechat.admin` | Try a conversion |
| `/jp reload` | `japanesechat.admin` | Reload config and messages |

## Requirements

- Paper 1.18.2 – 26.x, or a fork such as Purpur. Spigot and Folia are not supported.
- Java 17+

Upgrading from JapanizeChat 1.0: remove the old jar. `plugins/JapanizeChat` is moved to `plugins/JapaneseChat` and the config is converted. Permissions are now `japanesechat.*`.

Source, configuration and changelog: [GitHub](https://github.com/AxAce67/JapaneseChat)
