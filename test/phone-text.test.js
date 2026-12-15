// Zdi textu na telefonu (412 a 360 px): vysvětlivky pod výsledky Letů, ve Filtrech a pod kalendářem Kamkoliv jsou
// krátké – rozpis zdrojů a výpočtu je sbalený pod „Jak počítám ▾“ nebo v title; tipy v Letech se vejdou do 5 řádků,
// na které je telefon ořízne (jinak končily uprostřed věty). Túry a trasy v Objevuj: places-ui / hikeplan-ui.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const read = (f) => readFileSync(new URL(`../public/${f}`, import.meta.url), 'utf8');
const noComments = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');

test('tipy v Letech: každý nejvýš ~170 znaků – na 360 px 5 řádků, víc telefon uřízne (u „Hlídej cenu“ i výhradu)', () => {
  const ctx = vm.createContext({});
  vm.runInContext(read('js/data.js').match(/^const TIPS=.*$/m)[0].replace(/^const TIPS/, 'globalThis.TIPS'), ctx);
  assert.ok(ctx.TIPS.length >= 5);
  for (const [, h, t] of ctx.TIPS) assert.ok([...t].length <= 170, `${h}: ${[...t].length} znaků`);
  // řez na 5 řádků je jen na telefonu (pruh do strany) – kdyby se zvedl, tenhle limit by šel povolit
  assert.match(noComments(read('css/flights.css')), /#flightTips \.tip p\{display:-webkit-box;-webkit-line-clamp:5;/);
  const hlid = ctx.TIPS.find((x) => x[1] === 'Hlídej cenu')[2];
  assert.match(hlid, /Zkontroluji ho, když Letsi otevřeš \(nejvýš jednou za 6 h\)/, 'podstatná výhrada zůstala (kontrola jen v otevřené aplikaci)');
});

test('patička výsledků Letů: vidět co cena je, zdroje odhadů, kurz a teplota až pod „Jak počítám“ (dřív 16–20 řádků)', () => {
  const js = read('js/flights.js');
  assert.match(js, /function footMore\(html\) \{ return ` <details class="foot-more"><summary>Jak počítám<\/summary>\$\{html\}<\/details>`; \}/);
  const foots = [...js.matchAll(/<div class="res-foot faint">(.*?)\$\{footMore\(`(.*?)`\)\}<\/div>`/g)];
  assert.equal(foots.length, 2, 'Kamkoliv a konkrétní cíl + cesta přes víc měst');
  for (const [, shown, more] of foots) {
    assert.match(shown, /^Ceny jsou za letenky na osobu \$\{bagFoot\(res\.query\.bags\)\}\. Doprava na letiště/);
    assert.ok(shown.length < 200, `vidět jen dvě věty: ${shown}`);
    assert.doesNotMatch(shown, /Kurz|groundFoot|arrivalFoot|NASA|Živé ceny/);
    assert.match(more, /groundFoot\(res/);
    assert.match(more, /Kurz: \$\{fxFoot\(res\)\}/);
  }
  assert.match(foots[0][2], /NASA POWER 2001–2020/, 'teplota u cíle dál vysvětlená');
  const css = noComments(read('css/atlas.css'));
  assert.match(css, /\.foot-more>summary\{[^}]*cursor:pointer;color:var\(--accent-ink\)/);
  assert.match(css, /\.foot-more\[open\]>summary::after\{content:' ▴'\}/);
});

test('Filtry: poznámka o pořadí krátce (rozpis v title), bez „po najetí nebo podržení“ – na telefonu se title neukáže', () => {
  const js = read('js/flights.js');
  const m = js.match(/<div class="faint rank-note"\$\{view\.sort === 'best' \? ' title="([^"]+)"' : ''\}>Pořadí určuje jen zvolené řazení – žádná aerolinka ani partner si za lepší pozici neplatí\.\$\{view\.sort === 'best' \? '([^']+)' : ''\}/);
  assert.ok(m, 'rank-note');
  assert.match(m[1], /nočními odjezdy, tím, kolik zbude času na místě, a cenou pod obvyklou/, 'celý rozpis v title');
  assert.ok(m[2].length <= 110, m[2]);
  assert.doesNotMatch(js, /podržení rozpis/);
  // přiznání partnerských odkazů zůstává vidět
  assert.match(js, /Odkazy na Aviasales jsou označené jako „partnerský odkaz“: při nákupu přes ně může Letsi dostat provizi, cenu to pro tebe nemění\./);
});

test('kalendář Kamkoliv: poznámka pod kalendářem na 3–4 řádky, „tam i zpět“ už je v nadpisu', () => {
  const js = read('js/flights.js');
  const fn = js.slice(js.indexOf('function destCalHtml('), js.indexOf('function calendarHtml('));
  assert.match(fn, /V každém dni nejlevnější cíl z nalezených nabídek – další termíny ukáže hledání do jednoho cíle\./);
  assert.doesNotMatch(fn, /u každého cíle pár nejlevnějších termínů/);
  // co je v ceně jen se zavazadly nebo max. cenou (to nadpis neříká)
  assert.match(fn, /const inclTxt = BAG_LBL\[q\.bags\] \|\| q\.maxPrice \?/);
  assert.match(fn, /\$\{inclTxt \? ` Cena na osobu: \$\{inclTxt\}\.` : ''\}/);
});

test('řádek Kamkoliv na telefonu: termín a ✓ důvod přes celou šířku pod názvem i cenou (vedle ceny zbylo ~105 px)', () => {
  const js = read('js/flights.js');
  // letiště ve vlastním prvku (do mřížky se rovná samo), dny dovolené na začátku termínu – ne před letišti
  assert.match(js, /<div class="faint cmp-sub"><span class="cmp-ap">\$\{esc\(t\.out\.from\)\} → \$\{esc\(t\.out\.to\)\}.*?<\/span><span class="cmp-when"><span class="cmp-dot"> · <\/span>\$\{lt \? `<span class="cmp-lv"/);
  const css = noComments(read('css/flights.css'));
  const phone = css.slice(css.indexOf('@media(max-width:560px){\n  .cmp-row{'));
  const block = phone.slice(0, phone.indexOf('\n}\n'));
  assert.match(block, /\.cmp-main,\.cmp-sub\{display:contents\}/);
  // vyšší selektor než základní .cmp-hit:has(>.cmp-why)>.cmp-flag{grid-row:span 2} – jinak fotka roztáhla první dva řádky
  assert.match(block, /\.cmp-hit>\.cmp-flag,\.cmp-hit:has\(>\.cmp-why\)>\.cmp-flag\{grid-area:1\/1\/5\/2\}/);
  assert.match(block, /\.cmp-price\{grid-area:1\/3\/3\/4;align-self:start\}/);
  assert.match(block, /\.cmp-when\{grid-area:3\/2\/4\/4\}/);
  assert.match(block, /\.cmp-why\{grid-area:4\/2\/5\/4;[^}]*white-space:normal/, 'na 360 px se důvod zalomí, neuřízne');
});

test('hlídání ceny: posouvání termínu srozumitelně – u ♡ „Hlídat s posouváním…“, na kartě přepínač, nikde „klouzavé“', () => {
  // ve formuláři pod ♡ Hlídat cenu: „Posouvat termín s časem“ samo vypadalo, že mění hledání (vysvětlení jen v title,
  // které telefon neukáže); zapnuté je předem už při první návštěvě
  assert.match(read('index.html'), /<label class="check-inline roll-opt" id="rollLbl" hidden><input type="checkbox" id="rollOn"> Hlídat s posouváním termínu<\/label>/);
  const js = read('js/flights.js');
  // karta hlídání: pevný termín = stejný přepínač jako zapnutý, jen vypnutý (dřív odkaz „📅 převést na klouzavé“)
  const card = js.slice(js.indexOf('const rolled = Alerts.rolls(w.form)'), js.indexOf('// karta: fotka cíle'));
  const boxes = [...card.matchAll(/<label class="check-inline"[^>]*><input type="checkbox" data-wr="\$\{id\}"( checked)?> Posouvat termín s časem<\/label>/g)];
  assert.deepEqual(boxes.map((m) => Boolean(m[1])), [true, false], 'zapnutý i vypnutý přepínač');
  // vypnutý přepínač zapne klouzavý termín stejně jako dřív odkaz (setRoll), proběhlý termín tlačítkem v poznámce
  assert.match(js, /host\.onchange = e => \{ if \(e\.target\.dataset\.wt\) [^}]*else if \(e\.target\.dataset\.wr\) setRoll\(e\.target\.dataset\.wr, e\.target\.checked\); \};/);
  assert.match(js, /<button type="button" class="linkbtn" data-wr="\$\{id\}">Posouvat termín s časem<\/button> – hlídání pojede dál s novým termínem/);
  // „klouzavé“ jen v komentářích, ne v textech aplikace
  for (const f of ['js/flights.js', 'js/alerts.js', 'js/app.js', 'index.html']) {
    const code = read(f).replace(/\/\*[\s\S]*?\*\//g, '').replace(/<!--[\s\S]*?-->/g, '').replace(/^\s*(\/\/|\*).*$/gm, '').replace(/ \/\/ .*$/gm, '');
    assert.doesNotMatch(code, /klouzav/i, f);
  }
});

test('krok Ubytování: „Ubytování neřeším →“ i nahoře (jako „Auto nepotřebuji →“) – dole je až pod hotely', () => {
  const js = read('js/trip.js');
  assert.match(js, /\$\{t\.stay \? '' : '<div class="car-quick"><span class="muted">Ubytování máš zařízené, nebo spíš u známých\?<\/span><button type="button" class="btn sm" id="staySkipTop">Ubytování neřeším →<\/button><\/div>'\}\s*<div id="stayBody">/);
  assert.match(js, /const sq = \$\('#staySkipTop'\); if \(sq\) sq\.onclick = skip;/);
});

test('spodní lišta: popisek pod každou ikonou (dřív jen u aktivní sekce – kufr, špendlík a mřížku nováček nepoznal)', () => {
  const css = noComments(read('css/atlas.css'));
  assert.match(css, /\.mobile-nav \.mi\{flex:1 1 0;min-width:0;height:100%;display:flex;flex-direction:column;[^}]*gap:3px;/);
  const span = css.match(/\.mobile-nav \.mi span\{([^}]*)\}/)[1];
  assert.doesNotMatch(span, /max-width:0|opacity:0/, 'popisek vidět i u neaktivní sekce');
  assert.match(span, /text-overflow:ellipsis;white-space:nowrap;font-size:11px/);
  // aktivní sekce bílá kapsle, stejně široká jako ostatní (dřív roztažená, ostatní jen ikony)
  assert.match(css, /\.mobile-nav \.mi\.active\{background:#fff;color:#0b1226;/);
  assert.doesNotMatch(css, /flex-grow:2\.6/);
  // nejdelší popisek („Doporučení“) i na 360 px
  assert.match(css, /@media\(max-width:360px\)\{\.mobile-nav \.mi\{padding:0 1px\}\.mobile-nav \.mi span\{font-size:10px;/);
  // tečka „zlevnilo“ u ikony Přehledu (ikona je teď nahoře)
  assert.match(noComments(read('css/flights.css')), /\.mi-dot\{position:absolute;top:6px;left:calc\(50% \+ 5px\)/);
});

test('⋯ u cíle: ♡ Hlídat cenu sem – z domova, termíny a lidé jako radar; už hlídané „♥ Cenu sem už hlídáš“', () => {
  const js = read('js/flights.js');
  const menu = js.slice(js.indexOf('function destMenu('), js.indexOf('function prefsEdit('));
  assert.match(menu, /const wf = watchFormTo\(d\), wOn = wf\.from\.length > 0 && isWatched\(wf\);/);
  assert.match(menu, /<button type="button" class="btn" id="dmWatch"\$\{wOn \? ' disabled[^']*' : ''\}>\$\{wOn \? '♥ Cenu sem už hlídáš' : '♡ Hlídat cenu sem'\}<\/button>/);
  // hledání proběhne v Letech (nabídky hned vidět), bez domova se nejdřív zeptá, odkud
  assert.match(menu, /modalClose\(\); go\('flights'\);\s*if \(!wf\.from\.length\) \{ setForm\(wf\); askFrom\(\(\) => addWatch\(getForm\(\)\)\); return; \}\s*addWatch\(wf\);/);
  // stejné hledání jako ⭐ Hledat moje cíle: domov, termín a lidé z radaru (favQuery, radarPax)
  assert.match(js, /function watchFormTo\(d\) \{\s*const q = favQuery\(\), from = S\.home\?\.from\?\.length \? S\.home\.from : \(fromInput \? fromInput\.items : \[\]\);\s*return \{ \.\.\.defaultForm\(\), \.\.\.prefsOf\(S\.form\), from, to: \[\{ id: d\.id, label: d\.label, flag: flag\(d\.cc\) \}\], \.\.\.q\.form, \.\.\.radarPax\(q\.payload\.adults\), directOnly: false \};/);
  assert.match(read('css/flights.css'), /\.dm-acts #dmPin,\.dm-acts #dmWatch\{flex-basis:100%;white-space:normal\}/);
});

test('výsledky do víc cílů („k moři v květnu“): u každé nabídky vlajka a název cíle – kódy letišť (PRG → CHQ) nováček nepřečte', () => {
  const js = read('js/flights.js');
  assert.match(js, /const destTag = \(g, cls\) => \(g \? `<span class="\$\{cls\}">\$\{flag\(g\.dest\.cc\)\} \$\{esc\(g\.dest\.label\)\}<\/span>` : ''\);/);
  const fl = js.slice(js.indexOf('function flatList('), js.indexOf('/* ---------- přesná data'));
  // jen když výpis míchá cíle; u jednoho cíle ho říká nadpis výsledků
  assert.match(fl, /const multi = new Set\(list\.map\(t => t\.destKey\)\)\.size > 1;/);
  assert.match(fl, /if \(mini && i > 0 && !view\.fopen\.has\(t\.id\)\) return tripMini\(t, dg, twins\.has\(t\.id\)\);\s*return destTag\(dg, 'tr-dest'\) \+ tripRow\(t, g, reg\(t, g\)\);/);
  assert.match(js, /<span class="tm-when">\$\{destTag\(g, 'tm-dest'\)\}<b>/, 'krátký řádek: cíl nad termínem');
  const css = read('css/flights.css');
  assert.match(css, /\.trip-mini \.tm-dest\{[^}]*overflow-wrap:anywhere\}/, 'celý název – na 360 px se zalomí, neuřízne („Kréta (C…“)');
  assert.match(css, /\.res-card\.flat \.tr-dest\+\.trip-row\{border-top:none\}/);
});

test('chybí Odkud (nováček napsal jen cíl): pod polem nejčastější města jedním klepnutím, hledání pak běží samo', () => {
  const js = read('js/flights.js');
  const ask = js.slice(js.indexOf('function askFrom('), js.indexOf('function fromAnswered('));
  assert.match(ask, /👆 Odkud letíš\? Klepni na město, napiš jiné, nebo klepni na 📍 – hledání pak spustím hned\.<div class="wc-chips">\$\{SearchHelp\.HOME_CITIES\.map\(c => `<button type="button" class="fchip" data-need="\$\{esc\(c\[0\]\)\}">/);
  // stejné místo jako čip uvítání (SearchHelp.homeOf) – vyplní Odkud a onChange → fromAnswered spustí hledání
  assert.match(ask, /\$\$\('#fromNeed \[data-need\]'\)\.forEach\(b => b\.onclick = \(\) => \{ const h = SearchHelp\.homeOf\(b\.dataset\.need\); if \(h\) fromInput\.set\(h\.from\); \}\);/);
  assert.match(js, /onChange: \(\) => \{ refreshOrigins\(\); updateHomeChip\(\); mlHomeChanged\(\); formEdited\(\); if \(fromInput\.items\.length\) fromAnswered\(\); \}/);
});
