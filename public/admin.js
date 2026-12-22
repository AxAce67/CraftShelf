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
  const input = zone.querySelector('input'), url = `/admin/p/${zone.dataset.slug}/file${zone.dataset.number ? `?number=${encodeURIComponent(zone.dataset.number)}` : ''}`;
  zone.querySelector('button').onclick = () => input.click();
  input.onchange = () => send(input.files, url);
  zone.ondragover = e => { e.preventDefault(); zone.classList.add('over'); };
  zone.ondragleave = () => zone.classList.remove('over');
  zone.ondrop = e => { e.preventDefault(); zone.classList.remove('over'); send(e.dataTransfer.files, url); };
}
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
    for (const id of ['releases', 'works']) document.getElementById(id).replaceWith(now.getElementById(id));
    const { added, waiting, failed } = document.getElementById('releases').dataset;
    toast(added ? `${added} を追加しました` : failed ? '追加できなかったものがあります' : waiting ? `${waiting} は 5 分ほどで追加します` : '新しい版はありませんでした', !added && !!failed);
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
