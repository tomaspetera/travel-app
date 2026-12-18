// Výlety na kole a pěšky: okruh zadané délky z místa, přes BRouter (https://brouter.de – plánovač tras
// nad OpenStreetMap, zdarma a bez klíče). Typ kola → profil (silniční, trek, gravel, horské), pěšky →
// profil hiking-mountain; krajina → přednost lesům a řekám / památkám ve městě, kopce → cena stoupání.
// Na kole i „vlakem tam, na kole zpět“: nádraží (Wikidata) v dosahu zvolené délky a trasa z něj domů.
// Výsledek: délka, stoupání, odhad času, povrch, trasa (pro mapu a GPX) a odkazy do Mapy.com a Google Map.
// S klíčem Mapy.com (MAPY_API_KEY) naplánuje trasu Mapy.com, když BRouter neodpovídá (source: 'mapy', bez rozboru povrchu).
import { cache } from './cache.js';
import { haversineKm, normalize } from './geo.js';
import { wdqs, localLang } from './poi.js';
import { BROUTER, brouterGet } from './brouter.js';
import { mapyReady, mapyRouteFull, roundWaypoints } from './mapy.js';

// mapy = routeType v Mapy.com (silniční / horské kolo), pace = násobek času BRouteru (počítá ~100 W).
export const BIKES = {
  road: { profile: 'fastbike', mapy: 'bike_road', pace: 0.8, label: 'silniční kolo' },
  trekking: { profile: 'trekking', mapy: 'bike_mountain', pace: 1, label: 'trekové / městské kolo' },
  gravel: { profile: 'gravel', mapy: 'bike_mountain', pace: 1.05, label: 'gravel' },
  mtb: { profile: 'mtb', mapy: 'bike_mountain', pace: 1.2, label: 'horské kolo' },
};
// Pěšky: profil hiking-mountain (profil „hiking“ na brouter.de není), v Mapy.com turistická trasa.
export const HIKE = { profile: 'hiking-mountain', mapy: 'foot_hiking' };

/** Parametry profilu podle krajiny a kopců (proměnné profilů BRouteru). */
export function profileVars(bike, scenery, hills) {
  const v = {};
  if (scenery === 'nature') {
    if (bike === 'gravel') Object.assign(v, { prefer_forests: 1, prefer_rivers: 1, avoid_towns: 1, avoid_noise: 1 });
    else if (bike !== 'mtb') Object.assign(v, { consider_forest: 1, consider_river: 1, consider_noise: 1, consider_town: 1 });
  }
  if (hills === 'flat') v.uphillcost = 80;
  if (hills === 'hilly') v.consider_elevation = 0;
  return v;
}

/**
 * Parametry pěšího profilu (proměnné z hiking-mountain.brf). Výchozí profil převýšení neřeší vůbec
 * a značené turistické trasy zvýhodňuje mírně (hiking_routes_preference 0,2).
 * Přírodou: lesy, voda, mimo města a hluk, silnější přednost značeným trasám (0,6).
 * Spíš rovina: consider_elevation – každý metr stoupání i klesání něco stojí.
 * Do kopců: přednost pěšinám (path_preference) a horským stezkám SAC T2 – kopce BRouter sám nevyhledá.
 */
export function hikeVars(scenery, hills) {
  const v = {};
  if (scenery === 'nature') Object.assign(v, { consider_forest: 1, consider_river: 1, consider_town: 1, consider_noise: 1, hiking_routes_preference: 0.6 });
  if (hills === 'flat') v.consider_elevation = 1;
  if (hills === 'hilly') Object.assign(v, { path_preference: 5, SAC_scale_preferred: 2 });
  return v;
}

/** Čas chůze podle DIN 33466 (turistický vzorec): 4 km/h, 300 m stoupání a 500 m klesání za hodinu; kratší z obou časů se přičte polovinou. */
export function hikeMinutes(km, ascent, descent = ascent) {
  const h = km / 4;
  const v = ascent / 300 + descent / 500;
  return Math.round((Math.max(h, v) + Math.min(h, v) / 2) * 60);
}

function brouterUrl({ profile, vars, lonlats, round }) {
  const parts = [`profile=${profile}`, 'alternativeidx=0', 'format=geojson', `lonlats=${lonlats}`];
  if (round) parts.push('engineMode=4', `roundTripDistance=${Math.round(round.radiusM)}`, 'roundTripPoints=5', `direction=${round.direction}`);
  for (const [k, val] of Object.entries(vars)) parts.push(`profile:${k}=${val}`);
  return `${BROUTER}?${parts.join('&')}`;
}

const PAVED = /surface=(asphalt|concrete|paved|paving_stones|sett|chipseal|metal|wood)\b/;
const UNPAVED = /surface=(unpaved|gravel|fine_gravel|dirt|ground|grass|compacted|earth|mud|sand|pebblestone|rock|woodchips)\b/;
// značená turistická trasa (KČT, Wanderweg…) – jako any_hiking_route v profilu hiking-mountain
const TRAIL = /route_(hiking|foot)_(iwn|nwn|rwn|lwn)?=yes/;
// silnice s provozem aut, u které mapa neuvádí chodník (OpenStreetMap ho ale nemusí mít zakreslený)
const ROAD = /highway=(trunk|primary|secondary|tertiary|unclassified)\b/;
const SIDEWALK = /sidewalk=(both|left|right|yes|separate)\b/;

