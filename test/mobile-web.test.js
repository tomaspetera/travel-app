// Web na telefonu a tabletu v prohlížeči (public/css/mobile-web.css): lišta s logem, Nainstalovat a ☰ místo spodní
// lišty, do 1023 px a jen mimo nainstalovanou aplikaci. Do spuštění vypnutý – zapne ho jen náhled ?novyweb=1 (app.js
// WEBM_MQ). Aplikace (a bez příznaku i telefon v prohlížeči) musí zůstat pixel po pixelu stejné – dokládá to
// scripts/snimky.mjs (CI prohlížeč nemá), tady statické pojistky, na kterých to stojí (obdoba test/desktop-web.test.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const root = new URL('../', import.meta.url);
const read = (p) => readFileSync(new URL(p, root), 'utf8');
const MQ = '(max-width:1023px) and (display-mode: browser)';
const html = read('public/index.html');
const css = read('public/css/mobile-web.css');
const app = read('public/js/app.js');
const pwa = read('public/js/pwa.js');
const noComments = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');

/** Hlavičky @media nejvyšší úrovně a co zbude mimo ně (stejně jako test/desktop-web.test.js). */
function topLevel(src) {
  const s = noComments(src);
  let depth = 0, out = '';
  const media = [];
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c === '{') {
      if (depth === 0) { media.push(out.slice(out.lastIndexOf('}') + 1).trim()); out += '{'; }
      depth++;
    } else if (c === '}') { depth--; if (depth === 0) out += '}'; } else if (depth === 0) out += c;
  }
  return { rest: out.replace(/[^{}]*\{\}/g, (m) => m.trim()).replace(/[{}]/g, '').trim(), media };
}

test('1: odkaz na mobile-web.css stojí hned za letsi.css, před desktopovými styly, a do spuštění má media="not all"', () => {
  const links = [...html.matchAll(/<link rel="stylesheet" href="(css\/[^"]+)"(?: media="([^"]*)")?>/g)].map((m) => [m[1], m[2]]);
  const at = links.findIndex(([h]) => h === 'css/mobile-web.css');
  assert.ok(at > 0, links.join(' | '));
  assert.equal(links[at - 1][0], 'css/letsi.css');
  assert.equal(links[at + 1][0], 'css/desktop.css');
  assert.equal(links[at][1], 'not all');
});

test('2: mobile-web.css má všechna pravidla v @media (max-width:1023px) and (display-mode: browser)', () => {
  const { rest, media } = topLevel(css);
  assert.equal(media.reduce((r, m) => r.replace(m, ''), rest).trim(), '', 'pravidla mimo @media');
  assert.ok(media.length >= 1);
  // celá hlavička: navíc smí být jen „and (min-/max-width/height:Npx)“ – čárka (seznam media) by pustila i jiné okno
  const head = /^@media \(max-width:1023px\) and \(display-mode: browser\)(?: and \((?:min|max)-(?:width|height):\d+px\))*$/;
  for (const m of media) assert.match(m, head);
  // stejný dotaz jako WEBM_MQ v app.js (JS vidí web ⇔ platí CSS webu)
  assert.ok(app.includes(`MQ = '${MQ}'`), 'WEBM_MQ v app.js');
  // tisk: papír má pod 1024 CSS px a display-mode browser – mapa webu a řádek nadpisu na papír nepatří
  assert.match(noComments(css), /@media print\{\.web-foot,\.web-home,\.web-lead\{display:none\}\}/);
});

