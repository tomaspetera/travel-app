// Pobyt na víc místech: ATLAS navrhne trasu 2–4 míst (každé s vlastním ubytováním) v zemi cíle.
// Trasa začíná ve městě příletu a končí v dosahu letiště odletu – i jiného než příletu (open-jaw).
// Bez AI: města podle významu (stejné skóre z Wikidat jako cíle výletů), přejezd nejvýš ~3 h 20 min autem
// (3 h 45 min veřejnou dopravou), z možných pořadí to s nejvyšším součtem skóre po odečtení času na cestě;
// noci podle významu místa (D'Hondtova metoda, každé místo aspoň 1 noc). Časy přejezdů: transfers.js
// (trasa autem z BRouteru + provoz, hranice, vlak jen kde jezdí – jinak autobus / minibus).
import { haversineKm, normalize } from './geo.js';
import { getAirport, destInfo, airportLabel, COUNTRY_BY_ISO, countryAt, METRO_BY_CODE } from './airports.js';
import { findTowns, mockTowns } from './poi.js';
import { geocode } from './places.js';
import { transferTimes, routeTransfers, driveRoute, routeKey, cachedRoute } from './transfers.js';
import { carFuelCzk } from './fuel.js';
import { convert } from './fx.js';
import { SPECIFIC, distanceModel, priceBand } from './ground.js';
import { seedCity, nearbyPlaces } from '../providers/stays/xotelo.js';

export const MAX_BASES = 6; // ručně sestavená trasa; návrh dává nejvýš 4 místa
// nejdelší běžný přejezd (min) – časy už počítají s provozem, hranicí i čekáním na spoj
export const TRANSFER_MAX = { car: 200, transit: 225 };
const GAP_KM = 50; // blíž než tohle = jednodenní výlet z předchozího místa, ne další ubytování
// Místo s hotely na TripAdvisoru (hotels – místo z tabulek TA_CITIES / TA_PLACES do 12 / 8 km nebo stejného jména do
// 15 km, xotelo.js seedCity): ceny ubytování přímo v místě. Při podobném skóre má přednost (Noto před Pachinem, kde jsou
// ceny jen z okolí); ~6 bodů ≈ 50 min přejezdu. Místo bez hotelů na TripAdvisoru i v okolí (noHotels – žádné místo
// z tabulek do 35 km: ani ceny z okolí, jen ubytování bez ceny z OpenStreetMap) návrh vezme, jen když je jasně lepší
// (NO_HOTELS_PENALTY ≈ 1 h 40 min přejezdu). Jen pro výběr a pořadí míst návrhu, noci podle skutečného skóre; místa
// zadaná ručně se nemění.
export const HOTEL_BONUS = 6;
export const NO_HOTELS_PENALTY = 12;
const pickScore = (b) => b.score + (b.hotels ? HOTEL_BONUS : 0) - (b.noHotels ? NO_HOTELS_PENALTY : 0);
/** { hotels, noHotels? } místa c podle tabulek míst TripAdvisoru (vlastní místo, nebo aspoň místa v okolí do 35 km). */
export function hotelCoverage(c) {
  if (seedCity(c.lat, c.lon, [c.name, c.nameEn].filter(Boolean))) return { hotels: true };
  return nearbyPlaces(c.lat, c.lon, { max: 1 }).length ? { hotels: false } : { hotels: false, noHotels: true };
}

export class StayPlanError extends Error {
  constructor(msg) {
    super(msg);
    this.status = 400;
  }
}

/** Odhad přejezdu bez trasy z plánovače (vzdušná vzdálenost + stejná pravidla jako u trasy, viz transfers.js). */
export const transferEstimate = (a, b) => transferTimes(a, b, null);
// Trasa autem pro přejezd: z výsledků tohoto dotazu, jinak z mezipaměti (null = odhad).
const routeFor = (routes, a, b) => routes?.get(routeKey(a, b)) ?? cachedRoute(a, b);

