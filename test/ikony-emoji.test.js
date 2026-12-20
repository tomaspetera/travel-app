// Emoji nikdy v nadpisu ani v tlačítku – ikony Letsi (public/vendor/letsi/ikony, ikona() → <span class="ico i-…">);
// vlajky zemí smí (CLAUDE.md, nález U5). Hlídá zdroj nadpisů a tlačítek a popisky, ze kterých se tlačítka skládají
// (krokovník průvodce, filtry a přepínače Objevuj, aktivity v seznamu věcí, v Letech čipy hledání, přepínač výsledků,
// nadpisy karet a štítky nabídky – nález U21).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import vm from 'node:vm';

const read = (f) => readFileSync(new URL(`../public/${f}`, import.meta.url), 'utf8');

/** Barevná emoji v textu: znaky s obrázkovou podobou (nebo s přepínačem U+FE0F); vlajky (regionální písmena) a textové
 *  znaky jako ↩ ✓ ▾ ne – ty se kreslí písmem jako text. */
export function emoji(s) {
  return String(s).match(/(?![\u{1F1E6}-\u{1F1FF}])(?:\p{Emoji_Presentation}|\p{Extended_Pictographic}️)/gu) || [];
}

/** Nadpisy a tlačítka ve zdroji (HTML i šablony v JS), které obsahují emoji: ['soubor:řádek: <tag>…']; tlačítko je i odkaz
 *  vzhledu tlačítka (class btn, app-chip – Podpořit Letsi, Spojení ↗, Navigovat ve Waze) */
export function emojiVNadpisech(src, f = '') {
  const out = [];
  for (const m of src.matchAll(/<(h[1-6]|button|summary)\b[^>]*>([\s\S]*?)<\/\1>|<a\b[^>]*class="[^"]*\b(?:btn|app-chip)\b[^"]*"[^>]*>([\s\S]*?)<\/a>/g)) {
    if (emoji(m[2] ?? m[3]).length) out.push(`${f}:${src.slice(0, m.index).split('\n').length}: ${m[0].replace(/\s+/g, ' ').slice(0, 120)}`);
  }
  return out;
}

/** Nadpisy bez h-tagu: prvek s třídou nadpisu (…-h, …head – lcol-h, stay-h, ride-h, pi-head; oddíly Objevuj poi-sec,
 *  řádky Tam / Zpět pruhu Nejbližší dny nb-lab) a jeho první text i v tučném <b> hned na začátku:
 *  ['soubor:řádek: <div class="…-h">…'] */
export function emojiVHlavickach(src, f = '') {
  const out = [];
  for (const m of src.matchAll(/<(?:div|span|b|strong)\b[^>]*class="[^"]*\b(?:[\w-]+-h|[\w-]*head|poi-sec|nb-lab)\b[^"]*"[^>]*>([^<]*(?:<b>[^<]*)?)/g)) {
    if (emoji(m[1]).length) out.push(`${f}:${src.slice(0, m.index).split('\n').length}: ${m[0].slice(0, 120)}`);
  }
  return out;
}

/** Pole popisků `const JMÉNO = [ … ];` ze zdroje (i přes víc řádků). */
const pole = (src, name) => {
  const i = src.indexOf(`const ${name} = [`);
  assert.ok(i >= 0, name);
  return src.slice(i, src.indexOf('];', i) + 2);
};

test('emoji(): pozná emoji, vlajku a textové znaky nechá', () => {
  assert.deepEqual(emoji('✈️ Let 🏨'), ['✈️', '🏨']);
  assert.deepEqual(emoji('🇮🇹 Řím ↩ Jiný let ✓ ▾ ↔ ✔'), []);
  assert.deepEqual(emoji('⭐ vše'), ['⭐']);
  assert.deepEqual(emoji('<span class="ico i-let" aria-hidden="true"></span> Najít lety'), []);
});

test('emojiVNadpisech(): najde emoji v nadpisu, tlačítku a summary, vlajku ani ikonu ne', () => {
  const src = '<h3>🧾 Cena</h3>\n<button>${flag(cc)} Řím</button><button type="button">${ikona(\'let\')} Let</button>\n<summary>📍 Místa</summary><h2>🇵🇹 Lisabon</h2>\n<a class="btn sm ghost" href="x">🚆 Spojení ↗</a><a href="y">💛 v textu</a>';
  assert.deepEqual(emojiVNadpisech(src, 'x').map((x) => x.split(': ')[0]), ['x:1', 'x:3', 'x:4']);
});

