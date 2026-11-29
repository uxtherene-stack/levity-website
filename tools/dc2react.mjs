// Compile a design-canvas page (<x-dc> template + DCLogic class) into a React module.
// Usage: node tools/dc2react.mjs <in.dc.html> <out.js> <Name>
import fs from 'node:fs';
import path from 'node:path';
import { parseDocument } from 'htmlparser2';

const [, , inFile, outFile, NAME] = process.argv;
const src = fs.readFileSync(inFile, 'utf8');

// ---------- pull the pieces apart
const scriptM = src.match(/<script type="text\/x-dc"[^>]*data-props='([^']*)'[^>]*>([\s\S]*?)<\/script>/) ||
                src.match(/<script type="text\/x-dc"[^>]*>([\s\S]*?)<\/script>/);
let propsJson = '{}', logic = '';
if (scriptM && scriptM.length === 3) { propsJson = scriptM[1]; logic = scriptM[2]; }
else if (scriptM) logic = scriptM[1];
const defaults = {};
for (const [k, v] of Object.entries(JSON.parse(propsJson))) if (!k.startsWith('$') && v && 'default' in v) defaults[k] = v.default;

const title = (src.match(/<title>([\s\S]*?)<\/title>/) || [, 'The Levity Organisation'])[1].replace(/&amp;/g, '&');
const lang = (src.match(/<html lang="([^"]+)"/) || [, 'en-GB'])[1];
const xdc = src.slice(src.indexOf('<x-dc>') + 6, src.indexOf('</x-dc>'));
const helmet = (xdc.match(/<helmet>([\s\S]*?)<\/helmet>/) || [, ''])[1];
const body = xdc.replace(/<helmet>[\s\S]*?<\/helmet>/, '');
const css = [...helmet.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map(m => m[1]).join('\n');
const headLinks = [...helmet.matchAll(/<link [^>]*>/g)].map(m => m[0]);

// ---------- helpers
const LINKS = { 'Main.dc.html': '/', 'Privacy.dc.html': '/privacy', 'Terms.dc.html': '/terms', 'Complaints.dc.html': '/complaints' };
const fixUrls = s => s
  .replace(/\/_blob\/([a-f0-9]{32})/g, (_, id) => '/assets/' + id + (ASSET_EXT[id] || ''))
  .replace(/(href=")([A-Za-z-]+\.dc\.html)(#[^"]*)?"/g, (m, a, f, h) => a + (LINKS[f] || '/') + (h || '') + '"');
const ASSET_EXT = JSON.parse(fs.readFileSync(new URL('./assets.json', import.meta.url), 'utf8'));
const camel = s => s.replace(/-([a-z])/g, (_, c) => c.toUpperCase());
const ATTR = { class: 'className', for: 'htmlFor', tabindex: 'tabIndex', readonly: 'readOnly', maxlength: 'maxLength', minlength: 'minLength',
  autocomplete: 'autoComplete', autofocus: 'autoFocus', crossorigin: 'crossOrigin', novalidate: 'noValidate', inputmode: 'inputMode',
  enterkeyhint: 'enterKeyHint', spellcheck: 'spellCheck', contenteditable: 'contentEditable', colspan: 'colSpan', rowspan: 'rowSpan',
  srcset: 'srcSet', 'xlink:href': 'xlinkHref', 'xml:space': 'xmlSpace', 'sc-camel-view-box': 'viewBox', frameborder: 'frameBorder',
  allowfullscreen: 'allowFullScreen', datetime: 'dateTime', enctype: 'encType', formnovalidate: 'formNoValidate', playsinline: 'playsInline' };
const BOOL = new Set(['disabled', 'checked', 'required', 'hidden', 'readOnly', 'autoFocus', 'noValidate', 'multiple', 'selected', 'open', 'playsInline', 'muted', 'loop', 'autoPlay', 'allowFullScreen', 'defer', 'async']);
const DROP = new Set(['hint-placeholder-count', 'hint-placeholder-val', 'hint-size']);
const reactAttr = n => ATTR[n] || ATTR[n.toLowerCase()] || (n.startsWith('data-') || n.startsWith('aria-') || n.startsWith('on') ? n : n.includes('-') ? camel(n) : n);

// split a CSS declaration list, respecting quotes and parentheses
function splitDecls(s) {
  const out = []; let cur = '', depth = 0, q = null;
  for (const ch of s) {
    if (q) { if (ch === q) q = null; cur += ch; continue; }
    if (ch === '"' || ch === "'") { q = ch; cur += ch; continue; }
    if (ch === '(') depth++; if (ch === ')') depth--;
    if (ch === ';' && depth === 0) { out.push(cur); cur = ''; continue; }
    cur += ch;
  }
  if (cur.trim()) out.push(cur);
  return out;
}
const styleKey = k => k.startsWith('--') ? k : k.startsWith('-') ? camel(k.slice(1)).replace(/^./, c => c.toUpperCase()) : camel(k);
function styleObj(str) {
  const o = {};
  for (const d of splitDecls(str)) { const i = d.indexOf(':'); if (i < 0) continue; const k = d.slice(0, i).trim(), v = d.slice(i + 1).trim(); if (k) o[styleKey(k)] = v; }
  if (o.backdropFilter && !o.WebkitBackdropFilter) o.WebkitBackdropFilter = o.backdropFilter;
  return o;
}

// {{ expr }} → JS
let loopVars = [];
function expr(e) {
  e = e.trim();
  if (/^(true|false|null|undefined|-?\d+(\.\d+)?)$/.test(e) || /^(['"]).*\1$/.test(e)) return e;
  const head = e.split(/[.[]/)[0];
  if (loopVars.includes(head)) return 'L_' + e;
  return 'S.' + e;
}
const HOLE = /\{\{([\s\S]*?)\}\}/g;
const hasHole = s => /\{\{[\s\S]*?\}\}/.test(s);
const whole = s => { const m = s.match(/^\s*\{\{([\s\S]*?)\}\}\s*$/); return m ? m[1] : null; };
const tmpl = s => '`' + s.replace(/[`\\$]/g, c => '\\' + c).replace(/\\\$\\\{/g, '${').replace(/\{\{([\s\S]*?)\}\}/g, (_, e) => '${' + expr(e) + '}') + '`';
const J = JSON.stringify;

let hoverCss = [], hv = 0;
const NOWS = new Set(['table', 'tbody', 'thead', 'tfoot', 'tr', 'colgroup', 'select', 'ul', 'ol']);

function gen(node, parentTag) {
  if (node.type === 'text') {
    const t = node.data;
    if (!t.trim()) { if (NOWS.has(parentTag) || !t.length) return null; return J(t.includes('\n') ? ' ' : t); }
    if (!hasHole(t)) return J(t);
    const parts = []; let last = 0;
    for (const m of t.matchAll(HOLE)) { if (m.index > last) parts.push(J(t.slice(last, m.index))); parts.push(expr(m[1])); last = m.index + m[0].length; }
    if (last < t.length) parts.push(J(t.slice(last)));
    return parts.join(', ');
  }
  if (node.type === 'comment' || node.type === 'directive') return null;
  if (node.type === 'script' || node.type === 'style') return null;
  const tag = node.name;
  const kids = () => (node.children || []).map(c => gen(c, tag)).filter(Boolean);
  if (tag === 'sc-if') {
    const c = expr(whole(node.attribs.value));
    return `(${c}) ? h(React.Fragment, null, ${kids().join(', ')}) : null`;
  }
  if (tag === 'sc-for') {
    const list = expr(whole(node.attribs.list)), as = node.attribs.as;
    loopVars.push(as);
    const inner = kids().join(', ');
    loopVars.pop();
    return `(${list} || []).map((L_${as}, i_${as}) => h(React.Fragment, { key: i_${as} }, ${inner}))`;
  }
  const props = [];
  let cls = null, hoverCls = null;
  for (let [n, v] of Object.entries(node.attribs || {})) {
    if (DROP.has(n)) continue;
    v = fixUrls(n === 'href' || n === 'src' || n === 'style' || n === 'srcset' ? (n === 'href' ? fixUrls(`href="${v}"`).slice(6, -1) : v) : v);
    if (n === 'style-hover') {
      hoverCls = 'hv' + (++hv);
      hoverCss.push(`.${hoverCls}:hover{${splitDecls(v).map(d => d.trim() + ' !important').join(';')}}`);
      continue;
    }
    const rn = reactAttr(n);
    if (rn === 'style') {
      if (hasHole(v)) props.push(`style: sty(${tmpl(v)})`);
      else props.push(`style: ${J(styleObj(v))}`);
      continue;
    }
    if (rn === 'className') { cls = hasHole(v) ? tmpl(v) : J(v); continue; }
    const w = whole(v);
    if (w !== null) { props.push(`${J(rn)}: ${expr(w)}`); continue; }
    if (hasHole(v)) { props.push(`${J(rn)}: ${tmpl(v)}`); continue; }
    if (BOOL.has(rn)) { props.push(`${J(rn)}: true`); continue; }
    props.push(`${J(rn)}: ${J(v)}`);
  }
  if (hoverCls) cls = cls ? `${cls} + ' ${hoverCls}'` : J(hoverCls);
  if (cls) props.push(`className: ${cls}`);
  const p = props.length ? `{ ${props.join(', ')} }` : 'null';
  const k = kids();
  return `h(${J(tag)}, ${p}${k.length ? ', ' + k.join(', ') : ''})`;
}

const doc = parseDocument(body, { lowerCaseAttributeNames: false, lowerCaseTags: false, recognizeSelfClosing: true, decodeEntities: true });
const roots = doc.children.map(c => gen(c, 'root')).filter(Boolean);
const tplCode = `function tpl(S) {\n  return h(React.Fragment, null,\n    ${roots.join(',\n    ')}\n  );\n}`;

const logicFixed = fixUrls(logic);
const out = `// Generated from ${path.basename(inFile)} by tools/dc2react.mjs. Edit the design file, then rebuild.
import React from 'react';
import { DCLogic, sty, subscribe } from '../runtime.js';
const h = React.createElement;
${tplCode}
${logicFixed}
Component.__tpl = tpl;
export default Component;
export const meta = ${J({ name: NAME, title, lang, defaults, headLinks })};
`;
fs.mkdirSync(path.dirname(outFile), { recursive: true });
fs.writeFileSync(outFile, out);
fs.writeFileSync(outFile.replace(/\.js$/, '.css'), fixUrls(css).replace(/(^|[;{\s])backdrop-filter:([^;}]*)/g, '$1-webkit-backdrop-filter:$2;backdrop-filter:$2') + '\n/* hover styles from style-hover */\n' + hoverCss.join('\n') + '\n');
console.log(NAME, 'ok:', roots.length, 'roots,', hv, 'hover styles,', Object.keys(defaults).length, 'defaults');