/** Odpověď BRouteru (GeoJSON) → souhrn trasy + zjednodušená geometrie [lon, lat, výška]. */
export function parseRoute(json, { pace = 1, maxPoints = 2500 } = {}) {
  const f = json?.features?.[0];
  if (!f?.geometry?.coordinates?.length) throw new Error('Plánovač tras nevrátil žádnou trasu.');
  const p = f.properties || {};
  const coords = f.geometry.coordinates;
  let total = 0;
  let unpaved = 0;
  let cycle = 0;
  let trail = 0;
  let road = 0;
  let busy = 0;
  for (const m of (p.messages || []).slice(1)) {
    const d = Number(m[3]) || 0;
    const tags = String(m[9] || '');
    total += d;
    if (UNPAVED.test(tags) || (/highway=(track|path|bridleway)/.test(tags) && !PAVED.test(tags))) unpaved += d;
    if (/highway=cycleway|route_bicycle_(icn|ncn|rcn|lcn)=yes|cycleway[^=]*=(track|lane)/.test(tags)) cycle += d;
    if (TRAIL.test(tags)) trail += d;
    if (ROAD.test(tags) && !SIDEWALK.test(tags)) road += d;
    if (/highway=(trunk|primary|secondary)\b/.test(tags)) busy += d;
  }
  const pct = (x) => (total ? Math.round((x / total) * 100) : 0);
  const step = Math.max(1, Math.ceil(coords.length / maxPoints));
  const geometry = coords.filter((_, i) => i % step === 0 || i === coords.length - 1)
    .map(([lon, lat, ele]) => [Math.round(lon * 1e5) / 1e5, Math.round(lat * 1e5) / 1e5, Number.isFinite(ele) ? Math.round(ele) : null]);
  const ascent = Math.round(Number(p['filtered ascend']) || 0);
  // klesání = stoupání + (výška startu − výška cíle); u okruhu ≈ stoupání
  const [e0, e1] = [coords[0][2], coords.at(-1)[2]];
  return {
    km: Math.round(Number(p['track-length']) / 100) / 10,
    ascent,
    descent: Number.isFinite(e0) && Number.isFinite(e1) ? Math.max(0, Math.round(ascent + e0 - e1)) : ascent,
    minutes: Math.round(((Number(p['total-time']) || 0) / 60) * pace),
    unpavedPct: pct(unpaved),
    cyclePct: pct(cycle),
    trailPct: pct(trail),
    roadPct: pct(road),
    busyPct: pct(busy),
    geometry,
  };
}

/** Body rovnoměrně podél trasy (pro odkaz do Mapy.com / Google Map, které berou jen pár bodů). */
export function samplePoints(geometry, n) {
  if (geometry.length <= 2) return [];
  const cum = [0];
  for (let i = 1; i < geometry.length; i++) cum.push(cum[i - 1] + haversineKm(geometry[i - 1][1], geometry[i - 1][0], geometry[i][1], geometry[i][0]));
  const total = cum.at(-1);
  const out = [];
  for (let k = 1; k <= n; k++) {
    const target = (total * k) / (n + 1);
    const i = cum.findIndex((c) => c >= target);
    if (i > 0) out.push(geometry[i]);
  }
  return out;
}

/**
 * Body trasy tam a zpět přes cíl via [lon, lat]: geometrie se rozdělí v bodě nejbližším cíli, z každé poloviny
 * (n − 1) / 2 bodů a ten bod uprostřed. Rovnoměrně po celé délce by cíl padl doprostřed jen u souměrné trasy – když
 * se vrací jinudy a delší oklikou, žádný bod na cíl nepadne a mapa vede jinudy. Uprostřed bod trasy, ne samotný cíl:
 * střed jezera nebo jeskyně mimo cestu by mapu poslal mimo trasu. Bez via jako samplePoints.
 */
export function samplePointsVia(geometry, n, via) {
  if (!via || geometry.length <= 2) return samplePoints(geometry, n);
  let mid = 0;
  let best = Infinity;
  geometry.forEach((c, i) => { const d = haversineKm(c[1], c[0], via[1], via[0]); if (d < best) { best = d; mid = i; } });
  const half = Math.floor((n - 1) / 2);
  return [...samplePoints(geometry.slice(0, mid + 1), half), geometry[mid], ...samplePoints(geometry.slice(mid), half)];
}

const ll = (p) => `${p[0].toFixed(5)},${p[1].toFixed(5)}`; // lon,lat
/** Mapy.com: kind = typ kola nebo 'hike'; bez cíle okruh (cíl = start); via = cíl trasy tam a zpět (6 + cíl + 6 bodů). */
export function mapyUrl(start, geometry, kind, end = start, via = null) {
  const routeType = kind === 'hike' ? HIKE.mapy : BIKES[kind]?.mapy || 'bike_mountain';
  const qs = new URLSearchParams({ mapset: 'outdoor', start: ll(start), end: ll(end), routeType });
  const wp = samplePointsVia(geometry, 13, via);
  if (wp.length) qs.set('waypoints', wp.map(ll).join(';'));
  return `https://mapy.com/fnc/v1/route?${qs}`;
}
// n = počet průjezdních bodů (Google jich v prohlížeči bere nejvýš 9); u trasy tam a zpět lichý a via = cíl,
// ať je prostřední bod přímo na cíli (4 + cíl + 4).
export function googleUrl(start, geometry, travelmode = 'bicycling', end = start, n = 8, via = null) {
  const latlon = (p) => `${p[1].toFixed(5)},${p[0].toFixed(5)}`;
  const qs = new URLSearchParams({ api: '1', origin: latlon(start), destination: latlon(end), travelmode });
  const wp = samplePointsVia(geometry, n, via);
  if (wp.length) qs.set('waypoints', wp.map(latlon).join('|'));
  return `https://www.google.com/maps/dir/?${qs}`;
}

// onMiss (q.onMiss): zavolá se před dotazem mimo mezipaměť (nová trasa z BRouteru, nádraží z Wikidat) a může ho
// odmítnout výjimkou s code 'LIMIT' (limit požadavků na IP); trasa z mezipaměti ho nevolá.
const missing = (key, onMiss) => { if (onMiss && cache.get(key) === undefined) onMiss(); };
const isLimit = (e) => e?.code === 'LIMIT';

