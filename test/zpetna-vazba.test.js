// Testovací verze a krátké otázky testerům (public/js/otazky.js): kdy smí otázka přijít (nejvýš 1 denně, nikdy během
// hledání a psaní, „Teď ne“, zodpovězená se nevrátí, nejvýš 2 dny bez odpovědi), výběr otázky, karta bez volného
// textu bez FEEDBACK_EMAIL, e-mail s předvyplněnou otázkou a zapojení do Přehledu a okna Další. Souhlas být tester
// (karta na místě první otázky, po Ne za 7 dní, po 3. Ne nikdy, přepínač v Další, Count.ask při Ne).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const plain = (x) => JSON.parse(JSON.stringify(x));
const ctx = { window: {} };
vm.createContext(ctx);
vm.runInContext(read('public/js/about.js'), ctx);
vm.runInContext(read('public/js/otazky.js'), ctx);
const O = ctx.window.Otazky, A = ctx.window.About;

const D1 = '2027-01-12', D2 = '2027-01-13', D3 = '2027-01-14';
const at = (d, hh = '10') => new Date(`${d}T${hh}:00:00`).getTime(); // místní čas jako todayLocal()

test('pick(): nic během hledání, psaní nebo jiné prosby; po hledání „Našel jsi…“, po cestě průvodce, od 3. dne návštěvy „Co tě sem vrací?“', () => {
  assert.equal(O.pick({}, { busy: true, search: true }, D1), null);
  assert.equal(O.pick({}, { search: false, trip: false }, D1), null, 'bez důvodu se neptá');
  assert.equal(O.pick({}, { search: true, trip: true }, D1), 'found', 'přednost má hledání');
  assert.equal(O.pick({ done: ['found'] }, { search: true, trip: true }, D1), 'miss');
  let st = O.visit(O.visit({}, D1), D2);
  assert.equal(O.pick(st, {}, D2), null, '2. den návštěvy ještě ne');
  st = O.visit(O.visit(st, D2), D3);
  assert.equal(st.v, 3, 'tentýž den se znovu nepočítá');
  assert.equal(O.pick(st, {}, D3), 'back');
  assert.equal(O.pick(null, { search: true }, D1), 'found', 'poškozený nebo chybějící stav = prázdný');
  assert.equal(O.pick('x', { search: true }, D1), 'found');
});

test('nejvýš 1 otázka denně: ukázaná se ten den vrací, jiná ne; Teď ne ji pro dnešek zavře; zodpovězená se nevrátí', () => {
  let st = O.shown({}, 'found', D1);
  assert.equal(O.pick(st, { search: true, trip: true }, D1), 'found', 'po překreslení Přehledu tatáž');
  assert.equal(O.pick(st, { busy: true, search: true }, D1), null);
  const no = O.later(st, D1);
  assert.equal(O.pick(no, { search: true, trip: true }, D1), null, 'Teď ne: dnes už nic');
  assert.equal(O.pick(no, { search: true, trip: true }, D2), 'found', 'zítra znovu');
  const ans = O.answer(st, 'found');
  assert.equal(O.pick(ans, { search: true, trip: true }, D1), null, 'po odpovědi dnes už nic');
  assert.equal(O.pick(ans, { search: true, trip: true }, D2), 'miss', 'zítra jiná, zodpovězená ne');
  assert.deepEqual(plain(O.answer(ans, 'found').done), ['found'], 'bez zdvojení');
});

test('otázka bez odpovědi se ukáže nejvýš ve 2 dnech, pak přijde další', () => {
  let st = O.shown({}, 'found', D1);
  st = O.shown(st, 'found', D1); // překreslení týž den se nepočítá
  assert.equal(st.n.found, 1);
  st = O.shown(st, 'found', D2);
  assert.equal(st.n.found, 2);
  assert.equal(O.pick(st, { search: true }, D3), null);
  assert.equal(O.pick(st, { search: true, trip: true }, D3), 'miss');
});

