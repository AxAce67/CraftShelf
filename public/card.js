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
const letter = (g, weight, size, color, spacing = 0) => { g.font = `${weight} ${size}px ${FONT}`; g.fillStyle = color; g.letterSpacing = `${spacing}px`; };
/** The site's mark, then its name, in the proportions of branding/logo.svg. */
async function logo(g, x, middle, h, color) {
  g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
  g.drawImage(await picture('/assets/mark.svg'), x - h * 0.05, middle - h / 2, h, h);
  const word = await picture('/assets/wordmark.svg'), tall = h * 0.59, wide = tall * 601.84 / 90.92;
  const tint = Object.assign(document.createElement('canvas'), { width: Math.ceil(wide), height: Math.ceil(tall) }), t = tint.getContext('2d');
  t.drawImage(word, 0, 0, wide, tall);
  if (color) { t.globalCompositeOperation = 'source-in'; t.fillStyle = color; t.fillRect(0, 0, tint.width, tint.height); }
  g.drawImage(tint, x + h * 1.05, middle - tall / 2);
}
/** A work with a screenshot: the part shown in the lists on the right, the name and the summary on black on the left. */
async function drawWork(g, card) {
  const LEFT = 56, ROOM = 410, VIEW = 520; // the text's edge and width, and where the screenshot's part begins
  const im = await picture(`/media/${card.picture}`), [fx, fy, zoom] = (card.focus || '50 50 100').split(' ').map(Number);
  const cover = Math.max(1200 / im.width, 630 / im.height), k = Math.max(cover, (1200 - VIEW) * zoom / 100 / im.width), w = im.width * k, h = im.height * k;
  const seen = 100 / zoom, middle = (fx, size) => (fx / 100 * (1 - seen) + seen / 2) * size; // the middle of the part, as the lists cut it
  const x = Math.min(VIEW, Math.max(1200 - w, (VIEW + 1200) / 2 - middle(fx, w))), y = Math.min(0, Math.max(630 - h, 315 - middle(fy, h)));
  g.fillStyle = '#000'; g.fillRect(0, 0, 1200, 630);
  g.imageSmoothingQuality = 'high';
  if (x > 0) { // the picture's own left edge, mirrored and blurred, so that it does not end in a line
    g.save(); g.filter = 'blur(10px)'; g.drawImage(im, x - 2, y, w, h); g.translate(x, 0); g.scale(-1, 1); g.drawImage(im, -2, y, w, h); g.restore();
  }
  g.drawImage(im, x, y, w, h);
  const shade = g.createLinearGradient(0, 0, 1200, 0);
  for (const [at, dark] of [[0, 0.97], [0.3, 0.92], [0.4, 0.72], [0.48, 0.34], [0.58, 0.1], [0.7, 0]]) shade.addColorStop(at, `rgba(0,0,0,${dark})`);
  g.fillStyle = shade; g.fillRect(0, 0, 1200, 630);

  let size = 66, name = lines(card.title, card.lang, ROOM, size, 700, -1);
  while ((!name.fits || name.rows.length > 1) && size > 44) name = lines(card.title, card.lang, ROOM, size -= 2, 700, -1);
  const rows = lines(card.text, card.lang, ROOM, 30, 500, 0).rows.slice(0, 4);
  g.textBaseline = 'middle';
  let top = 60;
  if (card.icons[0]) {
    const icon = await picture(`/media/${card.icons[0]}`), s = 104 / Math.max(icon.width, icon.height);
    g.imageSmoothingEnabled = icon.width > 128; // small icons are pixel art
    g.save(); g.beginPath(); g.roundRect(LEFT, top, icon.width * s, icon.height * s, 16); g.clip();
    g.drawImage(icon, LEFT, top, icon.width * s, icon.height * s); g.restore();
  }
  top = 206;
  letter(g, 700, size, '#fff', -1);
  for (const r of name.rows) { g.fillText(r, LEFT, top + size * 0.55); top += size * 1.12; }
  top += 18;
  letter(g, 500, 30, '#e4e4e7');
  for (const r of rows) { g.fillText(r, LEFT, top + 22); top += 45; }
  await logo(g, LEFT, 562, 44, '#fff');
}
/** The plain card: the front page, and works without a screenshot. */
async function draw(card) {
  const canvas = Object.assign(document.createElement('canvas'), { width: 1200, height: 630 }), g = canvas.getContext('2d');
  if (card.picture) {
    await drawWork(g, card);
    return new Promise(ok => canvas.toBlob(ok, 'image/jpeg', 0.9));
  }
  g.fillStyle = '#fff'; g.fillRect(0, 0, 1200, 630);
  const many = !card.site, icons = await Promise.all(card.icons.map(h => picture(`/media/${h}`)));
  icons.forEach((im, i) => {
    const s = many ? 96 : 288, x = many ? 846 + (i % 2) * 170 : 832, y = many ? 72 + Math.floor(i / 2) * 124 : 136, k = s / Math.max(im.width, im.height);
    g.imageSmoothingEnabled = im.width > 128; g.imageSmoothingQuality = 'high'; // small icons are pixel art
    g.drawImage(im, x + (s - im.width * k) / 2, y + (s - im.height * k) / 2, im.width * k, im.height * k);
  });
  const room = icons.length ? 680 : 1040;
  let size = 84, name = lines(card.title, card.lang, room, size, 700, -2);
  while ((!name.fits || name.rows.length > 2) && size > 40) name = lines(card.title, card.lang, room, size -= 4, 700, -2);
  const text = lines(card.text, card.lang, room, 37, 400, 0), rows = text.rows.slice(0, 4);
  let y = 280 - (name.rows.length * size * 1.1 + 26 + rows.length * 55) / 2;
  g.textBaseline = 'middle'; g.letterSpacing = '-2px'; g.fillStyle = '#18181b'; g.font = `700 ${size}px ${FONT}`;
  if (many) { await logo(g, 80, y + size * 0.4, 116); y += size * 1.1 + 8; }
  else for (const r of name.rows) { g.fillText(r, 78, y + size * 0.55); y += size * 1.1; }
  y += 26; g.letterSpacing = '0px'; g.fillStyle = '#52525b'; g.font = `400 37px ${FONT}`;
  for (const r of rows) { g.fillText(r, 80, y + 27); y += 55; }
  g.font = `400 27px ${FONT}`; g.fillStyle = '#71717a';
  if (many) g.fillText(card.address, 80, 550);
  else {
    g.textAlign = 'right'; g.fillText(card.address, 1120, 550); g.textAlign = 'left';
    await logo(g, 80, 548, 48);
  }
  return new Promise(ok => canvas.toBlob(ok, 'image/png'));
}
async function save(url, body) {
  if (!body) throw new Error('Image encoding failed');
  const response = await fetch(url, { method: 'PUT', body });
  if (!response.ok || !(await response.json()).ok) throw new Error(`${url} (${response.status})`);
}