test('nadpisy a tlačítka bez emoji: průvodce, Shrnutí, Objevuj, Lety, okna a formulář', () => {
  const files = ['index.html', ...readdirSync(new URL('../public/js/', import.meta.url)).filter((f) => f.endsWith('.js')).map((f) => `js/${f}`)];
  assert.ok(files.includes('js/trip.js') && files.includes('js/places.js') && files.includes('js/pretrip.js') && files.includes('js/flights.js'));
  assert.deepEqual(files.flatMap((f) => emojiVNadpisech(read(f), f)), []);
});

test('emojiVHlavickach(): nadpis karty a skupiny podle třídy, i v <b> na začátku; text mimo nadpis ne', () => {
  const src = '<div class="lcol-h"><b>${x ? \'🛫 Tam\' : \'Zpět\'}</b></div>\n<div class="pi-head">🔤 Překlep?</div>\n<div class="note">⚠️ věta</div><div class="stay-h">${ikona(\'ubytovani\')} Tvoje</div>'
    + '\n<div class="poi-sec"><b>🚗 V okolí</b></div><span class="nb-lab">${x ? \'🛫 Tam\' : \'Zpět\'}</span>';
  assert.deepEqual(emojiVHlavickach(src, 'x').map((x) => x.split(': ')[0]), ['x:1', 'x:2', 'x:4', 'x:4']);
});

test('všechny stránky public/*.html a JS: nadpisy, tlačítka i nadpisy karet (…-h, …head) bez emoji', () => {
  const files = [...readdirSync(new URL('../public/', import.meta.url)).filter((f) => f.endsWith('.html')),
    ...readdirSync(new URL('../public/js/', import.meta.url)).filter((f) => f.endsWith('.js')).map((f) => `js/${f}`)];
  assert.ok(files.includes('statistiky.html'));
  assert.deepEqual(files.flatMap((f) => [...emojiVNadpisech(read(f), f), ...emojiVHlavickach(read(f), f)]), []);
});

