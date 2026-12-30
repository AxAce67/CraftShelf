// Uploads, previews and "are you sure" for the owner's pages.
let gone;
const toast = (text, bad) => { const t = document.getElementById('toast'); t.textContent = text; t.hidden = false; t.className = bad ? 'bad' : ''; clearTimeout(gone); gone = setTimeout(() => { t.hidden = true; }, 6000); };

function put(url, file) {
  return new Promise((ok, no) => {
    const x = new XMLHttpRequest();
    x.open('PUT', url);
    x.setRequestHeader('x-name', encodeURIComponent(file.name));
    x.upload.onprogress = e => toast(`${file.name} を送っています… ${Math.round(e.loaded / e.total * 100)}%`);
    x.onload = () => { let r = {}; try { r = JSON.parse(x.responseText); } catch { /* shown below */ } x.status < 300 ? ok(r) : no(new Error(r.error ?? '送れませんでした')); };
    x.onerror = () => no(new Error('送れませんでした'));
    x.send(file);
  });
}
async function send(files, url) {
  let to;
  try { for (const f of files) ({ to } = await put(url, f)); if (to) location.href = to; }
  catch (e) { toast(e.message, true); }
}
for (const zone of document.querySelectorAll('.drop')) {
  const input = zone.querySelector('input'), url = zone.dataset.drop === 'image' ? `/admin/p/${zone.dataset.slug}/image` : `/admin/p/${zone.dataset.slug}/file${zone.dataset.number ? `?number=${encodeURIComponent(zone.dataset.number)}` : ''}`;
  zone.querySelector('button').onclick = () => input.click();
  input.onchange = () => send(input.files, url);
  zone.ondragover = e => { e.preventDefault(); zone.classList.add('over'); };
  zone.ondragleave = () => zone.classList.remove('over');
  zone.ondrop = e => { e.preventDefault(); zone.classList.remove('over'); send(e.dataTransfer.files, url); };
}
for (const zone of document.querySelectorAll('[data-find]')) zone.oninput = () => { const q = zone.value.trim().toLowerCase(); for (const r of document.querySelectorAll('#works tbody tr, #support tbody tr')) r.hidden = !r.dataset.name.toLowerCase().includes(q); };
for (const b of document.querySelectorAll('[data-pick]')) b.onclick = () => {
  const i = Object.assign(document.createElement('input'), { type: 'file', accept: 'image/png,image/jpeg,image/webp,image/gif', multiple: b.dataset.pick === 'image' });
  i.onchange = () => send(i.files, `/admin/p/${b.dataset.slug}/${b.dataset.pick}`);
  i.click();
};
for (const area of document.querySelectorAll('[data-preview]')) {
  const b = Object.assign(document.createElement('button'), { type: 'button', className: 'see', textContent: '見た目を確認' });
  const out = Object.assign(document.createElement('div'), { className: 'md preview', hidden: true });
  b.onclick = async () => {
    if (out.hidden) out.innerHTML = await (await fetch('/admin/preview', { method: 'POST', body: area.value })).text();
    out.hidden = !out.hidden; area.hidden = !out.hidden; b.textContent = out.hidden ? '見た目を確認' : '書くのに戻る';
  };
  area.after(out, b);
}
// Looking for new releases can take a while: say so, then say once what came of it.
document.addEventListener('submit', async e => {
  if (!e.target.matches('[data-check]')) return;
  e.preventDefault();
  const b = e.target.querySelector('button'), spin = Object.assign(document.createElement('span'), { className: 'spin' });
  b.disabled = true; b.replaceChildren(spin, '確認中…');
  try {
    const r = await fetch(e.target.action, { method: 'POST' });
    if (!r.ok) throw new Error();
    const now = new DOMParser().parseFromString(await r.text(), 'text/html');
    for (const id of ['releases', 'todo', 'works', 'support']) document.getElementById(id).replaceWith(now.getElementById(id));
    const { added, texts, waiting, failed } = document.getElementById('releases').dataset;
    toast(added ? `${added} を追加しました` : texts ? `${texts} の説明文を新しくしました` : failed ? '取り込めなかったものがあります' : waiting ? `${waiting} は 5 分ほどで追加します` : '新しいものはありませんでした', !added && !texts && !!failed);
  } catch { b.disabled = false; b.textContent = '今すぐ確認'; toast('確認できませんでした。もう一度試してください', true); }
});
// Two clicks instead of a dialog: the first one asks.
for (const b of document.querySelectorAll('[data-confirm]')) {
  const label = b.textContent;
  b.addEventListener('click', e => {
    if (b.dataset.armed) return;
    e.preventDefault(); b.dataset.armed = '1'; b.textContent = 'もう一度押すと消します'; toast(b.dataset.confirm, true);
    setTimeout(() => { delete b.dataset.armed; b.textContent = label; }, 4000);
  });
}