// Záloha s klíčem Mapy.com (mapy.js): když BRouter neodpovídá (výpadek, přetížení, timeout), naplánuje trasu Mapy.com –
// bez rozboru povrchu a druhu cesty (ten dává jen BRouter z OpenStreetMap), výšky z výškového profilu Mapy.com. Po
// výpadku jde 5 minut každá nová trasa rovnou na Mapy.com, ať nečeká na timeout BRouteru. Bez klíče beze změny.
let brouterDownUntil = 0;
const outage = (e) => e?.code === 'BUSY' || !e?.status || e.status >= 500 || e.status === 429;
/** alt = trasa pro Mapy.com: { routeType, pts: [[lon, lat]…] } nebo okruh { routeType, start, round: { radiusM, direction } }. */
// Trasa z Mapy.com se neukládá (podmínky Mapy.com, bod 4.6.2) – každá se počítá do limitu jako nový dotaz.
function viaMapy(alt, onMiss) {
  const pts = alt.round ? [alt.start, ...roundWaypoints(alt.start, alt.round.radiusM, alt.round.direction), alt.start] : alt.pts;
  if (onMiss) onMiss();
  return mapyRouteFull({ start: pts[0], end: pts.at(-1), waypoints: pts.slice(1, -1), routeType: alt.routeType });
}

async function route(args, pace, onMiss, alt) {
  const url = brouterUrl(args);
  const key = `brouter:${url}`;
  if (alt && Date.now() < brouterDownUntil && cache.get(key) === undefined && mapyReady(8)) {
    try {
      return await viaMapy(alt, onMiss);
    } catch (e) {
      if (isLimit(e)) throw e; // jinak zkusit BRouter
    }
  }
  missing(key, onMiss);
  try {
    return await cache.wrap(key, 7 * 864e5, async () => parseRoute(await brouterGet(url), { pace }));
  } catch (e) {
    if (isLimit(e) || !alt || !outage(e) || !mapyReady(8)) throw e;
    brouterDownUntil = Date.now() + 5 * 60e3;
    console.warn(`BRouter: ${e.message} – trasa z Mapy.com`);
    return viaMapy(alt, onMiss).catch((e2) => Promise.reject(isLimit(e2) ? e2 : e));
  }
}
/** Jen pro testy: zapomenout výpadek BRouteru. */
export const _resetBrouterDown = () => { brouterDownUntil = 0; };

/**
 * Památky pro okruh městem: nejvýznamnější v dosahu, polovina z vnějšího pásu (ať okruh není jen
 * kolečko po centru), seřazené po směru od startu (okruh, ne cik-cak). Varianta posune výběr.
 * Dosah a počet bodů podle aktivity (výchozí pro kolo).
 */
export function pickSights(q, km, variant = 0, { radius = Math.max(1.5, km / 6), n = Math.min(8, Math.max(3, Math.round(km / 5))) } = {}) {
  const dist = (s) => haversineKm(q.lat, q.lon, s.lat, s.lon);
  const near = (q.sights || []).filter((s) => dist(s) <= radius && dist(s) >= 0.2);
  const skip = variant % 3;
  // od 4. varianty se navíc posune výběr z vnějšího pásu o další tři (varianty 0–2 jako dřív)
  const shift = 3 * Math.floor(variant / 3);
  const ring = near.filter((s) => dist(s) >= radius * 0.45).slice(skip);
  const outer = shift && ring.length ? [...ring.slice(shift % ring.length), ...ring.slice(0, shift % ring.length)] : ring;
  const inner = near.filter((s) => dist(s) < radius * 0.45).slice(skip);
  const pick = [...outer.slice(0, Math.ceil(n / 2)), ...inner].slice(0, n);
  for (const s of [...outer, ...inner]) if (pick.length < n && !pick.includes(s)) pick.push(s);
  const bearing = (s) => Math.atan2(s.lon - q.lon, s.lat - q.lat);
  return pick.sort((a, b) => bearing(a) - bearing(b));
}

/**
 * Směr okruhu ve stupních (BRouter „direction“: střed kružnice okruhu leží o poloměr tím směrem, start je na ní).
 * Varianty 0–4 po 72° (trasy v mezipaměti platí), 5–9 mezi nimi. aim = cíl túry mimo start ({ bearing, km } – směr
 * a vzdálenost od startu): varianty 0 a 1 vedou přes cíl z obou stran – start i cíl leží na kružnici o poloměru
 * radiusKm (úhel od směru k cíli acos(km / 2R)); je-li cíl dál než průměr kružnice, okruh míří přímo k němu.
 */
export function loopDirection(variant, aim = null, radiusKm = 0) {
  if (aim && variant < 2) {
    const off = radiusKm > 0 ? (Math.acos(Math.min(1, aim.km / (2 * radiusKm))) * 180) / Math.PI : 0;
    return Math.round((((aim.bearing + (variant ? -off : off)) % 360) + 360) % 360);
  }
  return (variant < 5 ? variant * 72 + 30 : (variant - 5) * 72 + 66) % 360;
}

/**
 * Okruh dané délky ze startu: „městem“ přes památky (když okruh přes ně vyjde rozumně dlouhý), jinak
 * round-trip BRouteru – body na kružnici o poloměru km / factor, při odchylce > 12 % jedna korekce.
 * aim (jen pěšky u hor a přírody): cíl túry mimo start – směr okruhu podle loopDirection.
 */