// Odkazy do Google Map podle názvu (letiště podle kódu, město se zemí, je-li známá).
const placeQ = (p) => (p.iata ? `${p.iata} airport` : [p.name, p.country].filter(Boolean).join(', '));
const gmDir = (a, b, mode) => `https://www.google.com/maps/dir/?${new URLSearchParams({ api: '1', origin: placeQ(a), destination: placeQ(b), travelmode: mode })}`;
// „~3 h 20 min“ v poznámce k trase: číslo a jednotka s pevnou mezerou (na telefonu se jednotka neodtrhne na další řádek)
const hm = (m) => (m >= 60 ? `${Math.floor(m / 60)}\u00a0h${m % 60 ? ` ${m % 60}\u00a0min` : ''}` : `${m}\u00a0min`);
const minOf = (e, tr) => (tr === 'transit' ? e.transitMin : e.carMin);

/**
 * Přejezd a → b: { km, carMin, transitMin, transitKind 'rail'|'bus', border {from, to}|null, basis 'route'|'estimate',
 * long (delší než běžný přejezd zvolenou dopravou), fuelCzk, fareCzk, carUrl, transitUrl }; route = trasa autem
 * z BRouteru, nebo null. fuelCzk = palivo za auto (nafta 6 l/100 km, cena v zemi startu, jinde v ČR), fareCzk =
 * jízdenka vlakem / busem na osobu za běžnou cenu (model podle vzdálenosti jako u cesty vlakem místo letu; po Polsku
 * a Maďarsku levný východ i mimo města RegioJetu – vnitrostátní vlaky tam jsou levné) – obojí odhad do celkové ceny.
 */
export function transfer(a, b, transport = 'car', route = null) {
  const e = transferTimes(a, b, route);
  const air = haversineKm(a.lat, a.lon, b.lat, b.lon);
  const toll = tollCzk(e.km, a.cc);
  const cost = e.km >= 1
    ? { fuelCzk: carFuelCzk({ roadKm: e.km, country: a.cc || 'CZ' }), ...(toll ? { tollCzk: toll } : {}), fareCzk: railFare(e, a, b, air) ?? Math.round(distanceModel(air, 1, priceBand({ cc: a.cc, rj: 1 }, { cc: b.cc, rj: 1 })).typ * SPECIFIC / 10) * 10 }
    : { fuelCzk: 0, fareCzk: 0 };
  return { ...e, ...cost, long: minOf(e, transport) > TRANSFER_MAX[transport], carUrl: gmDir(a, b, 'driving'), transitUrl: gmDir(a, b, 'transit') };
}

// Mýtné za auto na delším přejezdu (od 80 km – kratší vedou často mimo placené dálnice) v zemích s mýtem podle km,
// €/km osobního auta podle ceníků 2026: Itálie 0,07–0,08 (Autostrade, Ayvens), Francie ~0,08 (A6 Paříž–Lyon 35,80–41,30 €),
// Chorvatsko ~0,065–0,07 (Záhřeb–Split 26,40 €), Portugalsko ~0,08 (třída 1 od 1. 1. 2026: A1 Lisabon–Porto 25,05 €
// za ~300 km, A2 Lisabon–Algarve 23,80 € – tisková zpráva Brisy podle RTP/Lusa, rtp.pt/noticias/economia/
// portagens-sobem-45-centimos-entre-lisboa-e-porto-e-50-centimos-entre-lisboa-e-algarve_n1707053, ověřeno 10/2026;
// většina bývalých SCUT – A22 Algarve, A23, A24, A25, A4, A13 – je od 1. 1. 2025 bez mýta podle zákona 37/2024,
// files.diariodarepublica.pt/1s/2024/08/15200/0001300014.pdf – tam je odhad vyšší). Jinde (dálniční známka, Španělsko
// většinou zdarma) 0.
const TOLL_KM_EUR = { IT: 0.08, FR: 0.08, HR: 0.065, PT: 0.08 };
export function tollCzk(roadKm, cc) {
  const rate = TOLL_KM_EUR[cc];
  if (!rate || !(roadKm >= 80)) return 0;
  const czk = convert(roadKm * rate, 'EUR', 'CZK');
  return Number.isFinite(czk) ? Math.round(czk / 10) * 10 : 0;
}