async function thumbnail(hash) {
  const im = await picture(`/media/${hash}`);
  for (const [name, width] of [['small', 640], ['mid', 1600]]) {
    const k = Math.min(1, width / im.width), canvas = Object.assign(document.createElement('canvas'), { width: Math.round(im.width * k), height: Math.round(im.height * k) }), g = canvas.getContext('2d');
    g.imageSmoothingQuality = 'high'; g.drawImage(im, 0, 0, canvas.width, canvas.height);
    await save(`/admin/thumbs/${hash}/${name}`, await new Promise(ok => canvas.toBlob(ok, 'image/webp', 0.86)));
  }
}

async function generate() {
  const state = document.documentElement.dataset;
  state.cards = 'running';
  const failed = [];
  async function attempt(key, work) {
    try { await work(); }
    catch (e) { failed.push(key); console.error('link pictures:', key, e); }
  }
  await attempt('list', async () => {
    const response = await fetch('/admin/cards');
    if (!response.ok) throw new Error(String(response.status));
    const { cards, thumbs } = await response.json();
    for (const card of cards) await attempt(card.key, async () => save(`/admin/cards/${card.key}`, await draw(card)));
    for (const hash of thumbs) await attempt(hash, () => thumbnail(hash));
  });
  state.failedCards = failed.join(',');
  state.cards = failed.length ? 'failed' : 'done';
  if (failed.length) {
    const retry = document.createElement('button');
    retry.type = 'button';
    retry.className = 'button plain';
    retry.textContent = `画像の保存に失敗しました（${failed.length} 件）。再試行`;
    retry.onclick = () => { retry.remove(); generate(); };
    document.body.prepend(retry);
  }
}
generate();
