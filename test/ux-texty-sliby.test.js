// UX kontrola U22 (texty-sliby): texty nesmí slibovat víc, než aplikace v „čistém režimu“ (jen orientační ceny
// z mezipaměti Aviasales, žádná upozornění na telefon) umí – hlídání ceny, úprava cesty, 📌 Odložit, Letsi Plus,
// řádek po hledání a tipy. Kde se pravda liší podle režimu, vybírá text malá čistá funkce. Na konci hlídá pravidla
// textů Letsi (bez minulého času s rodem, spisovně) ve všech souborech s texty pro uživatele.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import vm from 'node:vm';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const fl = read('public/js/flights.js'), app = read('public/js/app.js'), data = read('public/js/data.js'), html = read('public/index.html');
const plural = (n, one, few, many) => `${n} ${n === 1 ? one : n >= 2 && n <= 4 ? few : many}`;

/** Úsek zdroje mezi dvěma značkami (včetně první). */
function cut(src, from, to) {
  const a = src.indexOf(from), b = src.indexOf(to, a + 1);
  assert.ok(a >= 0 && b > a, `úsek „${from}“`);
  return src.slice(a, b);
}
const flSrc = cut(fl, '  // Uživatel čte „orientační“', '  /* ---------- živé ověření cen z mezipaměti');
const F = (health) => new Function('health', 'esc', 'SearchHelp', 'plural', `${flSrc}; return { cacheOnly, doneHead };`)(health, String, {}, plural);
const hp = (on) => ({ providers: [['ryanair', 'live'], ['wizzair', 'live'], ['kiwi', 'live'], ['travelpayouts', 'cached'], ['xotelo', 'stays'], ['demo-air', 'demo']].map(([id, kind]) => ({ id, kind, enabled: on.includes(id) })) });
const CLEAN = hp(['travelpayouts', 'xotelo']), ALL = hp(['ryanair', 'wizzair', 'kiwi', 'travelpayouts']), DEMO = hp(['demo-air']);

test('řádek po hledání: v čistém režimu stáří dat místo „Prohledáno … – hned“, se živými zdroji jako dřív', () => {
  const clean = F(CLEAN), all = F(ALL);
  assert.equal(clean.cacheOnly(), true);
  assert.equal(all.cacheOnly(), false);
  assert.equal(F(DEMO).cacheOnly(), false, 'ukázková data nejsou „z posledních 48 h“');
  assert.equal(F(null).cacheOnly(), false, 'bez /api/health jako dřív');
  assert.equal(F(hp([])).cacheOnly(), false, 'nic zapnuté – nic netvrdit');
  assert.equal(clean.doneHead(5, false, 0), 'Ceny z posledních 48 h · 5 letišť');
  assert.equal(clean.doneHead(3, true, 4200), 'Ceny z posledních 48 h · 3 lety');
  assert.equal(all.doneHead(5, false, 0), 'Prohledáno 5 letišť – hned');
  assert.equal(all.doneHead(1, false, 5700), 'Prohledáno 1 letiště za 5,7 s');
  assert.equal(F(null).doneHead(2, true, 1234), 'Prohledáno 2 lety za 1,2 s');
  assert.match(fl, /const head = res \? \(SearchHelp\.allDown\(res\.providers\) \? 'Ceny se nepodařilo načíst' : doneHead\(multi \? res\.legs\.length : res\.origins\.length, multi, res\.stats\.ms\)\)/);
});

