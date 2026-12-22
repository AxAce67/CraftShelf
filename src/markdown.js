// A small Markdown reader for descriptions and changelogs. HTML in the text is shown as text, never run.
import { escape } from './html.js';

const safeUrl = u => /^(https?:\/\/|mailto:|#|\/(?!\/))/i.test(u) ? u : null;
export const slugify = s => s.toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu, '').trim().replace(/\s/g, '-');

function inline(text) {
  const kept = [];
  const keep = h => `\u0001${kept.push(h) - 1}\u0002`;
  let s = text.replace(/[\u0001\u0002]/g, '');
  s = s.replace(/(`+)(.+?)\1(?!`)/g, (_, _t, c) => keep(`<code>${escape(c.replace(/^ (.*) $/, '$1').replace(/\\\|/g, '|'))}</code>`));
  s = s.replace(/\\([\\`*_{}[\]()#+\-.!|<>~])/g, (_, c) => keep(escape(c)));
  s = s.replace(/!\[([^\]]*)\]\((\S+?)\)/g, (m, alt, u) => safeUrl(u) ? keep(`<img src="${escape(u)}" alt="${escape(alt)}" loading="lazy">`) : m);
  s = s.replace(/<(https?:\/\/[^\s>]+)>/g, (_, u) => keep(`<a href="${escape(u)}" rel="noopener">${escape(u)}</a>`));
  const link = (_, label, u) => {
    const ok = safeUrl(u);
    return ok ? `${keep(`<a href="${escape(ok)}"${/^https?:/i.test(ok) ? ' rel="noopener"' : ''}>`)}${label}${keep('</a>')}` : label;
  };
  s = s.replace(/\[([^\]]+)\]\((\S+?)\)/g, link);
  s = s.replace(/(^|[\s(（])(https?:\/\/[^\s<>\u0001\u0002)）、。]+)/g, (_, b, u) => b + keep(`<a href="${escape(u)}" rel="noopener">${escape(u)}</a>`));
  s = escape(s)
    .replace(/\*\*(?=\S)(.+?)(?<=\S)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[^*\w])\*(?=\S)([^*]+?)(?<=\S)\*(?!\*)/g, '$1<em>$2</em>')
    .replace(/~~(.+?)~~/g, '<del>$1</del>');
  for (let i = 0; i < 4 && s.includes('\u0001'); i++) s = s.replace(/\u0001(\d+)\u0002/g, (_, n) => kept[n]);
  return s;
}

// A line break inside Japanese text is not a space.
const WIDE = /[\u3000-\u30ff\u3400-\u9fff\uff00-\uffef]/;
const joinLines = lines => lines.reduce((a, b) => a + (WIDE.test(a.at(-1) ?? '') && WIDE.test(b[0] ?? '') ? '' : ' ') + b);
const cells = row => row.trim().replace(/^\||\|$/g, '').split(/(?<!\\)\|/).map(c => c.trim());

const FENCE = /^\s*(```+|~~~+)\s*([\w+-]*)/, HEAD = /^(#{1,6})\s+(.+?)\s*#*$/, ITEM = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/;
const RULE = /^\s*([-*_])(\s*\1){2,}\s*$/, TABLE = /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/;

function blocks(lines, seen) {
  let out = '', i = 0;
  while (i < lines.length) {
    const line = lines[i];
    let m;
    if (!line.trim()) { i++; continue; }
    if ((m = FENCE.exec(line))) {
      const body = [];
      for (i++; i < lines.length && !lines[i].trim().startsWith(m[1]); i++) body.push(lines[i]);
      i++;
      out += `<pre><code>${escape(body.join('\n'))}</code></pre>`;
    } else if ((m = HEAD.exec(line))) {
      const base = slugify(m[2].replace(/[`*]/g, '')) || 'section', n = seen.get(base) ?? 0;
      seen.set(base, n + 1);
      // The page's own title is the h1, so headings start one step lower.
      const level = Math.min(6, Math.max(2, m[1].length));
      out += `<h${level} id="${escape(n ? `${base}-${n}` : base)}">${inline(m[2])}</h${level}>`;
      i++;
    } else if (RULE.test(line)) { out += '<hr>'; i++; } else if (/^\s*>/.test(line)) {
      const body = [];
      for (; i < lines.length && /^\s*>/.test(lines[i]); i++) body.push(lines[i].replace(/^\s*> ?/, ''));
      out += `<blockquote>${blocks(body, seen)}</blockquote>`;
    } else if (line.includes('|') && TABLE.test(lines[i + 1] ?? '') && lines[i + 1].includes('-')) {
      const head = cells(line), rows = [];
      for (i += 2; i < lines.length && lines[i].trim() && lines[i].includes('|'); i++) rows.push(cells(lines[i]));
      const tr = (r, t) => `<tr>${head.map((_, k) => `<${t}>${inline(r[k] ?? '')}</${t}>`).join('')}</tr>`;
      out += `<div class="scroll"><table>${head.some(Boolean) ? `<thead>${tr(head, 'th')}</thead>` : ''}<tbody>${rows.map(r => tr(r, 'td')).join('')}</tbody></table></div>`;
    } else if ((m = ITEM.exec(line))) {
      const indent = m[1].length, ordered = /\d/.test(m[2]), items = [];
      while (i < lines.length) {
        const it = ITEM.exec(lines[i]);
        if (!it || it[1].length > indent + 1 || it[1].length < indent || /\d/.test(it[2]) !== ordered) break;
        const inner = [it[3]], pad = lines[i].length - it[3].length;
        for (i++; i < lines.length; i++) {
          const l = lines[i], own = /^\s*/.exec(l)[0].length;
          if (!l.trim()) {
            if (/^\s*/.exec(lines[i + 1] ?? '')[0].length >= indent + 2 && (lines[i + 1] ?? '').trim()) { inner.push(''); continue; }
            break;
          }
          if (own <= indent && (ITEM.test(l) || HEAD.test(l) || FENCE.test(l))) break;
          inner.push(l.slice(Math.min(own, pad)));
        }
        const body = blocks(inner, seen);
        items.push(`<li>${body.replace(/^<p>(.*?)<\/p>/s, '$1')}</li>`);
        if (i < lines.length && !lines[i].trim() && ITEM.test(lines[i + 1] ?? '')) i++;
      }
      out += ordered ? `<ol>${items.join('')}</ol>` : `<ul>${items.join('')}</ul>`;
    } else {
      const body = [line.trim()];
      for (i++; i < lines.length; i++) {
        const l = lines[i];
        if (!l.trim() || HEAD.test(l) || FENCE.test(l) || ITEM.test(l) || RULE.test(l) || /^\s*>/.test(l)) break;
        body.push(l.trim());
      }
      out += `<p>${inline(joinLines(body))}</p>`;
    }
  }
  return out;
}
export const markdown = text => blocks(String(text ?? '').replace(/\r\n?/g, '\n').replace(/\t/g, '    ').split('\n'), new Map());
