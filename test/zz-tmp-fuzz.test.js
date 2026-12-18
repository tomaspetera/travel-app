// 🎉 Svátky ve formuláři Lety přes celé roky (i přelom roku): každý nabídnutý prodloužený víkend má termín od zítřka,
// začátek před koncem, noci od–do ve správném pořadí a formulář s jeho termínem ho zase pozná (syncHoliday, holidayOf).
// Čistá logika z public/js/searchhelp.js. (Soubor vznikl při kontrole formuláře – jde přejmenovat nebo sloučit
// s test/holiday.test.js.)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const ctx = { window: {} };
vm.runInNewContext(readFileSync(new URL('../public/js/searchhelp.js', import.meta.url), 'utf8'), ctx);
const H = ctx.window.SearchHelp;
const add = (d, n) => new Date(Date.parse(d + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);

test('holidayList + holidayDates + holidayOf: každý den let 2026–2029', () => {
  const bad = [];
  for (let t = '2026-01-01'; t < '2030-01-01'; t = add(t, 1)) {
    const list = H.holidayList(t);
    if (!list.length) bad.push(`${t}: žádný víkend`);
    for (const lw of list) {
      const h = H.holidayDates(lw, t), of = H.holidayOf({ dFrom: h.dFrom, dTo: h.dTo }, t);
      if (lw.start < add(t, 2)) bad.push(`${t} ${lw.start}: začátek dřív než za 2 dny`);
      if (h.dFrom <= t || h.dFrom > h.dTo || h.nMin > h.nMax) bad.push(`${t} ${lw.start}: ${JSON.stringify(h)}`);
      if (!of || of.start !== lw.start) bad.push(`${t} ${lw.start}: holidayOf ${of && of.start}`);
    }
  }
  assert.deepEqual(bad, []);
});
