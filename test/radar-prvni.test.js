// Kam letět levně při první návštěvě: bez uloženého domova radar ukáže výchozí Prahu a okolí (flights.js homeNow) –
// karty hned, „Zatím z Prahy – změnit“, domov se neuloží. Dotaz je pro všechny nové návštěvníky tentýž, takže
// druhý a další ho dostanou ze sdílené mezipaměti serveru (searchKeys, _recentSearches) bez nového hledání.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { ymdPlus } from './helpers.js';

process.env.ATLAS_MOCK = '1';
const { createServer, searchKeys } = await import('../server/index.js');
const { mockProviders } = await import('../server/providers/mock.js');

const FL = readFileSync(new URL('../public/js/flights.js', import.meta.url), 'utf8');
const SH = readFileSync(new URL('../public/js/searchhelp.js', import.meta.url), 'utf8');
const fn = (name) => FL.match(new RegExp(`^ {2}(?:async )?function ${name}\\([^\\n]*\\) \\{\\n[\\s\\S]*?^ {2}\\}$`, 'm'))[0];
const line = (start) => FL.split('\n').find((l) => l.startsWith(start));
const helpers = () => { const c = { window: {} }; vm.runInNewContext(SH, c); return c.window.SearchHelp; };

/** renderRadar se zástupným DOM; radarSearch jen zapíše dotaz (žádná síť) a vrátí prázdný výsledek. web = app.js webNow(). */
async function render(home, web = false) {
  const els = {};
  const el = (s) => (els[s] ||= { hidden: true, innerHTML: '', textContent: '', style: {}, onclick: null });
  const st = { searched: [], setup: [], painted: 0 };
  const c = vm.createContext({
    S: { home, radarMode: 'all', radar: null, recent: [] }, SearchHelp: helpers(), $: el, $$: () => [], esc: (s) => String(s),
    today: () => ymdPlus(0), webNow: () => web, doGen: (s) => ({ Praha: 'Prahy', Brno: 'Brna' })[s] || null, paintLw: () => {}, kbClick: () => {}, overloadNow: () => null,
    renderNews: () => {}, radarEmpty: () => { st.painted++; }, paintRadar: () => { st.painted++; }, radarFail: () => {}, save: () => {},
    radarSetup: (edit) => st.setup.push(edit), radarSearch: async (q, key) => { st.searched.push(q.payload); return { key, at: Date.now(), items: [] }; },
  });
  vm.runInContext(`let radarWant = null, radarLast = null; const radarJobs = {};
    ${line('  const radarKey = ')}\n${line('  const radarAdults = ')}\n${line('  const radarHome = ')}\n${line('  const homeNow = ')}\n${line('  const radarCached = ')}
    ${fn('radarWebH')}\n${fn('renderRadar')}\nthis.renderRadar = renderRadar; this.radarHome = radarHome;`, c);
  await c.renderRadar();
  return { c, el, st };
}

test('bez domova: radar hledá z Prahy a okolí (jako čip Praha), nadpis „Zatím z Prahy – změnit“, domov se neuloží', async () => {
  const { c, el, st } = await render(null);
  const praha = helpers().homeOf('Praha');
  assert.equal(st.searched.length, 1, 'hledá hned, bez výběru domova');
  assert.deepEqual(st.setup, [], '„Odkud obvykle létáš?“ se neotevře');
  const p = st.searched[0];
  assert.deepEqual([[...p.from], p.radiusKm, p.adults], [['geo:50.0880,14.4208|Praha'], 150, 2]);
  // stejný dotaz jako po klepnutí na čip Praha → sdílí uložený výsledek v telefonu i na serveru
  assert.equal(JSON.stringify(p), JSON.stringify(helpers().radarQuery('all', { ...praha, own: undefined }, ymdPlus(0)).payload));
  assert.equal(c.S.home, null, 'výchozí domov se neukládá');
  assert.equal(el('#radarHead').hidden, false);
  const sub = el('#radarSub').innerHTML;
  assert.match(sub, /^Zatím z Prahy – <button type="button" class="linkbtn" id="radarHome">změnit<\/button> · zpáteční 2–7 nocí · příštích 6\u00a0týdnů/);
  assert.doesNotMatch(sub, /Praha \+150 km/);
  assert.equal(el('#radarWebH').textContent, 'Kam teď levně z Prahy a okolí');
  // na webu Prahu říká nadpis – pod ním ne podruhé
  const web = (await render(null, true)).el('#radarSub').innerHTML;
  assert.match(web, /^Zatím výchozí místo – <button[^>]+id="radarHome">změnit<\/button> · zpáteční/);
  assert.doesNotMatch(web, /Prah/);
  // změnit = „Odkud obvykle létáš?“ (edit – se Zrušit, které vrátí výchozí Prahu)
  el('#radarHome').onclick();
  assert.deepEqual(st.setup, [true]);
  assert.equal(st.painted, 1, 'výsledek se vykreslí (prázdný jako prázdný stav)');
});

