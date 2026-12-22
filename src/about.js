// The text of the "about this site" page. Keep the privacy part true: change it together with what the site records.
import { config } from './config.js';

const home = lang => `${config.home}/${lang}`;
export const UPDATED = '2026-12-22T00:00:00Z';
export const SECTIONS = [
  { id: 'site', title: ['サイト情報', 'The site'], ja: () => `
${config.name} は、[${config.author}](${config.home}) が作った Minecraft サーバー用プラグインを配布するサイトです。運営も ${config.author} が個人で行っています。Modrinth の審査が済んだものは、[Modrinth](https://modrinth.com/user/${config.modrinth}) にも置いています。

- **プラグインの不具合や要望：** 各プラグインのページにある「不具合を報告」から GitHub へ
- **サイトのことや、そのほかの連絡：** [${new URL(config.home).host} の連絡フォーム](${home('ja')}#contact)へ

Minecraft の公式サービスではありません。Mojang や Microsoft の承認も受けていません。`, en: () => `
${config.name} is where [${config.author}](${config.home}) publishes plugins for Minecraft servers. ${config.author} also runs the site, as an individual. Plugins that have passed review on Modrinth are [there](https://modrinth.com/user/${config.modrinth}) too.

- **Problems with a plugin, or ideas for it:** use "Report an issue" on the plugin's page, which leads to GitHub
- **The site, or anything else:** the [contact form on ${new URL(config.home).host}](${home('en')}#contact)

This is not an official Minecraft service. It is not approved by or associated with Mojang or Microsoft.` },
  { id: 'privacy', title: ['プライバシー', 'Privacy'], ja: () => `
会員登録、広告、アクセス解析はありません。

- **Cookie：** 画面のテーマで「ライト」か「ダーク」を選んだときだけ、それを覚えるために 1 年間保存します。「端末に合わせる」に戻すと消えます。
- **ダウンロード数：** ファイルごとの回数だけを保存します。同じ人を 1 日に何度も数えないように IP アドレスを使いますが、元に戻しにくい形に変えて一時的に覚えておくだけで、保存はしません。
- **アクセスの記録：** 通信は Cloudflare と、このサイトを動かしているサーバーを通ります。そこでは、安全に動かすために IP アドレスやブラウザの種類などが扱われ、しばらく記録に残ることがあります。Cloudflare での扱いは [Cloudflare のプライバシーポリシー](https://www.cloudflare.com/privacypolicy/)をご覧ください。

GitHub や Modrinth など、リンク先のサイトでの扱いは、それぞれのサイトの決まりによります。`, en: () => `
There are no accounts, no ads and no analytics.

- **Cookies:** one is stored only if you choose the light or dark theme, to remember that choice for a year. Going back to "Match device" removes it.
- **Download counts:** only the number for each file is stored. Your IP address is used to avoid counting you many times in one day. It is held for a while in a scrambled form that is hard to turn back, and is never saved.
- **Access records:** traffic passes through Cloudflare and the server that runs this site. To keep things running safely, they handle details such as your IP address and browser, and these may stay in their logs for some time. For Cloudflare's part, see [Cloudflare's privacy policy](https://www.cloudflare.com/privacypolicy/).

Sites we link to, such as GitHub and Modrinth, follow their own rules.` },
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