// Vlak v západní, severní a jižní Evropě je dražší než mezinárodní bus, na kterém je kalibrovaný model podle vzdálenosti
// (Řím → Neapol vycházel 300 Kč, Lisabon → Porto 430 Kč): běžná cena (ne akční) rychlovlaku – Frecciarossa, Italo, AVE,
// TGV, Alfa Pendular, Euromed – ~60 Kč + 2,8 Kč/km vzdušnou čarou (Řím → Neapol ~590 Kč, Lisabon → Porto ~830 Kč,
// Barcelona → Valencie ~910 Kč), jiného vlaku ~30 Kč + 2 Kč/km (Florencie → Pisa ~170 Kč). Podle přehledů cen 2026:
// Frecciarossa / Italo Economy 18–28 €, Alfa Pendular Lisabon–Porto ~30–35 €, Euromed od ~25 €, regionální vlak
// Florencie–Pisa ~9 € (10/2026).
const DEAR_RAIL = new Set(['AT', 'BE', 'CH', 'DE', 'DK', 'ES', 'FI', 'FR', 'GB', 'IE', 'IT', 'LI', 'LU', 'MC', 'NL', 'NO', 'PT', 'SE']);
const r10 = (x) => Math.round(x / 10) * 10;
function railFare(e, a, b, air) {
  if (e.transitKind !== 'rail') return null;
  const ca = a.cc || countryAt(a.lat, a.lon);
  const cb = b.cc || countryAt(b.lat, b.lon);
  if (!DEAR_RAIL.has(ca) || !DEAR_RAIL.has(cb)) return null;
  return r10(e.hsr || e.fast ? 60 + 2.8 * air : 30 + 2 * air);
}

/** Kolik míst navrhnout podle délky pobytu (každé místo aspoň 1 noc, delší pobyt víc míst). */
export const defaultCount = (nights) => (nights < 2 ? 1 : nights <= 4 ? 2 : nights <= 8 ? 3 : 4);

/** Nejvíc nocí na jednom místě – víc průvodce v prohlížeči jednomu místu přidat nedovolí. */
export const MAX_BASE_NIGHTS = 30;

/**
 * Rozdělení nocí podle váhy (D'Hondt): každé místo 1 noc, další noci postupně tomu s nejvyšší
 * váhou / počtem nocí. Součet vždy sedí, důležitější místo nemá méně nocí než méně důležité.
 * Místo s cap nocemi dostane další, jen když jsou plná všechna (součet má přednost).
 */
export function splitNights(total, weights, cap = Infinity) {
  const n = Math.min(weights.length, Math.max(0, Math.round(total)));
  const w = weights.slice(0, n).map((x) => (Number.isFinite(x) && x > 0 ? x : 1));
  const out = w.map(() => 1);
  // bez míst (n = 0) není komu noci přidat – jinak by out[0]++ vrátilo [NaN]
  for (let left = n ? Math.round(total) - n : 0; left > 0; left--) {
    const full = out.every((x) => x >= cap);
    let best = -1;
    for (let i = 0; i < n; i++) if ((full || out[i] < cap) && (best < 0 || w[i] / out[i] > w[best] / out[best])) best = i;
    out[best]++;
  }
  return out;
}
// Váha místa pro noci: skóre nad 40 na druhou (město s dvojnásobným náskokem má ~4× větší váhu).
const nightWeight = (score) => Math.max(5, (Number(score) || 0) - 40) ** 2;

/** Proč místo stojí za přespání (krátce, česky). */
function reasonOf(b) {
  const n = b.sights || 0;
  return [
    b.anchor === 'arrival' ? 'město příletu' : b.anchor === 'departure' ? 'u letiště odletu' : null,
    b.unesco ? 'památka UNESCO' : b.unescoPart ? 'část památky UNESCO' : null,
    b.spa ? 'lázně' : null,
    n >= 2 ? `${n} ${n >= 5 ? 'významných památek' : 'významné památky'}` : null,
  ].filter(Boolean).join(' · ');
}

