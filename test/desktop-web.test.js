// Web na počítači v prohlížeči (public/css/desktop-web.css): lišta nahoře a patička jen od 1024 px a jen mimo
// nainstalovanou aplikaci. Telefon a aplikace musí zůstat pixel po pixelu stejné – v prohlížeči to dokládá
// scripts/snimky.mjs (CI prohlížeč nemá), tady statické pojistky, na kterých to srovnání stojí.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const read = (p) => readFileSync(new URL(p, root), 'utf8');
const WEB = '(min-width:1024px) and (display-mode: browser)';
const html = read('public/index.html');
const css = read('public/css/desktop-web.css');
const noComments = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const cssFiles = readdirSync(new URL('public/css/', root)).filter((f) => f.endsWith('.css'));
const jsFiles = readdirSync(new URL('public/js/', root)).filter((f) => f.endsWith('.js'));

/** Pravidla mimo @media bloky (stejně jako test/desktop.test.js) – nejvyšší úroveň má být prázdná. */
function topLevel(src) {
  const s = noComments(src);
  let depth = 0, out = '';
  const media = [];
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c === '{') {
      if (depth === 0) { const head = out.slice(out.lastIndexOf('}') + 1).trim(); media.push(head); out += '{'; }
      depth++;
    } else if (c === '}') { depth--; if (depth === 0) out += '}'; } else if (depth === 0) out += c;
  }
  return { rest: out.replace(/[^{}]*\{\}/g, (m) => m.trim()).replace(/[{}]/g, '').trim(), media };
}

/** Obaly jen pro web v index.html: { tag, attrs, inner } – vnitřek podle párování značek stejného jména. */
function webOnly() {
  return [...html.matchAll(/<(\w+)([^>]*\bclass="[^"]*\bweb-only\b[^"]*"[^>]*)>/g)].map((m) => {
    const tag = m[1], start = m.index + m[0].length, re = new RegExp(`<${tag}\\b|</${tag}>`, 'g');
    re.lastIndex = start;
    let depth = 1, end = start;
    for (let t; depth && (t = re.exec(html));) { depth += t[0][1] === '/' ? -1 : 1; end = t.index; }
    return { tag, attrs: m[2], inner: html.slice(start, end) };
  });
}

test('1: desktop-web.css je poslední styl a jeho media vynechá telefon i nainstalovanou aplikaci', () => {
  const links = [...html.matchAll(/<link rel="stylesheet" href="(css\/[^"]+)"(?: media="([^"]*)")?>/g)];
  assert.equal(links.at(-1)[1], 'css/desktop-web.css');
  assert.equal(links.at(-1)[2], WEB);
});

test('2: desktop-web.css má všechna pravidla v @media (min-width:N) and (display-mode: browser), N ≥ 1024', () => {
  const { rest, media } = topLevel(css);
  assert.equal(media.reduce((r, m) => r.replace(m, ''), rest).trim(), '', 'pravidla mimo @media');
  assert.ok(media.length >= 1);
  // celá hlavička: navíc smí být jen „and (min-/max-width/height:Npx)“ – čárka (seznam media) by pustila i jiné okno
  const head = /^@media \(min-width:(\d+)px\) and \(display-mode: browser\)(?: and \((?:min|max)-(?:width|height):\d+px\))*$/;
  for (const m of media) assert.ok(Number((head.exec(m) || [])[1]) >= 1024, m);
});

test('3: display-mode: browser je v CSS jen v desktop-web.css', () => {
  for (const f of cssFiles) if (f !== 'desktop-web.css') assert.doesNotMatch(read(`public/css/${f}`), /display-mode:\s*browser/, f);
});

test('4: obal web-only má vždy hidden a jeho třídy ani id nestylují jiné soubory (jinak by se ukázal na telefonu)', () => {
  for (const f of cssFiles) if (f !== 'desktop-web.css') assert.doesNotMatch(noComments(read(`public/css/${f}`)), /\.web-only(?![\w-])/, f);
  const wraps = webOnly();
  assert.ok(wraps.length >= 3, wraps.map((w) => w.attrs).join(' | '));
  const names = new Set();
  for (const { attrs } of wraps) {
    assert.match(attrs, /\shidden(\s|$)/, attrs);
    for (const c of /class="([^"]*)"/.exec(attrs)[1].split(/\s+/)) if (c !== 'web-only') names.add('.' + c);
    const id = /\sid="([^"]+)"/.exec(attrs); if (id) names.add('#' + id[1]);
  }
  for (const f of cssFiles.filter((x) => x !== 'desktop-web.css')) {
    const src = noComments(read(`public/css/${f}`));
    for (const n of names) assert.doesNotMatch(src, new RegExp(`\\${n[0]}${n.slice(1)}(?![\\w-])`), `${f}: ${n}`);
  }
});

test('5: JS se ptá na web jediným dotazem WEB_MQ v app.js, stejným jako media odkazu', () => {
  const hits = jsFiles.flatMap((f) => [...read(`public/js/${f}`).matchAll(/display-mode: browser/g)].map(() => f));
  assert.deepEqual(hits, ['app.js']);
  assert.match(read('public/js/app.js'), new RegExp(`^const WEB_MQ = '${WEB.replace(/[()]/g, '\\$&')}';$`, 'm'));
});

test('6: JS na obalu web-only nemění hidden (schovává ho jen chybějící desktop-web.css)', () => {
  for (const f of jsFiles) {
    const src = read(`public/js/${f}`);
    assert.doesNotMatch(src, /\$\('#webWatch'\)[^;]*\.hidden\s*=/, f);
    assert.doesNotMatch(src, /\.web-only[^;]*\.hidden\s*=/, f);
  }
  // #webWatch kreslí jen updateWatchBadges: žádné hidden ani přes proměnnou nebo removeAttribute
  const fl = read('public/js/flights.js'), blk = fl.slice(fl.indexOf("const ww = $('#webWatch')"), fl.indexOf('function observeSeen'));
  assert.ok(blk.length > 50, 'blok #webWatch v updateWatchBadges');
  assert.doesNotMatch(blk, /\.hidden\b|(?:remove|toggle|set)Attribute\('hidden'/);
});

test('7: odkazy lišty a patičky vedou na existující sekce (NAV v app.js)', () => {
  const nav = /^const NAV = \[([\s\S]*?)\]\];/m.exec(read('public/js/app.js'))[1];
  const ids = new Set([...nav.matchAll(/\['([a-z]+)', '/g)].map((m) => m[1]));
  const views = webOnly().flatMap((w) => [...w.inner.matchAll(/data-view="([^"]+)"/g)].map((m) => m[1]));
  assert.ok(views.length >= 10, views.join(', '));
  for (const v of views) assert.ok(ids.has(v), v);
});

test('8: první dítě lišty zůstává <div> s nadpisem sekce (flights.css .topbar>div:first-child na telefonu)', () => {
  assert.match(html, /<header class="topbar">\s*<div>\s*<div class="page-title" id="pageTitle">/);
});
