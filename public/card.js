// Draws the link pictures that are missing or out of date and sends them in. Runs on the owner's pages only.
const FONT = '-apple-system,BlinkMacSystemFont,"Segoe UI","Hiragino Sans","Noto Sans JP","Yu Gothic UI",sans-serif';
const picture = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });

/** Lets the browser break the lines, so Japanese breaks between phrases, and reads where they ended up. */
function lines(text, lang, width, size, weight, spacing) {
  const box = document.createElement('div');
  box.lang = lang; box.textContent = text;
  box.style.cssText = `position:absolute;left:0;top:0;visibility:hidden;width:${width}px;font:${weight} ${size}px/1.4 ${FONT};letter-spacing:${spacing}px;word-break:auto-phrase;text-wrap:balance`;
  document.body.append(box);
  const out = [], range = document.createRange(), node = box.firstChild;
  let top = null, wide = 0;
  for (let i = 0; node && i < text.length; i++) {
    range.setStart(node, i); range.setEnd(node, i + 1);
    const r = range.getBoundingClientRect();
    if (r.width && (top === null || Math.abs(r.top - top) > size / 2)) { out.push(''); top = r.top; }
    out[out.length - 1] += text[i]; wide = Math.max(wide, r.right);
  }
  box.remove();
  return { rows: out.map(s => s.trim()), fits: wide <= width + 1 };
}
async function draw(card) {
  const canvas = Object.assign(document.createElement('canvas'), { width: 1200, height: 630 }), g = canvas.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, 1200, 630);
  const many = !card.site, icons = await Promise.all(card.icons.map(h => picture(`/media/${h}`)));
  icons.forEach((im, i) => {
    const s = many ? 96 : 288, x = many ? 846 + (i % 2) * 170 : 832, y = many ? 72 + Math.floor(i / 2) * 124 : 136, k = s / Math.max(im.width, im.height);
    g.imageSmoothingEnabled = im.width > 128; g.imageSmoothingQuality = 'high'; // small icons are pixel art
    g.drawImage(im, x + (s - im.width * k) / 2, y + (s - im.height * k) / 2, im.width * k, im.height * k);
  });
  const room = icons.length ? 680 : 1040;
  const logo = async (x, middle, h) => { // the mark, then the name, in the proportions of branding/logo.svg
    g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
    g.drawImage(await picture('/assets/mark.svg'), x - h * 0.05, middle - h / 2, h, h);
    const word = await picture('/assets/wordmark.svg'), tall = h * 0.59;
    g.drawImage(word, x + h * 1.05, middle - tall / 2, tall * 601.84 / 90.92, tall);
  };
  let size = 84, name = lines(card.title, card.lang, room, size, 700, -2);
  while ((!name.fits || name.rows.length > 2) && size > 40) name = lines(card.title, card.lang, room, size -= 4, 700, -2);
  const text = lines(card.text, card.lang, room, 37, 400, 0), rows = text.rows.slice(0, 4);
  let y = 280 - (name.rows.length * size * 1.1 + 26 + rows.length * 55) / 2;
  g.textBaseline = 'middle'; g.letterSpacing = '-2px'; g.fillStyle = '#18181b'; g.font = `700 ${size}px ${FONT}`;
  if (many) { await logo(80, y + size * 0.4, 116); y += size * 1.1 + 8; }
  else for (const r of name.rows) { g.fillText(r, 78, y + size * 0.55); y += size * 1.1; }
  y += 26; g.letterSpacing = '0px'; g.fillStyle = '#52525b'; g.font = `400 37px ${FONT}`;
  for (const r of rows) { g.fillText(r, 80, y + 27); y += 55; }
  g.font = `400 27px ${FONT}`; g.fillStyle = '#71717a';
  if (many) g.fillText(card.address, 80, 550);
  else {
    g.textAlign = 'right'; g.fillText(card.address, 1120, 550); g.textAlign = 'left';
    await logo(80, 548, 48);
  }
  return new Promise(ok => canvas.toBlob(ok, 'image/png'));
}
(async () => {
  const { cards, thumbs } = await (await fetch('/admin/cards')).json();
  for (const card of cards) await fetch(`/admin/cards/${card.key}`, { method: 'PUT', body: await draw(card) });
  for (const hash of thumbs) { // lighter copies of the pictures, for the lists and for the pages
    const im = await picture(`/media/${hash}`).catch(() => null);
    if (!im) continue;
    for (const [name, width] of [['small', 640], ['mid', 1600]]) {
      const k = Math.min(1, width / im.width), canvas = Object.assign(document.createElement('canvas'), { width: Math.round(im.width * k), height: Math.round(im.height * k) }), g = canvas.getContext('2d');
      g.imageSmoothingQuality = 'high'; g.drawImage(im, 0, 0, canvas.width, canvas.height);
      await fetch(`/admin/thumbs/${hash}/${name}`, { method: 'PUT', body: await new Promise(ok => canvas.toBlob(ok, 'image/webp', 0.86)) });
    }
  }
  document.documentElement.dataset.cards = 'done';
})().catch(e => console.error('link pictures:', e));