const round5 = (x) => Math.round(x * 1e5) / 1e5;
const baseOut = (b, nights) => ({
  // „Alcobaça (Portugalsko)“ → „Alcobaça“ (rozlišení z Wikidat do trasy nepatří)
  id: String(b.id), name: String(b.name).replace(/ \([^)]*\)$/, ''), nameEn: b.nameEn ? String(b.nameEn).slice(0, 80) : '', lat: round5(b.lat), lon: round5(b.lon), cc: b.cc || '', country: b.country || '',
  ...(nights != null ? { nights } : {}), score: Math.round(b.score), anchor: b.anchor || null, reason: reasonOf(b),
  highlights: (b.highlights || []).slice(0, 3), extract: b.extract ? String(b.extract).slice(0, 280) : '', image: b.image || null,
  ...(b.image && b.imageCredit ? { imageCredit: b.imageCredit } : {}), url: b.url || null,
});

/**
 * Návrh trasy z kandidátů (města se skóre a polohou).
 * opts: { arrival: město příletu { id, name, lat, lon, cc, country }, departureCity: město u letiště odletu
 *         (open-jaw) nebo null, depAirport: { iata, lat, lon } nebo null (let jen tam), nights,
 *         transport: 'car'|'transit', count (2–4, jinak podle nocí), exclude: [id] }
 * → { bases: [{ …, nights }], spare: [kandidáti navíc], notes: [] }
 */
