// Filters and the download box: changing a choice swaps only that part of the page.
let turn = 0;
async function refresh(form, push) {
  const url = new URL(form.action), mine = ++turn;
  for (const [k, v] of new FormData(form)) if (v) url.searchParams.set(k, v);
  try {
    const page = new DOMParser().parseFromString(await (await fetch(url)).text(), 'text/html');
    if (mine !== turn) return;
    const id = form.dataset.live, name = document.activeElement?.name;
    document.getElementById(id).replaceWith(page.getElementById(id));
    if (id === 'results') {
      const hits = document.getElementById(id).dataset.hits.split(' ');
      for (const li of document.querySelectorAll('#shelf li')) li.classList.toggle('off', !hits.includes(li.dataset.slug));
    }
    if (id === 'download' && name) document.querySelector(`#download [name="${name}"]`)?.focus();
    if (push) history.replaceState(null, '', url);
  } catch { location.href = url; }
}
let wait;
document.addEventListener('input', e => {
  const form = e.target.closest('form[data-live]');
  if (!form) return;
  clearTimeout(wait);
  wait = setTimeout(() => refresh(form, true), e.target.type === 'search' ? 200 : 0);
});
document.addEventListener('submit', e => { if (e.target.matches('form[data-live]')) { e.preventDefault(); refresh(e.target, true); } });