test('hlídání ceny: cílová cena „Upozornit pod“ jen s povolenými upozorněními v prohlížeči, jinak „Zvýraznit pod“', () => {
  const ctx = { window: {} };
  vm.runInNewContext(read('public/js/alerts.js'), ctx);
  const A = ctx.window.Alerts;
  assert.equal(A.targetLbl('granted'), 'Upozornit pod');
  for (const st of ['phone', 'default', 'denied', 'unsupported', undefined]) assert.equal(A.targetLbl(st), 'Zvýraznit pod', String(st));
  assert.match(fl, /<label class="w-target">\$\{Alerts\.targetLbl\(notifOk\(\)\)\} <input/);
  assert.doesNotMatch(fl, /Upozornit pod/);
  // hláška po zadání cílové ceny: upozornění slibuje jen s povolenými upozorněními v prohlížeči (na telefonu nikdy)
  assert.equal(A.targetToast('granted', false, '2 000 Kč'), 'Upozorním, až bude cena 2 000 Kč nebo méně');
  assert.equal(A.targetToast('granted', true, '1 800 Kč'), 'Už teď stojí 1 800 Kč – ozvu se, až cena ještě klesne');
  for (const st of ['phone', 'default', 'denied', 'unsupported', undefined]) {
    assert.equal(A.targetToast(st, false, '2 000 Kč'), 'Až bude cena 2 000 Kč nebo méně, uvidíš to na Přehledu', String(st));
    assert.equal(A.targetToast(st, true, '1 800 Kč'), 'Už teď stojí 1 800 Kč – další zlevnění uvidíš na Přehledu', String(st));
  }
  assert.match(fl, /toast\(!w\.target \? 'Cílová cena zrušena' : Alerts\.targetToast\(notifOk\(\), met, czk\(met \? cur : w\.target\)\)\);/);
  assert.doesNotMatch(fl, /`Upozorním, až|ozvu se, až cena ještě klesne`/);
});

test('hlídání ceny: texty podle toho, jak kontrola opravdu běží (po otevření aplikace, nejvýš jednou za 6 h)', () => {
  for (const [name, s] of [['flights.js', fl], ['data.js', data], ['index.html', html]]) {
    assert.doesNotMatch(s, /dokud máš (aplikaci|stránku) otevřenou/, name);
    assert.doesNotMatch(s, /každých 6 h/, name);
  }
  assert.match(fl, /'Hlídám\. Cenu zkontroluji, když Letsi otevřeš, a zlevnění uvidíš na Přehledu\.'/);
  assert.match(fl, /`Hlídám\. Cenu zkontroluji, když Letsi otevřeš – termín se posouvá s časem/);
  // pravidla textů Letsi (docs/identita/texty-letsi.md): spisovně „kontroluji“, bez rodu u názvu („samo“, „otevřené“)
  // ani u první osoby v minulém čase („jsem nekontroloval“)
  for (const [name, s] of [['flights.js', fl], ['index.html', html]]) {
    assert.doesNotMatch(s, /kontroluju/, name);
    assert.doesNotMatch(s, /kontroluji samo|máš Letsi otevřen|jsem nekontroloval/, name);
  }
  assert.match(data, /'Hlídej cenu','Tlačítkem Hlídat cenu ulož hledání a na Přehledu mu nastav cílovou cenu\. Zkontroluji ho, když Letsi otevřeš \(nejvýš jednou za 6 h\), a zvýrazním, když cena klesne\.'\]/);
  // rada k dálkovým letům na webu i v aplikaci: první osoba jako ostatní texty hlídání
  assert.match(html, /hledání si ulož tlačítkem ♡ Hlídat cenu – cenu zkontroluji, když Letsi otevřeš, a na Přehledu ukážu, když klesne\.<\/li>/);
  // ♡ ve sbaleném formuláři vypadalo jako „oblíbené“ – ikona hlídání s textem
  assert.match(fl, /id="ssWatch" aria-label="Hlídat cenu">\$\{ikona\('hlidam'\)\} Hlídat<\/button>/);
  assert.match(fl, /w\.innerHTML = `\$\{ikona\('hlidam'\)\} \$\{on \? 'Hlídáš' : 'Hlídat'\}`;/);
  // tip na Přehledu jmenuje tlačítko nad výsledky tak, jak se opravdu jmenuje (ne „♡ Hlídat cenu“ – to je pod sbaleným formulářem)
  assert.match(app, /h: 'Hlídání ceny', t: 'nad výsledky hledání klepni na Hlídat – tady/);
  // tip neslibuje skládání kombinací Ryanair/Wizz (v čistém režimu je jen Aviasales)
  assert.doesNotMatch(data, /Letsi skládá i takové kombinace/);
});

test('úprava cesty: cesta s letem z výsledků jen „Upravit název“, vlastní cesta „Upravit název a termín“', () => {
  const m = app.match(/^const tripEditLbl = .*$/m);
  assert.ok(m, 'tripEditLbl v app.js');
  const tripEditLbl = new Function(`${app.match(/^const ownWiz = .*$/m)[0]}\n${m[0]}; return tripEditLbl;`)();
  assert.equal(tripEditLbl({ wizard: true }), 'Upravit název');
  assert.equal(tripEditLbl({ name: 'Řím' }), 'Upravit název a termín');
  assert.match(app, /id="tripEdit">\$\{ikona\('upravit'\)\} \$\{tripEditLbl\(t\)\}<\/button>/);
  // editTrip pole termínu u cesty z průvodce opravdu nemá (stejná podmínka)
  assert.match(app, /const own = ownWiz\(t\), fixed = Boolean\(t\.wizard\) && !own;/);
});

test('📌 Odložit: hláška pojmenuje skutečné místo a tlačítkem Zobrazit otevře Porovnat', () => {
  assert.match(fl, /– najdeš i na Přehledu v Odložených nabídkách` : `Odebráno z odložených: \$\{rec\.dest\.label\}`, '', x\.on \? 4000 : 2600, x\.on \? \{ label: 'Zobrazit', run: \(\) => openPins\(\) \} : null\);/);
  assert.doesNotMatch(fl, /porovnáš v „📌 Odložené/);
});