export function suggestRoute(candidates, opts) {
  const tr = opts.transport === 'transit' ? 'transit' : 'car';
  // Časy přejezdů (opts.times – i s trasami z plánovače, výchozí: trasa z mezipaměti, jinak odhad);
  // hledání se ptá na stejné dvojice mnohokrát, proto v paměti.
  const times = opts.times || ((a, b) => transferTimes(a, b, cachedRoute(a, b)));
  const memo = new WeakMap();
  const mins = (a, b) => {
    let m = memo.get(a);
    if (!m) memo.set(a, (m = new WeakMap()));
    if (!m.has(b)) m.set(b, minOf(times(a, b), tr));
    return m.get(b);
  };
  const nights = Math.max(0, Math.round(opts.nights || 0));
  // nad 30 nocí aspoň 2 místa, ať žádné nemá přes MAX_BASE_NIGHTS
  const want = Math.min(4, nights, Math.max(1, Math.ceil(nights / MAX_BASE_NIGHTS), Math.round(opts.count || defaultCount(nights))));
  const exclude = new Set((opts.exclude || []).map(String));
  const far = (p, q) => haversineKm(p.lat, p.lon, q.lat, q.lon) >= GAP_KM;
  const valid = candidates.filter((c) => c && Number.isFinite(c.lat) && Number.isFinite(c.lon) && Number.isFinite(c.score) && !exclude.has(String(c.id)));
  // Město příletu a odletu skóre z Wikidat nemají (jsou to výchozí body hledání) – jsou to ale
  // cíle, kam člověk letí, takže patří k nejvýznamnějším.
  const top = Math.max(60, ...valid.map((c) => c.score));
  const A = { ...opts.arrival, score: opts.arrival.score ?? top + 5, anchor: 'arrival' };
  const dc = opts.departureCity;
  const D = dc && far(dc, A) && !exclude.has(String(dc.id)) ? { ...dc, score: dc.score ?? top, anchor: 'departure' } : null;
  // Kandidáti: nejlepší města (místo s hotely o HOTEL_BONUS výš, bez hotelů i v okolí o NO_HOTELS_PENALTY níž), bez duplicit
  // do 15 km a bez míst u města příletu/odletu.
  const pool = [];
  for (const c of [...valid].sort((a, b) => pickScore(b) - pickScore(a))) {
    if (pool.length >= 14) break;
    if (!far(c, A) || (D && !far(c, D)) || pool.some((p) => haversineKm(p.lat, p.lon, c.lat, c.lon) < 15)) continue;
    pool.push(c);
  }
  if (D) pool.push(D);
  const dep = opts.depAirport || null;
  // Hodnota trasy: součet skóre míst (s bonusem za hotely) minus čas přejezdů (~8 min ≈ 1 bod – s 12 min trasa
  // kličkovala: Vídeň → Semmering → Brno → Bratislava, Milán → Brescia → Janov); v den odletu je cesta na letiště nad
  // hodinu na úkor času před odletem, proto se počítá víc.
  const value = (seq) => seq.reduce((s, b) => s + pickScore(b), 0)
    - 0.12 * seq.slice(1).reduce((s, b, i) => s + mins(seq[i], b), 0)
    - (dep ? 0.12 * Math.max(0, mins(seq.at(-1), dep) - 60) : 0);
  // Všechna pořadí k míst (A první, každý přejezd do limitu, poslední v dosahu letiště odletu).
  const search = (k, limit) => {
    let best = null;
    const seq = [A];
    const rec = () => {
      const last = seq.at(-1);
      if (seq.length === k) {
        if (dep && mins(last, dep) > limit) return;
        const v = value(seq);
        if (!best || v > best.v + 1e-9) best = { v, seq: [...seq] };
        return;
      }
      for (const c of pool) {
        if (seq.includes(c) || seq.some((s) => !far(s, c)) || mins(last, c) > limit) continue;
        seq.push(c);
        rec();
        seq.pop();
      }
    };
    rec();
    return best && best.seq;
  };
  const notes = [];
  let seq = null;
  // Nejdřív běžné přejezdy (i za cenu méně míst), pak delší; když ani tak trasa k vzdálenému
  // letišti odletu nevede, aspoň nejlepší možná (dlouhé úseky označí evaluateRoute).
  for (const limit of [TRANSFER_MAX[tr], Math.round(TRANSFER_MAX[tr] * 1.4), Infinity]) {
    for (let k = want; k >= 2 && !seq; k--) seq = search(k, limit);
    if (seq) break; // u delšího přejezdu upozorní evaluateRoute
  }
  if (want < 2) notes.push('Na jednu noc není co rozdělit – zůstaň na jednom místě.');
  else if (!seq) notes.push('V dosahu se nenašlo další vhodné místo na přespání – přidej místo ručně, nebo zůstaň na jednom místě.');
  else if (seq.length < want) notes.push(`Na ${want} místa se v rozumné vzdálenosti nenašlo dost vhodných měst – navrhuji ${seq.length}.`);
  const route = seq || [A];
  const split = splitNights(nights, route.map((b) => nightWeight(b.score)), MAX_BASE_NIGHTS);
  const used = new Set(route);
  return {
    bases: route.map((b, i) => baseOut(b, split[i] ?? 1)),
    spare: pool.filter((c) => !used.has(c)).slice(0, 8).map((c) => baseOut(c)),
    notes,
  };
}

/** Dvojice míst, mezi kterými trasa vede (přejezdy a cesta z/na letiště) – pro výpočet tras autem. */
function routePairs(bases, { arrival = null, departure = null, ground = null } = {}) {
  const pairs = bases.slice(1).map((b, i) => [bases[i], b]);
  if (bases.length) {
    // vlakem/busem místo letu: cesta z/na letiště se neukazuje – počítá se z města příjezdu
    if (ground) {
      pairs.push([ground, bases[0]]);
      if (departure) pairs.push([bases.at(-1), ground]); // bez cesty zpět (jen tam) se nejede
    } else {
      if (arrival) pairs.push([arrival, bases[0]]);
      if (departure) pairs.push([bases.at(-1), departure]);
    }
  }
  return pairs;
}

const kindTxt = (x) => (x.transitKind === 'rail' ? 'vlak' : 'autobus');
/**
 * Přejezdy mezi místy a z/na letiště + upozornění na dlouhé úseky. ground = město, kam se jede vlakem/busem
 * místo letu ({ name, lat, lon, cc }) → groundLegs: přejezd z něj na 1. místo a z posledního místa zpět.
 * routes: trasy autem (Map z routeTransfers), chybějící z mezipaměti, jinak odhad.
 */
