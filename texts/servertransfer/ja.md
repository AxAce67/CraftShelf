Paper 用のサーバー選択メニューです。プレイヤーがメニューからサーバーを選ぶと、Minecraft の転送機能（1.20.5 以降）で移動します。プロキシは要りません。

## 主な機能

- 各サーバーのオンライン状態、人数、応答時間をメニューに表示
- 移動前のカウントダウン（動くかダメージを受けると中止）と、次に移動できるまでの待ち時間
- 応答しないサーバーには移動させません
- `/st <サーバー>` や `/st send <プレイヤー|@a> <サーバー>` で直接移動。NPC やコマンドブロックからも使えます
- メニューを開くアイテムをホットバーに配る機能（任意）
- サーバーの追加、削除、並べ替えはゲームの中で
- MiniMessage と `&` のカラーコードに対応。日本語と英語（プレイヤーごとに切り替え）

## はじめかた

**移動先のサーバーすべてで、`server.properties` に `accepts-transfers=true` が必要です。** ないと、プレイヤーはエラーで切断されます。このプラグインを入れるサーバーには要りません。

1. jar を `plugins/` に入れて、サーバーを起動します。
2. アイコンにしたいアイテムを手に持って、サーバーを追加します: `/st add lobby lobby.example.com`
3. `/st` でメニューが開きます。並べ替えは `/st edit`、名前と説明は `config.yml` で変えて `/st reload` します。

移動先には、新しい接続として入ります。アドレスは書いたとおりに送られるので、SRV レコード、プロキシ（`accepts-transfers = true` にした Velocity）、ホスト名で振り分けるホスティングでも動きます。

## コマンド

| コマンド | 権限 | |
|---|---|---|
| `/st` | `servertransfer.use` | メニューを開く |
| `/st <サーバー>` | `servertransfer.use` | サーバーへ移動 |
| `/st list` | `servertransfer.use` | サーバーの一覧と状態（クリックで移動） |
| `/st send <プレイヤー\|@a> <サーバー>` | `servertransfer.admin` | プレイヤーを移動させる（カウントダウンなし） |
| `/st add <ID> <アドレス> [スロット]` | `servertransfer.admin` | サーバーを追加 |
| `/st remove <サーバー>` | `servertransfer.admin` | サーバーを削除 |
| `/st edit [行数]` | `servertransfer.admin` | ドラッグでメニューを並べ替え |
| `/st reload` | `servertransfer.admin` | 設定とメッセージを再読み込み |

`servertransfer.bypass` があると、カウントダウンと待ち時間がなくなります。`permission` を設定したサーバーは、その権限がない人には表示されません。

## 動作環境

- Paper 1.20.5〜26.x、または Purpur などの派生版。Spigot と Folia には対応していません
- Java 21 以降

1.0 からの更新は jar を入れ替えるだけです。古い設定は最初の起動時に変換され、`config-1.x.yml` として残ります。

ソースコードと設定の一覧: [GitHub](https://github.com/AxAce67/ServerTransfer/blob/main/README.ja.md)