async function loopRoute(q, { km, profile, vars, pace = 1, factor, sights, mapy, aim = null }) {
  const start = [Math.round(q.lon * 1e4) / 1e4, Math.round(q.lat * 1e4) / 1e4];
  const variant = Math.max(0, Math.round(Number(q.variant) || 0)) % 10 || 0;
  let r;
  let via = [];
  if (q.scenery === 'city') {
    via = pickSights(q, km, variant, sights);
    if (via.length >= 2) {
      const lonlats = [start, ...via.map((s) => [s.lon, s.lat]), start].map((p) => `${p[0]},${p[1]}`).join('|');
      r = await route({ profile, vars, lonlats }, pace, q.onMiss, { routeType: mapy, pts: [start, ...via.map((s) => [s.lon, s.lat]), start] });
      // Památky jsou často namačkané v centru – vyjde-li okruh přes ně o hodně kratší / delší, bere se okruh dané délky.
      if (r.km < km * 0.65 || r.km > km * 1.5) r = null;
    }
  }
  if (!r) {
    // Deset různých směrů (loopDirection); přes cíl túry se směr počítá pro každý poloměr (i po korekci délky).
    const dir = (R) => loopDirection(variant, aim, R / 1000);
    const radius0 = (km * 1000) / factor;
    let radiusM = radius0;
    const lonlats = `${start[0]},${start[1]}`;
    const alt = (R) => ({ routeType: mapy, start, round: { radiusM: R, direction: dir(R) } });
    const tryRound = (R, fallback) => route({ profile, vars, lonlats, round: { radiusM: R, direction: dir(R) } }, pace, q.onMiss, alt(R))
      .catch((e) => (isLimit(e) ? Promise.reject(e) : fallback));
    r = await route({ profile, vars, lonlats, round: { radiusM, direction: dir(radiusM) } }, pace, q.onMiss, alt(radiusM));
    if (Math.abs(r.km - km) / km > 0.12) {
      radiusM *= km / Math.max(1, r.km);
      // korekce může skončit na odříznuté cestě („target island“) – pak platí první trasa
      const first = r;
      r = await tryRound(radiusM, first);
      // Délka okruhu s poloměrem neroste rovnoměrně: u moře a v kopcích BRouter objíždí (Barcelona, 40 km: poloměr
      // 7,7 km → 62 km, korekce na 5 km → 23 km). Přestřelí-li korekce o víc než 20 % na druhou stranu, jednou ještě
      // poloměr mezi oběma (sečna – Barcelona 46 km); platí okruh nejblíž zadané délce.
      if (r !== first && Math.abs(r.km - km) / km > 0.2 && (r.km - km) * (first.km - km) < 0) {
        const third = await tryRound(radiusM + ((km - r.km) * (radius0 - radiusM)) / (first.km - r.km), null);
        r = [r, first, third].filter(Boolean).sort((a, b) => Math.abs(a.km - km) - Math.abs(b.km - km))[0];
      }
    }
    via = [];
  }
  return { r, start, variant, via: via.map((s) => ({ name: s.name, lat: s.lat, lon: s.lon })) };
}

/**
 * Okruh na kole. q: { lat, lon, km, bike, scenery: 'city'|'mixed'|'nature', hills: 'flat'|'normal'|'hilly',
 * variant (jiná trasa), sights: [{name, lat, lon}] (u „městem“ – památky po cestě) }
 */
export async function bikeLoop(q) {
  const bike = BIKES[q.bike] ? q.bike : 'trekking';
  const { profile, pace } = BIKES[bike];
  const km = Math.min(150, Math.max(5, Number(q.km) || 30));
  // Délka okruhu vyjde ~5–6× poloměr (ve městě víc objížděk).
  const { r, start, variant, via } = await loopRoute(q, { km, profile, vars: profileVars(bike, q.scenery, q.hills), pace, factor: q.scenery === 'city' ? 6 : 5.2, mapy: BIKES[bike].mapy });
  return {
    ...r, activity: 'bike', kind: 'loop',
    target: km, bike, scenery: q.scenery || 'mixed', hills: q.hills || 'normal', variant,
    start: { lon: start[0], lat: start[1] }, via,
    mapyUrl: mapyUrl(start, r.geometry, bike),
    googleUrl: googleUrl(start, r.geometry),
  };
}

/**
 * Pěší okruh – stejné volby jako na kole (bez typu kola), délka 2–40 km, čas chůze podle hikeMinutes.
 * q.area (hory a příroda z Objevuj, okruh oblasti 10/20 km): start na parkovišti, nádraží nebo v obci u cíle
 * (trailheadFor) a okruh vede přes cíl; trailhead ve výsledku = odkud se jde (a jak blízko cíli okruh vede – miss).
 */
export async function hikeLoop(q) {
  const km = Math.min(40, Math.max(2, Number(q.km) || 10));
  const th = q.area ? await trailheadFor(q, km) : null;
  // Pěšky vyjde okruh ~4,9× poloměr (změřeno: R 2,5 km → 12,2 km); památky v pěším dosahu.
  const { r, start, variant, via } = await loopRoute(th ? { ...q, lat: th.lat, lon: th.lon } : q, {
    km, profile: HIKE.profile, vars: hikeVars(q.scenery, q.hills), factor: HIKE_FACTOR, mapy: HIKE.mapy,
    sights: { radius: Math.max(1, km / 5), n: Math.min(8, Math.max(3, Math.round(km / 3))) },
    aim: th ? { bearing: bearingDeg(th, q), km: th.km } : null,
  });
  return {
    ...r, minutes: hikeMinutes(r.km, r.ascent, r.descent), activity: 'hike', kind: 'loop',
    target: km, scenery: q.scenery || 'mixed', hills: q.hills || 'normal', variant,
    start: { lon: start[0], lat: start[1] }, via,
    ...(th ? { trailhead: { ...th, miss: Math.round(missKm(r.geometry, q) * 10) / 10 } } : {}),
    mapyUrl: mapyUrl(start, r.geometry, 'hike'),
    googleUrl: googleUrl(start, r.geometry, 'walking'),
  };
}
const HIKE_FACTOR = 4.9;