if (new URL(location).searchParams.has('saved')) { toast('保存しました'); history.replaceState(null, '', location.pathname); }

// The description: one language at a time, with the result beside it while writing.
const texts = document.querySelector('.texts');
if (texts) {
  const parts = [...texts.querySelectorAll('.write')], seg = texts.querySelector('.seg'), insert = texts.querySelector('.insert');
  const show = lang => {
    for (const p of parts) p.hidden = p.dataset.lang !== lang;
    for (const b of seg.children) b.setAttribute('aria-pressed', b.dataset.show === lang);
    sessionStorage.lang = lang;
  };
  seg.hidden = false; texts.classList.add('one');
  if (insert) insert.hidden = false;
  show(sessionStorage.lang === 'en' ? 'en' : 'ja');
  texts.addEventListener('click', e => {
    const pick = e.target.closest('[data-show]'), add = e.target.closest('[data-insert]');
    if (pick) show(pick.dataset.show);
    if (!add) return;
    const p = parts.find(x => !x.hidden), area = p.querySelector('textarea');
    area.focus(); area.setRangeText(`![${add.dataset[p.dataset.lang]}](/media/${add.dataset.insert})`, area.selectionStart, area.selectionEnd, 'end');
    area.dispatchEvent(new Event('input', { bubbles: true })); insert.open = false;
  });
  for (const p of parts) {
    const area = p.querySelector('textarea'), out = p.querySelector('.preview');
    let later, turn = 0;
    area.addEventListener('input', () => {
      clearTimeout(later);
      later = setTimeout(async () => {
        const mine = ++turn, r = await fetch('/admin/preview', { method: 'POST', body: area.value }).catch(() => null), text = await r?.text();
        if (mine === turn && r?.ok) out.innerHTML = text;
      }, 250);
    });
    area.addEventListener('scroll', () => { const room = area.scrollHeight - area.clientHeight; if (room > 0) out.scrollTop = area.scrollTop / room * (out.scrollHeight - out.clientHeight); });
  }
}
// Forms that say when something is not saved yet, and ask before leaving the page.
for (const f of document.querySelectorAll('[data-guard]')) {
  const say = f.querySelector('.save span'), now = () => new URLSearchParams(new FormData(f)).toString(), first = now();
  if (!say) continue;
  let sending = false;
  const dirty = () => now() !== first;
  f.addEventListener('input', () => { say.textContent = dirty() ? '保存していない変更があります' : ''; });
  f.addEventListener('submit', () => { sending = true; });
  addEventListener('beforeunload', e => { if (!sending && dirty()) e.preventDefault(); });
  addEventListener('keydown', e => { if ((e.metaKey || e.ctrlKey) && e.key === 's') { e.preventDefault(); if (dirty()) f.requestSubmit(); } });
}
for (const f of document.querySelectorAll('.focus')) f.addEventListener('input', () => {
  const s = f.querySelector('.cover img').style, at = `${f.x.value}% ${f.y.value}%`;
  s.objectPosition = s.transformOrigin = at; s.transform = `scale(${f.zoom.value / 100})`;
});

function revealStats() {
  const section = document.getElementById(location.hash.slice(1));
  if (section?.matches('details.breakdown')) section.open = true;
}
addEventListener('hashchange', revealStats);
revealStats();