test('karta: volby A–D, „Jiné – napiš“ jen s FEEDBACK_EMAIL, Teď ne, oblast role=status už předem', () => {
  const bare = O.cardHtml('found', null), mail = O.cardHtml('found', 'ahoj@letsi.example');
  for (const html of [bare, mail]) {
    assert.match(html, /Našel jsi, co jsi hledal\?/);
    assert.equal((html.match(/data-ask="mq_found_(yes|almost|no|price)"/g) || []).length, 4);
    assert.match(html, /id="askNo">Teď ne</);
    assert.match(html, /role="status"/);
    assert.match(html, /role="group" aria-labelledby="askQ"/);
    assert.doesNotMatch(html, /<input|<textarea|contenteditable/, 'volný text se v aplikaci nepíše');
  }
  assert.doesNotMatch(bare, /found_other|Jiné/);
  assert.match(mail, /data-ask="jine_found_other">Jiné – napiš</);
  assert.equal(O.cardHtml('nic', 'a@b.cz'), '');
  // každá otázka má 4 volby + Jiné
  for (const q of O.QS) assert.deepEqual([q.opts.length, q.opts.at(-1)[1]], [5, 'Jiné – napiš'], q.id);
});

test('e-mail k odpovědi: předvyplněná otázka a odpověď v těle, jen s platnou adresou', () => {
  const url = A.mailto('ahoj@letsi.example', '2027-01-12a', 'krátká otázka', O.mailBody('Co tě sem vrací?', 'Jiné'));
  assert.equal(url, `mailto:ahoj@letsi.example?subject=${encodeURIComponent('Letsi – zpětná vazba (verze 2027-01-12a, obrazovka: krátká otázka)')}&body=${encodeURIComponent('Otázka: Co tě sem vrací?\nOdpověď: Jiné\n\n')}`);
  assert.equal(A.mailto('x', 'v', 's', 'b'), null);
  assert.doesNotMatch(A.mailto('a@b.cz', 'v', 's'), /body=/, 'bez těla jako dřív');
});