test('3: příznak ?novyweb – zapne a vypne náhled, uloží ho do localStorage, parametr z adresy smaže; se zablokovaným úložištěm jen pro návštěvu', () => {
  const block = /^const WEBM_MQ = \(\(\) => \{\n[\s\S]*?\n\}\)\(\);$/m.exec(app);
  assert.ok(block, 'app.js: const WEBM_MQ');
  let addr = '';
  const run = (search, store, broken = false, hash = '') => {
    const localStorage = {
      getItem: (k) => { if (broken) throw new Error('blocked'); return store[k] ?? null; },
      setItem: (k, v) => { if (broken) throw new Error('blocked'); store[k] = v; },
      removeItem: (k) => { if (broken) throw new Error('blocked'); delete store[k]; },
    };
    addr = `/${search}${hash}`;
    const state = { atlas: 1 };
    const history = { state, replaceState: (s, t, u) => { assert.equal(s, state, 'stav kroku historie zůstane'); addr = u; } };
    return vm.runInContext(`${block[0]}\nWEBM_MQ`, vm.createContext({ location: { search, href: `https://letsi.cz/${search}${hash}` }, localStorage, history, URL }));
  };
  const s = {};
  assert.equal(run('', s), 'not all', 'bez příznaku vypnuto');
  assert.equal(run('?novyweb=1', s), MQ);
  assert.deepEqual(s, { letsi_novyweb: '1' });
  // sdílená nebo zkopírovaná adresa náhled nezapne: parametr hned zmizí, ostatní a # zůstanou
  assert.equal(addr, '/');
  assert.equal(run('?x=2&novyweb=1', s, false, '#flights'), MQ);
  assert.equal(addr, '/?x=2#flights');
  assert.equal(run('', s), MQ, 'příznak drží i bez odkazu');
  assert.equal(run('?x=2&novyweb=0', s), 'not all');
  assert.deepEqual(s, {}, '?novyweb=0 příznak smaže');
  assert.equal(addr, '/?x=2');
  assert.equal(run('?novyweb=10', s), 'not all', 'jen přesně 0 nebo 1');
  assert.equal(run('?novyweb=1', {}, true), MQ, 'zablokované úložiště: odkaz platí pro tuto návštěvu');
  assert.equal(addr, '/?novyweb=1', 'bez úložiště parametr zůstane – obnovení stránky náhled nevypne');
  assert.equal(run('', {}, true), 'not all');
  // odkaz na styl přepne hned za dotazem; jinak zůstane „not all“
  assert.match(app, /^if \(WEBM_MQ !== 'not all'\) \$\('link\[href\*="css\/mobile-web\.css"\]'\)\.media = WEBM_MQ;$/m);
  assert.ok(app.indexOf('const WEBM_MQ') > app.indexOf("const WEB_MQ = '"), 'vedle WEB_MQ');
});