/**
 * Túra tam a zpět (start → cíl → start) profilem pěší turistiky přírodou – túry na víc dní (hikeplan.js). Jen BRouter,
 * bez zálohy Mapy.com: plán na týden by jinak při výpadku BRouteru spotřeboval kredity za 7 tras (bez trasy zůstane
 * v plánu odhad a odkaz do Mapy.com). Čas chůze podle hikeMinutes (DIN 33466); v mezipaměti 7 dní jako ostatní trasy.
 */
export async function hikeThereBack(start, goal, { onMiss } = {}) {
  const p = (x) => `${Math.round(x.lon * 1e4) / 1e4},${Math.round(x.lat * 1e4) / 1e4}`;
  const r = await route({ profile: HIKE.profile, vars: hikeVars('nature', 'normal'), lonlats: [start, goal, start].map(p).join('|') }, 1, onMiss, null);
  return { ...r, minutes: hikeMinutes(r.km, r.ascent, r.descent) };
}

/* ---------- start túry u hor a přírody ---------- */
// Střed místa v přírodě je vrchol, propast, skalní brána nebo hladina jezera – odtud se na túru nevyráží. Start: nejbližší
// místo u cíle, kam se dá dojet autem nebo vlakem – parkoviště, nádraží a zastávky, obce a jejich části (Wikidata, stejný
// zdroj jako nádraží u „vlakem tam“; zdarma a bez klíče). Nic vhodného (nebo Wikidata neodpoví) → start ve středu jako dřív.
const TH_PARKING = ['Q6501349']; // parkoviště
const TH_STATION = ['Q55488', 'Q55678', 'Q494829', 'Q953806']; // železniční stanice a zastávka, autobusové nádraží a zastávka
// sídlo, vesnice, osada, město, obce a jejich části (Česko, Slovensko, Německo, Rakousko, Polsko, Itálie, Švýcarsko)
const TH_TOWN = ['Q486972', 'Q532', 'Q5084', 'Q3957', 'Q515', 'Q15978299', 'Q5153359', 'Q61089180', 'Q6784672', 'Q262166', 'Q116457956',
  'Q667509', 'Q3558970', 'Q747074', 'Q70208', 'Q15284'];
// dotaz do 8 km od cíle (jeden na místo – start okruhu do 40 km bývá blíž); jen přímý druh (P31): s podtřídami
// (P31/P279?) trvá dotaz u Sněžky 20 s a u Pravčické brány nedoběhne (živě 10/2026), takhle 3–6 s
export const TRAILHEAD_KM = 8;
const TH_WAIT_MS = 12000; // déle trasa na start nečeká – dotaz doběhne do mezipaměti a „Jiná trasa“ už start má

function sparqlTrailheads(lat, lon, km, lang = '') {
  return `SELECT ?item ?itemLabel ?coord ?sl ?t WHERE {
  SERVICE wikibase:around {
    ?item wdt:P625 ?coord .
    bd:serviceParam wikibase:center "Point(${lon} ${lat})"^^geo:wktLiteral .
    bd:serviceParam wikibase:radius "${km}" .
  }
  VALUES ?t { ${[...TH_PARKING, ...TH_STATION, ...TH_TOWN].map((t) => `wd:${t}`).join(' ')} }
  ?item wdt:P31 ?t ; wikibase:sitelinks ?sl .
  FILTER NOT EXISTS { ?item wdt:P576 [] }
  FILTER NOT EXISTS { ?item wdt:P5817 ?closed . VALUES ?closed { ${CLOSED.map((x) => `wd:${x}`).join(' ')} } }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "cs,${lang ? `${lang},` : ''}en". }
} LIMIT 3000`;
}

/** Řádky SPARQL → kandidáti { id, name, kind: 'parking' | 'station' | 'town', lat, lon, sitelinks } (druh: parkoviště > nádraží > obec). */
export function trailheadRows(rows) {
  const rank = { parking: 3, station: 2, town: 1 };
  const by = new Map();
  for (const b of rows) {
    const id = String(b.item?.value || '').split('/').pop();
    const name = b.itemLabel?.value;
    const m = /Point\(([-\d.]+) ([-\d.]+)\)/.exec(b.coord?.value || '');
    if (!id || !name || /^Q\d+$/.test(name) || !m) continue;
    const t = String(b.t?.value || '').split('/').pop();
    const kind = TH_PARKING.includes(t) ? 'parking' : TH_STATION.includes(t) ? 'station' : 'town';
    const o = by.get(id);
    if (o) { if (rank[kind] > rank[o.kind]) o.kind = kind; continue; }
    by.set(id, { id, name, kind, lat: Number(m[2]), lon: Number(m[1]), sitelinks: Number(b.sl?.value) || 0 });
  }
  return [...by.values()];
}

/** Kandidáti na start túry do TRAILHEAD_KM od cíle (Wikidata; v mezipaměti 30 dní, prázdný výsledek hodinu). */
export async function trailheadsNear(lat, lon, onMiss) {
  const [la, lo] = [lat.toFixed(3), lon.toFixed(3)];
  const key = `wdqs-trailheads:${la}:${lo}`;
  missing(key, onMiss);
  return cache.wrap(key, (v) => (v.length ? 30 * 864e5 : 3600e3),
    async () => trailheadRows(await wdqs(sparqlTrailheads(la, lo, TRAILHEAD_KM, localLang(lat, lon)), 30000)));
}