test('Letsi Plus: „žije z příspěvků“ jen s tlačítkem 💛 Podpořit Letsi, jinak neutrální věta', () => {
  const ctx = { window: {} };
  ctx.window.window = ctx.window;
  vm.runInNewContext(read('public/js/about.js'), ctx);
  ctx.About = ctx.window.About;
  vm.runInNewContext(read('public/js/plus.js'), ctx);
  const P = ctx.window.Plus, pay = { url: 'https://buy.stripe.com/test_abcd1234' };
  assert.equal(P.livesTxt(null), 'Letsi je zatím zdarma a pořadí výsledků si nikdo nekoupí.');
  assert.equal(P.livesTxt({ support: { url: 'https://example.com/pay' } }), 'Letsi je zatím zdarma a pořadí výsledků si nikdo nekoupí.', 'jen platební odkaz Stripe (About.okPay)');
  assert.equal(P.livesTxt({ support: pay }), 'Z čeho Letsi žije: z dobrovolných příspěvků (💛 Podpořit Letsi v O aplikaci), později i z předplatného Plus. Pořadí výsledků si nikdo nekoupí.');
  assert.equal(P.livesTxt({ affiliate: true, support: pay }), 'Z čeho Letsi žije: z provizí partnerů (takové odkazy jsou označené jako „partnerský odkaz“) a z dobrovolných příspěvků (💛 Podpořit Letsi v O aplikaci), později i z předplatného Plus. Pořadí výsledků si nikdo nekoupí.');
  // cena Plus se ukáže až po odpovědi na otázku o ceně (priceNote – test/ux-plus-cena.test.js), stránka ji neukazuje
  assert.doesNotMatch(P.pageHtml(), /<p class="plus-small">Plus: /);
});

// Pravidla textů Letsi (docs/identita/texty-letsi.md, Hlas Letsi a Gramatika názvu): Letsi mluví v přítomném nebo
// budoucím čase, nebo neosobně („hledám“, „nic se nenašlo“), ne v minulém čase s rodem („jsem nenašel“, „smazal jsem“),
// a spisovně („kontroluji“, „žiji“, ne „kontroluju“). Hranice slova lookaroundem – \b v JS zná jen ASCII („neověřuju“).
// \s zná i nezlomitelnou mezeru a zalomení řádku v template literalu; mezi „jsem“ a příčestím nejvýš 3 slova
// (víc už chytá slovník smart.js).
const L = '\\p{L}', S = '\\s+', W = `(?:${S}[${L}\\d]+){0,3}${S}`;
const TEXT_RULES = [
  ['spisovně -ji, ne -ju', new RegExp(`(?<!${L})${L}+[uiyě]ju(?!${L})`, 'gu')],
  ['bez rodu: „jsem …l“', new RegExp(`(?<!${L})jsem${W}${L}+l[ao]?(?!${L})`, 'giu')],
  ['bez rodu: „…l jsem“', new RegExp(`(?<!${L})${L}+l[ao]?${S}jsem(?!${L})`, 'giu')],
  ['bez rodu: „jsme/bych …l“', new RegExp(`(?<!${L})(?:jsme|(?:a|kdy)?bych(?:om)?)${W}${L}+l[aiyo]?(?!${L})`, 'giu')],
  ['bez rodu: „…l bych/jsme“', new RegExp(`(?<!${L})${L}+l[aiyo]?${S}(?:bych|bychom|jsme)(?!${L})`, 'giu')],
  ['bez rodu: „rád/ráda“', new RegExp(`(?<!${L})ráda?(?!${L})`, 'giu')],
];
// Hlas uživatele – věty, které říká nebo vybírá on, ne Letsi: [soubor, přesný text, proč]
const USER_VOICE = [
  ['public/js/app.js', 'Moje mapa – kde jsem byl/a', 'nadpis mapy za uživatele, oba rody'],
  ['public/index.html', 'Moje mapa – kde jsem byl/a', 'totéž na webu'],
  ['public/js/otazky.js', 'Plánuju konkrétní cestu', 'odpověď, kterou uživatel vybírá'],
  ['public/js/statistiky.js', 'Plánuju konkrétní cestu', 'tatáž odpověď v přehledu odpovědí'],
  ['server/lib/obsah.js', 'Potřebuju ${kam} pas?', 'otázka uživatele v častých dotazech'],
  ['server/lib/obsah.js', 'Jaký doklad potřebuju ${kam}?', 'otázka uživatele v častých dotazech'],
  ['public/js/smart.js', 'potrebuju potrebujeme', 'slova z dotazu uživatele pro rozbor věty, ne text'],
];

