// Návrh trasy (server/lib/stayplan.js, DEMO bez sítě): noci míst dají vždy celý pobyt – jedno letiště, open-jaw,
// let jen tam, druhé letiště téhož města; každé místo aspoň 1 noc.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planStay, splitNights } from '../server/lib/stayplan.js';
process.env.FUEL_LIVE = '0';

test('stayplan: součet nocí návrhu sedí s délkou pobytu (i open-jaw a let jen tam)', async () => {
  for (const [a, d] of [['FCO', 'FCO'], ['MXP', 'FCO'], ['FCO', null], ['LIS', 'OPO'], ['FCO', 'CIA']]) {
    for (const n of [1, 2, 5, 9, 30]) {
      const r = await planStay({ arrival: a, departure: d, nights: n, transport: n % 2 ? 'car' : 'transit' }, { mock: true });
      assert.equal(r.bases.reduce((s, b) => s + b.nights, 0), n, `${a}→${d} ${n} nocí`);
      assert.ok(r.bases.every((b) => b.nights >= 1), `${a}→${d} ${n} nocí`);
    }
  }
});

// Hledání letů i ubytování povolují pobyt až 45 nocí – návrh trasy dřív končil 400 „1 až 30“
// a průvodce v prohlížeči nedovolí jednomu místu víc než 30 nocí.
test('stayplan: pobyt 31–45 nocí se rozdělí, žádné místo nemá přes 30 nocí', async () => {
  for (const n of [31, 35, 45]) {
    for (const count of [null, 2]) {
      const r = await planStay({ arrival: 'FCO', nights: n, count }, { mock: true, route: null });
      assert.equal(r.bases.reduce((s, b) => s + b.nights, 0), n, `${n} nocí`);
      assert.ok(r.bases.every((b) => b.nights >= 1 && b.nights <= 30), `${n} nocí: ${r.bases.map((b) => b.nights)}`);
    }
  }
  await assert.rejects(planStay({ arrival: 'FCO', nights: 46 }, { mock: true, route: null }), /1 až 45/);
});

test('splitNights: s horní mezí přetéká jen, když jsou plná všechna místa', () => {
  assert.deepEqual(splitNights(45, [100, 1], 30), [30, 15]);
  assert.deepEqual(splitNights(35, [1], 30), [35]); // jediné místo – součet má přednost
  assert.deepEqual(splitNights(9, [4, 1]), [7, 2]);
});