// Parkoviště je start túry skoro vždycky, nádraží a zastávka pro cestu vlakem / autobusem taky: „blíž“ o 1 / 0,5 km než obec.
const TH_BONUS = { parking: 1, station: 0.5, town: 0 };
// Známější místo (aspoň 10 jazykových verzí: Špindlerův Mlýn vedle Bedřichova) o 0,3 km „blíž“, položka bez článku
// (zdvojené „Kurort Rathen (Kr Pirna)“ vedle nádraží Kurort Rathen) o 0,2 km dál.
const thScore = (c) => c.km - TH_BONUS[c.kind] - (c.sitelinks >= 10 ? 0.3 : c.sitelinks >= 1 ? 0 : -0.2);
/**
 * Start túry k cíli (target { lat, lon }) z kandidátů trailheadRows: nejblíž cíli (s bonusem parkoviště a nádraží), do maxKm.
 * Obce a osady jen s aspoň dvěma jazykovými verzemi článku – horské osady bez silnice (Růžohorky, Sagesserovy boudy
 * u Sněžky) mají jednu. Je-li u samotného cíle (do 0,5 km) cokoli z nich (Hallstatt, Punkevní žleb u Macochy), dá se
 * dojet až k cíli a start zůstane ve středu → null; nic v dosahu → null. Výsledek { name, kind, lat, lon, km (od cíle) }.
 */
export function pickTrailhead(cands, target, { maxKm }) {
  const all = (cands || []).filter((c) => c && c.name && Number.isFinite(c.lat) && Number.isFinite(c.lon) && TH_BONUS[c.kind] !== undefined)
    .map((c) => ({ ...c, km: haversineKm(target.lat, target.lon, c.lat, c.lon) }));
  if (all.some((c) => c.km < 0.5)) return null;
  const best = all.filter((c) => c.km <= maxKm && (c.kind !== 'town' || c.sitelinks >= 2))
    .sort((a, b) => thScore(a) - thScore(b) || b.sitelinks - a.sitelinks)[0];
  return best ? { name: best.name, kind: best.kind, lat: best.lat, lon: best.lon, km: Math.round(best.km * 10) / 10 } : null;
}

/**
 * Start túry pro okruh délky km: okruh dojde nejdál o průměr své kružnice (2 × km / 4,9) – start dál od cíle by ho minul;
 * zároveň v okruhu oblasti (q.area). Wikidata déle než TH_WAIT_MS nebo chyba → null (start ve středu); limit dotazů ne.
 */
