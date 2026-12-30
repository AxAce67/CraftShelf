// The list updates while typing or filtering, and the download window picks the right file.
const $ = s => document.querySelector(s);
const pending = new Map();
let wait;

async function part(url, id, retryAction) {
  const old = document.getElementById(id);
  if (!old) return false;
  const request = new AbortController();
  pending.get(id)?.abort();
  pending.set(id, request);
  old.querySelector('[data-retry]')?.remove();
  old.setAttribute('aria-busy', 'true');
  if (id === 'download') {
    const link = old.querySelector('a.button');
    link?.removeAttribute('href');
    link?.setAttribute('aria-disabled', 'true');
  }
  let page, now;
  try {
    const response = await fetch(url, { signal: request.signal });
    if (!response.ok) throw new Error(String(response.status));
    page = new DOMParser().parseFromString(await response.text(), 'text/html');
    now = page.getElementById(id);
    if (!now || (id === 'browse' ? !page.querySelector('.lang') : !now.querySelector('[data-pick]')))
      throw new Error('Incomplete page');
  } catch {
    if (request.signal.aborted) return false;
    const retry = document.createElement('button');
    retry.type = 'button';
    retry.className = 'button plain';
    retry.dataset.retry = '';
    retry.textContent = document.documentElement.lang === 'en' ? 'Could not update. Retry' : '更新できませんでした。再試行';
    retry.onclick = retryAction ?? (() => part(url, id));
    old.prepend(retry);
    return false;
  } finally {
    if (pending.get(id) === request) {
      pending.delete(id);
      old.removeAttribute('aria-busy');
    }
  }
  if (request.signal.aborted) return false;
  const focus = document.activeElement;
  const open = $('#facets')?.classList.contains('open'), key = old.contains(focus) && (focus.name || focus.dataset.param);
  old.replaceWith(now);
  if (open) toggle('facets', true);
  if (key) now.querySelector(`[name="${key}"],[data-param="${key}"]`)?.focus();
  return page;
}
async function browse(url, { push = true, replace = false } = {}) {
  try {
    const page = await part(url, 'browse', () => browse(url, { push, replace }));
    if (!page) return;
    // Searching from the header keeps the filters: take over its hidden fields too.
    for (const h of document.querySelectorAll('.find [type=hidden]')) h.remove();
    $('.find').append(...page.querySelectorAll('.find [type=hidden]'));
    $('.lang').replaceWith(page.querySelector('.lang'));
    if (document.activeElement !== $('.find [name=q]')) $('.find [name=q]').value = url.searchParams.get('q') ?? '';
    if (replace) history.replaceState(null, '', url); else if (push) history.pushState(null, '', url);
  } catch { location.href = url; }
}
function toggle(id, on) {
  document.getElementById(id).classList.toggle('open', on);
  $(`[data-toggle="${id}"]`).setAttribute('aria-expanded', on);
}
/** The version and server picked last time are picked again on the next work. */
const remember = form => { try { localStorage.runs = JSON.stringify(Object.fromEntries(new FormData(form))); } catch { /* storage is off */ } };
function openDownload() {
  const form = $('#get [data-pick]'), asked = new URL(location).searchParams;
  if (!form) return;
  $('#get').showModal();
  if (asked.has('on') || asked.has('mc')) return;
  let last = {};
  try { last = JSON.parse(localStorage.runs ?? '{}'); } catch { /* nothing kept */ }
  let other = false;
  for (const s of form.querySelectorAll('select')) if (!asked.has(s.name) && s.value !== last[s.name] && [...s.options].some(o => o.value === last[s.name])) { s.value = last[s.name]; other = true; }
  if (other) part(fields(form), 'download');
}
const fields = form => { const url = new URL(form.action); for (const [k, v] of new FormData(form)) if (v) url.searchParams.set(k, v); return url; };