test('tlačítka s popiskem z dat: Sdílet v hlášce (toast act.ico) a vlastní cena na letiště v tlačítku Odkud s ikonou Letsi', () => {
  const app = read('js/app.js');
  assert.match(app, /<button type="button" class="toast-act">\$\{act\.ico \? ikona\(act\.ico\) \+ ' ' : ''\}\$\{esc\(act\.label\)\}<\/button>/);
  // popisky tlačítek v hlášce (label) bez emoji – hláška je escapuje, ikona jen přes ico
  const labels = read('js/sharelink.js').match(/label: '[^']*'/g) || [];
  assert.ok(labels.length);
  assert.deepEqual(labels.flatMap(emoji), []);
  assert.match(read('js/sharelink.js'), /\{ label: 'Sdílet', ico: 'sdilet', run:/);
  for (const f of ['js/app.js', 'js/flights.js', 'js/places.js', 'js/trip.js', 'js/pretrip.js', 'js/backup.js']) {
    assert.deepEqual([...read(f).matchAll(/toast\([^\n]*?\{ label: ('[^']*'|`[^`]*`)/g)].flatMap((m) => emoji(m[1])), [], f);
  }
  // SearchHelp.accessLabel: vlastní cena bez 🏠 v textu, tlačítko letiště (opill) dá ikonu domova
  assert.ok(!read('js/searchhelp.js').includes('text: `🏠'));
  assert.match(FL, /<span class="g">\$\{l\.own \? ikona\('domov'\) \+ ' ' : ''\}\$\{esc\(l\.text\)\}<\/span>/);
  // sloupce letů tam / zpět ikonami odlet a přílet
  assert.match(FL, /<div class="lcol-h"><b>\$\{side === 'out' \? ikona\('odlet'\) \+ ' Tam' : ikona\('prilet'\) \+ ' Zpět'\}<\/b>/);
});

test('tlačítka skládaná z popisků: krokovník, filtry a přepínače Objevuj, aktivity seznamu věcí bez emoji', () => {
  const trip = read('js/trip.js'), places = read('js/places.js'), pretrip = read('js/pretrip.js');
  // krokovník: druhá položka je název ikony Letsi, vykreslí ji ikona(); hotový krok ✓
  const steps = pole(trip, 'STEPS');
  assert.deepEqual([...steps.matchAll(/\['(\w+)', '([a-z-]+)', '[^']+'\]/g)].map((m) => [m[1], m[2]]),
    [['flight', 'let'], ['route', 'mapa'], ['stay', 'ubytovani'], ['car', 'auto'], ['program', 'program'], ['summary', 'hotovo']]);
  assert.match(trip, /<span>\$\{done\(i\) \? '✓' : ikona\(s\[1\]\)\}<\/span>\$\{s\[2\]\}<\/button>/);
  // přehled cesty vpravo (počítač): řádky jsou tlačítka kroků, ikona přes ikona()
  assert.match(trip, /<span class="ta-ico">\$\{ikona\(ico\)\}<\/span>/);
  // CC_CATS = čipy „Co hledáš?“ v přehledu země
  for (const n of ['INTERESTS', 'TRIP_INTERESTS', 'MODES', 'BIKE_KINDS', 'HIKE_KINDS', 'BIKE_TYPES', 'BIKE_SCENERY', 'BIKE_HILLS', 'TRANSPORTS', 'CC_CATS']) {
    assert.deepEqual(emoji(pole(places, n)), [], n);
  }
  assert.deepEqual(emoji(pole(pretrip, 'ACTS')), [], 'ACTS');
  // popisky dosazené do tlačítka až proměnnou: druh programu v průvodci (túry / po místech), čipy aplikací (Waze, PID),
  // odeslání odkazu v Přenosu
  assert.deepEqual(emoji(places.split('\n').find((l) => l.includes('tp-kinds'))), [], 'tp-kinds');
  assert.deepEqual([...trip.matchAll(/appChip\([^,]+, ([^,]+),/g)].flatMap((m) => emoji(m[1])), [], 'appChip');
  assert.deepEqual(emoji(read('js/transfer.js').split('\n').find((l) => l.includes('send = native()'))), [], 'tfSend');
  // filtr kategorií míst jen názvem (emoji kategorie zůstává na mapě a v kartě místa)
  assert.match(places, /data-cat="\$\{c\}" class="\$\{ex\.cat === c \? 'on' : ''\}">\$\{\(CAT\[c\] \|\| CAT\.sight\)\[1\]\}<\/button>/);
  // přepínač režimů na telefonu: krátký název bez emoji nad ním
  assert.match(places, /<span class="m-short">\$\{MODE_SHORT\[id\]\}<\/span>/);
});

test('aktivní krok krokovníku: ikona 20 px jako ve spodní liště, Nocí na Pistácii a s obrysem barvou textu', () => {
  assert.match(read('css/trip.css'), /^\.stepbar \.st \.ico\{width:20px;height:20px\}$/m);
  assert.match(read('css/letsi.css'), /^:root\[data-brand="letsi"\] \.stepbar \.st\.on>span\{background:#D6DE82;color:#14161F;outline:2px solid var\(--text\);outline-offset:2px\}$/m);
});

/* ---------- Lety (flights.js): popisky dosazené do tlačítek a nadpisů proměnnou, štítky nabídky ---------- */
const FL = read('js/flights.js');
/** Řádek zdroje flights.js podle začátku (bez odsazení). */
const radek = (start) => {
  const l = FL.split('\n').find((x) => x.trimStart().startsWith(start));
  assert.ok(l, start);
  return l;
};
/** Tělo funkce `function jméno(` ve flights.js. */
const funkce = (name) => {
  const m = FL.match(new RegExp(`^ {2}function ${name}\\([^\\n]*\\) \\{\\n[\\s\\S]*?^ {2}\\}$`, 'm'));
  assert.ok(m, name);
  return m[0];
};

test('Lety: čipy Kam, přepínač výsledků, nadpis karet podle řazení a cenové štítky bez emoji', () => {
  // čipy Kamkoliv / Evropa / Exotika pod Kam a Moje poloha bez domova (ikona Letsi poloha)
  const a = FL.indexOf("$('#quickDest').innerHTML = [");
  assert.ok(a > 0);
  const qd = FL.slice(a, FL.indexOf('].map(q =>', a));
  assert.deepEqual([...qd.matchAll(/\['([^']+)', '(\w+)'\]/g)].map((m) => m[1]), ['Kamkoliv', 'Evropa', 'Exotika']);
  assert.match(FL, /\$\{c === 'geo' \? ikona\('poloha'\) \+ ' Moje poloha' : esc\(c\)\}/);
  // Seznam / Mapa / Kalendář, nadpis tří velkých karet nad přehledem cílů, cenové štítky, štítky u cíle, zavazadla
  for (const start of ['const modes = [', 'const lbl = { best:', 'const PL_BADGE =', 'const superTxt =', 'const GOOD_MARK =', 'const prefBadge =', 'const newBadge =', 'const PIN_BAGS =']) {
    assert.deepEqual(emoji(radek(start)), [], start);
  }
  // super a dobrá cena s ikonou Letsi super-cena (dřív 🔥 a 💚), Dráž než obvykle jen textem
  assert.match(radek('const PL_BADGE ='), /low: \['good', `\$\{ikona\('super-cena'\)\} Dobrá cena`\]/);
  assert.match(radek('const superTxt ='), /`\$\{ikona\('super-cena'\)\} Super cena`/);
  assert.match(radek('const GOOD_MARK ='), /\$\{ikona\('super-cena'\)\}<span class="sr-only"> dobrá cena<\/span>/);
  assert.match(radek(": [`${ikona('super-cena')} super cena`"), /Jedna z nejvýhodnějších cen/, 'karta Kam letět levně (radarHot)');
});

test('Lety: štítky karty nabídky a řádků bez emoji; Odložit a Sdílet s ikonami Letsi', () => {
  // karta nabídky: noci, kufr, 2 aerolinky, sezóna, teplota, vzdálenost – textem (vlajky a ✓ ↩ ✈ jsou text)
  assert.deepEqual(emoji(funkce('badges')), [], 'badges()');
  assert.match(funkce('badges'), />\$\{nightsTxt\(t\.nights\)\}\$\{lt \? ` · \$\{esc\(lt\.text\)\}` : ''\}<\/span>/, 'noci bez 🌙');
  assert.match(FL, /data-pin="\$\{idx\}">\$\{ikona\('odlozeno'\)\} \$\{pinOn\(t\) \? 'Odloženo ✓' : 'Odložit'\}<\/button>/);
  assert.match(FL, /title="Poslat odkaz na tuhle nabídku">\$\{ikona\('sdilet'\)\} Sdílet<\/button>/);
  assert.match(FL, /id="pinOpen">\$\{ikona\('odlozeno'\)\} Odložené \(\$\{pinNow\.n\}\)<\/button>/);
  // Odložené: doprava na letiště a do města ikonou vlak / auto / autobus
  assert.deepEqual(emoji(funkce('pinDoor')), [], 'pinDoor()');
  assert.match(funkce('pinDoor'), /\$\{ikona\(car \? 'auto' : 'vlak'\)\} na letiště/);
  // dny dovolené a kdy z domu / domů (SearchHelp, jen pro štítky Letů) textem
  const ctx = { window: {} };
  vm.runInNewContext(read('js/searchhelp.js'), ctx);
  const H = ctx.window.SearchHelp;
  assert.equal(H.leaveTxt({ n: 0, days: [], holidays: [] }).text, 'bez dovolené');
  assert.equal(H.leaveTxt({ n: 2, days: [], holidays: [] }).text, '2 dny dovolené');
});

test('arrLead(): emoji druhu dopravy ze SearchHelp na štítku nabídky → ikona Letsi vlak / autobus / auto, text bez zalomení', () => {
  const ikona = new Function(`${radek('const ikona = n =>')} return ikona;`)();
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const arrLead = new Function('ikona', 'esc', `${radek('const nbsp = x =>')}\n${radek('const ARR_ICO =')}\n${radek('const arrLead = s =>')} return arrLead;`)(ikona, esc);
  assert.equal(arrLead('🚆 z letiště STN do Londýna 21 £ (~600 Kč) · 1 h 15'), '<span class="ico i-vlak" aria-hidden="true"></span> z letiště STN do Londýna 21\u00a0£ (~600\u00a0Kč) · 1\u00a0h\u00a015');
  assert.equal(arrLead('🚌 zpět na letiště BVA <x>'), '<span class="ico i-autobus" aria-hidden="true"></span> zpět na letiště BVA &lt;x&gt;');
  assert.equal(arrLead('🚕 z letiště do centra'), '<span class="ico i-auto" aria-hidden="true"></span> z letiště do centra');
  assert.equal(arrLead('z letiště do centra 7 €'), 'z letiště do centra 7\u00a0€', 'bez emoji jen nedělitelná mezera');
  assert.deepEqual(emoji(arrLead('🚇 z letiště do centra')), []);
  // štítek nabídky bere text přes arrLead (okno cíle si emoji ze SearchHelp dál bere jako ikonu řádku – dpArr)
  assert.match(FL, /const arrChipHtml = c => `[^`]*\$\{arrLead\(c\.text\)\}<\/span>`/);
});

test('přepínač výsledků: Mapa a Kalendář bez značky zůstanou na telefonu vidět (vs-ic se na úzkém telefonu skrývá)', () => {
  const m = FL.match(/id="viewSeg">\$\{modes\.map\((v => \{[^\n]*?\})\)\.join\(''\)\}<\/div>/);
  assert.ok(m, 'viewSeg');
  const btn = new Function('view', `return ${m[1]};`)({ mode: 'map' });
  // co uvidí telefon: tlačítko bez skrytého <span class="vs-ic">
  const phone = (v) => btn(v).replace(/<span class="vs-ic">[^<]*<\/span>/, '').replace(/<[^>]+>/g, '');
  assert.deepEqual([['map', 'Mapa'], ['cal', 'Kalendář'], ['list', '☰ Seznam']].map(phone), ['Mapa', 'Kalendář', 'Seznam']);
  assert.match(btn(['list', '☰ Seznam']), /<span class="vs-ic">☰ <\/span>Seznam<\/button>$/);
});

test('Lety po #499: prázdný výsledek, panel Čas a přestupy, čipy filtrů a nápovědy, hlídání, Naposledy, toast a tip bez emoji', () => {
  // ikona nad nadpisem prázdného výsledku (dřív 🌡️ / 🧭)
  assert.match(radek('return `${kiwiBanner(res)}'), /<div class="ei">\$\{ikona\(w \? 'filtr' : 'kompas'\)\}<\/div>/);
  // popisky panelu Čas a přestupy a jeho nadpis
  const tf = FL.slice(FL.indexOf('<div class="card tf-panel" id="tfPanel">'), FL.indexOf('<div class="tf-note faint">'));
  const lbls = [...tf.matchAll(/field\(((?:ret \? )?(?:'[^']*'|`[^`]*`)(?: : '[^']*')?)/g)].map((m) => m[1]);
  assert.equal(lbls.length, 7);
  assert.deepEqual(lbls.flatMap(emoji), [], 'field()');
  assert.ok(!lbls.join('').includes('⏱'), 'ani ⏱ bez obrázkové podoby');
  assert.match(tf, /<div class="tf-head"><b>Čas a přestupy<\/b>/);
  // čipy SearchHelp: nápověda u prázdného / řídkého výsledku (smartActions) a aktivní filtry času (timeChips) – obojí tlačítka
  const SH = read('js/searchhelp.js');
  const adds = [...SH.matchAll(/\badd\('\w+', ('[^']*'|`[^`]*`)/g)].map((m) => m[1]);
  assert.ok(adds.some((s) => s.includes('Kamkoliv – kam se dá letět')) && adds.some((s) => s.includes('jen dostupné z domova')));
  assert.deepEqual(adds.flatMap(emoji), [], 'add()');
  // karta hlídání: tip a cílová cena; Přehled: Naposledy; toast po Odložit
  assert.deepEqual(emoji(radek('return t ? `<div class="w-tip')), [], 'w-tip');
  assert.deepEqual(emoji(radek(': `<label class="w-target">')), [], 'w-target');
  assert.match(FL, /<span class="faint">\$\{ikona\('historie'\)\} Naposledy:<\/span>/);
  assert.deepEqual(emoji(radek('toast(x.on ? `Odloženo:')), [], 'toast Odloženo');
  // Přehled: tip Věděl jsi? (app.js dashTip) – emoji jen v kroužku tipu (dt-ic), ne v tučném nadpisu
  const tip = read('js/app.js').split('\n').find((l) => l.includes('<div class="dt-b"><b>'));
  assert.ok(tip);
  assert.deepEqual(emoji(tip.match(/<b>([^<]*)<\/b>/)[1]), [], 'dashTip <b>');
});

test('Rychlé hledání (Přehled, Lety Nápady): dlaždice s ikonou Letsi místo emoji, Moje cíle taky', () => {
  const qf = pole(FL, 'QF');
  const ico = [...qf.matchAll(/^ {6}\['([^']+)', '/gm)].map((m) => m[1]);
  assert.equal(ico.length, 7);
  const ikony = new Set(readdirSync(new URL('../public/vendor/letsi/ikony/', import.meta.url)).map((f) => f.replace(/\.svg$/, '')));
  assert.deepEqual(ico.filter((n) => !ikony.has(n)), [], 'názvy ikon ze sady Letsi');
  assert.match(FL, /data-qf="\$\{i\}"[^`]*<div class="flag">\$\{ikona\(q\[0\]\)\}<\/div>/);
  assert.match(FL, /data-qfav="1"[^`]*<div class="flag">\$\{ikona\('oblibene-plne'\)\}<\/div>/);
  // CSS třídy i-… pro použité ikony (atlas.css)
  const css = read('css/atlas.css');
  for (const n of [...ico, 'oblibene-plne', 'filtr', 'kompas', 'historie']) assert.match(css, new RegExp(`\\.i-${n}\\{`), n);
});

/* ---------- texty tlačítek, štítků a nadpisů z konstant a šablon (nález E1) ---------- */
test('konstanty textů tlačítek a štítků (…_BTN, …_LABEL, …_BADGE) bez emoji – i ⚡ Poskládej a štítky ubytování', () => {
  // statistiky.js = stránka čísel jen pro majitele (popisky řádků tabulky, ne tlačítka)
  const files = readdirSync(new URL('../public/js/', import.meta.url)).filter((f) => f.endsWith('.js') && f !== 'statistiky.js');
  const hits = files.flatMap((f) => {
    const src = read(`js/${f}`);
    // konstanta i přes víc řádků (objekt štítků) až po první řádek končící ; nebo };
    return [...src.matchAll(/const [A-Z_]*(?:BTN|LABELS?|BADGES?) = [\s\S]*?(?:;|\};)$/gm)].filter((m) => emoji(m[0]).length).map((m) => `${f}: ${m[0].slice(0, 60)}`);
  });
  assert.deepEqual(hits, []);
  const trip = read('js/trip.js');
  assert.match(trip, /const AUTO_BTN = 'Poskládej celou cestu za mě'/);
  assert.match(trip, /'best-value': \['Nejlepší poměr\[ cena\/hodnocení\]', 'good'\]/);
  // odkazy na tlačítko v tipu Přehledu a v tabulce Plus jeho text opakují – bez ⚡, jméno v uvozovkách
  assert.match(read('js/app.js'), /klepni na „Poskládej celou cestu za mě“ –/);
  assert.match(read('js/plus.js'), /Naplánované cesty \(i\\u00a0z\\u00a0„Poskládej“\)/);
});

test('Cesta, Lety, Objevuj: popisek pole trasy, tlačítko Odkud v letech přes víc měst, čip teploty a podnadpis Inspirace bez emoji', () => {
  assert.match(read('js/trip.js'), /<label for="rtQ">\$\{ikona\('plus'\)\} Přidat místo do trasy<\/label>/);
  // tlačítko „Praha +150 km“ v první řádce letů přes víc měst (homeTxt) – ikona domova jako v hlavičce
  assert.deepEqual(emoji(radek('const homeTxt = () =>')), [], 'homeTxt');
  assert.match(radek('const homeTxt = () =>'), /\$\{ikona\('domov'\)\} \$\{esc\(/);
  // čipy cílů nad výsledkem do víc míst (span.chip) – teplota číslem, bez 🌡️
  assert.deepEqual(emoji(FL.split('\n').find((l) => l.includes('<div class="dest-mini">'))), [], 'dest-mini');
  // karta Inspirace v Objevuj je celá tlačítko – podnadpis textem
  assert.deepEqual(emoji(read('js/places.js').split('\n').find((l) => l.includes('const inspSub = p =>'))), [], 'inspSub');
});

test('Kamkoliv: tlačítko vlakem/busem u cíle s ikonou vlak a štítky vstupu u nabídky (Entry.flightChip) bez emoji', () => {
  assert.match(FL, /data-gchip="\$\{esc\(g\.dest\.key\)\}" title="\$\{esc\(tip\.trim\(\)\)\}">\$\{ikona\('vlak'\)\}<span class="sr-only">Vlakem\/busem<\/span> \$\{esc\(Ground\.chipText\(x, ret\)\)\}/);
  // ikona je aria-hidden – čtečka bez 🚆 jinak nepozná, že tlačítko je o vlaku a busu
  const gr = read('js/ground.js');
  assert.deepEqual(emoji(gr.slice(gr.indexOf('const chipText ='), gr.indexOf('};', gr.indexOf('const chipText =')))), [], 'chipText');
  const en = read('js/entry.js'), a = en.indexOf('  function flightChip(');
  assert.ok(a > 0);
  assert.deepEqual(emoji(en.slice(a, en.indexOf('\n  }\n', a))), [], 'flightChip');
});

test('SearchHelp: čipy aktivních filtrů a tlačítka nápovědy (out.push / acts.push s label) bez emoji', () => {
  const SH = read('js/searchhelp.js');
  const labels = [...SH.matchAll(/\b(?:out|acts)\.push\(\{ key: '\w+', label: ('[^']*'|`[^`]*`)/g)].map((m) => m[1]);
  assert.ok(labels.some((s) => s.includes('jen moje cíle')) && labels.some((s) => s.includes('Vlakem/busem')));
  assert.deepEqual(labels.flatMap(emoji), []);
});

test('nadpisy karet bez h-tagu: Tipy v Letech (.tn) a Dnes na cestě (.nw-h) s ikonou Letsi', () => {
  const app = read('js/app.js');
  assert.match(app, /<div class="tip"><div class="tn"><span>\$\{ikona\(t\[0\]\)\}<\/span>/);
  // první položka tipu je název ikony ze sady Letsi (s CSS třídou i-… v atlas.css)
  const ctx = {};
  vm.runInNewContext(read('js/data.js').match(/^const TIPS=.*$/m)[0].replace(/^const TIPS/, 'globalThis.TIPS'), ctx);
  const ikony = new Set(readdirSync(new URL('../public/vendor/letsi/ikony/', import.meta.url)).map((f) => f.replace(/\.svg$/, '')));
  const css = read('css/atlas.css');
  for (const [n, h] of ctx.TIPS) assert.ok(ikony.has(n) && css.includes(`.i-${n}{`), `${h}: ${n}`);
  // kroužek tipu jen na přímém potomku – jinak by jeho pozadí přebarvilo masku ikony (span.ico uvnitř) a ikona zmizela
  assert.match(css, /^\.tip \.tn>span\{/m);
  assert.doesNotMatch(css, /\.tip \.tn span\{/);
  // karta Na cestě: hlavička (domov / místo / kalendář) i stav bez cesty
  const nw = app.split('\n').filter((l) => /const head = x\.home|^ {4}: x\.on \? `|^ {4}: `\$\{ikona\('kalendar'\)\}|class="nw-h">(?!\$\{head\})/.test(l));
  assert.equal(nw.length, 5);
  for (const l of nw) assert.deepEqual(emoji(l.match(/class="nw-h">(.*?)<\/div>/)?.[1] ?? l), [], l.slice(0, 80));
});

test('okno nabídky: štítek vstupu bez emoji; tipy v Letech jen s ikonou ve významu z ikony.json', () => {
  // dp-chips: když flightChip nic nevrátí (stačí OP, bez víza), cardChip bez emoji – jinak „🪪 stačí OP“ vedle štítků bez emoji
  assert.match(FL, /Entry\.flightChip\(d\.cc, d\.d2 \|\| d\.d1\) \|\| Entry\.cardChip\(d\.cc, true\)/);
  // super-cena jen pro štítek „Super cena“ (ikony.json: ikona v cizím významu nikdy) – ne u tipu o zavazadlech
  const ctx = {};
  vm.runInNewContext(read('js/data.js').match(/^const TIPS=.*$/m)[0].replace(/^const TIPS/, 'globalThis.TIPS'), ctx);
  assert.equal(ctx.TIPS.find((t) => t[1] === 'Leť jen s příručním')[0], 'info');
  assert.ok(!ctx.TIPS.some((t) => t[0] === 'super-cena'));
});
