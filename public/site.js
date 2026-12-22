// The list updates while typing or filtering, and the download window picks the right file.
const $ = s => document.querySelector(s);
let turn = 0, wait;

async function part(url, id) {
  const mine = ++turn, page = new DOMParser().parseFromString(await (await fetch(url)).text(), 'text/html');
  if (mine !== turn) return false;
  const old = document.getElementById(id), now = page.getElementById(id), focus = document.activeElement;
  const open = $('#facets')?.classList.contains('open'), key = old.contains(focus) && (focus.name || focus.dataset.param);
  old.replaceWith(now);
  if (open) toggle('facets', true);
  if (key) now.querySelector(`[name="${key}"],[data-param="${key}"]`)?.focus();
  return page;
}
async function browse(url, { push = true, replace = false } = {}) {
  try {
    const page = await part(url, 'browse');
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
const fields = form => { const url = new URL(form.action); for (const [k, v] of new FormData(form)) if (v) url.searchParams.set(k, v); return url; };

document.addEventListener('input', e => {
  const t = e.target;
  if (t.matches('.find [name=q]') && $('#browse')) { clearTimeout(wait); wait = setTimeout(() => browse(fields(t.form), { replace: true }), 180); }
  else if (t.dataset.param) { const url = new URL(location); t.value ? url.searchParams.set(t.dataset.param, t.value) : url.searchParams.delete(t.dataset.param); browse(url); }
  else if (t.form?.matches('[data-pick]')) part(fields(t.form), 'download').catch(() => { location.href = fields(t.form); });
});
document.addEventListener('submit', e => {
  if (e.target.matches('[data-pick]')) e.preventDefault();
  if (e.target.matches('.find') && $('#browse')) { e.preventDefault(); clearTimeout(wait); browse(fields(e.target), { replace: true }); $('.find [name=q]').blur(); }
});
document.addEventListener('click', e => {
  if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
  const live = e.target.closest('a[data-live]'), open = e.target.closest('[data-open]'), flip = e.target.closest('[data-toggle]');
  if (live) { e.preventDefault(); browse(new URL(live.href)); }
  if (open && $('#get')) { e.preventDefault(); $('#get').showModal(); }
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
if (location.hash === '#download') { $('#get')?.showModal(); history.replaceState(null, '', location.pathname + location.search); }