document.addEventListener('input', e => {
  const t = e.target;
  if (t.matches('.find [name=q]') && $('#browse')) { clearTimeout(wait); wait = setTimeout(() => browse(fields(t.form), { replace: true }), 180); }
  else if (t.dataset.param) { const url = new URL(location); t.value ? url.searchParams.set(t.dataset.param, t.value) : url.searchParams.delete(t.dataset.param); browse(url); }
  else if (t.form?.matches('[data-pick]')) { remember(t.form); part(fields(t.form), 'download'); }
});
document.addEventListener('submit', e => {
  if (e.target.matches('[data-pick]')) e.preventDefault();
  if (e.target.matches('.find') && $('#browse')) { e.preventDefault(); clearTimeout(wait); browse(fields(e.target), { replace: true }); $('.find [name=q]').blur(); }
});
document.addEventListener('click', e => {
  if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
  const live = e.target.closest('a[data-live]'), open = e.target.closest('[data-open]'), flip = e.target.closest('[data-toggle]');
  if (e.target.closest('[data-reset-pick]')) {
    e.preventDefault();
    try { delete localStorage.runs; } catch { /* storage is off */ }
    part(new URL($('#get [data-pick]').action), 'download');
    return;
  }
  if (live) { e.preventDefault(); browse(new URL(live.href)); }
  if (open && $('#get')) { e.preventDefault(); openDownload(); }
  if (flip) toggle(flip.dataset.toggle, flip.getAttribute('aria-expanded') !== 'true');
  if (e.target.closest('[data-close]') || e.target.id === 'get') $('#get').close(); // the dialog itself is its backdrop
});
/** Remembered in a cookie, so the server sends the page in the right colours from the start. */
document.addEventListener('click', e => {
  const menu = $('.theme'), pick = e.target.closest('[data-set-theme]');
  if (pick) {
    const theme = pick.dataset.setTheme;
    document.cookie = `theme=${theme}; Path=/; SameSite=Lax; Max-Age=${theme ? 31536000 : 0}${location.protocol === 'https:' ? '; Secure' : ''}`;
    if (theme) document.documentElement.dataset.theme = theme; else delete document.documentElement.dataset.theme;
    for (const b of menu.querySelectorAll('button')) b.setAttribute('aria-pressed', b === pick);
  }
  if (pick || !e.target.closest('.theme')) menu.open = false;
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && $('.theme').open) { $('.theme').open = false; $('.theme summary').focus(); }
  if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey || e.target.closest('input,textarea,select,[contenteditable]') || $('dialog[open]')) return;
  e.preventDefault(); $('.find [name=q]').select();
});
if ($('#browse')) addEventListener('popstate', () => browse(new URL(location), { push: false }));
if (location.hash === '#download') { openDownload(); history.replaceState(null, '', location.pathname + location.search); }

