// The text of the "about this site" page. Keep the privacy part true: change it together with what the site records.
import { config } from './config.js';

const home = lang => `${config.home}/${lang}`;
export const UPDATED = '2026-12-31T16:00:00Z';
export const SECTIONS = [
  { id: 'site', title: ['サイト情報', 'The site'], ja: () => `
${config.name} は、[${config.author}](${config.home}) が作った Minecraft サーバー用プラグインを配布するサイトです。運営も ${config.author} が個人で行っています。

- **プラグインの不具合や要望：** 各プラグインのページにある「不具合を報告」から GitHub へ
- **サイトのことや、そのほかの連絡：** [${new URL(config.home).host} の連絡フォーム](${home('ja')}#contact)へ

Minecraft の公式サービスではありません。Mojang や Microsoft の承認も受けていません。`, en: () => `
${config.name} is where [${config.author}](${config.home}) publishes plugins for Minecraft servers. ${config.author} also runs the site, as an individual.

- **Problems with a plugin, or ideas for it:** use "Report an issue" on the plugin's page, which leads to GitHub
- **The site, or anything else:** the [contact form on ${new URL(config.home).host}](${home('en')}#contact)

This is not an official Minecraft service. It is not approved by or associated with Mojang or Microsoft.` },
  { id: 'privacy', title: ['プライバシー', 'Privacy'], ja: () => `
会員登録や広告はありません。

- **Cookie：** 画面のテーマで「ライト」か「ダーク」を選んだときだけ、それを覚えるために 1 年間保存します。「端末に合わせる」に戻すと消えます。
- **ダウンロード数：** ファイル別・日別・取得経路別の件数を保存します。ブラウザからの取得を数え、ツールや検証の件数は分けます。同じ IP からの同じファイルの取得は、日本時間で原則 1 日 1 回まで数えます。
- **ダウンロード履歴：** 自動取得や重複の調査のため、配布ファイルの取得時に IP アドレス、日時、作品・版・ファイル名、ブラウザと OS の種類、参照元のホスト名、集計結果と要確認の印を記録します。国とネットワーク番号（AS）が分かる場合はそれらも記録します。履歴を見られるのは管理者のみで、30 日後に自動削除します。参照元のページ名や検索条件は保存しません。
- **アクセスの記録：** 通信は Cloudflare と、このサイトを動かしているサーバーを通ります。そこでは、安全に動かすために IP アドレスやブラウザの種類などが扱われ、しばらく記録に残ることがあります。Cloudflare での扱いは [Cloudflare のプライバシーポリシー](https://www.cloudflare.com/privacypolicy/)をご覧ください。

GitHub など、リンク先のサイトでの扱いは、それぞれのサイトの決まりによります。`, en: () => `
There are no visitor accounts or ads.

- **Cookies:** one is stored only if you choose the light or dark theme, to remember that choice for a year. Going back to "Match device" removes it.
- **Download counts:** We keep totals by file, day and source category. Browser downloads are separate from tools and checks. We normally count each IP address once per file per day in Japan.
- **Download history:** To investigate duplicate and automated requests for release files, we record IP address, time, project, version, file name, browser and OS family, referring host, counting decisions and review flags. We include country and network number (ASN) when available. Only the administrator can view these records. We delete them automatically after 30 days. We do not store referrer paths or query strings.
- **Access records:** traffic passes through Cloudflare and the server that runs this site. To keep things running safely, they handle details such as your IP address and browser, and these may stay in their logs for some time. For Cloudflare's part, see [Cloudflare's privacy policy](https://www.cloudflare.com/privacypolicy/).

Sites we link to, such as GitHub, follow their own rules.` },
  { id: 'terms', title: ['利用について', 'Using the plugins'], ja: () => `
- プラグインは、それぞれのページに書いてあるライセンスに従って、無料で使えます。
- 入れたり更新したりする前に、サーバーのバックアップを取ってください。
- 動作は確かめていますが、すべての環境で動くことは約束できません。使って起きた損害については、法律で認められる範囲で責任を負いません。
- サイトの内容は、予告なく変わったり、公開を止めたりすることがあります。
- サイトに大きな負荷をかける使い方はしないでください。`, en: () => `
- The plugins are free to use under the license shown on each plugin's page.
- Back up your server before installing or updating one.
- They are tested, but cannot be promised to work in every setup. As far as the law allows, no liability is accepted for damage from using them.
- The site may change or go offline without notice.
- Please do not use the site in ways that put a heavy load on it.` },
];