async function trailheadFor(q, km) {
  const maxKm = Math.min(q.area, TRAILHEAD_KM, (0.95 * 2 * km) / HIKE_FACTOR);
  let timer;
  try {
    const cands = await Promise.race([trailheadsNear(q.lat, q.lon, q.onMiss), new Promise((r) => { timer = setTimeout(r, TH_WAIT_MS, null); })]);
    return cands ? pickTrailhead(cands, q, { maxKm }) : null;
  } catch (e) {
    if (isLimit(e)) throw e;
    console.warn(`start túry: ${e.message}`);
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** Směr z a do b ve stupních (0 = sever, 90 = východ) – na pár kilometrů stačí rovinný odhad. */
export function bearingDeg(a, b) {
  const deg = (Math.atan2((b.lon - a.lon) * Math.cos((a.lat * Math.PI) / 180), b.lat - a.lat) * 180) / Math.PI;
  return (deg + 360) % 360;
}
/** Nejmenší vzdálenost trasy (geometrie [lon, lat, …]) od bodu v km. */
const missKm = (geometry, p) => geometry.reduce((m, g) => Math.min(m, haversineKm(p.lat, p.lon, g[1], g[0])), Infinity);

// Nádraží v provozu – bez stavu užívání vyřazen z provozu, mimo provoz, zavřeno pro veřejnost, opuštěno, dočasně uzavřeno.
const CLOSED = ['Q11639308', 'Q56651571', 'Q55570340', 'Q63065035', 'Q55653430'];
// Název nádraží: český, jinak místní (jak ho píše jízdní řád: „Estació de Granollers-Centre“), teprve pak anglický.
function sparqlStations(lat, lon, km, lang = '') {
  const dLat = km / 111;
  const dLon = km / (111 * Math.max(0.2, Math.cos((lat * Math.PI) / 180)));
  const f = (x) => x.toFixed(3);
  return `SELECT ?s ?sLabel ?coord ?sl ?cc ?csl${lang ? ' ?loc' : ''} WHERE {
  VALUES ?t { wd:Q55488 }
  ?s wdt:P31 ?t ; wdt:P625 ?coord ; wikibase:sitelinks ?sl .
  OPTIONAL { ?s wdt:P17 ?c . ?c wdt:P297 ?cc }
  FILTER(geof:latitude(?coord) > ${f(lat - dLat)} && geof:latitude(?coord) < ${f(lat + dLat)} && geof:longitude(?coord) > ${f(lon - dLon)} && geof:longitude(?coord) < ${f(lon + dLon)})
  FILTER NOT EXISTS { ?s wdt:P5817 ?closed . VALUES ?closed { ${CLOSED.map((x) => `wd:${x}`).join(' ')} } }
  OPTIONAL { ?s rdfs:label ?csl FILTER(lang(?csl) = "cs") }${lang ? `
  OPTIONAL { ?s rdfs:label ?loc FILTER(lang(?loc) = "${lang}") }` : ''}
  SERVICE wikibase:label { bd:serviceParam wikibase:language "cs,en". }
} LIMIT 5000`;
}

/** Železniční stanice do km od bodu (Wikidata; v mezipaměti 30 dní po oblastech 0,1° a pásmech po 40 km). */
export async function stationsNear(lat, lon, km, onMiss) {
  const R = Math.ceil(km / 40) * 40;
  const la = Math.round(lat * 10) / 10;
  const lo = Math.round(lon * 10) / 10;
  missing(`wdqs-stations:${la}:${lo}:${R}`, onMiss);
  return cache.wrap(`wdqs-stations:${la}:${lo}:${R}`,(v) => (v.length ? 30 * 864e5 : 3600e3), async () => {
    const rows = await wdqs(sparqlStations(la, lo, R + 10, localLang(la, lo)), 45000);
    const by = new Map();
    for (const b of rows) {
      const id = String(b.s?.value || '').split('/').pop();
      const name = b.csl?.value || b.loc?.value || b.sLabel?.value;
      const m = /Point\(([-\d.]+) ([-\d.]+)\)/.exec(b.coord?.value || '');
      if (!id || !name || /^Q\d+$/.test(name) || !m || by.has(id)) continue;
      by.set(id, { id, name, lat: Number(m[2]), lon: Number(m[1]), sitelinks: Number(b.sl?.value) || 0, cc: b.cc?.value || '' });
    }
    return [...by.values()];
  });
}

/**
 * Je u místa nádraží (do km)? Jen z mezipaměti stationsNear – bez dotazu na Wikidata: true / false,
 * nebo null, když okolí ještě nikdo nehledal (pak rozhoduje, jestli se v zemi jezdí vlakem).
 */
export function stationNearCached(lat, lon, km = 10) {
  const la = Math.round(lat * 10) / 10;
  const lo = Math.round(lon * 10) / 10;
  for (const R of [40, 80, 120, 160]) {
    const list = cache.get(`wdqs-stations:${la}:${lo}:${R}`);
    if (Array.isArray(list) && list.length) return list.some((s) => haversineKm(lat, lon, s.lat, s.lon) <= km);
  }
  return null;
}

// Město z názvu nádraží („Beroun-Závodí“, „Kutná Hora hlavní nádraží“ → beroun, kutna hora; místní názvy
// „Estació de Granollers-Centre“, „Gare de Lyon-Perrache“ → granollers, lyon).
export const townOf = (name) => normalize(String(name).split(/\s*[-–(,]\s*/)[0])
  .replace(/^(estacio|estacion|estacao|gare|stazione|stacja|station|bahnhof)( (de|del|d|di|do|da|of))? /, '')
  .replace(/\b(hlavni|horni|dolni|nadrazi|mesto|zastavka|predmesti|hbf|bahnhof|station|gare|stazione)\b/g, ' ').replace(/\s+/g, ' ').trim();

/**
 * Nádraží pro „vlakem tam, na kole zpět“: vzdušně 0,7–1,15 × km / 1,3 od domova (cesta kličkuje),
 * jedno na město, větší (víc jazykových verzí článku) dřív a střídavě do různých směrů.
 */
export function pickStations(stations, home, km) {
  const d = km / 1.3;
  const ranked = stations.map((s) => ({ ...s, dist: haversineKm(home.lat, home.lon, s.lat, s.lon) }))
    .filter((s) => s.dist >= 0.7 * d && s.dist <= 1.15 * d)
    .sort((a, b) => b.sitelinks - a.sitelinks || Math.abs(a.dist - d) - Math.abs(b.dist - d));
  const towns = new Set();
  let rest = ranked.filter((s) => {
    const t = townOf(s.name);
    if (towns.has(t)) return false;
    towns.add(t);
    return true;
  });
  // po kolech: v každém kole nejvýš jedno nádraží na osminu obzoru (S, SV, V…)
  const out = [];
  while (rest.length) {
    const used = new Set();
    const next = [];
    for (const s of rest) {
      const deg = (Math.atan2((s.lon - home.lon) * Math.cos((home.lat * Math.PI) / 180), s.lat - home.lat) * 180) / Math.PI;
      const sector = Math.floor(((deg + 360 + 22.5) % 360) / 45);
      if (used.has(sector)) next.push(s);
      else {
        used.add(sector);
        out.push(s);
      }
    }
    rest = next;
  }
  return out;
}

// IDOS zná hlavní nádraží jako „hl.n.“ (Kutná Hora hl.n.).
const idosName = (name) => String(name).replace(/ hlavní nádraží$/, ' hl.n.');
function trainLinks(q, st, home) {
  const label = String(q.label || '').trim();
  const latlon = (p) => `${p[1].toFixed(5)},${p[0].toFixed(5)}`;
  return {
    idosUrl: label && q.cc === 'CZ' && st.cc === 'CZ' ? `https://idos.cz/vlakyautobusy/spojeni/?f=${encodeURIComponent(label)}&t=${encodeURIComponent(idosName(st.name))}` : null,
    googleUrl: `https://www.google.com/maps/dir/?${new URLSearchParams({ api: '1', origin: latlon(home), destination: latlon([st.lon, st.lat]), travelmode: 'transit' })}`,
  };
}

/**
 * Vlakem tam, na kole zpět. q jako u bikeLoop + label a cc domova (pro odkaz do IDOS); variant = pořadí
 * kandidáta. Trasa nádraží → domov; nesedí-li délka (0,75–1,35 × km), zkusí další nádraží (max. 3 pokusy).
 */
export async function bikeFromStation(q) {
  const bike = BIKES[q.bike] ? q.bike : 'trekking';
  const { profile, pace } = BIKES[bike];
  const vars = profileVars(bike, q.scenery, q.hills);
  const km = Math.min(150, Math.max(5, Number(q.km) || 30));
  const home = [Math.round(q.lon * 1e4) / 1e4, Math.round(q.lat * 1e4) / 1e4];
  const variant = Math.max(0, Math.round(Number(q.variant) || 0)) % 1000 || 0;
  const stations = await stationsNear(q.lat, q.lon, (1.15 * km) / 1.3, q.onMiss).catch((e) => {
    throw isLimit(e) ? e : Object.assign(new Error(`Nádraží: ${e.message}`), { code: 'WDQS' });
  });
  const cands = pickStations(stations, q, km);
  if (!cands.length) {
    throw Object.assign(new Error(`Ve vzdálenosti ~${Math.round(km / 1.3)} km vzdušnou čarou se nenašlo vhodné nádraží – zkus jinou délku jízdy.`), { code: 'NO_STATION' });
  }
  // Nesedí-li žádné, zůstane první zkoušené – „Jiné nádraží“ (varianta + 1) pak vždy ukáže jiné.
  let best = null;
  for (let i = 0; i < Math.min(3, cands.length); i++) {
    const idx = (variant + i) % cands.length;
    const st = cands[idx];
    const r = await route({ profile, vars, lonlats: `${st.lon},${st.lat}|${home[0]},${home[1]}` }, pace, q.onMiss, { routeType: BIKES[bike].mapy, pts: [[st.lon, st.lat], home] });
    const ok = r.km >= km * 0.75 && r.km <= km * 1.35;
    if (ok || !best) best = { r, st, idx };
    if (ok) break;
  }
  const { r, st, idx } = best;
  const from = [st.lon, st.lat];
  return {
    ...r, activity: 'bike', kind: 'train',
    target: km, bike, scenery: q.scenery === 'nature' ? 'nature' : 'mixed', hills: q.hills || 'normal', variant: idx,
    start: { lon: st.lon, lat: st.lat }, end: { lon: home[0], lat: home[1] }, via: [],
    station: { name: st.name, lat: st.lat, lon: st.lon, cc: st.cc },
    train: trainLinks(q, st, home),
    mapyUrl: mapyUrl(from, r.geometry, bike, home),
    googleUrl: googleUrl(from, r.geometry, 'bicycling', home),
  };
}

// DEMO režim (bez sítě): kruh zadané délky kolem bodu.
function mockRing(q, km, amp) {
  const rKm = km / (2 * Math.PI);
  return Array.from({ length: 73 }, (_, i) => {
    const a = (i / 72) * 2 * Math.PI;
    return [q.lon + (rKm / (111 * Math.cos((q.lat * Math.PI) / 180))) * Math.sin(a), q.lat + (rKm / 111) * (1 - Math.cos(a)), 200 + Math.round(amp * Math.sin(a * 2))];
  });
}

export function mockBikeLoop(q) {
  const km = Math.min(150, Math.max(5, Number(q.km) || 30));
  const geometry = mockRing(q, km, 60);
  const start = [q.lon, q.lat];
  const bike = BIKES[q.bike] ? q.bike : 'trekking';
  return {
    km, ascent: Math.round(km * 8), descent: Math.round(km * 8), minutes: Math.round((km / 16) * 60 * BIKES[bike].pace),
    unpavedPct: 20, cyclePct: 35, trailPct: 10, roadPct: 10, busyPct: 5, geometry, activity: 'bike', kind: 'loop',
    target: km, bike, scenery: q.scenery || 'mixed', hills: q.hills || 'normal', variant: Number(q.variant) || 0,
    start: { lon: q.lon, lat: q.lat }, via: [], mapyUrl: mapyUrl(start, geometry, bike), googleUrl: googleUrl(start, geometry),
  };
}

export function mockHikeLoop(q) {
  const km = Math.min(40, Math.max(2, Number(q.km) || 10));
  // u hor a přírody (area) vymyšlené parkoviště jižně od cíle – kruh z něj dojde právě k cíli (průměr kruhu km / π)
  const d = Math.round((km / Math.PI) * 10) / 10;
  const th = q.area ? { name: 'Demo parkoviště', kind: 'parking', lat: Math.round((q.lat - d / 111) * 1e4) / 1e4, lon: q.lon, km: d } : null;
  const from = th ? { lat: th.lat, lon: th.lon } : q;
  const geometry = mockRing(from, km, 40);
  const start = [from.lon, from.lat];
  const ascent = Math.round(km * 20);
  return {
    km, ascent, descent: ascent, minutes: hikeMinutes(km, ascent, ascent), unpavedPct: 45, cyclePct: 5, trailPct: 60, roadPct: 5, busyPct: 0, geometry,
    activity: 'hike', kind: 'loop', target: km, scenery: q.scenery || 'mixed', hills: q.hills || 'normal', variant: Number(q.variant) || 0,
    start: { lon: from.lon, lat: from.lat }, via: [], ...(th ? { trailhead: { ...th, miss: Math.round(missKm(geometry, q) * 10) / 10 } } : {}),
    mapyUrl: mapyUrl(start, geometry, 'hike'), googleUrl: googleUrl(start, geometry, 'walking'),
  };
}

/** DEMO: vymyšlené nádraží ~km / 1,3 na sever a oblouk z něj domů. */
export function mockBikeFromStation(q) {
  const km = Math.min(150, Math.max(5, Number(q.km) || 30));
  const bike = BIKES[q.bike] ? q.bike : 'trekking';
  const d = km / 1.3;
  const st = { name: 'Demo nádraží', lat: Math.round((q.lat + d / 111) * 1e4) / 1e4, lon: q.lon, cc: q.cc || 'CZ' };
  const bulge = (0.35 * d) / (111 * Math.cos((q.lat * Math.PI) / 180));
  const r5 = (x) => Math.round(x * 1e5) / 1e5;
  const geometry = Array.from({ length: 61 }, (_, i) => {
    const t = i / 60;
    return [r5(q.lon + bulge * Math.sin(Math.PI * t)), r5(st.lat * (1 - t) + q.lat * t), 260 - Math.round(60 * t) + Math.round(15 * Math.sin(t * 9))];
  });
  const from = [st.lon, st.lat];
  const home = [q.lon, q.lat];
  return {
    km, ascent: Math.round(km * 6), descent: Math.round(km * 6) + 60, minutes: Math.round((km / 16) * 60 * BIKES[bike].pace),
    unpavedPct: 15, cyclePct: 40, trailPct: 5, roadPct: 15, busyPct: 5, geometry, activity: 'bike', kind: 'train',
    target: km, bike, scenery: q.scenery === 'nature' ? 'nature' : 'mixed', hills: q.hills || 'normal', variant: Number(q.variant) || 0,
    start: { lon: st.lon, lat: st.lat }, end: { lon: q.lon, lat: q.lat }, via: [],
    station: st, train: trainLinks(q, st, home),
    mapyUrl: mapyUrl(from, geometry, bike, home), googleUrl: googleUrl(from, geometry, 'bicycling', home),
  };
}