export function evaluateRoute(bases, { arrival = null, departure = null, transport = 'car', ground = null, routes = null } = {}) {
  const tr = transport === 'transit' ? 'transit' : 'car';
  const tf = (a, b) => transfer(a, b, tr, routeFor(routes, a, b));
  const transfers = bases.slice(1).map((b, i) => tf(bases[i], b));
  const legs = {
    arrival: arrival && bases.length ? tf(arrival, bases[0]) : null,
    departure: departure && bases.length ? tf(bases.at(-1), departure) : null,
  };
  const notes = [];
  transfers.forEach((x, i) => {
    // druhá doprava jako tip, jen když je opravdu rychlejší
    const other = tr === 'car' ? (x.transitMin < x.carMin ? ` nebo ${kindTxt(x)}` : '') : (x.carMin < x.transitMin ? ' nebo auto' : '');
    if (x.long) notes.push(`Přejezd ${bases[i].name} → ${bases[i + 1].name} trvá ~${hm(minOf(x, tr))} – na jeden přesun je to hodně, zvaž místo mezi nimi${other}.`);
  });
  if (legs.departure?.long) notes.push(`Z posledního místa (${bases.at(-1).name}) na letiště ${departure.iata} je to ~${hm(minOf(legs.departure, tr))} – v den odletu vyraz včas, nebo poslední noc stráv blíž letišti.`);
  const out = { transport: tr, transfers, legs, notes };
  if (ground && bases.length) out.groundLegs = { arrival: tf(ground, bases[0]), departure: tf(bases.at(-1), ground) };
  // hranice na cestě, která se opravdu jede (s vlakem/busem místo letu z města příjezdu, ne z letiště)
  const ends = out.groundLegs ? [out.groundLegs.arrival, departure ? out.groundLegs.departure : null] : [legs.arrival, legs.departure];
  if (tr === 'car' && [...transfers, ...ends].some((x) => x?.border)) {
    notes.push('Trasa vede přes hranici – s půjčeným autem do jiné země často nesmíš (nebo za příplatek); ověř to u půjčovny, jinak počítej s taxi nebo řidičem.');
  }
  return out;
}

const num = (v) => (v === '' || v == null ? NaN : Number(v));
const validPos = (lat, lon) => Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180;
const airportOut = (ap) => ({ iata: ap.iata, name: airportLabel(ap.iata), lat: ap.lat, lon: ap.lon, cc: ap.cc });
/** Kód země místa: zadaný, jinak podle polohy (nejbližší letiště); k tomu český název země. */
function withCountry(p) {
  const cc = /^[A-Z]{2}$/.test(p.cc || '') ? p.cc : countryAt(p.lat, p.lon);
  return { ...p, cc, country: (cc && COUNTRY_BY_ISO.get(cc)?.cs) || p.country || '' };
}

/** Město u letiště: střed metropole z databáze, jinak geokódovaný střed města (nebo poloha letiště). */
async function anchorCity(ap, hint, { mock, geo }) {
  const info = destInfo(ap.iata);
  const base = { id: `city:${info.key}`, name: info.label, cc: info.cc, country: info.country, lat: info.lat, lon: info.lon };
  // Střed města, který už zná prohlížeč (geokódovaný v programu cesty) – jen když leží u letiště.
  const lat = num(hint?.lat);
  const lon = num(hint?.lon);
  if (validPos(lat, lon) && haversineKm(lat, lon, ap.lat, ap.lon) < 80) return { ...base, lat, lon };
  if (info.id.startsWith('metro:') || mock) return base;
  try {
    const g = (await geo(info.label)).find((x) => String(x.cc || '').toUpperCase() === info.cc && haversineKm(x.lat, x.lon, ap.lat, ap.lon) < 60);
    if (g) return { ...base, lat: g.lat, lon: g.lon };
  } catch { /* poloha letiště */ }
  return base;
}

const cleanPlace = (b) => {
  const lat = num(b?.lat);
  const lon = num(b?.lon);
  const name = typeof b?.name === 'string' ? b.name.trim().slice(0, 80) : '';
  if (!name || !validPos(lat, lon)) return null;
  return withCountry({ name, lat, lon, cc: /^[A-Z]{2}$/.test(b.cc || '') ? b.cc : '' });
};