test('zapojení: karta na Přehledu (ne při uvítání a vedle souhlasu), tip počká, značka v Další a v panelu, skript v index.html', () => {
  const app = read('public/js/app.js'), html = read('public/index.html'), src = read('public/js/otazky.js');
  assert.match(app, /if \(window\.Otazky\) Otazky\.render\(\$\('#askCard'\), wnFirst \|\| !\$\('#whatsNew'\)\.hidden\);\n  renderDashTip\(\);/);
  assert.match(app, /if \(typeof Otazky !== 'undefined' && Otazky\.pending\(\)\) \{ el\.hidden = true;/);
  assert.match(app, /if \(window\.Otazky\) Otazky\.addToMenu\(m\);/);
  assert.match(html, /<div class="card dash-tip ask-card" id="askCard" hidden><\/div>/);
  assert.match(html, /<script src="js\/plus\.js"><\/script>\n<script src="js\/otazky\.js"><\/script>/);
  // nikdy uprostřed úkolu: během hledání (Flights.busy) ani s kurzorem v poli
  assert.match(src, /busy: busy \|\| typing \|\| searching/);
  assert.match(src, /matches\('input, textarea, select, \[contenteditable\]'\)/);
  // odpověď stejnou cestou jako průzkum ceny: jen Count.hit s pevným názvem, žádný vlastní požadavek na server
  assert.match(src, /if \(window\.Count && !isOther\(e\)\) Count\.hit\(e\);/, "„Jiné“ se nepočítá (strop událostí)");
  assert.doesNotMatch(src, /fetch\(|sendBeacon|XMLHttpRequest/);
  // výzva „Napiš, co ti vadí“ je skrytá, dokud nepřijde platná adresa
  assert.match(src, /<a class="test-fb" id="\$\{id\}" hidden>Napiš, co ti vadí<\/a>/);
  assert.match(src, /if \(href\) \{ a\.href = href; a\.hidden = false; \}/);
  // panel na počítači: jen desktop CSS v @media
  assert.match(read('public/css/desktop.css'), /\.side-test\{/);
  assert.doesNotMatch(read('public/css/atlas.css'), /\.side-test/);
});

test('souhlas být tester: nerozhodnutý dostane kartu, Ano = tester, po Ne znovu nejdřív za 7 dní, po 3. Ne nikdy', () => {
  assert.equal(O.consentDue({}, D1), true, 'nerozhodnutý');
  assert.equal(O.consentDue(null, D1), true, 'poškozený stav = nerozhodnutý');
  const yes = O.decide({ v: 3 }, true, D1);
  assert.deepEqual([yes.t, yes.v, O.consentDue(yes, D1), O.declined(yes)], [true, 3, false, false], 'Ano: zbytek stavu zůstane');
  let st = O.decide({}, false, '2027-01-01');
  assert.deepEqual([st.t, st.tn, st.td], [false, 1, '2027-01-01']);
  assert.equal(O.declined(st), true, 'Ne platí i během čekání');
  assert.equal(O.consentDue(st, '2027-01-07'), false, '6. den ještě ne');
  assert.equal(O.consentDue(st, '2027-01-08'), true, 'za 7 dní znovu');
  st = O.decide(st, false, '2027-01-08');
  assert.deepEqual([st.tn, O.consentDue(st, '2027-01-14'), O.consentDue(st, '2027-01-15')], [2, false, true]);
  st = O.decide(st, false, '2027-01-15');
  assert.equal(st.tn, 3);
  for (const d of ['2027-01-22', '2027-06-01', '2030-01-01']) assert.equal(O.consentDue(st, d), false, `po 3. Ne nikdy (${d})`);
  assert.equal(O.consentDue({ t: false, tn: 1, td: 'x' }, D1), false, 'poškozený den Ne: radši se neptat');
  // rozmyslel si to až napotřetí: Ano kdykoli zapne
  assert.equal(O.decide(O.decide({}, false, D1), true, D2).t, true);
});

test('souhlas: kdo nehledal ani neplánoval, dostane třetí dotaz – den karty se po Ne otázce do MAX_DAYS nepočítá', () => {
  // „Co tě sem vrací?“ od 3. dne; karta souhlasu na jejím místě 3., 10. a 17. den (render: shown() a po Ne decide())
  let st = {};
  const days = ['2027-01-01', '2027-01-02', '2027-01-03', '2027-01-10', '2027-01-17', '2027-01-24'];
  const asked = [];
  for (const d of days) {
    st = O.visit(st, d);
    const id = O.pick(st, {}, d);
    if (!id || !O.consentDue(st, d)) continue;
    st = O.decide(O.shown(st, id, d), false, d, id);
    asked.push([d, id]);
  }
  assert.deepEqual(asked, [['2027-01-03', 'back'], ['2027-01-10', 'back'], ['2027-01-17', 'back']]);
  assert.deepEqual([st.tn, st.n.back], [3, 0]);
  // jen přejitá karta (bez volby) se počítá jako otázka – nevrací se donekonečna
  assert.equal(O.shown({}, 'back', D1).n.back, 1);
  assert.equal(O.decide(O.shown({}, 'back', D1), true, D1, 'back').n.back, 1, 'Ano: otázka se ukáže hned ten den');
});

test('přepínač Být tester: vypnutí = definitivní Ne (už se neptá), zapnutí = tester', () => {
  const off = O.setTester({ v: 5, done: ['found'] }, false);
  assert.deepEqual([off.t, off.tn, off.v, plain(off.done)], [false, 3, 5, ['found']]);
  assert.equal(O.consentDue(off, '2030-01-01'), false);
  assert.equal(O.declined(off), true);
  const on = O.setTester(off, true);
  assert.deepEqual([on.t, O.declined(on), O.consentDue(on, D1)], [true, false, false]);
  assert.equal(O.setTester({ t: false, tn: 1 }, false).tn, 3, 'po 1. Ne vypnutí v Další = už nikdy');
  assert.equal(O.setTester(null, true).t, true);
});

test('karta souhlasu: štítek, otázka, kde se mění, Ano a Ne stejně výrazné, bez emoji', () => {
  const html = O.consentHtml('v Další'), web = O.consentHtml('v menu ☰'), app = O.consentHtml('v O aplikaci a soukromí');
  assert.match(html, /<span class="ask-k">Testovací verze<\/span>/);
  assert.match(html, /<b class="ask-q" id="askQ">Chceš být tester Letsi\?<\/b>/);
  assert.match(html, /nejvýš jednou denně a odpovíš jedním klepnutím\. Změnit to jde kdykoli v Další\./);
  assert.match(web, /Změnit to jde kdykoli v menu ☰\./);
  assert.match(app, /Změnit to jde kdykoli v O aplikaci a soukromí\./);
  assert.match(html, /role="group" aria-labelledby="askQ"/);
  assert.deepEqual([...html.matchAll(/<button type="button" class="fchip" data-tester="(mq_tester_\w+)">([^<]+)<\/button>/g)].map((m) => [m[1], m[2]]),
    [['mq_tester_yes', 'Ano, jsem pro'], ['mq_tester_no', 'Ne, díky']]);
  assert.doesNotMatch(html, /\p{Extended_Pictographic}/u);
  assert.doesNotMatch(html, /askNo|✕/, 'zavřít jde jen volbou – Ne');
});

// count.js a otazky.js spolu se zástupným localStorage (atlas_ask) – Count.ask při Ne nic neukáže
function askWith(atlasAsk) {
  const ls = { atlas_ask: atlasAsk === undefined ? null : JSON.stringify(atlasAsk) };
  const node = () => ({ style: {}, dataset: {}, children: [], setAttribute() {}, append(...x) { this.children.push(...x); }, insertAdjacentElement(p, x) { return x; } });
  const c = { URL, JSON, Math, navigator: { onLine: true }, localStorage: { getItem: (k) => ls[k] ?? null, setItem: (k, v) => { ls[k] = String(v); } } };
  c.window = c;
  c.document = { createElement: node, querySelector: () => null };
  vm.createContext(c);
  vm.runInContext(read('public/js/count.js'), c);
  vm.runInContext(read('public/js/otazky.js'), c);
  return Boolean(c.Count.ask(node(), { id: 'x', q: 'Otázka?', rate: 1, opts: [['mq_x', 'A']] }));
}

test('Count.ask: nerozhodnutý a tester ano; kdo řekl Ne (i během 7 dní) nebo vypnul Být tester, ne', () => {
  assert.equal(askWith(undefined), true, 'nerozhodnutý jako dřív');
  assert.equal(askWith({ v: 2 }), true);
  assert.equal(askWith({ t: true }), true);
  assert.equal(askWith({ t: false, tn: 1, td: D1 }), false);
  assert.equal(askWith(O.setTester({}, false)), false);
});

test('zapojení souhlasu: karta jen místo vybrané otázky, přepínač v Další, Count.ask se ptá otazky.js', () => {
  const app = read('public/js/app.js'), src = read('public/js/otazky.js'), count = read('public/js/count.js');
  assert.match(src, /const consent = Boolean\(id\) && st\.t !== true && consentDue\(st, day\);\n    picked = id && \(st\.t === true \|\| consent\) \? id : null;/);
  assert.match(src, /if \(window\.Count\) Count\.hit\(b\.dataset\.tester\);/);
  assert.match(src, /role="switch" aria-checked="\$\{on\}">\$\{ic\}Být tester <span class="faint">\$\{on \? 'zapnuto' : 'vypnuto'\}<\/span>/);
  // přepnutí schová kartu na Přehledu (i čekající po /api/health – render.tok)
  assert.match(src, /render\.tok = \(render\.tok \|\| 0\) \+ 1; picked = null;\n      const card = document\.querySelector\('#askCard'\);/);
  assert.match(app, /if \(window\.Otazky\) Otazky\.addSwitch\(data\);\n  if \(window\.Count && Count\.consent\)/);
  // aplikace širší než 860 px Další nemá: přepínač i v O aplikaci (nad Pomáhat se zlepšováním) a karta tam odkáže
  assert.match(read('public/js/about.js'), /Otazky\.addSwitch\(document\.querySelector\('#abHelp'\), 'beforebegin'\);/);
  assert.match(src, /\['#moreNav', '#menuBtn'\]\.some\([^\n]+\? 'v Další' : 'v O aplikaci a soukromí'/);
  // „nebudu se ptát“ až po 3. Ne (po 1. a 2. se karta vrátí)
  assert.match(src, /`Dobře, \$\{st\.tn >= NO_MAX \? 'nebudu se ptát' : 'zatím ne'\}\. Zapnout to jde kdykoli \$\{where\(\)\}\\u00a0– Být tester\.`/);
  assert.match(src, /st = decide\(store\.get\(\) \|\| st, yes, day, id\);/);
  // do zařízení jen po volbě: návštěvy jen testerovi, karta z uloženého stavu (ne z paměti s v/vd) a jen po volbě
  assert.match(src, /if \(st\.t === true\) store\.set\(st\);/);
  assert.match(src, /st = shown\(clean\(store\.get\(\)\), id, day\);\n\s*if \(typeof st\.t === 'boolean'\) store\.set\(st\);/);
  assert.match(count, /if \(window\.Otazky && Otazky\.optedOut && Otazky\.optedOut\(\)\) return null;/);
});

// render() se zástupným localStorage a DOM: co se do zařízení (atlas_ask) zapíše před volbou testera a po ní
async function board(atlasAsk, { recent = [], trips = [], trip = null, day = D1 } = {}) {
  const ls = { atlas_ask: atlasAsk === undefined ? null : JSON.stringify(atlasAsk) };
  const writes = [], btns = [{ dataset: { tester: 'mq_tester_yes' } }, { dataset: { tester: 'mq_tester_no' } }];
  const node = () => ({ onclick: null, tabIndex: 0, focus() {} });
  const el = { hidden: true, innerHTML: '', isConnected: true, querySelectorAll: (s) => (s === '[data-tester]' ? btns : []), querySelector: node };
  const c = { JSON, Promise, Date, S: { recent, trips, trip }, todayLocal: () => day, matchMedia: () => ({ matches: false }),
    localStorage: { getItem: (k) => ls[k] ?? null, setItem: (k, v) => { writes.push(k); ls[k] = String(v); } },
    document: { activeElement: null, querySelector: () => null } };
  c.window = c;
  vm.createContext(c);
  vm.runInContext(read('public/js/otazky.js'), c);
  const paint = async () => { c.Otazky.render(el, false); await new Promise((r) => setImmediate(r)); }; // karta až po /api/health (email())
  await paint();
  return { el, writes, again: paint, yes: () => btns[0].onclick(), no: () => btns[1].onclick(), saved: () => (ls.atlas_ask ? JSON.parse(ls.atlas_ask) : null) };
}

test('atlas_ask jen po volbě: nerozhodnutý nezapíše nic (ani počet návštěv), po Ne jen volba s počtem a dnem, tester i návštěvy', async () => {
  const idle = await board(undefined);
  assert.deepEqual(idle.writes, [], 'otevření Přehledu bez volby nic nezapíše');
  const card = await board(undefined, { recent: [{ at: at(D1) }] });
  assert.equal(card.el.hidden, false);
  assert.match(card.el.innerHTML, /Chceš být tester Letsi\?/);
  assert.deepEqual(card.writes, [], 'ani ukázaná karta souhlasu – dokud nevybere, nic');
  card.no();
  const no = card.saved();
  assert.deepEqual([no.t, no.tn, no.td], [false, 1, D1]);
  assert.ok(!('v' in no) && !('vd' in no), `po Ne bez počtu návštěv z paměti: ${JSON.stringify(no)}`);
  // po Ne další návštěvy do zařízení nejdou
  const later = await board(no, { day: D2 });
  assert.deepEqual(later.writes, []);
  // Ano: tester – od teď se pamatují i dny s návštěvou
  const yes = await board(undefined, { recent: [{ at: at(D1) }] });
  yes.yes();
  assert.equal(yes.saved().t, true);
  assert.ok(!('v' in yes.saved()), 'první uložení karty bez v/vd z paměti');
  const tester = await board(yes.saved(), { day: D2 });
  assert.deepEqual([tester.saved().v, tester.saved().vd], [1, D2]);
});

test('nerozhodnutý: karta souhlasu jen v den, kdy hledal nebo plánoval cestu, a nejvýš jednou za načtení stránky', async () => {
  const D0 = '2027-01-11';
  // dřívější hledání (i bez času), dřívější cesta ani počet dní ze staršího atlas_ask kartu nevyvolají
  for (const [ask, o] of [[undefined, { recent: [{}, { at: at(D0, '23') }] }], [undefined, { trips: [{ tripId: at(D0) }], trip: { step: 'summary', created: at(D0) } }],
    [{ v: 5, vd: D0 }, {}]]) assert.equal((await board(ask, o)).el.hidden, true, JSON.stringify(o));
  // dnes hledal: karta; další vykreslení Přehledu na téže stránce už ne
  const b = await board(undefined, { recent: [{ at: at(D1, '00') }, { at: at(D0) }] });
  assert.match(b.el.innerHTML, /Chceš být tester Letsi\?/);
  await b.again();
  assert.equal(b.el.hidden, true, 'nejvýš jednou za načtení stránky');
  assert.deepEqual(b.writes, [], 'nic nového se neukládá');
  // dnes plánoval: průvodce došel do Shrnutí, nebo cesta z průvodce založená dnes (auto a sdílená ne)
  assert.equal((await board(undefined, { trip: { step: 'summary', created: at(D1) } })).el.hidden, false);
  assert.equal((await board(undefined, { trips: [{ tripId: at(D1) }] })).el.hidden, false);
  assert.equal((await board(undefined, { trips: [{ tripId: at(D1), auto: true }, { tripId: at(D1), shared: true }] })).el.hidden, true);
  // tester a po Ne beze změny: podle jakéhokoli dřívějšího hledání a i opakovaně
  const t = await board({ t: true }, { recent: [{}] });
  assert.match(t.el.innerHTML, /Našel jsi, co jsi hledal\?/);
  await t.again();
  assert.equal(t.el.hidden, false);
  const no = await board({ t: false, tn: 1, td: '2027-01-01' }, { recent: [{}] });
  assert.match(no.el.innerHTML, /Chceš být tester Letsi\?/);
  await no.again();
  assert.equal(no.el.hidden, false);
});
