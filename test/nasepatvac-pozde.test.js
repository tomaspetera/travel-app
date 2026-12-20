// Pozdní odpověď našeptávače (plné hledání míst, geokódování) po odchodu z pole, Esc nebo smazání textu nabídku
// znovu neotevře – jinak visí přes formulář a klepnutí do ní vybere místo do opuštěného pole. Skutečná třída
// PlaceInput (flights.js) a wireRouteSearch (trip.js) se zástupným DOM a zpožděnými odpověďmi.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';

const read = (f) => readFileSync(new URL(`../public/${f}`, import.meta.url), 'utf8');
const FL = read('js/flights.js'), TR = read('js/trip.js');
const fn = (src, name) => src.match(new RegExp(`^ {2}function ${name}\\([^\\n]*\\) \\{\\n[\\s\\S]*?^ {2}\\}$`, 'm'))[0];
const cls = (src, name) => src.match(new RegExp(`^ {2}class ${name} \\{\\n[\\s\\S]*?^ {2}\\}$`, 'm'))[0];
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// zástupný prvek: posluchače, atributy, value
function node(extra = {}) {
  const on = {}, attrs = {};
  return {
    on, attrs, value: '', hidden: false, innerHTML: '',
    addEventListener(t, f) { (on[t] ||= []).push(f); },
    fire(t, e = {}) { (on[t] || []).forEach((f) => f(e)); },
    setAttribute(k, v) { attrs[k] = v; }, removeAttribute(k) { delete attrs[k]; },
    classList: { add() {} }, focus() {}, blur() {},
    ...extra,
  };
}

// Odkud/Kam: rychlý náhled z vlastních dat za 10 ms, plné hledání za 400 ms (obojí se dá přerušit)
function placeInput() {
  const doc = { activeElement: null };
  const input = node(), dd = node({ hidden: true }), chips = node();
  const el = node();
  const c = vm.createContext({
    document: doc, window: {}, S: {}, esc: (s) => String(s), ikona: () => '', say() {}, toast() {}, Count: null,
    $: (s) => ({ '.pi-chips': chips, '.pi-input': input, '.pi-dd': dd })[s], $$: () => [],
    setTimeout, clearTimeout, AbortController,
  });
  vm.runInContext(`let piSeq = 0; ${FL.match(/^ {2}const debounce = [^\n]*$/m)[0]}\n${cls(FL, 'PlaceInput')}; this.PlaceInput = PlaceInput;`, c);
  const P = c.PlaceInput;
  P.prototype.render = () => {};
  P.prototype.lookup = (q, signal, remote = true) => new Promise((res, rej) => {
    const t = setTimeout(() => res({ hit: null, items: [{ id: q, label: q, type: 'city' }] }), remote ? 400 : 10);
    signal.addEventListener('abort', () => { clearTimeout(t); rej(Object.assign(new Error('abort'), { name: 'AbortError' })); });
  });
  const pi = new P(el, { placeholder: '' });
  const type = (v) => { doc.activeElement = input; input.value = v; input.fire('input'); };
  return { pi, input, dd, doc, type };
}

test('Odkud/Kam: po odchodu z pole pozdní odpověď nabídku znovu neotevře', async () => {
  const { dd, doc, input, type } = placeInput();
  type('Brno');
  await wait(200); // náhled z vlastních dat už je otevřený
  assert.equal(dd.hidden, false);
  doc.activeElement = {}; input.fire('blur'); // klepnutí do Kam
  await wait(500);
  assert.equal(dd.hidden, true);
  assert.equal(input.attrs['aria-expanded'], 'false');
});

test('Odkud/Kam: po Esc pozdní odpověď nabídku znovu neotevře', async () => {
  const { dd, input, type } = placeInput();
  type('Brno');
  await wait(200);
  input.fire('keydown', { key: 'Escape' });
  assert.equal(dd.hidden, true);
  await wait(500);
  assert.equal(dd.hidden, true);
});

test('Odkud/Kam: v poli se odpověď dál ukáže (náhled i plné hledání)', async () => {
  const { pi, dd, type } = placeInput();
  type('Brno');
  await wait(600);
  assert.equal(dd.hidden, false);
  assert.deepEqual(pi.sugs.map((s) => s.id), ['Brno']);
});

// Průvodce → Trasa → Přidat místo do trasy: api/geocode odpoví za 400 ms místem pojmenovaným podle dotazu
function routeSearch() {
  const doc = { activeElement: null }, added = [];
  const q = node(), dd = node({ hidden: true });
  let opts = [];
  const c = vm.createContext({
    document: doc, window: {}, esc: (s) => String(s), enc: encodeURIComponent, T: () => ({ dest: { cc: 'IT' } }),
    $: (s) => ({ '#rtQ': q, '#rtDd': dd })[s],
    $$: () => (opts = [...dd.innerHTML.matchAll(/data-i="(\d+)"/g)].map((m) => ({ dataset: { i: m[1] } }))),
    addBase: (b) => added.push(b), setTimeout, clearTimeout, AbortController,
    fetch: (url, { signal }) => new Promise((res, rej) => {
      const label = new URL(url, 'http://x/').searchParams.get('q');
      const t = setTimeout(() => res({ json: async () => ({ items: [{ label, lat: 45.44, lon: 12.33 }] }) }), 400);
      signal.addEventListener('abort', () => { clearTimeout(t); rej(Object.assign(new Error('abort'), { name: 'AbortError' })); });
    }),
  });
  vm.runInContext(`${fn(TR, 'wireRouteSearch')}; wireRouteSearch();`, c);
  const type = (v) => { doc.activeElement = q; q.value = v; q.oninput(); };
  const tap = (i) => opts[i].onmousedown({ preventDefault() {} });
  return { q, dd, doc, type, tap, added };
}

test('Trasa: po odchodu z pole pozdní odpověď nabídku neotevře', async () => {
  const { q, dd, doc, type } = routeSearch();
  type('Benátky');
  await wait(300); // dotaz běží
  doc.activeElement = {}; q.onblur();
  await wait(500);
  assert.equal(dd.hidden, true);
});

test('Trasa: po Esc a po smazání textu pozdní odpověď nabídku neotevře', async () => {
  const a = routeSearch();
  a.type('Benátky');
  await wait(300);
  a.q.onkeydown({ key: 'Escape' });
  await wait(500);
  assert.equal(a.dd.hidden, true);
  const b = routeSearch();
  b.type('Benátky');
  await wait(300);
  b.type('');
  await wait(500);
  assert.equal(b.dd.hidden, true);
});

test('Trasa: v poli se odpověď ukáže', async () => {
  const { dd, type } = routeSearch();
  type('Benátky');
  await wait(700);
  assert.equal(dd.hidden, false);
  assert.match(dd.innerHTML, /Benátky/);
});

test('Trasa: odpověď ke starému textu nezmění, co klepnutí na viditelný řádek přidá', async () => {
  const { dd, type, tap, added } = routeSearch();
  type('Ben');
  await wait(700); // nabídka ukazuje „Ben“
  type('Bená');
  await wait(450); // dotaz „Bená“ běží
  type('Benát');
  await wait(250); // odpověď „Bená“ dorazí, dotaz „Benát“ ještě neskončil
  assert.match(dd.innerHTML, /<b>Ben</);
  tap(0);
  assert.equal(added[0].name, 'Ben');
});