/** The picture viewer. Pictures of the work open together; those inside a text open with the others in that text. */
const viewer = (() => {
  const en = document.documentElement.lang === 'en', say = (ja, e) => en ? e : ja;
  const line = d => `<svg class="glyph" viewBox="0 0 16 16" aria-hidden="true">${d}</svg>`;
  let box, list = [], at = 0;
  const part = s => box.querySelector(s);
  function build() {
    box = Object.assign(document.createElement('dialog'), { className: 'viewer', ariaLabel: say('画像', 'Pictures') });
    box.innerHTML = `<header><span aria-live="polite"></span><a target="_blank" rel="noopener" aria-label="${say('画像だけを新しいタブで開く', 'Open the picture in a new tab')}" title="${say('新しいタブで開く', 'Open in a new tab')}">${line('<path d="M6 3.5h6.5V10M12 4 4 12"/>')}</a>
<button type="button" class="shut" aria-label="${say('閉じる', 'Close')}" title="${say('閉じる', 'Close')}">${line('<path d="m4 4 8 8M12 4l-8 8"/>')}</button></header>
<div class="stage" tabindex="-1" autofocus><img alt="" draggable="false"><i class="spin"></i><button type="button" class="go back" aria-label="${say('前の画像', 'Previous')}">${line('<path d="M10 3 5 8l5 5"/>')}</button><button type="button" class="go next" aria-label="${say('次の画像', 'Next')}">${line('<path d="m6 3 5 5-5 5"/>')}</button></div>
<footer><p></p><div class="reel"></div></footer>`;
    document.body.append(box);
    const stage = part('.stage'), img = part('.stage img');
    box.addEventListener('click', e => {
      if (e.target.closest('.shut') || e.target === stage && !stage.classList.contains('big')) return box.close();
      const go = e.target.closest('.go'), pick = e.target.closest('.reel button');
      if (go) show(at + (go.matches('.next') ? 1 : -1));
      else if (pick) show([...pick.parentNode.children].indexOf(pick));
      else if (e.target === img) zoom(e);
    });
    box.addEventListener('keydown', e => {
      const to = { ArrowLeft: at - 1, ArrowRight: at + 1, Home: 0, End: list.length - 1 }[e.key];
      if (to !== undefined && !stage.classList.contains('big')) { e.preventDefault(); show(to); }
    });
    let from = null;
    stage.addEventListener('touchstart', e => { from = e.touches.length === 1 && !stage.classList.contains('big') && !(visualViewport?.scale > 1) ? e.touches[0] : null; }, { passive: true });
    stage.addEventListener('touchend', e => {
      if (!from || e.touches.length) return;
      const x = e.changedTouches[0].clientX - from.clientX, y = e.changedTouches[0].clientY - from.clientY;
      from = null;
      if (Math.abs(x) > 45 && Math.abs(x) > Math.abs(y) * 1.5) show(at + (x < 0 ? 1 : -1)); else if (y > 90 && y > Math.abs(x) * 1.5) box.close();
    }, { passive: true });
    // The browser's back button closes the viewer instead of leaving the page.
    box.addEventListener('close', () => { if (history.state?.viewer) history.back(); });
    addEventListener('popstate', () => { if (box.open) box.close(); });
    addEventListener('resize', fits);
  }
  /** Whether a click has anything to enlarge. */
  function fits() { const i = part('.stage img'), s = part('.stage'); if (!s.classList.contains('big')) s.classList.toggle('can', i.naturalWidth > i.clientWidth + 8); }
  /** Full size and back, keeping the clicked spot under the pointer. */
  function zoom(e) {
    const stage = part('.stage'), img = part('.stage img'), r = img.getBoundingClientRect(), s = stage.getBoundingClientRect();
    if (stage.classList.contains('big')) { stage.classList.remove('big'); return fits(); }
    if (!stage.classList.contains('can')) return;
    const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
    stage.classList.add('big');
    stage.scrollTo(x * img.offsetWidth - (e.clientX - s.left), y * img.offsetHeight - (e.clientY - s.top));
  }
  async function show(n) {
    at = (n + list.length) % list.length;
    const { src, text, alt } = list[at], stage = part('.stage'), img = part('.stage img');
    stage.classList.remove('big', 'can');
    const slow = setTimeout(() => stage.classList.add('wait'), 120), mine = at;
    part('header span').textContent = list.length > 1 ? `${at + 1} / ${list.length}` : '';
    part('header a').href = src;
    part('footer p').textContent = text;
    [...part('.reel').children].forEach((b, i) => { if (i === at) { b.setAttribute('aria-current', 'true'); b.scrollIntoView({ block: 'nearest', inline: 'center' }); } else b.removeAttribute('aria-current'); });
    const next = new Image(); next.src = src;
    try { await next.decode(); } catch { /* the browser shows its own mark for a broken picture */ }
    clearTimeout(slow);
    if (mine !== at) return;
    img.src = src; img.alt = alt; stage.classList.remove('wait');
    requestAnimationFrame(fits);
    if (list.length > 1) for (const i of [at + 1, at - 1]) new Image().src = list[(i + list.length) % list.length].src;
  }
  return (imgs, first) => {
    if (!box) build();
    list = imgs.map(i => ({ src: i.closest('a[data-view]')?.href ?? i.dataset.full ?? i.src, small: i.src, text: i.dataset.caption ?? i.alt, alt: i.alt }));
    part('.reel').hidden = part('.back').hidden = part('.next').hidden = list.length < 2;
    part('.reel').replaceChildren(...list.map((p, n) => { const b = document.createElement('button'); b.type = 'button'; b.setAttribute('aria-label', p.text || `${n + 1}`); b.append(Object.assign(new Image(), { src: p.small, alt: '' })); return b; }));
    part('.stage img').removeAttribute('src');
    history.pushState({ viewer: true }, '');
    box.showModal();
    show(first);
  };
})();
const plain = i => !i.closest('a') && i.naturalWidth > 200;
document.addEventListener('mouseover', e => { if (e.target.matches?.('.main .md img') && plain(e.target)) e.target.dataset.zoom = ''; });
document.addEventListener('click', e => {
  if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
  const shot = e.target.closest('a[data-view]'), inText = e.target.matches('.main .md img') && plain(e.target);
  if (!shot && !inText) return;
  e.preventDefault();
  const all = shot ? [...document.querySelectorAll('a[data-view] img')] : [...e.target.closest('.md').querySelectorAll('img')].filter(plain);
  viewer(all, all.indexOf(shot ? shot.querySelector('img') : e.target));
});

