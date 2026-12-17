// Živý radar na přehledu: dotaz z aplikace (SearchHelp.radarQuery v public/js/searchhelp.js) proti serveru v DEMO
// režimu. Vlastní server – v test/server.test.js je limit hledání za 10 minut už skoro vyčerpaný.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { ymdPlus } from './helpers.js';

process.env.ATLAS_MOCK = '1';
const { createServer } = await import('../server/index.js');
const { hubsNear } = await import('../server/lib/longhaul.js');
const ctx = { window: {} };
vm.runInNewContext(readFileSync(new URL('../public/js/searchhelp.js', import.meta.url), 'utf8'), ctx);
const { radarQuery } = ctx.window.SearchHelp;

let server;
let base;
before(async () => {
  server = createServer();
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());

async function search(body) {
  const r = await fetch(`${base}/api/search`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  assert.equal(r.status, 200);
  const last = JSON.parse((await r.text()).trim().split('\n').at(-1));
  assert.equal(last.type, 'result');
  return last.result;
}

const home = { from: [{ id: 'ap:BRQ', label: 'Brno' }], radius: 200 };
const wd = (d) => new Date(d + 'T12:00:00Z').getUTCDay();

test('radar Víkendy: jen odlet v pátek nebo sobotu a návrat v neděli nebo pondělí, 1–3 noci, příštích 6 týdnů', async () => {
  const q = radarQuery('weekend', home, ymdPlus(0));
  const r = await search(q.payload);
  assert.equal(r.mode, 'explore');
  assert.ok(r.groups.length >= 12, 'radar má čím zaplnit 12 karet');
  for (const g of r.groups) {
    const t = g.best;
    assert.ok([5, 6].includes(wd(t.out.date)), `odlet ${t.out.date}`);
    assert.ok([0, 1].includes(wd(t.back.date)), `návrat ${t.back.date}`);
    assert.ok(t.nights >= 1 && t.nights <= 3, `${t.nights} nocí`);
    assert.ok(t.out.date >= q.payload.dateFrom && t.out.date <= q.payload.dateTo, t.out.date);
  }
});

test('radar Kdykoliv: zpáteční 2–7 nocí', async () => {
  const q = radarQuery('all', home, ymdPlus(0));
  const r = await search(q.payload);
  assert.ok(r.groups.length >= 12);
  for (const g of r.groups) assert.ok(g.best.nights >= 2 && g.best.nights <= 7, `${g.best.nights} nocí`);
});

test('radar Svátky: v předvečer jen odlety od 16:00 (server je vyřadí hned), návrat poslední volný den; proklik na cíl stejně', async () => {
  const q = radarQuery('holiday', home, ymdPlus(0));
  if (q.none) return; // v příštích měsících žádný prodloužený víkend (posunuté datum testů)
  const { lw, payload } = q;
  assert.equal(Boolean(payload.depAfter), payload.dateFrom < lw.start, 'předvečer jen když je v rozsahu');
  if (payload.depAfter) assert.deepEqual({ ...payload.depAfter }, { date: payload.dateFrom, time: '16:00' });
  assert.deepEqual(q.form.depAfter ? { ...q.form.depAfter } : null, payload.depAfter ? { ...payload.depAfter } : null, 'formulář po kliknutí na kartu nese totéž');
  const ok = (t) => t.out.date >= lw.start || !t.out.hasTime || t.out.dep.slice(11, 16) >= '16:00';
  const r = await search(payload);
  assert.ok(r.groups.length > 0);
  if (payload.depAfter) assert.deepEqual({ ...r.query.depAfter }, { ...payload.depAfter });
  for (const g of r.groups) {
    for (const t of [g.best, ...g.options]) {
      assert.ok(ok(t), `${g.dest.label}: odlet ${t.out.dep} v pracovní den dopoledne`);
      assert.equal(t.back.date, lw.end);
    }
  }
  // proklik z karty: hledání ke konkrétnímu cíli se stejným pravidlem
  const g = r.groups[0];
  const rr = await search({ ...payload, to: [g.dest.id] });
  const all = [...(rr.top || []), ...rr.groups.flatMap((x) => [x.best, ...x.options])];
  assert.ok(all.length > 0);
  for (const t of all) assert.ok(ok(t), `cíl ${g.dest.label}: odlet ${t.out.dep}`);
  for (const d of (rr.calendar?.out || [])) assert.ok(d.date >= payload.dateFrom && d.date <= payload.dateTo);
});

test('kamkoliv: cesta z letiště do města se počítá i u cíle, který je přestupním letištěm v okolí (Brno → Berlín)', async () => {
  const q = radarQuery('all', home, ymdPlus(0));
  const r = await search(q.payload);
  // přestupní letiště v okolí jako na serveru – r.hubs jsou jen ta, ze kterých se opravdu hledalo (demo z nich nehledá)
  const hubs = new Set(hubsNear(r.home, new Set(r.origins.map((o) => o.iata))).map((h) => h.iata));
  assert.ok(hubs.size, 'Brno: Berlín, Mnichov, Budapešť');
  assert.deepEqual(r.hubs, [], 'demo se z přestupních letišť neptá – prohlížeč je nabídne');
  const bad = r.groups.filter((g) => !(g.best.arrCzk > 0)).map((g) => `${g.dest.label} ${g.best.out.to}`);
  assert.deepEqual(bad, [], 'u všech cílů je cesta do města v ceně');
  const g = r.groups.find((x) => hubs.has(x.best.out.to));
  assert.ok(g, 'mezi cíli je přestupní letiště v okolí (Berlín, Mnichov, Budapešť)');
  {
    // stejný let z hledání ke konkrétnímu cíli stojí totéž
    const rr = await search({ ...q.payload, to: ['ap:' + g.best.out.to] });
    const same = [...(rr.top || []), ...rr.groups.flatMap((x) => [x.best, ...x.options])]
      .find((t) => t.out.from === g.best.out.from && t.out.dep === g.best.out.dep && t.back?.dep === g.best.back?.dep && t.back?.to === g.best.back?.to);
    assert.ok(same, 'let najde i hledání ke konkrétnímu cíli');
    assert.equal(same.perPersonCzk, g.best.perPersonCzk, `${g.dest.label}: kamkoliv i cíl stejná cena`);
    assert.ok(r.arrivals[g.best.out.to], 'štítek „z letiště do města“ i u přestupního letiště');
  }
});