test('s vlastním domovem beze změny: hledá z něj, nadpis bez „Zatím“', async () => {
  const brno = { from: [{ id: 'ap:BRQ', label: 'Brno' }], radius: 200, adults: 1 };
  const { el, st } = await render(brno);
  assert.deepEqual([[...st.searched[0].from], st.searched[0].radiusKm, st.searched[0].adults], [['ap:BRQ'], 200, 1]);
  assert.match(el('#radarSub').innerHTML, /^Brno \+200 km · zpáteční 2–7 nocí · příštích 6\u00a0týdnů <button[^>]+id="radarHome">změnit<\/button>/);
  assert.equal(el('#radarWebH').textContent, 'Kam teď levně z Brna a okolí');
});

test('výsledek výchozí Prahy se uloží jako radar (návrat do aplikace nehledá znovu)', () => {
  // uložení hlídá jen „dotaz se mezitím nezměnil“, ne uložený domov
  assert.match(fn('radarSearch'), /\n {6}if \(radarKey\(SearchHelp\.radarQuery\(q\.mode, radarHome\(\), today\(\), q\.lw \? q\.lw\.start : S\.radarHoliday\)\) !== key\) return r;/);
  assert.doesNotMatch(fn('radarSearch'), /S\.home/);
  // návrat do aplikace: zastaralý radar se obnoví i bez uloženého domova
  assert.match(FL, /if \(document\.hidden \|\| !document\.querySelector\('#view-dashboard\.active'\) \|\| \$\('#radarGo'\)\) return;/);
  // Od minula a novinky jen z vlastního domova (změny „z Prahy“ by nováčka mátly)
  assert.match(fn('radarNow'), /if \(!S\.home\?\.from\?\.length\) return null;/);
  assert.match(fn('renderNews'), /const q = S\.home\?\.from\?\.length \? SearchHelp\.radarQuery/);
});

/**
 * Proklik z radaru (karta → Všechny termíny = radarGo; prázdný stav → Kamkoliv do … a Větší okruh = radarEmpty) se
 * skutečným řádkem startSearch, který ukládá domov, a čipem domova (updateHomeChip); formulář jako objekt (setForm/getForm).
 */
function proklik(home) {
  const els = {};
  const el = (s) => (els[s] ||= { onclick: null, innerHTML: '' });
  const st = { form: null, setup: [] };
  const c = vm.createContext({
    S: { home, form: {} }, SearchHelp: helpers(), $: el, $$: () => [], esc: (s) => String(s), today: () => ymdPlus(0),
    go: () => {}, defaultForm: () => ({ radius: 200, adults: 2 }), prefsOf: () => ({}), flag: () => '', radarPax: (n) => ({ adults: n }),
    setForm: (f) => { st.form = f; }, getForm: () => st.form, save: () => {}, fromInput: { get items() { return st.form ? st.form.from : []; } },
    ikona: () => '', paintHomeAsk: () => {}, heroSubs: () => {},
    provOn: (h, p) => p === 'travelpayouts', health: {}, radarEmptyTxt: () => '', radarSetup: (...a) => st.setup.push(a),
  });
  vm.runInContext(`${line('  let fromDflt')}\n${line('  const homeNow = ')}\n${line('  const radarFrom = ')}
    function startSearch() { const f = getForm();\n${line('    S.form = f; if (')}\n}
    ${fn('updateHomeChip')}\n${fn('radarGo')}\n${fn('radarEmpty')}\nthis.radarGo = radarGo; this.radarEmpty = radarEmpty; this.startSearch = startSearch;`, c);
  return { c, el, st };
}
const ids = (a) => Array.from(a, (x) => x.id);

