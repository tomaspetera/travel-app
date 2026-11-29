// Nejnižší zpáteční cena pro stránku trasy /letenky/praha-<cíl> (obsah.js) – jen z toho, co server už má v mezipaměti
// z hledání v aplikaci (travelpayouts.js pfd). Nikdy nic nestahuje: stránku může načíst kdokoli (i robot), každé
// stažení by spotřebovalo limit Travelpayouts sdílený s hledáním. Proto jen cache.get, žádné cache.wrap ani fetch.
// Vypnuté, dokud cenu na veřejné stránce neschválí právník (ROUTE_PRICES=1, docs/spusteni.md).
import { cache } from './cache.js';
import { config } from '../config.js';
import { destKey } from './airports.js';
import { addDays, daysBetween, monthsInRange, tzOffsetMin } from './dates.js';
import { pfdKey } from '../providers/travelpayouts.js';

// Od toho dne musí výchozí cena letenky obsahovat kabinový kufr (nařízení EU 2026/2202). Ceny z mezipaměti Aviasales
// ho nemají, proto se od té doby na veřejných stránkách neukazují (ani se zapnutým vypínačem).
export const CABIN_BAG_FROM = Date.parse('2027-10-23T00:00:00+02:00');

const ORIGIN = 'PRG';
const MAX_DAYS = 359;
const MAX_NIGHTS = 45;

/** Jsou ceny na stránkách tras zapnuté? Proměnná se čte při každém volání (testy a vypnutí bez nového nasazení kódu). */
export function routePricesOn(now = Date.now()) {
  return process.env.ROUTE_PRICES === '1' && now < CABIN_BAG_FROM;
}

/** Dnešek v Praze (YYYY-MM-DD) – ne todayYmd() (UTC): po půlnoci v Praze by jinak prošel i dnešní odlet. */
const pragueYmd = (now) => new Date(now + tzOffsetMin('Europe/Prague', now) * 60000).toISOString().slice(0, 10);

/**
 * Nejlevnější zpáteční let z Prahy do cíle stránky (key = destKey, airports = letiště cíle) z mezipaměti
 * → { czk, out, back, nights, to, carrier, direct, fetchedAt } | null. Čte všechny klíče, pod kterými hledání
 * (travelpayouts.explore) zpáteční ceny ukládá: měsíce odletu, s cílem i „kamkoliv“, přímé i všechny, s trhem i bez.
 */
export function cheapestReturn({ key, airports }, now = Date.now()) {
  if (!routePricesOn(now)) return null;
  const today = pragueYmd(now), last = addDays(today, MAX_DAYS);
  const markets = [...new Set([config.travelpayoutsMarket || '', ''])];
  let best = null;
  for (const m of monthsInRange(today, last)) {
    for (const dest of [...airports, null]) {
      for (const direct of ['false', 'true']) {
        for (const market of markets) {
          const params = { origin: ORIGIN, ...(dest ? { destination: dest } : {}), departure_at: m.slice(0, 7), one_way: 'false', direct };
          const j = cache.get(pfdKey(params, market));
          if (!j || j.rejected || !j.fetchedAt) continue;
          for (const d of j.data || []) {
            if (!(d.price > 0) || !d.departure_at || !d.return_at) continue;
            const to = d.destination_airport || d.destination;
            if (destKey(to) !== key) continue;
            const out = d.departure_at.slice(0, 10), back = d.return_at.slice(0, 10), nights = daysBetween(out, back);
            if (out <= today || out > last || !(nights >= 1 && nights <= MAX_NIGHTS)) continue;
            const row = { czk: d.price, out, back, nights, to, carrier: d.airline || null, direct: d.transfers === 0 && d.return_transfers === 0, fetchedAt: j.fetchedAt };
            if (!best || cheaper(row, best)) best = row;
          }
        }
      }
    }
  }
  return best;
}

// shoda ceny: dřívější odlet, pak dřívější návrat, pak dopravce podle abecedy – ať stránka neskáče podle pořadí v paměti
const cmp = (x, y) => (x < y ? -1 : x > y ? 1 : 0);
const cheaper = (a, b) => (a.czk - b.czk || cmp(a.out, b.out) || cmp(a.back, b.back) || cmp(a.carrier || '', b.carrier || '')) < 0;
