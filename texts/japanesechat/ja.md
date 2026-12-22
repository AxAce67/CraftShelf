ローマ字で打ったチャットに、日本語の読みを付けます。

```
<Steve> kyou ha ii tenki (今日はいい天気)
```

以前の名前は **JapanizeChat** です。

## 主な機能

- IME と同じようにローマ字をかなに変え（`konnichiha`、`minna`、`gakkou`、`kyou`、`ra-men` など）、さらに漢字に変換
- 英語はそのまま。大文字を含む単語、URL、プレイヤー名は変換しません（`kore OK desu` → `これ OK です`）。ローマ字の文に少し混ざった英単語も残します（`kyou no event tanoshimi` → `今日の event 楽しみ`）
- 他のプラグインのチャットの見た目を崩しません。変換結果は発言の後ろに付け足します
- 自分の発言を変換するか、他の人の変換を表示するかを、プレイヤーごとに選べます
- メッセージは日本語と英語（プレイヤーごとに切り替え）

## 漢字変換とプライバシー

漢字への変換には、Google の非公式サービス「Google Input Tools」を使います。変換する発言ごとに、そのかなだけを Google に送ります。ほかの情報は送りません。応答を待つのは最大 2 秒で、結果は一時保存して使い回します。応答がなければ、かなを表示します。`kanji.enabled: false` にすると何も送らず、かなだけを表示します。応答を待つ間もサーバーは止まりません。

## コマンド

| コマンド | 権限 | |
|---|---|---|
| `/jp` | `japanesechat.use` | 自分の設定とヘルプ |
| `/jp on`、`/jp off` | `japanesechat.use` | 自分の発言を変換する・しない |
| `/jp view [on\|off]` | `japanesechat.use` | 他の人の発言の変換を表示する・しない |
| `/jp test <文章>` | `japanesechat.admin` | 変換を試す |
| `/jp reload` | `japanesechat.admin` | 設定とメッセージを再読み込み |

## 動作環境

- Paper 1.18.2〜26.x、または Purpur などの派生版。Spigot と Folia には対応していません
- Java 17 以降

JapanizeChat 1.0 から更新するときは、古い jar を削除してください。`plugins/JapanizeChat` は `plugins/JapaneseChat` に移り、設定も自動で変換されます。権限は `japanesechat.*` に変わりました。

ソースコードと詳しい設定: [GitHub](https://github.com/AxAce67/JapaneseChat/blob/main/README.ja.md)
