import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';

const src = (f) => readFileSync(new URL(`../public/js/${f}`, import.meta.url), 'utf8');
function load(state = {}) {
  const ctx = { window: {}, URLSearchParams, TextEncoder, TextDecoder, btoa, atob, console, setTimeout: () => 0, clearTimeout() {} };
  vm.createContext(ctx);
  vm.runInContext(src('ics.js'), ctx, { filename: 'ics.js' });
  const helpers = src('app.js').match(/^const (esc|safeUrl|pad|fmtYMD|fmtDate|czk) = .*$/gm);
  vm.runInContext(`const Ics = window.Ics;\n${helpers.join('\n')}
    var S = ${JSON.stringify(state)}, __els = {}, __all = {}, __toasts = [], __go = [];
    var $ = (s) => (__els[s] ||= { innerHTML: '', value: '', remove() {} });
    var $$ = (s) => __all[s] || [];
    var go = (v) => { __go.push(v); }; var save = () => {}; var flag = (cc) => '[' + cc + ']';
    var toast = (msg) => { __toasts.push(msg); }; var byIso = {}; var PACK = ['Pas'];
    window.scrollTo = () => {};`, ctx, { filename: 'app-helpers.js' });
  vm.runInContext(src('trip.js'), ctx, { filename: 'trip.js' });
  return ctx;
}
const sp = (s) => String(s).replace(/ /g, ' ');
const leg = (from, to, date, dep, arr, fromTz = 'Europe/Rome', toTz = 'Europe/Rome', arrDate = date) => ({
  from, to, date, dep: `${date}T${dep}:00`, arr: `${arrDate}T${arr}:00`, hasTime: true, fromTz, toTz, carrier: 'DA', carrierName: 'Demo Air', flightNo: 'DA 1', provider: 'demo-air', bookUrl: `https://air.example/${from}-${to}`,
});
const ROM = { key: 'ROM', id: 'metro:ROM', label: 'Řím (Itálie)', cc: 'IT', country: 'Itálie', lat: 41.9, lon: 12.5 };
const BCN = { key: 'BCN', id: 'ap:BCN', label: 'Barcelona', cc: 'ES', country: 'Španělsko', lat: 41.39, lon: 2.17 };
const OUT = leg('PRG', 'FCO', '2026-11-10', '10:00', '12:00', 'Europe/Prague');
const BACK = leg('BCN', 'PRG', '2026-11-16', '18:10', '20:35', 'Europe/Madrid', 'Europe/Prague');
const ARR = {
  FCO: { iata: 'FCO', city: 'Řím', mode: 'train', how: 'vlak Leonardo Express', czk: 350, min: 32, basis: 'table', lat: 41.9, lon: 12.5 },
  BCN: { iata: 'BCN', city: 'Barcelona', mode: 'bus', how: 'autobus Aerobús', czk: 180, min: 35, basis: 'table', lat: 41.39, lon: 2.17 },
};
function begin(ctx, { mid, back = BACK, stops = [ROM, BCN] } = {}) {
  const t = { id: 'x', out: OUT, mid, back, flightCzk: 3000, groundCzk: 200, bagCzk: 0, arrCzk: 1060, perPersonCzk: 4260, totalCzk: 8520, provider: 'demo-air', combined: false, bookUrl: null, deal: { level: 'normal' } };
  ctx.window.Trip.start({ t, g: { dest: ROM }, result: { origins: [], query: { adults: 2, bags: 'none' }, home: null, arrivals: ARR }, stops });
  return ctx.S.trip;
}
test('x', () => {
  const c3 = load();
  const t3 = begin(c3, { mid: [leg('FCO', 'BCN', '2026-11-13', '00:30', '02:15', 'Europe/Rome', 'Europe/Madrid')] });
  console.log(c3.window.Trip.timeline(t3).map((x) => `${x[0]} ${x[1]} ${sp(x[2]).replace(/<[^>]+>/g, '')}`).join('\n'));
  const ev = c3.window.Trip.calendarEvents(t3);
  console.log(c3.window.Ics.build(ev, { now: 0 }).split('\r\n').filter((l) => /DTSTART|DTEND|SUMMARY/.test(l)).join('\n'));
  assert.ok(true);
});