test('4: Nainstalovat v liště – obal web-only s hidden, bez data-act; stav a klepnutí jen v pwa.js, hidden JS nemění', () => {
  const b = /<button type="button" class="web-install web-only" id="webInstall" data-m="" hidden>(.*?)<\/button>/.exec(html);
  assert.ok(b, 'index.html: #webInstall');
  assert.equal(b[1], '<span class="ico i-stahnout" aria-hidden="true"></span> Nainstalovat');
  assert.ok(html.indexOf('id="webInstall"') < html.indexOf('id="menuBtn"'), 'před ☰');
  // CSS ho ukáže jen s režimem instalace; na počítači zatím ne (desktop-web.css ho nestyluje)
  const c = noComments(css);
  assert.match(c, /:root \.topbar #webInstall\[data-m=""\]\{display:none\}/);
  assert.match(c, /:root \.topbar #webInstall\{display:inline-flex;[^}]*min-height:44px/);
  assert.doesNotMatch(read('public/css/desktop-web.css'), /webInstall|web-install/);
  // pwa.js: data-m podle installMode a klepnutí jako ostatní nabídky instalace; nikde hidden ani atribut
  assert.match(pwa, /const webBtn = \$\('#webInstall'\);\n\s*if \(webBtn\) webBtn\.onclick = \(\) => install\(\);/);
  assert.match(pwa, /function paintInstall\(\) \{\n\s*const m = mode\(\);\n\s*side\.hidden = !m;\n\s*if \(webBtn\) webBtn\.dataset\.m = m \|\| '';/);
  for (const f of ['pwa.js', 'app.js', 'flights.js']) {
    const src = read(`public/js/${f}`);
    assert.doesNotMatch(src, /webBtn\.hidden|\$\('#webInstall'\)[^;]*\.hidden|webInstall[^;]*(?:remove|toggle|set)Attribute\('hidden'/, f);
  }
});

test('5: ☰ na webu v telefonu – všechny sekce jako odkazy s krokem historie, aplikace beze změny', () => {
  const nav = /^const NAV = \[([\s\S]*?)\]\];/m.exec(app)[1];
  const ids = [...nav.matchAll(/\['([a-z]+)', '/g)].map((m) => m[1]).filter((v) => v !== 'dashboard');
  // JSON: pole z vm má cizí Array.prototype a deepStrictEqual by ho odmítl
  const secs = JSON.parse(vm.runInNewContext(`${/^const WEBM_SECS = [\s\S]*?\]\];$/m.exec(app)[0]}\nJSON.stringify(WEBM_SECS)`));
  // každá sekce kromě Přehledu (ten je pod logem) a navíc Kamkoliv a Hlídané ceny jako akce webAct
  assert.deepEqual(secs.map((s) => s[0]).filter((k) => !['anywhere', 'watch'].includes(k)).sort(), ids.sort());
  const wa = /^function webAct\(el\) \{[\s\S]*?^\}$/m.exec(app)[0];
  for (const k of ['anywhere', 'watch']) assert.match(wa, new RegExp(`case '${k}':`), k);
  // ikony Letsi (atlas.css .i-<n>), žádné emoji
  // moje-cesty jen tady (ikony.json: jen navigace) – třída v mobile-web.css, ostatní z atlas.css
  for (const [, i, t] of secs) { assert.match(read('public/css/atlas.css') + css, new RegExp(`\\.i-${i}\\{`), i); assert.doesNotMatch(t, /\p{Extended_Pictographic}/u); }
  assert.doesNotMatch(read('public/css/atlas.css'), /\.i-moje-cesty\{/);
  // řádek: <a href> (Ctrl/⌘+klik = nová karta), Hlídané ceny s počtem z #webWatch
  const fn = /^function webmSec\([\s\S]*?^\}$/m.exec(app)[0];
  const row = (s, n = '0', activeView = 'dashboard') => vm.runInNewContext(`${fn}\nwebmSec(s)`, {
    s, activeView, $: () => ({ dataset: { n } }), esc: (x) => x, ikona: (i) => `<i ${i}>`,
  });
  assert.equal(row(secs[0]), '<a class="btn ghost" href="#flights" data-view="flights"><i let> Lety <span class="faint">Hledání ze všech letišť v okolí</span></a>');
  assert.equal(row(secs[1]), '<a class="btn ghost" href="#flights" data-act="anywhere"><i super-cena> Kamkoliv <span class="faint">Nejlevnější cíle z tvého okolí</span></a>');
  const watch = secs.find((s) => s[0] === 'watch');
  assert.match(row(watch), /href="#dashboard" data-act="watch">.*zatím nic nehlídáš/);
  assert.match(row(watch, '1'), /1 hlídaná cena</);
  assert.match(row(watch, '3'), /3 hlídané ceny</);
  assert.match(row(watch, '5'), /5 hlídaných cen</);
  // otevřená sekce: aria-current (spodní lišta, kterou ☰ nahrazuje, ji ukazuje); akce Kamkoliv a Hlídané ceny ne
  assert.match(row(secs[0], '0', 'flights'), /^<a class="btn ghost" href="#flights" data-view="flights" aria-current="page">/);
  assert.doesNotMatch(row(secs[1], '0', 'flights'), /aria-current/);
  assert.doesNotMatch(row(watch, '0', 'dashboard'), /aria-current/);
  assert.match(noComments(css), /\.more-sheet #mgSec>\[aria-current\]::before\{background:#D6DE82\}/);
  // openMore: jen pod WEBM_MQ, jinak dnešní řádky (lišta / počítač); klik zavře okno a jde přes webAct (tabGo s krokem)
  const om = /^function openMore\(\) \{[\s\S]*?^\}$/m.exec(app)[0];
  assert.match(om, /const webm = matchMedia\(WEBM_MQ\)\.matches;/);
  assert.match(om, /grp\('Sekce', 'mgSec', webm \? WEBM_SECS\.map\(webmSec\)\.join\(''\) : \(\$\('#mobileNav'\)/);
  assert.match(om, /\$\$\('#mgSec a', m\)\.forEach\(a => a\.onclick = e => \{\n\s*if \(e\.ctrlKey \|\| e\.metaKey \|\| e\.shiftKey \|\| e\.button\) return;\n\s*e\.preventDefault\(\); modalClose\(\); webAct\(a\);/);
  // fokus po výběru: na nadpis nové stránky, ne zpátky na ☰ (čtečka by stránku neohlásila); kam ho akce dala sama
  // (Kamkoliv → pole hledání) nebo když otevřela další okno, tam zůstane
  assert.match(om, /webAct\(a\);\n(?:\s*\/\/.*\n)*\s*const f = document\.activeElement;\n\s*if \(!\$\('#modalBg'\)\.classList\.contains\('show'\) && \(!f \|\| f === document\.body \|\| \$\('#modalBg'\)\.contains\(f\)\)\) headFocus\(\);/);
});

test('6: řádek instalace v ☰ – „Nainstalovat aplikaci“ jen na webu v telefonu, jinde dnešní text', () => {
  const add = pwa.slice(pwa.indexOf('api.addToMenu = (list) => {'), pwa.indexOf('list.append(b);'));
  assert.match(pwa, /const webm = \(\) => typeof WEBM_MQ === 'string' && Boolean\(window\.matchMedia\) && window\.matchMedia\(WEBM_MQ\)\.matches;/);
  assert.match(add, /b\.innerHTML = webm\(\) \? `\$\{ICON\}Nainstalovat aplikaci <span class="faint">ikona na ploše, i offline<\/span>` : `\$\{ICON\}\$\{LABEL\} <span class="faint">i offline<\/span>`;/);
  assert.match(add, /b\.hidden = !mode\(\);/);
});

test('7: bez spodní lišty a panelu – ☰ ukázaný, odkazy lišty webu schované, plovoucí prvky u okraje, pásmo 861–1023', () => {
  const c = noComments(css);
  const block = (cond) => {
    const i = c.indexOf(`@media ${MQ}${cond}{`);
    assert.ok(i >= 0, cond || 'hlavní blok');
    let d = 0, j = c.indexOf('{', i);
    for (let k = j; k < c.length; k++) { if (c[k] === '{') d++; else if (c[k] === '}' && !--d) return c.slice(j + 1, k); }
    return '';
  };
  const main = block(''), tel = block(' and (max-width:860px)'), band = block(' and (min-width:861px)');
  for (const r of ['.mobile-nav{display:none}', '.sidebar{display:none}', '.app{grid-template-columns:1fr}', '.web-nav{display:none}', '#homeChip,#refreshBtn{display:none}']) assert.ok(main.includes(r), r);
  // ☰ přebije .menu-btn{display:none} z atlas.css (id), ikona Letsi místo čárového svg
  assert.match(main, /:root \.topbar #menuBtn\{display:grid;[^}]*width:44px;height:44px/);
  assert.match(main, /#menuBtn::before\{[^}]*mask:url\(\.\.\/vendor\/letsi\/ikony\/menu\.svg\)/);
  // nadpis sekce jen pro čtečku (ne display:none)
  assert.match(main, /\.topbar>div:first-child\{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset\(50%\)/);
  // rezervy pro spodní lištu pryč (atlas.css, pwa.css, flights.css, trip.css stojí na 88–100 px)
  for (const r of ['.toast{bottom:calc(16px + env(safe-area-inset-bottom))}', 'html{scroll-padding-bottom:0}', '.pwa-update,.wn-pop,.wake-bar{bottom:calc(12px + env(safe-area-inset-bottom))}']) assert.ok(tel.includes(r), r);
  assert.match(tel, /\.content\{padding-bottom:calc\(32px \+ env\(safe-area-inset-bottom\)\)\}/);
  assert.match(band, /\.world-tabs\{display:flex;/);
  // pod 360 px (iPhone SE se zvětšeným zobrazením): lišta potřebuje 347 px – kapsle bez ikony, menší mezery
  const narrow = block(' and (max-width:359px)');
  for (const r of ['.topbar{gap:6px}', ':root .topbar #webInstall{padding:0 12px}', ':root .topbar #webInstall .ico{display:none}']) assert.ok(narrow.includes(r), r);
  // ✕ okna ☰ jako maketa – jen tady, aplikace (atlas.css 38 px) beze změny
  assert.match(main, /#modal:has\(>\.more-sheet\)>\.mc-plain\{width:44px;height:44px;border-radius:50%/);
});

test('8: snímky – tel-* do spuštění dál přísně i aplikace s příznakem (mwebapp-*), web s příznakem (mweb*) očima', () => {
  const s = read('scripts/snimky.mjs');
  assert.match(s, /^const STRICT = \/\^\(tel\|telapp\|app\|mwebapp\)-\/;$/m);
  for (const n of ['mweb', 'mweb360', 'mweb320', 'mwebtab', 'mweb932', 'mwebapp']) assert.match(s, new RegExp(`\\{ name: '${n}', viewport: \\{[^}]*\\}, [^}]*mweb: true`), n);
  // aplikace s příznakem v úložišti (Chrome na Androidu ho s aplikací sdílí) – přísně jako telapp-*
  assert.match(s, /\{ name: 'mwebapp', viewport: \{ width: 412, height: 915 \}, \.\.\.PHONE, app: true, mweb: true,/);
  assert.match(s, /if \(mweb\) localStorage\.setItem\('letsi_novyweb', '1'\);/);
});

test('9: listy instalace – jen na webu v telefonu, vzhled jen v mobile-web.css, příznak instalace v try/catch, snímky install-*', () => {
  // stavy android a inapp jen s náhledem (installMode web), jinak dnešní ios / null
  assert.match(pwa, /prompt: Boolean\(promptEvent\), installed, web: webm\(\),/);
  // atlas_app: zablokované úložiště nesmí shodit start (mode() → paintInstall → service worker)
  assert.match(pwa, /try \{ installed = localStorage\.getItem\('atlas_app'\) === '1'; \} catch \(e\) \{/);
  assert.match(pwa, /try \{ localStorage\.setItem\('atlas_app', '1'\); \} catch \(e\) \{/);
  assert.match(pwa, /try \{ localStorage\.removeItem\('atlas_app'\); \} catch \(err\) \{/);
  // třídy listů (.ins-*) styluje jen mobile-web.css – aplikace je nikdy nedostane
  const c = noComments(css);
  for (const r of ['.ins-pozor{', '.ins-kroky li{', '.ins-tile{', '.ins-tip{']) assert.ok(c.includes(r), r);
  for (const f of ['atlas.css', 'letsi.css', 'pwa.css', 'desktop.css', 'desktop-web.css']) assert.doesNotMatch(read(`public/css/${f}`), /\.ins[-{ ]/, f);
  // ikony Letsi, v nadpisech a tlačítkách listů žádné emoji
  const sheet = pwa.slice(pwa.indexOf('  const I = (n) =>'), pwa.indexOf('  api.sheet = sheet;'));
  assert.doesNotMatch(sheet, /\p{Extended_Pictographic}/u);
  // snímky: listy jen v sadách mweb* (ne v aplikaci), bez listů v pwa.js (starší základ) se vynechají
  const s = read('scripts/snimky.mjs');
  assert.match(s, /if \(screen\.startsWith\('install-'\) && \(!set\.mweb \|\| set\.app\)\) continue;/);
  assert.match(s, /if \(!\(window\.Pwa && Pwa\.sheet && matchMedia\(WEBM_MQ\)\.matches\)\) return false;/);
  for (const n of ['install-android', 'install-ios-data', 'install-ios-ok', 'install-ios-rucne', 'install-ios-soubor', 'install-ios-chrome', 'install-inapp', 'install-hotovo']) assert.match(s, new RegExp(`\\['${n}', 'dashboard', false,`), n);
});

test('10: Přehled jako úvod webu – nadpis, hledání a za teplem přes webNow(), Od minula nad pásem jen na webu v telefonu', () => {
  const fl = read('public/js/flights.js');
  // jediné místo s dotazem: web na počítači nebo telefon s náhledem (aplikace a telefon bez příznaku ho nesplní)
  assert.match(app, /^const webNow = \(\) => matchMedia\(WEB_MQ\)\.matches \|\| matchMedia\(WEBM_MQ\)\.matches;$/m);
  assert.match(app, /^if \(webNow\(\)\) \{ const h = \$\('#heroGreet'\);/m);
  assert.match(app, /^ {2}if \(webNow\(\)\) renderWarm\(\);$/m);
  assert.match(fl, /function heroInit\(\) \{\n(?:\s*\/\/.*\n)*\s*if \(webNow\(\)\) \{\n\s*heroTo\.ph = 'Kamkoliv';/);
  // řádek Od minula pod kartu zlevnění (maketa 01b) – jen pod WEBM_MQ, jinak zůstává pod hledáním
  assert.match(app, /^if \(matchMedia\(WEBM_MQ\)\.matches\) \$\('#heroBox'\)\.before\(\$\('#newsLine'\)\);$/m);
  const c = noComments(css);
  // pás od kraje ke kraji a na lince lišty, i když je #newsLine (skrytý) přesunutý před něj
  assert.match(c, /#nowTrip\[hidden\]\+#sinceCard\[hidden\]\+#dropCard\[hidden\]\+#newsLine\[hidden\]\+#heroBox\.hero\{margin-top:-16px\}/);
  assert.match(c, /#heroBox \.hero-search2\{display:grid;grid-template-columns:minmax\(0,1fr\) minmax\(0,1fr\);/);
  assert.match(c, /#heroBox \.hero-search2>\.web-only\{display:contents\}/);
  // ceník jako seznam a celý řádek klikací tlačítkem „›“ (cíl pro klávesnici a čtečku zůstává)
  assert.match(c, /\.rtab tr\{position:relative;display:grid;/);
  assert.match(c, /\.rtab-go\{position:absolute;inset:0;/);
  assert.doesNotMatch(c, /\.rtab-go\{[^}]*display:none/);
  // konec Přehledu: vnitřní části skryté JS zůstanou skryté, pás aplikace řídí jen data-m
  assert.match(c, /\.web-home\{display:block;/);
  assert.match(c, /\.web-home \[hidden\]:not\(#whApp\)\{display:none!important\}/);
  assert.match(c, /#whApp\{display:block;[^}]*\}\s*#whApp\[data-m=""\]\{display:none\}/);
  // zlevnění jako bílý pruh nad pásem (maketa 01b): celá karta je Zobrazit lety
  assert.match(c, /#dropCard \[data-dco\]\{position:absolute;inset:0;/);
});

test('11: pás „Letsi jako aplikace“ – v .web-home skrytý (počítač), stav a klepnutí jako kapsle Nainstalovat', () => {
  const wh = html.slice(html.indexOf('<section class="web-home web-only" hidden>'), html.indexOf('</section>\n      </section>'));
  const bar = /<section class="wh-app" id="whApp" data-m="" aria-labelledby="whAppH" hidden>([\s\S]*?)<\/section>/.exec(wh);
  assert.ok(bar, 'index.html: #whApp uvnitř .web-home');
  assert.match(bar[1], /<h2 id="whAppH">Letsi jako aplikace<\/h2>/);
  assert.match(bar[1], /<button type="button" id="whAppBtn"><span class="ico i-stahnout" aria-hidden="true"><\/span> Nainstalovat aplikaci<\/button>/);
  // ikona aplikace jako pozadí z mobile-web.css: na počítači (pás skrytý) se nestahuje
  assert.match(bar[1], /<span class="wh-app-i" aria-hidden="true"><\/span>/);
  assert.match(noComments(css), /\.wh-app-i\{[^}]*background:url\(\.\.\/icons\/icon-192\.png\)/);
  assert.doesNotMatch(bar[1], /\p{Extended_Pictographic}/u);
  // pwa.js: stejné install() a data-m jako #webInstall, hidden nikdy
  assert.match(pwa, /const webBar = \$\('#whApp'\), webBarBtn = \$\('#whAppBtn'\);\n\s*if \(webBarBtn\) webBarBtn\.onclick = \(\) => install\(\);/);
  assert.match(pwa, /if \(webBtn\) webBtn\.dataset\.m = m \|\| '';\n\s*if \(webBar\) webBar\.dataset\.m = m \|\| '';/);
  assert.doesNotMatch(pwa, /webBar\.hidden|webBar[^;]*(?:remove|toggle|set)Attribute\('hidden'/);
  // počítač: desktop-web.css drží skryté potomky .web-home – pás tam nebude
  assert.match(noComments(read('public/css/desktop-web.css')), /\.web-home \[hidden\]\{display:none!important\}/);
  assert.doesNotMatch(read('public/css/desktop-web.css'), /whApp|wh-app/);
});

test('12: patička úzce a tablet – země a měsíce ve dvou sloupcích, O Letsi pod nimi, sekce aplikace v ☰; Přehled do 720 px', () => {
  const c = noComments(css);
  assert.match(c, /\.web-foot\{display:block;/);
  assert.match(c, /\.wf-cols\{display:grid;grid-template-columns:minmax\(0,1fr\) minmax\(0,1fr\);/);
  // Letenky, Svět a Moje (4.–6. sloupec) schované, logo s větou a O Letsi přes celou šířku
  assert.match(c, /\.wf-cols>div:nth-child\(n\+4\):not\(:last-child\)\{display:none\}/);
  assert.match(c, /\.wf-brand,\.wf-cols>div:last-child\{grid-column:1\/-1\}/);
  const cols = [...html.slice(html.indexOf('<nav class="wf-cols"'), html.indexOf('</nav>', html.indexOf('<nav class="wf-cols"'))).matchAll(/<h2>([^<]+)<\/h2>/g)].map((m) => m[1]);
  assert.deepEqual(cols, ['Letenky do zemí', 'Kam v měsíci', 'Letenky', 'Svět', 'Moje', 'O Letsi']);
  // tablet a iPhone na šířku (maketa 09): jeden sloupec do 720 px
  const i = c.indexOf(`@media ${MQ} and (min-width:700px){`);
  assert.ok(i >= 0, 'blok od 700 px');
  assert.match(c.slice(i, c.indexOf('}\n}', i)), /#view-dashboard\{max-width:720px;margin-inline:auto\}/);
});

test('13: sekce bez spodní lišty – kopie tlačítka kroku u okraje, lišty a patička nad ní, názvy v ☰ jako maketa, list instalace na tabletu zespodu', () => {
  const c = noComments(css);
  const block = (cond) => {
    const i = c.indexOf(`@media ${MQ}${cond}{`);
    assert.ok(i >= 0, cond || 'hlavní blok');
    let d = 0;
    for (let k = c.indexOf('{', i); k < c.length; k++) { if (c[k] === '{') d++; else if (c[k] === '}' && !--d) return c.slice(c.indexOf('{', i) + 1, k); }
    return '';
  };
  const main = block('');
  // průvodce: kopie u spodního okraje (trip.js phoneNext pod WEBM_MQ, vm test v trip-next.test.js), lišty a hláška nad ní
  // stejně silným pravidlem jako trip.css, pwa.css a flights.css (148 px nad lištou) – mobile-web.css je až za nimi
  assert.match(main, /\.trip-next:not\(\[hidden\]\)\{display:block;position:fixed;z-index:49;[^}]*bottom:calc\(12px \+ env\(safe-area-inset-bottom\)\);/);
  assert.match(main, /body:has\(\.trip-next:not\(\[hidden\]\)\) :is\(\.toast,\.pwa-update,\.wn-pop,\.wake-bar\)\{bottom:calc\(90px \+ env\(safe-area-inset-bottom\)\)\}/);
  // konec patičky volný pro kopii pevně, dokud je průvodce otevřený (ne podle viditelnosti – stránka by poskočila)
  assert.match(main, /body:has\(#view-trip\.active #tripNext\) \.web-foot\{padding-bottom:calc\(96px \+ env\(safe-area-inset-bottom\)\)\}/);
  for (const f of ['trip.css', 'pwa.css', 'flights.css']) assert.match(read(`public/css/${f}`), /body:has\(\.trip-next:not\(\[hidden\]\)\) \.[a-z-]+\{bottom:calc\(max\(12px,env\(safe-area-inset-bottom\)\) \+ 148px\)\}/, f);
  // trip.css styluje tlačítko kopie jen do 860 px – v pásmu 861–1023 ho doplní mobile-web.css
  assert.match(block(' and (min-width:861px)'), /\.trip-next \.btn\{width:100%;min-height:52px;/);
  const trip = read('public/js/trip.js');
  assert.match(trip, /const webm = live && !navOn && typeof WEBM_MQ === 'string' && typeof matchMedia === 'function' && matchMedia\(WEBM_MQ\)\.matches;/);
  // názvy sekcí v ☰ jako maketa 03 (Země, Mapa – jako lišta webu na počítači), Kdy letět a Cesty = začátek řádku nadpisu (.web-lead)
  const secs = JSON.parse(vm.runInNewContext(`${/^const WEBM_SECS = [\s\S]*?\]\];$/m.exec(app)[0]}\nJSON.stringify(WEBM_SECS)`));
  const sec = (v) => secs.find((s) => s[0] === v).slice(2);
  assert.deepEqual(sec('countries'), ['Země', 'Vstup, sezóna a ceny']);
  assert.deepEqual(sec('map'), ['Mapa', 'Tvoje procestované země']);
  const lead = (v) => (new RegExp(`<section class="view" id="view-${v}"[\\s\\S]*?<p class="web-only web-lead"[^>]*>([^<]+)</p>`).exec(html) || [])[1];
  for (const v of ['recommend', 'trip']) assert.ok(lead(v) && lead(v).startsWith(`${sec(v)[0]} – `), `${v}: ☰ „${sec(v)[0]}“ × „${lead(v)}“`);
  assert.match(app, /\['map', 'Mapa', 'Moje mapa – kde jsem byl\/a'/);
  assert.match(app, /\['countries', 'Země', /);
  // tablet (od 561 px): list instalace jako panel zespodu s úchytem (maketa 09b); stažení dolů ho zavře i tam
  const tab = block(' and (min-width:561px)');
  assert.match(tab, /#modalBg:has\(>#modal>\.ins\)\{align-items:flex-end;padding:0\}/);
  assert.match(tab, /#modal:has\(>\.ins\)\{width:min\(560px,100%\);[^}]*border-radius:22px 22px 0 0\}/);
  assert.match(tab, /#modal:has\(>\.ins\)::before\{content:"";/);
  assert.match(app, /if \(\(innerWidth > 560 && !m\.querySelector\(':scope>\.ins'\)\) \|\| m\.scrollTop > 0/);
});