/**
 * POST /api/stayplan. Dva režimy:
 *  • návrh: { arrival: IATA, departure: IATA|null, nights, transport, count?, exclude?, city?: { lat, lon } }
 *  • přepočet upravené trasy: { arrival, departure, transport, bases: [{ name, lat, lon, cc }], ground?: { name, lat, lon, cc } }
 *    – bez Wikidat; ground = město, kam se jede vlakem/busem místo letu (→ groundLegs)
 * Odpověď má u přejezdů časy z trasy autem (BRouter) tam, kde ji plánovač stihl spočítat; pending = kolik
 * přejezdů se ještě počítá (za pár sekund je přinese další přepočet z mezipaměti).
 * deps (testy): { mock, towns, demoTowns, geo, route (trasa autem a → b; null = jen odhad), deadlineMs }
 * allowRoutes: () => smí přepočet počítat nové trasy (limit přepočtů na IP v server/index.js); zavolá se nejvýš
 * jednou a jen když je nová trasa potřeba – jinak trasy z mezipaměti a odhad. Návrh trasy hlídá limit hledání.
 */
export async function planStay(raw, { mock = false, towns = findTowns, demoTowns = mockTowns, geo = geocode, route = driveRoute, deadlineMs = 9000, allowRoutes = null } = {}) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new StayPlanError('Neplatný požadavek.');
  // kód metropole (ROM, LON) z cest uložených „Letenku už mám“ → její první letiště
  const apOf = (c) => getAirport(c) || getAirport(METRO_BY_CODE.get(String(c).toUpperCase())?.airports[0]);
  const arrAp = apOf(raw.arrival);
  if (!arrAp) throw new StayPlanError('Neznámé letiště příletu.');
  const depAp = raw.departure ? apOf(raw.departure) : null;
  if (raw.departure && !depAp) throw new StayPlanError('Neznámé letiště odletu.');
  const transport = raw.transport === 'transit' ? 'transit' : 'car';
  const arrival = airportOut(arrAp);
  const departure = depAp ? airportOut(depAp) : null;
  const router = mock ? null : route; // DEMO bez sítě = jen odhad
  // Trasy autem pro přejezdy (s rozpočtem dotazů a času), co nestihne, počítá dál na pozadí.
  const routesFor = (bases, ground, ms = deadlineMs, allow = null) => routeTransfers(routePairs(bases, { arrival, departure, ground }), { route: router, deadlineMs: ms, allow });

  if (raw.bases !== undefined) {
    if (!Array.isArray(raw.bases) || raw.bases.length < 1 || raw.bases.length > MAX_BASES) throw new StayPlanError('Neplatná místa trasy.');
    const bases = raw.bases.map(cleanPlace);
    if (bases.some((b) => !b)) throw new StayPlanError('Neplatná místa trasy.');
    const ground = raw.ground ? cleanPlace(raw.ground) : null;
    const { routes, pending } = await routesFor(bases, ground, deadlineMs, allowRoutes);
    return {
      mode: 'evaluate', arrival, departure, ...evaluateRoute(bases, { arrival, departure, transport, ground, routes }), pending,
      // země míst (i dopočtená z polohy) – prohlížeč si ji doplní k místům přidaným ručně
      bases: bases.map(({ name, cc, country }) => ({ name, cc, country })),
    };
  }

  const nights = num(raw.nights);
  // jako hledání letů a ubytování (search.js, stays.js); na jedno místo nejvýš MAX_BASE_NIGHTS (suggestRoute)
  if (!Number.isInteger(nights) || nights < 1 || nights > 45) throw new StayPlanError('Počet nocí musí být 1 až 45.');
  const count = raw.count == null || raw.count === '' ? null : Math.min(4, Math.max(2, Math.round(num(raw.count) || 2)));
  const exclude = Array.isArray(raw.exclude) ? raw.exclude.filter((x) => typeof x === 'string').slice(0, 50) : [];
  const city = await anchorCity(arrAp, raw.city, { mock, geo });
  const depCity = depAp ? await anchorCity(depAp, null, { mock, geo }) : null;
  const sameCity = !depCity || haversineKm(city.lat, city.lon, depCity.lat, depCity.lon) < GAP_KM;
  // Kde hledat města: okolí města příletu a odletu (dotaz má okruh ~120 km) a u vzdáleného
  // letiště odletu i body mezi nimi – nejvýš 5 dotazů, každý v mezipaměti týden.
  const points = [city];
  if (!sameCity) {
    const d = haversineKm(city.lat, city.lon, depCity.lat, depCity.lon);
    if (d > 60) points.push(depCity);
    const extra = Math.min(3, Math.max(0, Math.ceil(d / 220) - 1));
    for (let i = 1; i <= extra; i++) {
      const f = i / (extra + 1);
      points.push({ lat: Math.round((city.lat + (depCity.lat - city.lat) * f) * 10) / 10, lon: Math.round((city.lon + (depCity.lon - city.lon) * f) * 10) / 10 });
    }
  }
  let failed = 0;
  const lists = await Promise.all(points.map((p) => (mock ? demoTowns({ lat: p.lat, lon: p.lon }) : towns({ lat: p.lat, lon: p.lon }).catch((e) => {
    failed++;
    console.warn(`stayplan: ${e.message}`);
    return null;
  }))));
  if (failed === points.length) throw Object.assign(new Error('Wikidata neodpovídá'), { status: 503 });
  // Sloučení okolí víc bodů: každé místo jednou (i stejný název jen jednou – dvě „Santa Maria“
  // v jedné trase by mátly, i odkazy do Google Map hledají podle názvu).
  const seen = new Set();
  const cands = lists.flat().filter((c) => {
    const k = c && normalize(c.name);
    if (!c || seen.has(c.id) || seen.has(k)) return false;
    seen.add(c.id).add(k);
    return true;
  }).map((c) => (Number.isFinite(c.lat) && Number.isFinite(c.lon) ? { ...withCountry(c), ...hotelCoverage(c) } : c));
  const opts = { arrival: city, departureCity: sameCity ? null : depCity, depAirport: departure, nights, transport, count, exclude };
  let plan = suggestRoute(cands, opts);
  // Návrh počítá s odhadem (a trasami z mezipaměti); trasy autem pro navržené přejezdy se dopočtou.
  // Vyjde-li podle nich některý přejezd dlouhý, návrh se jednou zopakuje už s nimi.
  const t0 = Date.now();
  let { routes, pending } = await routesFor(plan.bases, null);
  let ev = evaluateRoute(plan.bases, { arrival, departure, transport, routes });
  if ([...ev.transfers, ev.legs.departure].some((x) => x?.long && x.basis === 'route')) {
    const known = new Map(routes);
    const again = suggestRoute(cands, { ...opts, times: (a, b) => transferTimes(a, b, routeFor(known, a, b)) });
    if (again.bases.map((b) => b.id).join() !== plan.bases.map((b) => b.id).join()) {
      plan = again;
      ({ routes, pending } = await routesFor(plan.bases, null, Math.max(1500, deadlineMs - (Date.now() - t0))));
      for (const [k, v] of known) if (v && !routes.get(k)) routes.set(k, v);
      ev = evaluateRoute(plan.bases, { arrival, departure, transport, routes });
    }
  }
  const degraded = failed > 0 || lists.some((l) => l && l.degraded);
  // Upozornit jen, když okolí některého bodu chybí úplně (bez UNESCO je návrh jen o něco slabší).
  return {
    mode: 'suggest', transport, nights, want: count || defaultCount(nights), count: plan.bases.length, arrival, departure,
    openJaw: Boolean(depAp) && depAp.iata !== arrAp.iata,
    bases: plan.bases, transfers: ev.transfers, legs: ev.legs, candidates: plan.spare, pending,
    notes: [...plan.notes, ...ev.notes, ...(failed ? ['Část dat z Wikidat se nenačetla – návrh může být chudší, zkus ho za chvíli zopakovat.'] : [])],
    degraded,
  };
}