test('proklik z výchozí Prahy (karta → Všechny termíny, Kamkoliv do …) domov neuloží; Odkud vybrané člověkem ano', () => {
  const q = { mode: 'all', form: { trip: 'return' }, payload: { adults: 2 } };
  const t = proklik(null);
  t.c.radarGo({ id: 'ap:BCN', label: 'Barcelona', cc: 'ES' }, q);
  assert.deepEqual(ids(t.st.form.from), ['geo:50.0880,14.4208|Praha'], 'hledá z výchozí Prahy');
  assert.equal(t.c.S.home, null, 'domov zůstane prázdný – čipy pod Odkud zůstanou');
  assert.equal(t.el('#homeChip').innerHTML, ' Nastavit domov', 'čip domova Prahu z Odkud neukáže');
  t.c.startSearch(); // ↻ Zkusit znovu, filtr nebo jiné datum – pořád z výchozí Prahy
  assert.equal(t.c.S.home, null);
  t.c.radarEmpty(q, '');
  t.el('#radarLonger').onclick();
  assert.deepEqual([ids(t.st.form.from), t.st.form.to.length, t.c.S.home], [['geo:50.0880,14.4208|Praha'], 0, null]);
  t.el('#radarWider').onclick();
  assert.deepEqual(t.st.setup, [[true, true]], 'Větší okruh: okno s předvyplněnou Prahou (radarSetup wider)');
  // Odkud, které člověk vybral sám: první hledání z něj je domov jako dřív
  t.st.form = { ...t.st.form, from: [{ id: 'ap:BRQ', label: 'Brno' }] };
  t.c.startSearch();
  assert.deepEqual([ids(t.c.S.home.from), t.c.S.home.radius, t.c.S.home.adults], [['ap:BRQ'], 200, 2]);
  assert.match(t.el('#homeChip').innerHTML, /^ Brno <span>\+200 km<\/span>$/);
  // s vlastním domovem proklik hledá z něj a domov se nemění
  const brno = { from: [{ id: 'ap:BRQ', label: 'Brno' }], radius: 300, adults: 1 };
  const h = proklik(brno);
  h.c.radarGo({ id: 'ap:BCN', label: 'Barcelona', cc: 'ES' }, q);
  assert.deepEqual([ids(h.st.form.from), h.c.S.home], [['ap:BRQ'], brno]);
});

// „změnit“ a „Větší okruh“ bez domova (předvyplnění, text okna, fokus): test/ux-prehled.test.js homeSetup

// Server v DEMO: první návštěvy z různých adres – jedno hledání, ostatní hotový výsledek ze sdílené mezipaměti
let server;
let base;
before(async () => {
  server = createServer();
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());

test('server: výchozí radar Prahy pro nové návštěvníky z různých adres se počítá jednou, další ho mají hned z mezipaměti', async () => {
  const SearchHelp = helpers();
  // přesně tělo z aplikace: radarQuery(výchozí domov) + radar a noPartial z runSearch
  const body = { ...SearchHelp.radarQuery('all', { ...SearchHelp.homeOf('Praha'), own: undefined }, ymdPlus(0)).payload, noPartial: true, radar: true };
  const post = (ip) => fetch(`${base}/api/search`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-forwarded-for': ip }, body: JSON.stringify(body) });
  const lines = async (r) => (await r.text()).trim().split('\n').map((l) => JSON.parse(l));
  const health = async () => (await (await fetch(`${base}/api/health`)).json()).searches;
  let calls = 0;
  const orig = mockProviders.map((p) => p.daily);
  mockProviders.forEach((p, i) => { p.daily = (...a) => { calls++; return orig[i].apply(p, a); }; });
  try {
    const h0 = await health();
    const first = await lines(await post('10.77.0.1'));
    assert.equal(first.at(-1).type, 'result');
    assert.ok(first.at(-1).result.groups.length > 0, 'karty pro první návštěvu');
    const once = calls;
    assert.ok(once > 0, 'první návštěva se zeptala zdrojů');
    for (const ip of ['10.77.0.2', '10.77.0.3', '10.77.0.4']) {
      const ls = await lines(await post(ip));
      assert.equal(ls.length, 1, 'rovnou hotový výsledek, bez průběhu hledání');
      assert.deepEqual(ls[0].result, first.at(-1).result);
    }
    assert.equal(calls, once, 'další návštěvy zdroje nezatíží');
    assert.equal((await health()).readyHits - h0.readyHits, 3);
    // klíč mezipaměti nemá nic z návštěvníka – jen dotaz a dnešní den
    assert.equal(searchKeys(JSON.parse(JSON.stringify(body))).recent, searchKeys(body).recent);
  } finally {
    mockProviders.forEach((p, i) => { p.daily = orig[i]; });
  }
});