/** Commands and settings in a box can be copied with one click. */
for (const pre of document.querySelectorAll('.main .md pre')) {
  if (/^</m.test(pre.textContent)) continue; // an example of a chat, not something to type
  const en = document.documentElement.lang === 'en', b = Object.assign(document.createElement('button'), { type: 'button', className: 'copy', textContent: en ? 'Copy' : 'コピー' });
  b.onclick = async () => { try { await navigator.clipboard.writeText(pre.querySelector('code').textContent); b.textContent = en ? 'Copied' : 'コピーしました'; } catch { b.textContent = en ? 'Not copied' : 'コピーできません'; } setTimeout(() => { b.textContent = en ? 'Copy' : 'コピー'; }, 1600); };
  const box = Object.assign(document.createElement('div'), { className: 'codebox' });
  pre.replaceWith(box); box.append(pre, b);
}

// The table of contents shows which part is being read.
{
  const links = [...document.querySelectorAll('.toc a')], heads = links.map(a => document.getElementById(decodeURIComponent(a.hash.slice(1))));
  const side = document.querySelector('.toc')?.closest('aside');
  let picked = null, waiting = false;
  const mark = () => {
    waiting = false;
    // The line that a heading has to pass is 30% down the window, and moves down near the end of the page, where the last ones cannot reach the top.
    const root = document.documentElement, tall = root.clientHeight, left = root.scrollHeight - tall - scrollY;
    const top = Math.max(110, tall * 0.3), line = top + Math.max(0, 1 - left / tall) * (tall - top);
    const now = picked ?? links[heads.findLastIndex(h => h && h.getBoundingClientRect().top <= line)] ?? links[0];
    if (now.hasAttribute('aria-current')) return;
    for (const a of links) a === now ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current');
    const a = now.getBoundingClientRect(), s = side.getBoundingClientRect();
    if (a.bottom > s.bottom) side.scrollTop += a.bottom - s.bottom + 12; else if (a.top < s.top) side.scrollTop -= s.top - a.top + 12;
  };
  const soon = () => { if (!waiting) { waiting = true; requestAnimationFrame(mark); } };
  if (links.length) {
    // A part that was chosen stays marked until the reader moves on, also when it cannot come to the top.
    for (const a of links) a.addEventListener('click', () => { picked = a; soon(); });
    for (const type of ['wheel', 'touchmove', 'keydown', 'pointerdown']) addEventListener(type, () => { picked = null; }, { passive: true });
    addEventListener('scroll', soon, { passive: true });
    addEventListener('resize', soon);
    mark();
  }
}