test('pravidla textů Letsi: v textech pro uživatele žádné „-uju“, „jsem …l“ ani „…l jsem“ (hlas uživatele jen výslovně)', () => {
  const ls = (dir, re = /\.js$/) => readdirSync(new URL(`../${dir}/`, import.meta.url)).filter((f) => re.test(f)).map((f) => `${dir}/${f}`);
  const files = [...ls('public/js'), 'public/index.html', 'public/statistiky.html', 'public/sw.js', 'public/manifest.webmanifest',
    'server/index.js', 'server/brand.js', ...ls('server/lib'), ...ls('server/providers'), ...ls('server/providers/stays'),
    ...ls('public/data', /\.json$/), ...ls('data', /^(?!(places|airports)\.json$).+\.json$/)]; // názvy míst a letišť (OurAirports: „Videm pri Ptuju“, „Biju Patnaik“), ne věty
  assert.ok(files.length > 100, `${files.length} souborů`);
  // Komentáře pryč (vývojář v nich mluví za sebe) jako v nazev-letsi.test.js: komentář jen po mezeře, začátku řádku
  // nebo závorce, ať „https://“ a „image/*“ v řetězcích zůstanou textem. \u00a0 a &nbsp; jako mezera.
  const noComments = (src) => src.replace(/<!--[\s\S]*?-->/g, '').replace(/(^|[\s;{}(),])\/\*[\s\S]*?\*\//gm, '$1')
    .replace(/(^|[\s;{}(),])\/\/.*$/gm, '$1').replace(/\\u00a0|\\xa0|&nbsp;|&#160;|&#xa0;/gi, ' ');
  // Dvě podoby: vložená hodnota ${…} jako jedno slovo („jsem ${den} nic nenašel“) a beze změny – text v ternáru
  // (${a ? 'jsem nenašel' : ''}) a „nenašel${…}“ by sbalení schovalo.
  const visible = (src) => {
    let s = noComments(src);
    while (/\$\{[^{}]*\}/.test(s)) s = s.replace(/\$\{[^{}]*\}/g, 'X');
    return s;
  };
  const found = [];
  for (const f of files) {
    let s = read(f);
    for (const [vf, txt] of USER_VOICE) {
      if (vf !== f) continue;
      assert.ok(s.includes(txt), `výjimka ${f}: „${txt}“ v souboru už není – smaž ji z USER_VOICE`);
      s = s.split(txt).join('');
    }
    for (const v of [visible(s), noComments(s)]) {
      for (const [rule, re] of TEXT_RULES) for (const m of v.matchAll(re)) found.push(`${f}: ${rule}: …${v.slice(Math.max(0, m.index - 40), m.index + m[0].length + 20)}…`);
    }
  }
  assert.deepEqual(found, [], 'přepiš podle docs/identita/texty-letsi.md (přítomný čas nebo neosobně, spisovně), hlas uživatele patří do USER_VOICE');
});

test('Lety: čip „jen nové země“ skloňuje (1 zemi, 2 země, 5 zemí) a tip ESTA má čárku před „i když“', () => {
  assert.match(fl, /máš tam \$\{plural\(\(S\.visited \|\| \[\]\)\.length, 'zemi', 'země', 'zemí'\)\}/);
  assert.match(html, /\(obě, i když tam jen přestupuješ\)/);
});
