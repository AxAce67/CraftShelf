// Templates that escape everything unless it is already HTML.
class Html { constructor(s) { this.s = s; } toString() { return this.s; } }
export const raw = s => new Html(String(s));
export const escape = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const put = v => v instanceof Html ? v.s : Array.isArray(v) ? v.map(put).join('') : v == null || v === false || v === true ? '' : escape(v);
export const html = (parts, ...values) => new Html(parts.reduce((out, p, i) => out + put(values[i - 1]) + p));
