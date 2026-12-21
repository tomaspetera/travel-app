#!/usr/bin/env node
// ATLAS server – API pro vyhledávání letenek + statický frontend z public/.
// Spuštění: node server/index.js   (Node 20+, žádné závislosti)
import http from 'node:http';
import { createReadStream, readFileSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';
import zlib from 'node:zlib';
import { config } from './config.js';
import { suggest, resolveOrigins, geocodeExplore, loadPlaces } from './lib/places.js';
import { NATURE_KINDS } from './lib/names.js';
import { search, UserError, legBagCzk } from './lib/search.js';
import { stayProviders } from './providers/stays/index.js';
import { activeProviders, providerStatus } from './providers/index.js';
import { fxInfo, loadRates } from './lib/fx.js';
import { cache } from './lib/cache.js';
import { airportsNear, getAirport, countryAt, COUNTRY_BY_ISO } from './lib/airports.js';
import { accessOpts, airportAccess, carTrip, fuelCountry, normalizeAccess } from './lib/access.js';
import { addDays, todayYmd } from './lib/dates.js';
import { weatherAt, parsePts, tzAt } from './lib/weather.js';
import { searchStays, checkStay } from './lib/stays.js';
import { partnerLookups } from './lib/partnerids.js';
import { searchCars } from './lib/cars.js';
import { findPlaces, findTrips, mockPlaces, mockTrips, placesCached, tripsCached, countryHighlights, countryCached, countryWithDistance, mockCountry, countryCategory, countryCatCached, mockCountryCat, withDistance, COUNTRY_CATS } from './lib/poi.js';
import { planTrips } from './lib/roadtrip.js';
import { keepInRegion } from './lib/regions.js';
import { BIKES, bikeLoop, mockBikeLoop, hikeLoop, mockHikeLoop, bikeFromStation, mockBikeFromStation } from './lib/bike.js';
import { planItinerary, keepOf } from './lib/itinerary.js';
import { planHikes, mockHikePlan, natureAreaAt } from './lib/hikeplan.js';
import { planStay, StayPlanError } from './lib/stayplan.js';
import { kiwi } from './providers/kiwi.js';
import { isYmd, daysBetween } from './lib/dates.js';
import { affiliateOn, partnerLinks } from './lib/links.js';
import { HttpError, publicMessage } from './lib/http.js';
import { makeTrip } from './lib/fares.js';
import { airportClimate, climateAt, countryClimate, seasonMonth, sourceText } from './lib/climate.js';
import { cityPhotos, photosCached, unsplashDownload } from './lib/photos.js';
import { groundQuery, groundInfo, GroundError } from './lib/ground.js';
import { fuelInfo, fuelText, refreshFuel } from './lib/fuel.js';
import { serveIndex, serveServiceWorker, contentVersion } from './lib/pwa.js';
import { headTags, robotsTxt, sitemapXml, llmsTxt, sendGenerated, serveManifest, serveNotFound, movedTo } from './lib/seo.js';
import { serveLegal } from './lib/pravni.js';
import { serveContent, livePaths, contentLinks } from './lib/obsah.js';
import { cheapestReturn, routePricesOn } from './lib/trasa-ceny.js';
import { BRAND } from './brand.js';
import { mapyOn, mapyReady, mapyStatus, parseTile, mapyTile } from './lib/mapy.js';
import { cleanReport, recordClientError, clientErrorCount, MAX_BODY as CLIENT_ERR_MAX } from './lib/clienterr.js';
import { RateLimiter } from './lib/ratelimit.js';
import { upstashTraces, memoryTraces, makeTraces, cleanTrace, MAX_BODY as TRACE_MAX } from './lib/traces.js';
import { upstashCounts, memoryCounts, makeCounter, clampDays, statsKeyOk, EVENTS, SERVER_EVENTS, MAX_BODY as COUNT_MAX } from './lib/counts.js';
import { upstashStore, memoryStore, cachedStore, createShare, loadShare, sharePage, inviteMeta, invitePage, ogPhoto, PREVIEW_BOT, PREVIEW_CSP, MAX_JSON as SHARE_MAX, ID_RE as SHARE_ID } from './lib/shortlinks.js';
import { sharedRuns, gate, perClient, recentResults, breathe } from './lib/crowd.js';
import { SECURITY_HEADERS, API_CSP, pageCsp, clientIp, crossSite } from './lib/security.js';

const PUBLIC = path.join(config.root, 'public');
const DATA = path.join(config.root, 'data');
const INDEX_FILE = path.join(PUBLIC, 'index.html');
// Soubory aplikace pro service worker a stránku (pwa.js); salt = název, popis a adresa webu, které server dosazuje do
// stránky a manifestu – i jejich změna je nová verze aplikace
const appDirs = () => ({ publicDir: PUBLIC, dataDir: DATA, salt: JSON.stringify([BRAND, config.publicUrl]) });
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.mp4': 'video/mp4', '.ico': 'image/x-icon',
  '.webmanifest': 'application/manifest+json', '.txt': 'text/plain; charset=utf-8', '.woff2': 'font/woff2', '.md': 'text/plain; charset=utf-8',
};

function wantsGzip(req) {
  return /\bgzip\b/.test(req.headers['accept-encoding'] || '');
}
function wantsBr(req) {
  return /\bbr\b/.test(req.headers['accept-encoding'] || '');
}
// Zkomprimované soubory aplikace v paměti (brotli / gzip jednou na verzi souboru): menší přenos na mobilu a rychlejší
// odpověď – soubor se nekomprimuje znovu při každém otevření.
const packed = new Map();
function packedFile(file, st) {
  let p = packed.get(file);
  if (!p || p.mtime !== st.mtimeMs || p.size !== st.size) { p = { mtime: st.mtimeMs, size: st.size, raw: readFileSync(file) }; packed.set(file, p); }
  return p;
}
// ETag podle obsahu: nasazení posune čas změny u všech souborů (Last-Modified), nezměněné ale dál odpoví 304 –
// po nasazení se stáhne jen to, co se opravdu změnilo (bez ETagu celá aplikace znovu, ~600 kB)
const etagOf = (file, st) => { const p = packedFile(file, st); return p.etag || (p.etag = `"${createHash('sha1').update(p.raw).digest('base64url').slice(0, 22)}"`); };
// Otisk obsahu jako v adrese ze stránky (js/app.js?v=… – server/lib/pwa.js versionAssets), jednou na verzi souboru
const versionOf = (file, st) => { const p = packedFile(file, st); return p.ver || (p.ver = contentVersion(p.raw)); };
// Adresa s otiskem obsahu se nikdy nezmění: prohlížeč ji drží rok bez ptaní serveru (nová verze = nová adresa).
// Cloudflare před Renderem soubory neukládá (cf-cache-status: DYNAMIC) – každý požadavek bez mezipaměti prohlížeče
// dojde až sem.
const IMMUTABLE = 'public, max-age=31536000, immutable';
function packedBody(file, st, enc) {
  const p = packedFile(file, st);
  if (enc === 'br') return p.br || (p.br = zlib.brotliCompressSync(p.raw, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 9, [zlib.constants.BROTLI_PARAM_SIZE_HINT]: p.raw.length } }));
  return p.gz || (p.gz = zlib.gzipSync(p.raw, { level: 9 }));
}

// Odpovědi API brotli kvality 4: o ~12 % menší než gzip za stejný čas procesoru (vyšší kvalita by na Renderu zdarma
// zdržovala) – stejné nastavení i pro průběžné výsledky hledání (streamSearch).
const BR_API = { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 4 } };
function sendJson(req, res, status, obj, extra = {}) {
  const body = Buffer.from(JSON.stringify(obj));
  // 429: za kolik sekund to z této adresy půjde znovu (rateLimited) – standardní hlavička pro prohlížeč i proxy
  const retry = status === 429 && req.retryAfter ? { 'Retry-After': String(req.retryAfter) } : {};
  const headers = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...retry, ...extra };
  const enc = body.length > 1024 ? (wantsBr(req) ? 'br' : wantsGzip(req) ? 'gzip' : '') : '';
  // Podoba odpovědi (br / gzip / bez) podle Accept-Encoding: veřejná mezipaměť ji tak nedá klientovi, který ji neumí
  if (body.length > 1024) headers.Vary = headers.Vary ? `${headers.Vary}, Accept-Encoding` : 'Accept-Encoding';
  if (enc) {
    headers['Content-Encoding'] = enc;
    res.writeHead(status, headers);
    res.end(enc === 'br' ? zlib.brotliCompressSync(body, BR_API) : zlib.gzipSync(body));
  } else {
    res.writeHead(status, headers);
    res.end(body);
  }
}

function serveFile(req, res, file, { maxAge = 300, version = null } = {}) {
  let st;
  try {
    st = statSync(file);
    if (!st.isFile()) throw new Error('not a file');
  } catch {
    return false;
  }
  const type = MIME[path.extname(file).toLowerCase()] || 'application/octet-stream';
  // version = ?v= z adresy: jen přesně tento obsah smí do mezipaměti napořád. Jiný otisk (stránka starší či novější
  // verze, než má server – po nasazení) i adresa bez něj dostanou dnešní soubor jako dřív, tedy podle maxAge.
  const immutable = Boolean(version) && st.size < 3e6 && versionOf(file, st) === version;
  // maxAge 0 = no-cache: prohlížeč (i service worker) se u každého použití zeptá serveru (304 je levné)
  const headers = { 'Content-Type': type, 'Cache-Control': immutable ? IMMUTABLE : maxAge > 0 ? `public, max-age=${maxAge}` : 'no-cache', 'Last-Modified': st.mtime.toUTCString() };
  // X-Atlas-Hash: service worker podle ní pozná, že obsah opravdu patří k otisku v adrese (sw.js confirmed) – vlastní
  // hlavičku Cloudflare nemění, Cache-Control může (Browser Cache TTL)
  if (immutable) headers['X-Atlas-Hash'] = version;
  const compressible = /text|json|javascript|svg/.test(type) && st.size > 1024;
  if (compressible) headers.Vary = 'Accept-Encoding';
  else headers['Accept-Ranges'] = 'bytes';
  const enc = compressible ? (wantsBr(req) ? 'br' : wantsGzip(req) ? 'gzip' : '') : '';
  // ETag podle obsahu a komprese (br / gzip / bez – každá podoba souboru má vlastní)
  if (st.size < 3e6) headers.ETag = etagOf(file, st).replace(/"$/, enc ? `-${enc}"` : '"');
  // If-None-Match má přednost před If-Modified-Since (RFC 9110) – shodný obsah = 304, i když se soubor nasadil znovu
  const inm = req.headers['if-none-match'];
  if (inm && headers.ETag ? inm.split(/\s*,\s*/).some((t) => t.replace(/^W\//, '') === headers.ETag || t === '*')
    : req.headers['if-modified-since'] && new Date(req.headers['if-modified-since']) >= new Date(st.mtime.toUTCString())) {
    res.writeHead(304, headers);
    res.end();
    return true;
  }
  // Rozsah bajtů (video na webu, public/video): Safari na iPhonu bez odpovědi 206 video nepřehraje a přetáčení
  // stáhne jen potřebný kus. Jen jeden rozsah a jen u nekomprimovaných souborů; víc rozsahů = celý soubor (200).
  const range = !compressible && /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
  if (range && (range[1] || range[2])) {
    const start = range[1] ? Number(range[1]) : Math.max(0, st.size - Number(range[2]));
    const end = range[1] && range[2] ? Math.min(Number(range[2]), st.size - 1) : st.size - 1;
    if (start > end) {
      res.writeHead(416, { 'Content-Range': `bytes */${st.size}` });
      res.end();
      return true;
    }
    headers['Content-Range'] = `bytes ${start}-${end}/${st.size}`;
    headers['Content-Length'] = end - start + 1;
    res.writeHead(206, headers);
    createReadStream(file, { start, end }).pipe(res);
    return true;
  }
  if (enc && st.size < 3e6) {
    const body = packedBody(file, st, enc);
    headers['Content-Encoding'] = enc;
    headers['Content-Length'] = body.length;
    res.writeHead(200, headers);
    res.end(body);
  } else if (enc === 'gzip') {
    headers['Content-Encoding'] = 'gzip';
    res.writeHead(200, headers);
    createReadStream(file).pipe(zlib.createGzip()).pipe(res);
  } else {
    headers['Content-Length'] = st.size;
    res.writeHead(200, headers);
    createReadStream(file).pipe(res);
  }
  return true;
}

// Tělo nad limit: dál se nečte a odpověď 413 spojení zavře (badBody) – dřív se spojení utrhlo hned a klient
// nedostal žádnou odpověď.
function readBody(req, limit = 64 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      if (size > limit) return;
      size += c.length;
      if (size > limit) {
        chunks.length = 0;
        req.pause();
        reject(Object.assign(new UserError('Příliš velký požadavek'), { status: 413 }));
      } else chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

/** Souřadnice z adresy: chybějící nebo prázdná → NaN (Number(null) i Number('') je 0 – bod 0,0 v Guinejském zálivu). */
export const coordOf = (v) => (v == null || String(v).trim() === '' ? NaN : Number(v));
/** Poloha pro místa v okolí na 3 desetinná místa (~100 m): na okruh km stačí a přesná GPS (Objevuj → Tady) nepůjde dál
 *  Wikidatům a Wikipedii ani do mezipaměti – pojistka i pro starší klienty, nový zaokrouhlí sám (places.js exGeo). */
const poiCoord = (v) => Math.round(coordOf(v) * 1000) / 1000;

/** Datum YYYY-MM-DD, které opravdu existuje: 2027-02-30 isYmd pustí a Date ho tiše posune na 2. 3. */
export const realYmd = (s) => isYmd(s) && addDays(s, 0) === s;

/** Endpoint jen pro POST zavolaný jinou metodou: 405 s hlavičkou Allow (ne 404 „Neznámý endpoint“). */
const POST_ONLY = new Set(['/api/itinerary', '/api/hikeplan', '/api/roadtrip', '/api/stayplan', '/api/bike', '/api/hike', '/api/search']);

/** Chyba požadavku mimo API (poškozená adresa, cesta mimo public/): krátký český text. */
function sendText(res, status, text) {
  res.writeHead(status, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(text);
}

/** Chyba čtení těla: nad limit 413 (spojení se pak zavře, zbytek těla se nečte), jinak neplatný JSON 400. */
const badBody = (req, res, e) => (e && e.status === 413
  ? sendJson(req, res, 413, { error: e.message }, { Connection: 'close' })
  : sendJson(req, res, 400, { error: 'Neplatný JSON' }));

// Limity z jedné adresy za 10 minut (RateLimiter: omezená paměť, při návalu se nemaže všem najednou)
const hits = new RateLimiter();
const rechecks = new RateLimiter(); // přepočty trasy přes víc míst (stayplan s bases): vlastní limit, do hledání se nepočítají
const verifies = new RateLimiter(); // živé ověření ceny (/api/verify): vlastní limit, do hledání se nepočítá
const stayChecks = new RateLimiter(); // ověření volna hotelu při výběru (/api/stays/check)
const explores = new RateLimiter(); // Objevuj (místa, program, výlety, kolo, pěšky): vlastní limit, do hledání se nepočítá
const mapySugs = new RateLimiter(); // návrhy Mapy.com v hledání Objevuj (každý dotaz – Mapy.com se neukládá)
const tileHits = new RateLimiter(); // dlaždice Mapy.com přes server (každá – Mapy.com se neukládá)
const clientErrs = new RateLimiter({ windowMs: 60 * 60e3 }); // hlášení chyb z prohlížeče (/api/client-error): 30 za hodinu z jedné adresy
const photoHits = new RateLimiter(); // fotky měst mimo mezipaměť serveru (Wikimedia, Pexels, Unsplash)
const photoDls = new RateLimiter(); // hlášení použité fotky Unsplash (/api/photo-download): 20 za 10 minut z jedné adresy
const shareHits = new RateLimiter({ windowMs: 60 * 60e3 }); // nové krátké odkazy (/api/share): 30 za hodinu z jedné adresy
// Krátké odkazy na sdílenou cestu: Upstash, v demu paměť; bez klíčů vypnuté (aplikace pošle dlouhý odkaz). Před úložištěm
// mezipaměť serveru (cachedStore) – opakovaná otevření a náhledy sítí neubírají z měsíčního stropu příkazů Upstash.
const shareStore = config.upstashUrl && config.upstashToken ? cachedStore(upstashStore(config.upstashUrl, config.upstashToken)) : config.mock ? cachedStore(memoryStore()) : null;
// Otevření krátkého odkazu mimo mezipaměť (= příkaz do Upstash): 60 za 10 minut z jedné adresy – zkoušení náhodných id
// by jinak strop zdarma vyčerpalo všem a odkazy by do konce měsíce nešly otevřít.
const shareGets = new RateLimiter();
// Limit adresy obejde, kdo má mnoho adres (IPv6 /64 za /64, botnet): proto ještě celkem nejvýš 2 000 čtení mimo
// mezipaměť za hodinu ze všech adres. Běžné otevírání odkazů (desítky za hodinu) ho nenarazí a útok strop zdarma
// (500 000 měsíčně) vyčerpá nejdřív za ~10 dní místo za hodinu. Nad ním 503 (stránka /c/ bez náhledu, ale
// s přesměrováním do aplikace) – čekání na jinou adresu nepomůže, tak ne 429.
const shareGetsAll = new RateLimiter({ windowMs: 60 * 60e3 });
// Totéž u nových odkazů: každý až ~63 kB na 400 dní, takže střídání sítí /64 (30 za hodinu z každé) by za hodinu
// zaplnilo 256 MB zdarma a s nimi by přestaly jít otevírat odkazy i zápisy počtů. Celkem nejvýš 60 za hodinu
// a 300 za den (běžné sdílení jsou jednotky až desítky denně): útok pak zaplní úložiště nejdřív za ~2 týdny.
// Nad stropem 503 – aplikace pošle dlouhý odkaz (sharelink.js shortOff), sdílení tedy funguje dál. Denní strop je
// prostý počet za den (UTC), ne RateLimiter: ten by s denním oknem porušil slib, že limity drží nejdéle hodinu.
const shareAddsAll = new RateLimiter({ windowMs: 60 * 60e3 });
const shareAddsDay = { day: '', n: 0 };
const shareAddsOver = () => {
  const day = new Date().toISOString().slice(0, 10);
  if (shareAddsDay.day !== day) Object.assign(shareAddsDay, { day, n: 0 });
  if (shareAddsDay.n >= _shareBudget.addsPerDay || shareAddsAll.hit('all', _shareBudget.addsPerHour) > 0) return true;
  shareAddsDay.n++;
  return false;
};
export const _shareBudget = { perHour: 2000, addsPerHour: 60, addsPerDay: 300 }; // testy snižují
const shareGetLimited = (req, id) => !shareStore.has('s:' + id) && rateLimited(req, 60, shareGets);
const shareGetsOver = (id) => !shareStore.has('s:' + id) && shareGetsAll.hit('all', _shareBudget.perHour) > 0;
// Stránky /c/ a /j/ (náhled a přesměrování) nejsou stránka aplikace: verze, kterou žádný service worker nemá – starší
// service worker (z doby před /j/) by je jinak uložil místo stránky aplikace (sw.js remember ukládá stránku bez verze)
// a offline by se otevřelo jen „Otevírám…“ s nekonečným přesměrováním
// CSP bez skriptů (shortlinks.js PREVIEW_CSP): text ze sdíleného odkazu na stránce nic nespustí
const PREVIEW_BUILD = { 'X-Atlas-Build': 'preview', 'Content-Security-Policy': PREVIEW_CSP };
// fotka cíle do náhledu odkazu: z mezipaměti fotek, nová nejvýš 3 s (odkaz bez fotky má obecný náhled ATLASu) →
// { img, lic } | null; náhled autora ani licenci neukáže – z Commons jen CC0 a volné dílo (ogPhoto podle licence)
export const previewPhoto = async (place, photos = cityPhotos) => {
  const r = (await Promise.race([photos([place]), new Promise((ok) => setTimeout(() => ok(null), 3000).unref())])) || {};
  const lic = String(r.lic?.[place] || ''), img = ogPhoto(String(r.photos?.[place] || ''), lic);
  return img ? { img, lic } : null;
};
// Souhrnné denní počty (server/lib/counts.js): Upstash, jinak paměť procesu. Počítadlo dostane jen název události –
// adresa slouží jen limitu (countHits), nikam se neukládá.
const counter = makeCounter(config.upstashUrl && config.upstashToken ? upstashCounts(config.upstashUrl, config.upstashToken) : memoryCounts());
const countHits = new RateLimiter(); // události z prohlížeče (/api/count): 120 za 10 minut z jedné adresy
// …a stejná událost z jedné adresy nejvýš 30× za 10 minut (klíč adresa|událost jen v paměti limitu, k počtům se
// neukládá) – jedna adresa tak jedno číslo nenafoukne celým limitem 120; stejně i app_open z /api/health
const countPairs = new RateLimiter();
const statsFails = new RateLimiter({ windowMs: 60 * 60e3 }); // špatný klíč k /api/stats a /api/traces: 10 za hodinu z jedné adresy
// Záznam návštěv jen se souhlasem (server/lib/traces.js): úložiště jako počty, adresa slouží jen limitu traceHits
const traces = makeTraces(config.upstashUrl && config.upstashToken ? upstashTraces(config.upstashUrl, config.upstashToken) : memoryTraces());
export const _traces = traces; // testy
const traceHits = new RateLimiter(); // POST /api/trace: 30 za 10 minut z jedné adresy (odeslání při odchodu ze stránky)
// …a nových návštěv (ID, o kterém traces neví) z jedné adresy nejvýš 3 za hodinu: denní strop 300 by jinak jedna
// adresa zaplnila vymyšlenými ID. Skutečná nová návštěva je až po 30 minutách nečinnosti (count.js), 3 tedy stačí.
// Okno hodina, ne den: O aplikaci slibuje, že si server IP adresu pamatuje nejdéle hodinu (hlídá test/about.test.js).
// Adresa jen v paměti limitu, k záznamu se nedostane; nad limitem se záznam tiše zahodí (spolu s HOUR_CAP v traces.js).
const traceIds = new RateLimiter({ windowMs: 60 * 60e3 });
const wxHits = new RateLimiter(); // předpověď mimo mezipaměť serveru (MET Norway)
const fxHits = new RateLimiter(); // kurzy pro okno země (/api/fx): klient je bere jednou denně, 60 za 10 minut stačí
// clientIp (server/lib/security.js): na Renderu adresa od Cloudflare, ne podvrhnutelná první z X-Forwarded-For
/** Nad limitem → true a req.retryAfter = za kolik sekund to půjde znovu (hlavička Retry-After u 429). */
function rateLimited(req, max = config.searchesPer10Min, bucket = hits, n = 1) {
  const wait = bucket.hit(clientIp(req), max, Date.now(), n);
  if (wait) req.retryAfter = wait;
  return wait > 0;
}

// Objevuj: do limitu se počítá jen požadavek, který opravdu půjde na Wikidata, Wikipedii nebo BRouter – odpověď celá
// z mezipaměti serveru (stejné místo podruhé, návrat do Objevuj, už jednou spočítaná trasa) je zdarma. V DEMO se počítá vše.
const TOO_MANY_EXPLORE = { error: 'Příliš mnoho požadavků – zkus to za pár minut.' };
// Odpovědi z mezipaměti mají vlastní, štědrý limit (5× víc) – výpočet okruhů výletů zabere CPU i z mezipaměti a nesmí
// jít opakovat donekonečna; běžný uživatel se k němu nepřiblíží.
const exploresCached = new RateLimiter();
const exploreLimited = (req, cached = false) => (cached && !config.mock
  ? rateLimited(req, 5 * config.explorePer10Min, exploresCached)
  : rateLimited(req, config.explorePer10Min, explores));
/** Kolo a pěšky: mezipaměť se pozná až během plánování (trasy z BRouteru) – započte nejvýš jednou, nad limitem výjimka code 'LIMIT'. */
function exploreCharge(req) {
  let done = false;
  return () => {
    if (done) return;
    done = true;
    if (rateLimited(req, config.explorePer10Min, explores)) throw Object.assign(new Error(TOO_MANY_EXPLORE.error), { code: 'LIMIT' });
  };
}

// Stejné hledání z téže adresy, které ještě běží: `${ip}|${tělo}` → počet běžících kopií
const runningSearches = new Map();
// bez „zkus to za pár minut“: aplikace vedle hlášky ukáže tlačítko s přesnou dobou z Retry-After („Zkusit znovu za 8 min“)
const TOO_MANY = { error: 'Příliš mnoho hledání za krátkou dobu.' };
// Nával (server/lib/crowd.js): stejné hledání od kohokoli, které ještě běží, se jen připojí; různých nejvýš
// config.searchConcurrency naráz, dalších config.searchQueue čeká, nad tím 503 česky (aplikace hlášku ukáže).
const searchRuns = sharedRuns();
const searchGate = gate(config.searchConcurrency, config.searchQueue);
const BUSY = { error: 'Teď hledám pro hodně lidí najednou – zkus to prosím za minutu.' };
// Fronta je společná – jedna adresa v ní smí mít naráz nejvýš config.searchPerClient hledání (běží i čekají), jinak by ji
// v rámci svého limitu zaplnila sama a ostatní by dostávali 503. Místo se vrátí, jakmile hledání skončí (i chybou) nebo
// klient odejde (zavřená stránka, zrušené hledání) – i když jeho hledání, pokud už běží, ještě doběhne.
// Export jen pro testy (počty se po skončení vrátí na prázdno).
export const _searchClients = perClient();
const MANY_AT_ONCE = { error: 'Z tvého připojení teď běží moc hledání naráz – počkej prosím, až některé doběhne, a zkus to znovu.' };
// Hotový výsledek na chvíli i pro další se stejným dotazem – searchRuns sdílí jen právě běžící hledání. Radar na přehledu
// posílá z jednoho domova pořád tentýž dotaz a návštěvníci chodí postupně: každý další z Prahy by ho jinak počítal znovu
// (1–3 s procesoru, na Renderu zdarma desítky sekund; zátěžový test: 200 návštěvníků = ~100× tentýž radar). Jen úplný
// výsledek (completeResult), nejvýš config.searchResultTtlS a klíč i s dnešním datem (dotaz „od dneška“ se o půlnoci
// mění). Drží se hotový řádek odpovědi (ndjsonLine) – bez dalšího převodu na JSON, nejvýš config.searchResultMb MB.
// Úplný výsledek radaru navíc déle (config.searchStaleS, ve stejném stropu paměti) jako starší – viz revalidate níž.
// Export jen pro testy.
export const _recentSearches = recentResults({ ttlMs: config.searchResultTtlS * 1000, staleMs: config.searchStaleS * 1000, maxBytes: config.searchResultMb * 2 ** 20 });
let readyHits = 0; // kolikrát hotový výsledek ušetřil hledání (/api/health → searches)
// starší výsledek radaru (/api/health → searches): kolikrát ho někdo dostal, kolik přepočtů na pozadí se rozběhlo, kolik
// z nich nedalo nový úplný výsledek (chyba, výpadek zdroje – starší pak platí dál) a kolikrát se přepočet kvůli frontě
// vůbec nespustil (refreshRoom). `ready` v /api/health počítá i starší výsledky radaru, které ještě žijí.
const swr = { staleHits: 0, staleRefreshes: 0, staleFailed: 0, staleSkipped: 0 };

/**
 * Klíče hledání z těla dotazu: share = běžící hledání (searchRuns), recent = hotový výsledek (_recentSearches, i s dnešním
 * datem – dotaz „od dneška“ se o půlnoci mění a starší výsledek radaru tak nikdy nepřejde přes půlnoc). Celé tělo kromě
 * newerThanS (jen „starší výsledek ano, ale mladší než tolik sekund“ – výsledek nemění) – domov, okruh, režim (noci, dny
 * odletu a návratu, odlet od), termíny, počet lidí, cesta na letiště i 🏠 vlastní ceny; nic proměnlivého aplikace
 * neposílá (SearchHelp.radarQuery), takže radar z Prahy pro 2 os. sdílí každý, kdo ho má stejně nastavený.
 * → { body (pro search), share, recent, maxAgeS (starší výsledek jen mladší než tolik s; bez newerThanS Infinity) }
 */
export function searchKeys(raw) {
  const { newerThanS, ...body } = raw;
  const share = JSON.stringify(body);
  return { body, share, recent: `${todayYmd()}|${share}`, maxAgeS: typeof newerThanS === 'number' && newerThanS >= 0 ? newerThanS : Infinity };
}

/** Uložit úplný výsledek (completeResult) jako hotový řádek; výsledek radaru (radar: true) i jako starší. → result */
function keepResult(body, recentKey, result) {
  if (recentKey && completeResult(result)) {
    const line = ndjsonLine({ type: 'result', result });
    // do stropu i klíč: je to celé tělo dotazu (až 64 KB i s poli navíc) a jinak by tisíce malých výsledků s velkým
    // klíčem držely v paměti mnohem víc než config.searchResultMb
    _recentSearches.set(recentKey, line, (recentKey.length + line.length) * 2, Date.now(), { stale: body.radar === true });
  }
  return result;
}

/**
 * Sdílené hledání (searchRuns) ve frontě (searchGate): připojí emit k běžícímu se stejným klíčem, jinak spustí nové,
 * hned nebo až na něj přijde řada; odejdou-li do té doby všichni, kdo na něj čekají (emit.gone), vůbec se nespustí (null).
 */
const sharedSearch = (body, shareKey, recentKey, emit) => searchRuns(shareKey, (fan, run) => searchGate(() => search(body, fan).then((r) => keepResult(body, recentKey, r)), () => [...run.subs].every((w) => w.gone())), emit);

/**
 * Přepočet na pozadí se smí zařadit (searchGate.stats()): hned začne, nebo zůstane aspoň polovina fronty volná pro
 * hledání lidí – nový návštěvník s jiným dotazem nebo hledání v Letech kvůli přepočtům nedostane 503 (ten, kdo dostal
 * starší výsledek, ho má hned i bez přepočtu). Jinak se přepočet nespustí a zkusí to až další požadavek.
 */
export const refreshRoom = ({ active, concurrency, queued, maxQueue }) => active < concurrency || queued < Math.ceil(maxQueue / 2);

// Odběratel přepočtu na pozadí: nikomu nepíše a nikdy neodejde – sdílené hledání s ním fronta nezahodí (gate gone),
// ani když ostatní, kdo na něj čekají, zavřou stránku. Jeden pro všechny (searchRuns ho u běhu drží jen jednou).
const BG = Object.assign(() => {}, { gone: () => false });

/**
 * Starší výsledek radaru (stale-while-revalidate): kdo přijde po config.searchResultTtlS, dostane hned starší úplný
 * výsledek se stářím (staleLine) a server ho jednou přepočítá na pozadí – přepočet je obyčejné sdílené hledání (fronta,
 * strop souběžných hledání, připojí se k němu i „↻ Obnovit“), jen bez klienta: doběhne, i když všichni připojení odejdou.
 * Jen na skutečný požadavek, nikdy časovačem. Mezitím nový výsledek → nic. Stejné hledání už běží nebo čeká (přepočet,
 * ↻ Obnovit, kdo přišel bez staršího výsledku) → nový přepočet ne, jen ho BG podrží do konce (kdyby ho jeho zakladatel
 * opustil, fronta by ho zahodila). Málo místa ve frontě (refreshRoom) → nic, starší výsledek stačí a další požadavek
 * to zkusí znovu. Nedá-li přepočet úplný výsledek (chyba, výpadek zdroje), platí starší dál, dokud mu nevyprší
 * config.searchStaleS.
 */
function revalidate(body, shareKey, recentKey) {
  if (_recentSearches.get(recentKey) !== undefined) return;
  if (searchRuns.has(shareKey)) {
    sharedSearch(body, shareKey, recentKey, BG).catch(() => {}); // chybu dostanou ti, kdo ho spustili
    return;
  }
  if (searchGate.full() || !refreshRoom(searchGate.stats())) {
    swr.staleSkipped++;
    return;
  }
  swr.staleRefreshes++;
  sharedSearch(body, shareKey, recentKey, BG).then((r) => {
    if (!completeResult(r)) swr.staleFailed++;
  }, (e) => {
    swr.staleFailed++;
    if (!(e instanceof UserError)) console.error('[search] přepočet staršího výsledku radaru:', e);
  });
}

// Řádek hotového výsledku (ndjsonLine) se značkou staršího výsledku – { type: 'result', stale: { at, ageS }, result }:
// aplikace podle ageS (ne podle hodin telefonu, ty se můžou lišit) ukáže skutečné stáří a radar si uloží s časem
// spočítání (flights.js radarSearch). Bez nového převodu výsledku na JSON (radar ~0,6 MB textu) – jen jiný začátek řádku.
const RESULT_HEAD = '{"type":"result","result":';
export function staleLine(line, at, now = Date.now()) {
  if (typeof line !== 'string' || !line.startsWith(RESULT_HEAD)) return null;
  const mark = JSON.stringify({ at: new Date(at).toISOString(), ageS: Math.max(0, Math.round((now - at) / 1000)) });
  return `{"type":"result","stale":${mark},"result":${line.slice(RESULT_HEAD.length)}`;
}

/**
 * Výsledek, který by stejné hledání hned zopakovalo: všechny zdroje doběhly bez chyby a výpadku, bez vynechaných tras
 * a tras z paměti (pak „Zkusit znovu“ a „Prohledat zbylé trasy“ musí opravdu hledat znovu) a bez časového limitu
 * zdroje („po … s ukončeno“ – napodruhé by z mezipaměti stihl víc).
 */
export function completeResult(r) {
  const ps = r && r.providers;
  return Array.isArray(ps) && ps.length > 0 && !r.partial && ps.every((s) => s && s.state === 'done' && !s.error && !s.outage && !s.failed
    && !(s.coverage && (s.coverage.skipped || s.coverage.memory)) && !/ukončeno/.test(s.note || ''));
}

/** Hledání teď (/api/health): běžící a čekající ve frontě, hotové výsledky v paměti a kolikrát ušetřily hledání. */
const searchStats = () => ({ ...searchGate.stats(), shared: searchRuns.running(), ready: _recentSearches.size, readyMb: Math.round(_recentSearches.bytes / 2 ** 20 * 10) / 10, readyHits, ...swr });

// Hledání streamuje průběh jako NDJSON (1 JSON objekt na řádek), na konci { type: 'result' }.
async function handleSearch(req, res) {
  let text;
  let body;
  try {
    text = await readBody(req);
    body = JSON.parse(text || '{}');
  } catch (e) {
    return badBody(req, res, e);
  }
  // null, pole, číslo: hledání by spadlo uvnitř („Cannot read properties of null“) – hned srozumitelně 400
  if (!body || typeof body !== 'object' || Array.isArray(body)) return sendJson(req, res, 400, { error: 'Neplatný JSON' });
  // Přetížený server: nové hledání (stejné neběží) nad frontou se odmítne hned – do limitu adresy se nepočítá.
  const keys = searchKeys(body);
  const shareKey = keys.share;
  const recentKey = keys.recent;
  const ready = _recentSearches.get(recentKey); // hotový výsledek: nic se nepočítá – frontu ani strop adresy nezabere
  // starší úplný výsledek radaru (revalidate): taky hned, i když se stejné hledání právě počítá (na Renderu zdarma minuty)
  // a i při plné frontě; newerThanS = aplikace už ukazuje ceny staré tolik sekund (↻ Obnovit) – starší výsledek jen
  // novější než ony, jinak se hledá jako dřív. Stáří se porovná zaokrouhlené jako ageS ve staleLine: aplikace si čas
  // cen spočítá z ageS, takže při 100,6 s pošle newerThanS 101 a nezaokrouhlené 100,6 < 101 by jí ↻ Obnovit vrátilo
  // tentýž výsledek
  const old = ready ? undefined : _recentSearches.stale(recentKey);
  const oldLine = old && Math.round((Date.now() - old.at) / 1000) < keys.maxAgeS ? staleLine(old.value, old.at) : null;
  const fresh = !ready && !oldLine && !searchRuns.has(shareKey);
  if (fresh && searchGate.full()) {
    counter.hit('search_busy');
    return sendJson(req, res, 503, BUSY, { 'Retry-After': '60' });
  }
  // Strop na adresu: nové hledání nad ním hned 429 (do limitu adresy se nepočítá). Připojení ke stejnému běžícímu
  // hledání frontu nezabere – projde vždy, ale počítá se (drží běh naživu, i když ten, kdo ho spustil, odešel).
  const ip = clientIp(req);
  if (fresh && _searchClients.full(ip, config.searchPerClient)) {
    counter.hit('search_limit');
    return sendJson(req, res, 429, MANY_AT_ONCE, { 'Retry-After': '30' });
  }
  // Stejné hledání z téže adresy ještě běží (obnovená stránka, druhý panel, dvojí spuštění): do limitu se podruhé
  // nepočítá – připojí se k běžícímu (searchRuns). Zdarma jen jedna kopie navíc, víc ne.
  const key = `${ip}|${text}`;
  const free = runningSearches.get(key) === 1;
  // Cesta přes víc měst = hledání několika úseků → do limitu se počítá dvakrát (obojí naráz, nebo nic).
  if (!free && rateLimited(req, config.searchesPer10Min, hits, body.trip === 'multi' ? 2 : 1)) {
    counter.hit('search_limit');
    return sendJson(req, res, 429, TOO_MANY);
  }
  runningSearches.set(key, (runningSearches.get(key) || 0) + 1);
  const release = _searchClients.take(ip);
  res.once('close', release); // klient odešel (nebo odpověď skončila) – místo hned, nečeká se na konec hledání
  try {
    await streamSearch(req, res, keys.body, shareKey, { ready: ready || oldLine, stale: !ready && Boolean(oldLine), recentKey });
    if (oldLine) {
      swr.staleHits++;
      revalidate(keys.body, shareKey, recentKey); // až po odeslání – starší výsledek odejde dřív, než se přepočet rozběhne
    }
  } finally {
    release();
    const n = (runningSearches.get(key) || 1) - 1;
    if (n > 0) runningSearches.set(key, n);
    else runningSearches.delete(key);
  }
}

// Řádek NDJSON s výsledkem nebo náhledem sdíleného hledání (crowd.js sharedRuns): dostanou ho naráz všichni, kdo na
// stejné hledání čekají – JSON se udělá jednou pro všechny, ne pro každého znovu (výsledek radaru má 1–2 MB textu,
// ~10 ms procesoru v kuse; 100 stejných hledání = 1 s, kdy server nic jiného neobslouží). Jen pro objekty, které se po
// odeslání nemění (výsledek, náhled) – průběh (progress) drží živý stav zdrojů, ten se převádí pokaždé.
const lines = new WeakMap();
export function ndjsonLine(obj) {
  const key = obj && obj.type === 'result' ? obj.result : obj && obj.type === 'partial' ? obj : null;
  if (!key || typeof key !== 'object') return JSON.stringify(obj) + '\n';
  let line = lines.get(key);
  if (line === undefined) lines.set(key, (line = JSON.stringify(obj) + '\n'));
  return line;
}

async function streamSearch(req, res, body, shareKey = JSON.stringify(body), { ready = null, stale = false, recentKey = null } = {}) {
  const enc = wantsBr(req) ? 'br' : wantsGzip(req) ? 'gzip' : '';
  res.writeHead(200, {
    'Content-Type': 'application/x-ndjson; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Accel-Buffering': 'no',
    ...(enc ? { 'Content-Encoding': enc } : {}),
  });
  // hlavičky hned, i když hledání čeká ve frontě (searchGate) – prohlížeč i proxy vidí, že server odpověděl
  res.flushHeaders();
  const out = enc === 'br' ? zlib.createBrotliCompress(BR_API) : enc ? zlib.createGzip() : null;
  if (out) out.pipe(res);
  let closed = false;
  let lastAt = Date.now(); // kdy odešel poslední řádek (znamení { type: 'wait' } níž)
  res.on('close', () => { closed = true; });
  const write = (obj) => {
    if (closed) return;
    lastAt = Date.now();
    const line = typeof obj === 'string' ? obj : ndjsonLine(obj);
    if (out) {
      out.write(line);
      out.flush(enc === 'br' ? zlib.constants.BROTLI_OPERATION_FLUSH : zlib.constants.Z_SYNC_FLUSH); // řádek hned
    } else res.write(line);
  };
  write.gone = () => closed;
  // Hledání čekající ve frontě (searchGate) nepošle nic, dokud na něj nepřijde řada – při návalu i minuty. Aplikace by ho
  // po 2 minutách bez jediného bajtu (pwa.js readOrStall) vzdala jako zaseklé spojení a čekající by se nikdy nedočkal
  // (nové hledání = zase na konec fronty). Proto po config.searchPingMs bez řádku znamení { type: 'wait' } – aplikace
  // ho přeskočí, jen ví, že server žije.
  const ping = setInterval(() => { if (Date.now() - lastAt >= config.searchPingMs) write({ type: 'wait' }); }, config.searchPingMs);
  try {
    // Stejné běžící hledání: připojit se (poslední průběh a náhled hned, další živě). Jinak nové – hned, nebo až
    // na něj přijde řada; odešli-li do té doby všichni, kdo na něj čekají, vůbec se nespustí (null) – sharedSearch.
    // Hotový výsledek stejného dotazu (_recentSearches, i starší výsledek radaru – staleLine): rovnou celý řádek, bez průběhu.
    const result = ready ? null : await sharedSearch(body, shareKey, recentKey, write);
    if (ready) {
      if (!stale) readyHits++;
      write(ready);
    } else if (result) {
      // Sdílené hledání doběhlo všem naráz: zápis výsledku (řádek 1–2 MB do komprese) každému zvlášť a mezi nimi ke slovu
      // ostatní požadavky (crowd.js breathe; jako dokončení hledání před kousky rozběhnutých hledání) – 100 lidí se
      // stejným hledáním by jinak drželo server v kuse 1–2 s (zátěžový test, docs/skalovani.md).
      const w = breathe(true);
      if (w) await w;
      write({ type: 'result', result });
      // shortcut: hotový výsledek z paměti (ready, starší výsledek radaru) je hotový řádek JSON a prázdnotu z něj
      // nepoznáme bez rozbalení 1–2 MB – počítá se jen nově spočítané hledání; kdyby poměr klamal, značit při keepResult
      const ev = searchEvent(result);
      if (ev) counter.hit(ev);
    }
    if ((ready || result) && !write.gone()) countSearch(body);
  } catch (e) {
    if (!(e instanceof UserError)) {
      console.error('[search]', e);
      counter.hit('search_error'); // chyba serveru; UserError (např. žádné letiště v okolí) je odpověď na zadání
    }
    // text neočekávané chyby (názvy proměnných, adresy zdrojů) jen do logu, uživateli česky obecně
    write({ type: 'error', error: e instanceof UserError ? e.message : 'Chyba serveru – hledání se nepovedlo, zkus to prosím za chvíli znovu.' });
  } finally {
    clearInterval(ping);
  }
  if (out) out.end();
  else res.end();
}

/**
 * Dotaz z vlastní stránky: Sec-Fetch-Site: same-origin. Safari pod 16.4 tu hlavičku neposílá – tam rozhodne Referer ze
 * stejného hostu (Referrer-Policy strict-origin-when-cross-origin ho u vlastních dotazů posílá celý).
 */
function fromOwnPage(req) {
  const site = req.headers['sec-fetch-site'];
  if (site) return site === 'same-origin';
  try {
    return new URL(req.headers.referer).host === req.headers.host;
  } catch {
    return false; // bez Refereru nebo nesmysl
  }
}

/**
 * Dokončené hledání v Letech (search_done, z toho Kamkoliv search_anywhere): výsledek odešel tomu, kdo čeká. Jen hledání
 * s náhledy – radar na Přehledu a kontrola hlídaných cen se ptají bez nich (noPartial, public/js/flights.js runSearch
 * bez onPartial) a za hledání člověka se nepočítají, stejně jako dřív v aplikaci.
 */
function countSearch(body) {
  if (!body || body.noPartial) return;
  counter.hit('search_done');
  // cíl jako normalizeQuery + resolveDestinations v server/lib/search.js: bez jiného cíle než 'anywhere' = Kamkoliv
  const to = [].concat(body.to || []).map(String).filter((x) => x && x !== 'anywhere');
  if (body.trip !== 'multi' && !to.length) counter.hit('search_anywhere');
}

/**
 * Serverový počet k doběhlému hledání: bez nabídek 'search_empty', a když přitom žádný zdroj neodpověděl (všechny
 * skončily chybou, výpadkem 'down' nebo byly vynechány 'blocked') 'search_error'; s nabídkami null. Cesta přes víc měst
 * nemá skupiny, ale kombinace. Výpadek 'partial' (část dotazů prošla a nic nenašla) je prázdný výsledek, ne chyba.
 */
export function searchEvent(r) {
  if (!r || (r.mode === 'multi' ? r.combos : r.groups)?.length) return null;
  const ps = Array.isArray(r.providers) ? r.providers : [];
  return ps.length && ps.every((s) => s && (s.state === 'error' || s.outage === 'down' || s.outage === 'blocked')) ? 'search_error' : 'search_empty';
}

/**
 * Volby cesty na letiště z parametrů adresy (/api/origins, /api/nearby) – stejná kontrola jako u hledání (normalizeAccess):
 * groundMode, kmRate, carFuel, carCons, carPrice (dřívější carKmCzk), adults, trip (oneway = odvoz), nights (výchozí 7),
 * own = vlastní ceny na letiště „VIE:350,BTS:270“ (accessOverride, normalizeOwn).
 * → { opts (pro airportAccess), nights, echo (použité volby do odpovědi) }
 */
function accessParams(sp) {
  const own = Object.fromEntries(String(sp.get('own') || '').split(',').slice(0, 24).map((x) => x.split(':')).filter((x) => x.length === 2));
  const acc = normalizeAccess({ ...Object.fromEntries(['kmRate', 'groundMode', 'carFuel', 'carCons', 'carPrice', 'carKmCzk'].map((k) => [k, sp.get(k)])), accessOverride: own });
  const adults = Math.min(9, Math.max(1, Math.round(Number(sp.get('adults'))) || 1));
  const nights = Math.min(90, Math.max(0, Math.round(Number(sp.get('nights') ?? 7)) || 0));
  const oneWay = sp.get('trip') === 'oneway';
  return { opts: accessOpts({ ...acc, adults }, oneWay), nights, echo: { ...acc, adults, nights: oneWay ? null : nights, trip: oneWay ? 'oneway' : 'return' } };
}
// Autem navíc celá cesta tam i zpět s parkováním na `nights` nocí (ground.trip).
const withTrip = (g, nights) => (g && g.mode === 'car' ? { ...g, trip: carTrip(g, nights) } : g);

// Ostrý test zdrojů: malý skutečný dotaz na každého poskytovatele (výsledek cachován 5 min).
// Slouží k ověření po nasazení, že server na hostingu na API aerolinek dosáhne.
async function diagnose() {
  return cache.wrap('diag', 5 * 60e3, async () => {
    const from = addDays(todayYmd(), 14);
    const to = addDays(from, 6);
    const probes = activeProviders().map(async (p) => {
      const t0 = Date.now();
      try {
        let detail;
        if (p.explore) {
          const trips = await p.explore({ origin: 'VIE', dateFrom: from, dateTo: to, adults: 1 });
          detail = `${trips.length} destinací z VIE`;
        } else if (p.network) {
          detail = `${(await p.network()).size} letišť v síti`;
        } else {
          detail = `${(await p.daily({ from: 'VIE', to: 'BCN', dateFrom: from, dateTo: to })).length} dní s cenou`;
        }
        return { id: p.id, ok: true, ms: Date.now() - t0, detail };
      } catch (e) {
        return { id: p.id, ok: false, ms: Date.now() - t0, error: publicMessage(e) };
      }
    });
    const probe = async (id, fn) => {
      const t0 = Date.now();
      try {
        const detail = await fn();
        return { id, ok: true, ms: Date.now() - t0, detail };
      } catch (e) {
        return { id, ok: false, ms: Date.now() - t0, error: publicMessage(e) };
      }
    };
    const extra = [];
    // Zdroj cen hotelů, který se právě používá (LiteAPI s ostrým klíčem a white-labelem, jinak Xotelo): vlastní malý
    // test (probe), jinak hledání ve Vídni.
    const sp = config.mock ? null : stayProviders()[0];
    if (sp) {
      extra.push(probe(sp.id, sp.probe ? () => sp.probe() : async () => {
        const r = await searchStays({ city: 'Vídeň', iata: 'VIE', checkin: from, checkout: addDays(from, 2), adults: 2 });
        const st = r.providers.find((x) => x.id === sp.id);
        if (st && !st.ok) throw new Error(st.error);
        return `${r.items.length} hotelů ve Vídni${st?.test ? ' (testovací klíč)' : ''}`;
      }));
    }
    if (!config.mock) extra.push(probe('wikidata', async () => `${(await findPlaces({ lat: 48.2082, lon: 16.3738, radiusKm: 3, dayTrips: false })).length} míst ve Vídni`));
    const rates = await loadRates();
    return { at: new Date().toISOString(), demo: config.mock, providers: await Promise.all(probes), services: await Promise.all(extra), fx: { source: rates.source, eurCzk: rates.rates.CZK } };
  });
}

async function route(req, res) {
  let url;
  try {
    url = new URL(req.url, 'http://localhost');
  } catch {
    // „//“ (roboti, překlep v odkazu) URL nepřečte – 400 jako u poškozené adresy, ne 500 s výpisem chyby do logu
    return sendText(res, 400, 'Neplatná adresa.');
  }
  const p = url.pathname;

  // stará adresa Renderu → vlastní doména (PUBLIC_URL), jen stránky – viz movedTo v server/lib/seo.js
  const moved = movedTo({ host: req.headers.host, method: req.method, path: p, search: url.search, dest: req.headers['sec-fetch-dest'] },
    config.publicUrl, { preview: process.env.IS_PULL_REQUEST === 'true' });
  if (moved) {
    // 301 s mezipamětí na hodinu (ne napořád): kdyby se doména měnila, prohlížeče přesměrování brzy zapomenou
    res.writeHead(301, { Location: moved, 'Cache-Control': 'public, max-age=3600' });
    return res.end();
  }

  if (p.startsWith('/api/')) {
    // API je jen pro ATLAS: z cizího webu (skript, obrázek, formulář) 403 – viz crossSite; odpověď API se nikdy
    // nevykreslí jako stránka (CSP bez ničeho)
    res.setHeader('Content-Security-Policy', API_CSP);
    if (crossSite(req)) return sendJson(req, res, 403, { error: 'API Letsi jde používat jen z aplikace Letsi.' });
  }
  if (p === '/healthz') {
    res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
    return res.end('ok');
  }
  if (p === '/api/diag') {
    if (rateLimited(req)) return sendJson(req, res, 429, { error: 'Příliš mnoho požadavků' });
    return sendJson(req, res, 200, await diagnose());
  }
  if (p === '/api/health') {
    // Otevření aplikace (bez souhlasu, nic z telefonu navíc): stav serveru stahuje aplikace jednou za načtení stránky
    // (Flights.warm, i přednačtení v index.html). Jen dotaz z vlastní stránky – kontrola produkce (curl, agent, zátěžový
    // test) hlavičku Sec-Fetch-Site ani Referer nemá a healthcheck Renderu chodí na /healthz. Ručně přidanou hlavičku
    // drží limit adresa|událost jako u /api/count (30 za 10 minut).
    if (fromOwnPage(req) && !countPairs.hit(`${clientIp(req)}|app_open`, 30)) counter.hit('app_open');
    await loadRates();
    // maps: mapové služby (Mapy.com) – mimo providers, ty jsou zdroje cen (Zdroje cen, průběh hledání);
    // feedback: adresa pro 💬 Napsat nám – jen když je FEEDBACK_EMAIL nastavená, jinak tlačítko v aplikaci chybí
    // support: odkaz 💛 Podpořit ATLAS (SUPPORT_URL), operator: provozovatel (OPERATOR) – obojí jen když je nastavené
    const feedback = config.feedbackEmail ? { feedback: { email: config.feedbackEmail } } : {};
    const support = config.supportUrl ? { support: { url: config.supportUrl } } : {};
    const operator = config.operator ? { operator: config.operator } : {};
    return sendJson(req, res, 200, { ok: true, demo: config.mock, maxOrigins: config.maxOrigins, affiliate: (config.travelpayoutsPrograms || []).some(affiliateOn), providers: providerStatus(), maps: [mapyStatus()], fx: fxInfo(), cache: cache.stats(), searches: searchStats(), clientErrors: clientErrorCount(), shortLinks: shareStore ? shareStore.kind : false, routePrices: routePricesOn(), ...feedback, ...support, ...operator });
  }
  if (p === '/api/client-error') {
    // Chyba z prohlížeče (public/js/errlog.js): jeden řádek do logu Renderu, v paměti posledních 50 – v /api/health
    // jen jejich počet. Odpověď bez obsahu; klient na ni nečeká a nic neukazuje.
    if (req.method !== 'POST') return sendJson(req, res, 405, { error: 'Jen POST' }, { Allow: 'POST' });
    if (rateLimited(req, 30, clientErrs)) return sendJson(req, res, 429, { error: 'Příliš mnoho hlášení' });
    let b;
    try {
      b = JSON.parse((await readBody(req, CLIENT_ERR_MAX)) || 'null');
    } catch (e) {
      return badBody(req, res, e);
    }
    const r = cleanReport(b);
    const line = r && recordClientError(r);
    if (line) {
      console.warn(line);
      counter.hit('js_error');
    }
    res.writeHead(204, { 'Cache-Control': 'no-store' });
    return res.end();
  }
  if (p === '/api/count') {
    // Souhrnné počítání (public/js/count.js): { e: 'search_done' } → +1 k dennímu součtu události, nic dalšího se
    // z požadavku nečte ani neukládá. Odpověď bez obsahu; klient na ni nečeká.
    if (req.method !== 'POST') return sendJson(req, res, 405, { error: 'Jen POST' }, { Allow: 'POST' });
    if (rateLimited(req, 120, countHits)) return sendJson(req, res, 429, { error: 'Příliš mnoho požadavků' });
    let b;
    try {
      b = JSON.parse((await readBody(req, COUNT_MAX)) || 'null');
    } catch (e) {
      return badBody(req, res, e);
    }
    const e = b && b.e;
    // serverové počty z prohlížeče nebrat; limit adresa|událost jen u známých názvů – nesmysl nezabere paměť limitu
    if (SERVER_EVENTS.includes(e)) return sendJson(req, res, 400, { error: 'Neznámá událost' });
    const wait = EVENTS.includes(e) && countPairs.hit(`${clientIp(req)}|${e}`, 30);
    if (wait) {
      req.retryAfter = wait;
      return sendJson(req, res, 429, { error: 'Příliš mnoho požadavků' });
    }
    if (!counter.hit(b && b.e)) return sendJson(req, res, 400, { error: 'Neznámá událost' });
    res.writeHead(204, { 'Cache-Control': 'no-store' });
    return res.end();
  }
  if (p === '/api/stats') {
    // Denní součty událostí za posledních ?days= dní (1–90, výchozí 30) – jen čísla, žádné osobní údaje. S nastaveným
    // STATS_KEY jen pro provozovatele (hlavička Authorization: Bearer <klíč>); bez něj veřejné jako dřív, ať nasazení
    // bez klíče stránku Statistiky nerozbije (při startu to server vypíše do logu).
    if (config.statsKey && !statsKeyOk(req.headers.authorization, config.statsKey)) {
      // do limitu jen špatný klíč – stránka se napoprvé ptá bez klíče (pak teprve ukáže pole) a to pokus není.
      // Správný klíč projde vždy; hádání dlouhého náhodného klíče po 10 za hodinu je beznadějné.
      if (req.headers.authorization && rateLimited(req, 10, statsFails)) return sendJson(req, res, 429, { error: 'Příliš mnoho pokusů – zkus to později.' });
      return sendJson(req, res, 401, { error: 'Chybí klíč ke statistikám.' }, { 'WWW-Authenticate': 'Bearer' });
    }
    try {
      // s klíčem bez veřejné mezipaměti (sendJson dává no-store), jinak jako dřív 5 minut
      return sendJson(req, res, 200, await counter.stats(clampDays(url.searchParams.get('days'))), config.statsKey ? {} : { 'Cache-Control': 'public, max-age=300' });
    } catch (e) {
      return sendJson(req, res, 503, { error: 'Počty teď nejsou dostupné.' });
    }
  }
  if (p === '/api/trace') {
    // Záznam průchodu návštěvou se souhlasem (public/js/count.js): { id, s: [[sekund, událost], …] } nebo odvolání
    // { id, del: 1 }. Z požadavku se nic jiného nečte ani neukládá – adresa jen do limitu, prohlížeč vůbec ne.
    // Odpověď vždy 204 (i u zahozeného záznamu): sendBeacon na ni nečeká a nic se z ní nedá vyčíst.
    if (req.method !== 'POST') return sendJson(req, res, 405, { error: 'Jen POST' }, { Allow: 'POST' });
    if (rateLimited(req, 30, traceHits)) return sendJson(req, res, 429, { error: 'Příliš mnoho požadavků' });
    let b = null;
    try {
      b = JSON.parse((await readBody(req, TRACE_MAX)) || 'null');
    } catch (e) {
      if (e && e.status === 413) return badBody(req, res, e);
    }
    const t = cleanTrace(b);
    if (t && (t.del || traces.has(t.id) || !rateLimited(req, 3, traceIds))) traces.add(t);
    res.writeHead(204, { 'Cache-Control': 'no-store' });
    return res.end();
  }
  if (p === '/api/traces') {
    // Záznamy návštěv za ?days= (7–30) → { days, visits: [[kroky], …] } bez ID a dne. Jsou to pseudonymní údaje, proto
    // nikdy veřejně: bez STATS_KEY 404, jinak jen se správným klíčem jako /api/stats.
    if (!config.statsKey) return sendJson(req, res, 404, { error: 'Neznámý endpoint' });
    if (!statsKeyOk(req.headers.authorization, config.statsKey)) {
      if (req.headers.authorization && rateLimited(req, 10, statsFails)) return sendJson(req, res, 429, { error: 'Příliš mnoho pokusů – zkus to později.' });
      return sendJson(req, res, 401, { error: 'Chybí klíč ke statistikám.' }, { 'WWW-Authenticate': 'Bearer' });
    }
    try {
      return sendJson(req, res, 200, await traces.traces(url.searchParams.get('days')));
    } catch (e) {
      return sendJson(req, res, 503, { error: 'Záznamy teď nejsou dostupné.' });
    }
  }
  if (p === '/api/share') {
    // Krátký odkaz na sdílenou cestu nebo plán (server/lib/shortlinks.js): { k: 'trip' | 'plan', j: JSON } → { id }
    if (req.method !== 'POST') return sendJson(req, res, 405, { error: 'Jen POST' }, { Allow: 'POST' });
    if (!shareStore) return sendJson(req, res, 503, { error: 'Krátké odkazy nejsou zapnuté.' });
    if (rateLimited(req, 30, shareHits)) return sendJson(req, res, 429, { error: 'Příliš mnoho odkazů – zkus to za chvíli.' });
    if (shareAddsOver()) return sendJson(req, res, 503, { error: 'Krátké odkazy jsou teď přetížené – zkus to za chvíli.' });
    let b;
    try {
      // cesta jde jako text JSON uvnitř JSON: uvozovky se zdvojí (\") a diakritika má 2 bajty – limit těla s rezervou,
      // délku samotné cesty (MAX_JSON znaků) hlídá createShare
      b = JSON.parse((await readBody(req, 3 * SHARE_MAX)) || 'null');
    } catch (e) {
      return badBody(req, res, e);
    }
    try {
      const id = await createShare(shareStore, b && b.k, b && b.j, { photo: previewPhoto });
      return sendJson(req, res, 200, { id }, { 'Cache-Control': 'no-store' });
    } catch (e) {
      if (e.status === 400) return sendJson(req, res, 400, { error: e.message });
      throw e;
    }
  }
  if (p.startsWith('/api/share/')) {
    const id = p.slice(11);
    if (!SHARE_ID.test(id) || !shareStore) return sendJson(req, res, 404, { error: 'Odkaz neexistuje nebo vypršel.' });
    if (shareGetLimited(req, id)) return sendJson(req, res, 429, { error: 'Příliš mnoho odkazů najednou – zkus to za pár minut.' });
    if (shareGetsOver(id)) return sendJson(req, res, 503, { error: 'Sdílené odkazy jsou teď přetížené – zkus to za chvíli.' });
    const r = await loadShare(shareStore, id);
    // jen platné id: zkomolený odkaz (useknutý v chatu) i zkoušení náhodných id skončí výš bez počtu
    if (!r) {
      counter.hit('shared_broken');
      return sendJson(req, res, 404, { error: 'Odkaz neexistuje nebo vypršel.' });
    }
    counter.hit('shared_open');
    return sendJson(req, res, 200, { k: r.k, j: r.j }, { 'Cache-Control': 'public, max-age=86400' });
  }
  if (p === '/api/places') {
    const q = (url.searchParams.get('q') || '').slice(0, 80);
    const remote = url.searchParams.get('remote') !== '0';
    // near = ID domova (pořadí podle vzdálenosti), role=from = pole Odkud (město před svým letištěm)
    const near = (url.searchParams.get('near') || '').slice(0, 120);
    const role = url.searchParams.get('role') === 'from' ? 'from' : 'to';
    // nature=1: i hory a příroda přesným názvem (jen Objevuj – místo z věty), pole letů je nechtějí
    const items = await suggest(q, { remote, near, role, nature: url.searchParams.get('nature') === '1' });
    return sendJson(req, res, 200, { items });
  }
  if (p === '/api/geocode') {
    // Města a místa (střed města, ne letiště) – pro objevování a program. mapy=1 (hledání v Objevuj): s klíčem Mapy.com
    // i jejich návrhy (vesnice, adresy, hrady, rozhledny…); mají vlastní limit na IP – nad ním bez nich.
    const q = (url.searchParams.get('q') || '').slice(0, 80);
    const mapy = url.searchParams.get('mapy') === '1' && mapyOn() && !rateLimited(req, config.explorePer10Min, mapySugs);
    // regions: oblast přesným názvem (Toskánsko, Kanáry) jako její hlavní město a hory a příroda z vlastního seznamu
    // (Sněžka, Šumava) – jen hledání v Objevuj (mapy=1)
    let items = await geocodeExplore(q, { mapy, regions: url.searchParams.get('mapy') === '1' });
    const cc = (url.searchParams.get('cc') || '').toUpperCase();
    if (cc) items = [...items.filter((x) => x.cc === cc), ...items.filter((x) => x.cc !== cc)];
    return sendJson(req, res, 200, { items });
  }
  if (p === '/api/nearby') {
    // Letiště v okolí bodu s cestou na letiště; volby jako u /api/origins (výchozí veřejnou dopravou).
    const lat = coordOf(url.searchParams.get('lat'));
    const lon = coordOf(url.searchParams.get('lon'));
    const radius = Math.min(600, Number(url.searchParams.get('radius')) || 250);
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) return sendJson(req, res, 400, { error: 'Chybí lat/lon' });
    const ap = accessParams(url.searchParams);
    const items = airportsNear(lat, lon, radius).slice(0, 15).map((a) => ({
      iata: a.iata, name: a.name, city: a.cityCs, cc: a.cc, lat: a.lat, lon: a.lon,
      distKm: Math.round(a.distKm), ground: withTrip(airportAccess({ lat, lon }, a.iata, ap.opts), ap.nights),
    }));
    return sendJson(req, res, 200, { access: { ...ap.echo, fuelCc: fuelCountry({ lat, lon }) }, items });
  }
  if (p === '/api/origins') {
    // Náhled letišť, která se prohledají (pro výběr v UI), s cestou na letiště jako v hledání: groundMode, kmRate,
    // carFuel, carCons, carPrice (dřívější carKmCzk), adults, trip (oneway = autem odvoz) a nights (autem: parkování
    // na typickou délku cesty → ground.trip). access.fuelCc = země, jejíž cena paliva platí (cena ve formuláři).
    const sp = url.searchParams;
    const ids = sp.getAll('from').slice(0, 8);
    const radiusKm = Math.min(600, Math.max(0, Number(sp.get('radius')) || 0));
    const ap = accessParams(sp);
    const r = resolveOrigins(ids, { radiusKm, access: ap.opts, maxAirports: 20 });
    return sendJson(req, res, 200, {
      home: r.home,
      access: { ...ap.echo, fuelCc: fuelCountry(r.home) },
      airports: r.airports.map((a) => {
        const x = getAirport(a.iata);
        return { ...a, ground: withTrip(a.ground, ap.nights), name: x.name, city: x.cityCs, cc: x.cc, type: x.type, lat: x.lat, lon: x.lon };
      }),
    });
  }
  if (p === '/api/stays/check') {
    // Volno vybraného hotelu teď (ceny znovu, ne z mezipaměti) – vlastní limit jako ověření ceny letu
    if (rateLimited(req, config.verifiesPer10Min, stayChecks)) return sendJson(req, res, 429, { error: 'Příliš mnoho ověření – zkus to za pár minut.' });
    return sendJson(req, res, 200, await checkStay(Object.fromEntries(url.searchParams)));
  }
  if (p === '/api/stays') {
    if (rateLimited(req)) return sendJson(req, res, 429, { error: 'Příliš mnoho požadavků – zkus to za pár minut.' });
    // ID místa u Trip.com, Agody a Hostelworldu pro odkazy s termínem (v DEMO a s PARTNER_LOOKUP=0 bez sítě)
    const stays = await searchStays(Object.fromEntries(url.searchParams), { partners: partnerLookups() });
    // pobyt nad 30 nocí má záměrně jen odkazy na partnery (ceny API nevrací) – to není „nic nenašlo“
    if (!stays.items.length && stays.query.nights <= 30) counter.hit('stay_empty');
    return sendJson(req, res, 200, stays);
  }
  if (p === '/api/verify') {
    // Živé ověření konkrétních dat napříč aerolinkami (Kiwi.com) – průvodce cestou a ceny z mezipaměti ve výpisu.
    if (rateLimited(req, config.verifiesPer10Min, verifies)) return sendJson(req, res, 429, { error: 'Příliš mnoho ověření ceny – zkus to za pár minut.' });
    const from = (url.searchParams.get('from') || '').toUpperCase();
    const to = (url.searchParams.get('to') || '').toUpperCase();
    const out = url.searchParams.get('out') || '';
    const back = url.searchParams.get('back') || '';
    // celé číslo: Kiwi by u 2.5 vrátil jiný počet cestujících a odpověď by se zahodila jako „změnilo se rozhraní“
    const adults = Math.min(9, Math.max(1, Math.round(Number(url.searchParams.get('adults'))) || 1));
    // Zavazadla z hledání (kabinový kufr / kufr k odbavení): odhad příplatku u každé nabídky jako ve výsledcích hledání.
    const bags = ['cabin', 'checked'].includes(url.searchParams.get('bags')) ? url.searchParams.get('bags') : 'none';
    // Návrat z/do jiného letiště (open-jaw): backFrom/backTo, výchozí = obráceně než tam.
    const backFrom = (url.searchParams.get('backFrom') || to).toUpperCase();
    const backTo = (url.searchParams.get('backTo') || from).toUpperCase();
    // realYmd: 31. 2. by do Kiwi šlo jako 31/02; návrat před odletem nemá smysl ani jako dvě jednosměrné letenky
    if (!getAirport(from) || !getAirport(to) || !realYmd(out) || (back && (!realYmd(back) || daysBetween(out, back) < 0)) || (back && (!getAirport(backFrom) || !getAirport(backTo)))) {
      return sendJson(req, res, 400, { error: 'Neplatné letiště nebo datum.' });
    }
    if (config.mock || !config.kiwi) return sendJson(req, res, 200, { available: false, items: [] });
    await loadRates();
    try {
      let trips;
      if (back && (backFrom !== to || backTo !== from)) {
        // Open-jaw = dvě jednosměrné letenky: nejlevnější kombinace tam × zpět.
        const [outs, backs] = await Promise.all([
          kiwi.exact({ from, to, dateOut: out, adults }),
          kiwi.exact({ from: backFrom, to: backTo, dateOut: back, adults }),
        ]);
        const top = (xs) => xs.filter((t) => t.flightCzk > 0).sort((a, b) => a.flightCzk - b.flightCzk).slice(0, 5);
        trips = top(outs).flatMap((o) => top(backs).map((b) => makeTrip(o.out, b.out)));
      } else {
        trips = await kiwi.exact({ from, to, dateOut: out, dateBack: back || null, adults });
      }
      const items = trips.filter((t) => t.flightCzk > 0).sort((a, b) => a.flightCzk - b.flightCzk).slice(0, 12);
      for (const t of items) {
        const parts = [t.out, t.back].filter(Boolean).map((l) => legBagCzk(l, bags));
        t.bagCzk = parts.reduce((s, x) => s + x.czk, 0);
        if (parts.some((x) => x.estimated)) t.bagEst = true;
      }
      return sendJson(req, res, 200, { available: true, items });
    } catch (e) {
      return sendJson(req, res, 200, { available: true, items: [], error: publicMessage(e) });
    }
  }
  if (p === '/api/photos') {
    // fotky měst na karty radaru (Wikipedia) – ?t=Řím|Tirana|…
    const t = (url.searchParams.get('t') || '').split('|').filter(Boolean);
    if (!t.length) return sendJson(req, res, 400, { error: 'Zadej názvy měst (t=Řím|Tirana).' });
    // Názvy, ke kterým server fotky ještě nemá, stojí dotazy na Wikipedii a s klíčem i na Pexels / Unsplash (strop pro celý
    // server) – jen do limitu z adresy; odpověď celá z mezipaměti zdarma. Aplikace 429 snese (karty bez fotky, příště znovu).
    if (!config.mock && !photosCached(t) && rateLimited(req, config.photosPer10Min, photoHits)) return sendJson(req, res, 429, { error: 'Příliš mnoho fotek najednou – zkus to za pár minut.' });
    const r = await cityPhotos(t);
    // fotky z Wikimedie jen na 6 h – po přidání klíče (Unsplash, Pexels) se brzy vymění za hezčí; po výpadku zdroje
    // (failed) jen 5 min, ať prohlížeč „žádné fotky“ nedrží hodiny; DEMO (bez fotek) se neukládá vůbec
    const cc = r.demo ? 'no-store' : `public, max-age=${r.failed ? 300 : r.partial ? 3600 : r.prov === 'wiki' ? 21600 : 86400}`;
    return sendJson(req, res, 200, r, { 'Cache-Control': cc });
  }
  if (p === '/api/photo-download') {
    // Podmínky Unsplash API: fotku použitou na obrázku ke sdílení (sharecard.js) nahlásit na její download_location –
    // s klíčem, který je jen na serveru. Tělo {u} jen s adresou API Unsplash (unsplashDownload), odpověď bez obsahu,
    // na Unsplash se nečeká.
    if (req.method !== 'POST') return sendJson(req, res, 405, { error: 'Jen POST' }, { Allow: 'POST' });
    if (rateLimited(req, 20, photoDls)) return sendJson(req, res, 429, { error: 'Příliš mnoho požadavků' });
    let b;
    try {
      b = JSON.parse((await readBody(req, 1024)) || 'null');
    } catch (e) {
      return badBody(req, res, e);
    }
    if (!unsplashDownload(b && b.u)) return sendJson(req, res, 400, { error: 'Neplatná adresa fotky' });
    res.writeHead(204, { 'Cache-Control': 'no-store' });
    return res.end();
  }
  if (p === '/api/climate') {
    // Dlouhodobé podnebí (meteostanice u letiště, jinak NASA POWER) u letiště, místa nebo hlavního letiště země – data se nemění.
    const sp = url.searchParams;
    const iata = (sp.get('iata') || '').toUpperCase();
    const cc = (sp.get('cc') || '').toUpperCase();
    let c;
    if (sp.has('month')) {
      // Doporučení: měsíc ve všech zemích najednou (u moře, u hlavního letiště, vzdálenost z Prahy) – jeden dotaz místo 190
      const s = seasonMonth(sp.get('month'));
      if (!s) return sendJson(req, res, 400, { error: 'Měsíc musí být 1–12.' });
      return sendJson(req, res, 200, { ...s, source: 'meteostanice u letišť (normály 1991–2020), jinde NASA POWER – dlouhodobý průměr, ne předpověď' }, { 'Cache-Control': 'public, max-age=604800' });
    }
    if (cc) {
      if (!/^[A-Z]{2}$/.test(cc)) return sendJson(req, res, 400, { error: 'Neplatný kód země.' });
      c = countryClimate(cc);
    } else if (iata) {
      if (!/^[A-Z]{3}$/.test(iata) || !getAirport(iata)) return sendJson(req, res, 400, { error: 'Neznámé letiště.' });
      const ac = airportClimate(iata);
      c = ac && { iata, city: getAirport(iata).cityCs, ...ac };
    } else if (sp.get('lat') && sp.get('lon')) {
      const lat = Number(sp.get('lat'));
      const lon = Number(sp.get('lon'));
      if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) return sendJson(req, res, 400, { error: 'Neplatná poloha (lat/lon).' });
      c = climateAt(lat, lon);
    } else {
      return sendJson(req, res, 400, { error: 'Zadej letiště (iata), polohu (lat, lon) nebo zemi (cc).' });
    }
    // země bez údajů (Andorra, Monako…) není chyba – detail země se ptá u každé a 404 by plnila konzoli
    if (!c && cc) return sendJson(req, res, 200, { none: true });
    if (!c) return sendJson(req, res, 404, { error: 'Pro toto místo nemám údaje o podnebí.' });
    return sendJson(req, res, 200, { ...c, source: sourceText(c.src) }, { 'Cache-Control': 'public, max-age=604800' });
  }
  if (p === '/api/weather') {
    // Předpověď MET Norway přes server (server/lib/weather.js): pts=lat,lon;lat,lon… (nejvýš 40 míst) → places
    // [{ tz, days, now }] ve stejném pořadí, místo bez předpovědi null. tz=1: jen časová pásma míst (západ slunce
    // za dosahem předpovědi) – bez dotazu na MET.
    const pts = parsePts(url.searchParams.get('pts'));
    if (!pts) return sendJson(req, res, 400, { error: 'Zadej místa jako pts=lat,lon;lat,lon (nejvýš 40).' });
    if (url.searchParams.get('tz') === '1') return sendJson(req, res, 200, { places: pts.map(([lat, lon]) => ({ tz: tzAt(lat, lon) })) }, { 'Cache-Control': 'public, max-age=604800' });
    // na MET jen do limitu z adresy (wxHits) – náhodné polohy by jinak vyčerpaly strop dotazů celé aplikace
    const places = await weatherAt(pts, { allow: () => !rateLimited(req, config.weatherPer10Min, wxHits) });
    return sendJson(req, res, 200, { places, source: 'MET Norway (CC BY 4.0)' }, { 'Cache-Control': 'private, max-age=900' });
  }
  if (p === '/api/ground') {
    // Vlak nebo bus místo letadla: odhad, srovnání s letadlem, odkazy; s datem i živé spoje RegioJetu (na vyžádání).
    let q;
    try {
      q = groundQuery(url.searchParams);
    } catch (e) {
      if (e instanceof GroundError) return sendJson(req, res, 400, { error: e.message });
      throw e;
    }
    // Dotaz na RegioJet počítá stejný limit jako hledání (odpověď z mezipaměti ne); po vyčerpání jen odhad a odkazy.
    return sendJson(req, res, 200, await groundInfo(q, { allowLive: () => !rateLimited(req) }));
  }
  if (p === '/api/cars') return sendJson(req, res, 200, searchCars(Object.fromEntries(url.searchParams)));
  // partnerské odkazy průvodce a Objevuj (odvoz z letiště, eSIM, vstupenky, náhrada za let) – jen sestavení adres, bez sítě
  if (p === '/api/partners') return sendJson(req, res, 200, partnerLinks(Object.fromEntries(url.searchParams)));
  if (p === '/api/fuel') {
    // Aktuální ceny nafty a benzínu (Kč/l) v ČR a okolních zemích pro cenu cesty autem (ČSÚ, Oil Bulletin EU)
    // a ceník nabíjení elektroauta (ev: odhad DC Kč/kWh, ceníky provozovatelů s datem).
    return sendJson(req, res, 200, await fuelInfo(), { 'Cache-Control': 'public, max-age=3600' });
  }
  if (p === '/api/fx') {
    // Kurzy pro okno země (app.js loadFx) přes server – prohlížeč dřív volal open.er-api.com sám a ten viděl IP
    // uživatele. Sazby z mezipaměti serveru (loadRates, žádný dotaz ven navíc), základ CZK: rates[X] = X za 1 Kč.
    if (rateLimited(req, 60, fxHits)) return sendJson(req, res, 429, { error: 'Příliš mnoho požadavků' });
    const r = await loadRates();
    const czk = r.rates.CZK;
    const rates = {};
    for (const [k, v] of Object.entries(r.rates)) if (/^[A-Z]{3}$/.test(k) && v > 0) rates[k] = Number((v / czk).toPrecision(6));
    return sendJson(req, res, 200, { base: 'CZK', rates, source: r.source, date: r.date }, { 'Cache-Control': 'public, max-age=3600' });
  }
  if (p === '/api/poi') {
    const lat = poiCoord(url.searchParams.get('lat'));
    const lon = poiCoord(url.searchParams.get('lon'));
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) return sendJson(req, res, 400, { error: 'Chybí poloha (lat/lon).' });
    const radiusKm = Math.min(25, Math.max(1, Number(url.searchParams.get('radius')) || 10));
    const dayTrips = url.searchParams.get('dayTrips') !== '0';
    if (exploreLimited(req, placesCached({ lat, lon, radiusKm, dayTrips }))) return sendJson(req, res, 429, TOO_MANY_EXPLORE);
    const items = config.mock ? mockPlaces({ lat, lon }) : await findPlaces({ lat, lon, radiusKm, dayTrips });
    return sendJson(req, res, 200, { demo: config.mock, items });
  }
  if (p === '/api/poi/trips') {
    // Objevuj s okruhem 50/100 km: nejzajímavější místa v okolí do ~120 km – stejné cíle (a mezipaměť) jako plánovač
    // výletů, takže „🎒 Výlet sem“ pak nečeká na další dotaz.
    const lat = poiCoord(url.searchParams.get('lat'));
    const lon = poiCoord(url.searchParams.get('lon'));
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) return sendJson(req, res, 400, { error: 'Chybí poloha (lat/lon).' });
    if (exploreLimited(req, tripsCached({ lat, lon }))) return sendJson(req, res, 429, TOO_MANY_EXPLORE);
    try {
      const items = config.mock ? mockTrips({ lat, lon }) : await findTrips({ lat, lon });
      return sendJson(req, res, 200, { demo: config.mock, items });
    } catch (e) {
      console.warn(`poi/trips: ${e.message}`);
      return sendJson(req, res, 503, { error: 'Místa v okolí se teď nepodařilo načíst (Wikidata neodpovídá) – zkus to prosím za chvíli.' });
    }
  }
  if (p === '/api/poi/country') {
    // 🌍 Celá země v Objevuj: města a cíle z Wikivoyage, UNESCO a národní parky; vzdálenost od místa (lat/lon), země podle
    // kódu (cc), jinak podle polohy.
    const lat = coordOf(url.searchParams.get('lat'));
    const lon = coordOf(url.searchParams.get('lon'));
    const at = Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180;
    const raw = (url.searchParams.get('cc') || '').toUpperCase();
    const cc = /^[A-Z]{2}$/.test(raw) ? raw : at ? countryAt(lat, lon) : '';
    if (!cc || !COUNTRY_BY_ISO.has(cc)) return sendJson(req, res, 400, { error: 'Neznámá země.' });
    // „Co hledáš?“: hory, pláže, ostrovy, jezera, hrady, zajímavá místa – až po výběru kategorie (?cat=mountain)
    const cat = url.searchParams.get('cat');
    if (cat != null) {
      if (!Object.hasOwn(COUNTRY_CATS, cat)) return sendJson(req, res, 400, { error: 'Neznámá kategorie.' });
      if (exploreLimited(req, countryCatCached(cc, cat))) return sendJson(req, res, 429, TOO_MANY_EXPLORE);
      try {
        const r = config.mock ? mockCountryCat(at ? { lat, lon } : { lat: 50, lon: 15 }, cat) : await countryCategory(cc, cat);
        return sendJson(req, res, 200, { demo: config.mock, cc, country: COUNTRY_BY_ISO.get(cc).cs, cat, degraded: Boolean(r.degraded), items: withDistance(r.items || [], at ? lat : NaN, at ? lon : NaN) });
      } catch (e) {
        console.warn(`poi/country ${cc} ${cat}: ${e.message}`);
        return sendJson(req, res, 503, { error: 'Wikidata teď neodpovídá – zkus to prosím za chvíli.' });
      }
    }
    if (exploreLimited(req, countryCached(cc))) return sendJson(req, res, 429, TOO_MANY_EXPLORE);
    try {
      const g = config.mock ? mockCountry(at ? { lat, lon } : { lat: 50, lon: 15 }) : await countryHighlights(cc);
      return sendJson(req, res, 200, { demo: config.mock, cc, country: COUNTRY_BY_ISO.get(cc).cs, degraded: Boolean(g.degraded), ...countryWithDistance(g, at ? lat : NaN, at ? lon : NaN) });
    } catch (e) {
      console.warn(`poi/country ${cc}: ${e.message}`);
      return sendJson(req, res, 503, { error: 'Přehled země se teď nepodařilo načíst (Wikidata neodpovídá) – zkus to prosím za chvíli.' });
    }
  }
  if (p === '/api/itinerary' && req.method === 'POST') {
    let b;
    try {
      b = JSON.parse((await readBody(req)) || '{}');
    } catch (e) {
      return badBody(req, res, e);
    }
    if (!b || typeof b !== 'object' || Array.isArray(b)) return sendJson(req, res, 400, { error: 'Neplatný JSON' });
    const lat = Number(b.lat);
    const lon = Number(b.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) return sendJson(req, res, 400, { error: 'Chybí poloha (lat/lon).' });
    if (!realYmd(b.start) || !realYmd(b.end) || daysBetween(b.start, b.end) < 0 || daysBetween(b.start, b.end) > 30) return sendJson(req, res, 400, { error: 'Neplatné datum (max. 31 dní).' });
    // Okruh jako u seznamu míst (/api/poi) – program pak použije už načtená místa z mezipaměti; starší klient bez něj 10 km.
    const near = { lat, lon, radiusKm: Math.min(25, Math.max(1, Number(b.radius) || 10)), dayTrips: true };
    if (exploreLimited(req, placesCached(near))) return sendJson(req, res, 429, TOO_MANY_EXPLORE);
    const places = config.mock ? mockPlaces({ lat, lon }) : await findPlaces(near);
    const exclude = new Set(Array.isArray(b.exclude) ? b.exclude.map(String) : []);
    const must = new Set(Array.isArray(b.include) ? b.include.map(String) : []);
    const pool = places.filter((x) => !exclude.has(x.id)).map((x) => (must.has(x.id) ? { ...x, score: x.score + 1000, pinned: true } : x));
    const interests = b.interests && typeof b.interests === 'object' ? Object.fromEntries(Object.entries(b.interests).filter(([, v]) => Number.isFinite(Number(v))).map(([k, v]) => [k, Math.min(3, Math.max(0, Number(v)))])) : {};
    const plan = planItinerary(pool, {
      center: { lat, lon }, start: b.start, end: b.end, pace: ['relaxed', 'normal', 'intense'].includes(b.pace) ? b.pace : 'normal',
      arrivalTime: /^\d{2}:\d{2}$/.test(b.arrivalTime || '') ? b.arrivalTime : '09:00',
      departureTime: /^\d{2}:\d{2}$/.test(b.departureTime || '') ? b.departureTime : null, interests,
      endBy: /^\d{2}:\d{2}$/.test(b.endBy || '') ? b.endBy : null,
      // s dětmi (zájem „S dětmi“, cesta s dětmi): zoo a park výš, nejvýš 1 muzeum za den, pomalejší chůze
      kids: b.kids === true,
      // po ✕ v programu: dny míst, která zůstala ({ id: datum }) – zůstanou v nich; neplatné se zahodí
      keep: keepOf(b.keep, b.start, b.end),
    });
    return sendJson(req, res, 200, { demo: config.mock, ...plan, places });
  }
  if (p === '/api/nature') {
    // Leží místo v horách nebo v přírodě ze seznamu (Pec pod Sněžkou = Krkonoše, Poprad = Vysoké Tatry)? Program pobytu
    // pak nabídne túry na každý den. Jen výpočet nad vlastním seznamem – bez dotazu ven.
    const lat = coordOf(url.searchParams.get('lat'));
    const lon = coordOf(url.searchParams.get('lon'));
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) return sendJson(req, res, 400, { error: 'Chybí poloha (lat/lon).' });
    return sendJson(req, res, 200, { area: natureAreaAt(lat, lon) }, { 'Cache-Control': 'public, max-age=86400' });
  }
  if (p === '/api/hikeplan' && req.method === 'POST') {
    // Túry na víc dní (server/lib/hikeplan.js): na každý den pobytu jedna túra z ubytování nebo ze startu u cíle.
    let b;
    try {
      b = JSON.parse((await readBody(req)) || '{}');
    } catch (e) {
      return badBody(req, res, e);
    }
    if (!b || typeof b !== 'object' || Array.isArray(b)) return sendJson(req, res, 400, { error: 'Neplatný JSON' });
    const lat = Number(b.lat);
    const lon = Number(b.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) return sendJson(req, res, 400, { error: 'Chybí poloha (lat/lon).' });
    if (!realYmd(b.start) || !realYmd(b.end) || daysBetween(b.start, b.end) < 0 || daysBetween(b.start, b.end) > 30) return sendJson(req, res, 400, { error: 'Neplatné datum (max. 31 dní).' });
    const hm = (v) => (/^\d{2}:\d{2}$/.test(v || '') ? v : null);
    // radius = okruh míst načtených v Objevuj (stejná mezipaměť), fromBase false = střed oblasti z Objevuj, ne ubytování
    const radius = Number(b.radius) > 0 ? Math.min(25, Math.max(5, Number(b.radius))) : 0;
    const q = {
      lat, lon, label: String(b.label || '').slice(0, 120), start: b.start, end: b.end, arrivalTime: hm(b.arrivalTime), departureTime: hm(b.departureTime), endBy: hm(b.endBy),
      kids: b.kids === true, fromBase: b.fromBase !== false, radius, exclude: Array.isArray(b.exclude) ? b.exclude.map(String).slice(0, 60) : [],
    };
    if (config.mock) {
      if (exploreLimited(req)) return sendJson(req, res, 429, TOO_MANY_EXPLORE);
      return sendJson(req, res, 200, { demo: true, ...(await mockHikePlan(q)) });
    }
    if (exploreLimited(req, placesCached({ lat, lon, radiusKm: radius || 15, dayTrips: Boolean(radius) }))) return sendJson(req, res, 429, TOO_MANY_EXPLORE);
    // starty u cílů (Wikidata), trasy (BRouter) a občerstvení (Overpass) mimo mezipaměť jdou do limitu Objevuj (jednou)
    q.onMiss = exploreCharge(req);
    try {
      return sendJson(req, res, 200, { demo: false, ...(await planHikes(q)), ...(mapyReady(1) ? { tiles: 'mapy' } : {}) });
    } catch (e) {
      if (e.code === 'LIMIT') return sendJson(req, res, 429, TOO_MANY_EXPLORE);
      console.warn(`hikeplan: ${e.message}`);
      return sendJson(req, res, 503, { error: 'Túry se teď nepodařilo naplánovat (Wikidata neodpovídá) – zkus to prosím za chvíli.' });
    }
  }
  if (p === '/api/roadtrip' && req.method === 'POST') {
    let b;
    try {
      b = JSON.parse((await readBody(req)) || '{}');
    } catch (e) {
      return badBody(req, res, e);
    }
    if (!b || typeof b !== 'object' || Array.isArray(b)) return sendJson(req, res, 400, { error: 'Neplatný JSON' });
    const lat = Number(b.lat);
    const lon = Number(b.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) return sendJson(req, res, 400, { error: 'Chybí poloha (lat/lon).' });
    if (!realYmd(b.start)) return sendJson(req, res, 400, { error: 'Neplatné datum.' });
    if (exploreLimited(req, tripsCached({ lat, lon }))) return sendJson(req, res, 429, TOO_MANY_EXPLORE);
    let candidates;
    try {
      candidates = config.mock ? mockTrips({ lat, lon }) : await findTrips({ lat, lon });
    } catch (e) {
      console.warn(`roadtrip: ${e.message}`);
      return sendJson(req, res, 503, { error: 'Cíle výletů se teď nepodařilo načíst (Wikidata neodpovídá) – zkus to prosím za chvíli.' });
    }
    const exclude = new Set(Array.isArray(b.exclude) ? b.exclude.map(String) : []);
    const must = new Set(Array.isArray(b.include) ? b.include.map(String) : []);
    const days = Number(b.days) || 1;
    // Okruh „po Toskánsku“: kandidáti jsou z kruhu 120 km kolem města oblasti (i Ravenna, Perugia) – nech jen ty
    // uvnitř oblasti (připnuté vždy); kdyby jich bylo málo na plán, zůstane kruh.
    const area = keepInRegion(candidates, b.region, { min: Math.min(10, days) + 3, keep: (x) => must.has(x.id) });
    const pool = area.filter((x) => !exclude.has(x.id)).map((x) => (must.has(x.id) ? { ...x, baseScore: x.score, score: x.score + 1000, pinned: true } : x));
    const plan = planTrips(pool, {
      base: { lat, lon, label: String(b.label || 'Start').slice(0, 120) },
      start: b.start,
      days,
      mode: b.mode === 'loop' ? 'loop' : 'day',
      transport: b.transport === 'transit' ? 'transit' : 'car',
      interests: Array.isArray(b.interests) ? b.interests.map(String).slice(0, 6) : [],
      pace: ['relaxed', 'normal', 'intense'].includes(b.pace) ? b.pace : 'normal',
      adults: Math.min(9, Math.max(1, Math.round(Number(b.adults)) || 2)), // celé – jde do odkazu na Booking
    });
    // připnuté (+1000) vrať se skutečným skóre
    const unpin = ({ baseScore, ...x }) => (x.pinned ? { ...x, score: baseScore } : x);
    for (const d of plan.days) d.stops = d.stops.map(unpin);
    plan.spare = plan.spare.map(unpin);
    // Přírodní cíle se pro nové místo načítají déle – zvolil-li uživatel přírodu, ať to ví.
    if (candidates.natureLoading && plan.note !== undefined && Array.isArray(b.interests) && b.interests.includes('nature')) {
      plan.note = ['Přírodní cíle se pro toto místo ještě načítají – za minutu naplánuj znovu, bude jich víc.', plan.note].filter(Boolean).join(' ');
    }
    // degraded = nenačetly se popisy z Wikipedie (aplikace to hlásí); neúplné cíle (příroda se ještě načítá) ne
    // inRegion = cíle jen z oblasti (Toskánsko), ne z celého kruhu 120 km – aplikace to napíše pod plán
    return sendJson(req, res, 200, { demo: config.mock, degraded: Boolean(candidates.descFailed), candidates: candidates.length, inRegion: area !== candidates, ...plan });
  }
  if (p === '/api/stayplan' && req.method === 'POST') {
    // Pobyt na víc místech: návrh trasy (města z Wikidat), nebo jen přepočet přejezdů upravené trasy.
    let b;
    try {
      b = JSON.parse((await readBody(req)) || '{}');
    } catch (e) {
      return badBody(req, res, e);
    }
    if (b && typeof b === 'object' && b.bases === undefined && rateLimited(req)) return sendJson(req, res, 429, { error: 'Příliš mnoho požadavků – zkus to za pár minut.' });
    // Přepočet nad svým limitem se neodmítá: odpoví bez nových dotazů na BRouter (trasy z mezipaměti, jinak odhad).
    const allowRoutes = () => !rateLimited(req, config.rechecksPer10Min, rechecks);
    try {
      return sendJson(req, res, 200, { demo: config.mock, ...(await planStay(b, { mock: config.mock, allowRoutes })) });
    } catch (e) {
      if (e instanceof StayPlanError) return sendJson(req, res, 400, { error: e.message });
      console.warn(`stayplan: ${e.message}`);
      return sendJson(req, res, 503, { error: 'Návrh trasy se teď nepodařilo připravit (Wikidata neodpovídá) – zkus to prosím za chvíli, nebo přidej místa ručně.' });
    }
  }
  if ((p === '/api/bike' || p === '/api/hike') && req.method === 'POST') {
    const hike = p === '/api/hike';
    let b;
    try {
      b = JSON.parse((await readBody(req)) || '{}');
    } catch (e) {
      return badBody(req, res, e);
    }
    if (!b || typeof b !== 'object' || Array.isArray(b)) return sendJson(req, res, 400, { error: 'Neplatný JSON' });
    const lat = Number(b.lat);
    const lon = Number(b.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) return sendJson(req, res, 400, { error: 'Chybí poloha (lat/lon).' });
    const q = {
      lat, lon, km: Number(b.km) || (hike ? 10 : 30), variant: Number(b.variant) || 0,
      scenery: ['city', 'mixed', 'nature'].includes(b.scenery) ? b.scenery : 'mixed',
      hills: ['flat', 'normal', 'hilly'].includes(b.hills) ? b.hills : 'normal',
    };
    // Pěšky u hor a přírody (Objevuj): start okruhu na parkovišti, nádraží nebo v obci u cíle; area = okruh oblasti (10/20 km).
    if (hike && NATURE_KINDS.includes(b.nature)) q.area = Number(b.area) === 20 ? 20 : 10;
    // Kolo: typ kola; „vlakem tam, na kole zpět“ potřebuje i název a zemi domova (odkaz do IDOS).
    if (!hike) {
      // hasOwn: typ kola „__proto__“ nebo „constructor“ by v bike.js našel vlastnost Object.prototype místo kola
      Object.assign(q, { bike: Object.hasOwn(BIKES, b.bike) ? b.bike : 'trekking', kind: b.kind === 'train' ? 'train' : 'loop' });
      if (q.kind === 'train') Object.assign(q, { label: String(b.label || '').slice(0, 120), cc: /^[A-Z]{2}$/.test(b.cc) ? b.cc : '' });
    }
    const plan = hike ? hikeLoop : q.kind === 'train' ? bikeFromStation : bikeLoop;
    if (config.mock) {
      if (exploreLimited(req)) return sendJson(req, res, 429, TOO_MANY_EXPLORE);
      return sendJson(req, res, 200, { demo: true, ...(hike ? mockHikeLoop : q.kind === 'train' ? mockBikeFromStation : mockBikeLoop)(q) });
    }
    // Do limitu Objevuj až první dotaz mimo mezipaměť (nová trasa, nádraží); už spočítaná trasa („Jiná trasa“ znovu) je zdarma.
    q.onMiss = exploreCharge(req);
    try {
      if (q.scenery === 'city' && q.kind !== 'train') {
        // Památky po cestě: ty, které už má načtené stránka Objevuj (nejlepší první), jinak stejná data ze serveru.
        const sent = Array.isArray(b.sights) ? b.sights.slice(0, 40)
          .map((x) => ({ name: String(x?.name || '').slice(0, 120), lat: Number(x?.lat), lon: Number(x?.lon), score: Number(x?.score) || 0 }))
          .filter((x) => x.name && Number.isFinite(x.lat) && Number.isFinite(x.lon)) : [];
        const near = { lat, lon, radiusKm: Math.min(25, Math.max(3, q.km / 5)), dayTrips: false };
        if (sent.length < 3 && !placesCached(near)) q.onMiss();
        const places = sent.length >= 3 ? sent : await findPlaces(near).catch(() => []);
        q.sights = places.filter((x) => x.category !== 'daytrip').sort((x, y) => (y.score || 0) - (x.score || 0)).map((x) => ({ name: x.name, lat: x.lat, lon: x.lon }));
      }
      // tiles: 'mapy' = server nabízí turistickou mapu Mapy.com (/api/tiles/mapy/outdoor/…) – mapa ji dá pod trasu
      return sendJson(req, res, 200, { demo: false, ...(await plan(q)), ...(mapyReady(1) ? { tiles: 'mapy' } : {}) });
    } catch (e) {
      if (e.code === 'LIMIT') return sendJson(req, res, 429, TOO_MANY_EXPLORE);
      console.warn(`${hike ? 'hike' : 'bike'}: ${e.message}`);
      if (e.code === 'NO_STATION') return sendJson(req, res, 404, { error: e.message });
      const error = e.code === 'WDQS' ? 'Nádraží v okolí se teď nepodařilo načíst (Wikidata neodpovídá) – zkus to prosím za chvíli.'
        : `${hike ? 'Pěší trasu' : 'Trasu na kolo'} se teď nepodařilo naplánovat (plánovač tras neodpovídá) – zkus to prosím za chvíli.`;
      return sendJson(req, res, 503, { error });
    }
  }
  if (p === '/api/search' && req.method === 'POST') return handleSearch(req, res);
  if (p.startsWith('/api/tiles/mapy/')) {
    // Dlaždice Mapy.com přes server: klíč zůstane tady a platí strop kreditů. Podmínky Mapy.com (bod 4.6.2) zakazují
    // dlaždice ukládat – ani na serveru, ani v prohlížeči (no-store).
    const t = parseTile(p);
    if (!t) return sendJson(req, res, 400, { error: 'Neplatná dlaždice (sada basic / outdoor / winter / aerial, zoom 0–20).' });
    if (!mapyOn()) return sendJson(req, res, 404, { error: 'Mapy.com není zapnuté (chybí MAPY_API_KEY).' });
    if (rateLimited(req, config.tilesPer10Min, tileHits)) return sendJson(req, res, 429, { error: 'Příliš mnoho dlaždic – zkus to za pár minut.' });
    try {
      const { body, type } = await mapyTile(t);
      res.writeHead(200, { 'Content-Type': type, 'Content-Length': body.length, 'Cache-Control': 'no-store' });
      return res.end(body);
    } catch (e) {
      // strop kreditů, pojistka, chyba Mapy.com: mapa v prohlížeči po pár chybách vrstvu Mapy.com sundá (zůstane OpenFreeMap)
      return sendJson(req, res, 503, { error: 'Dlaždice Mapy.com teď není k dispozici.' }, { 'Retry-After': '300' });
    }
  }
  if (POST_ONLY.has(p)) return sendJson(req, res, 405, { error: 'Jen POST' }, { Allow: 'POST' });
  if (p.startsWith('/api/')) return sendJson(req, res, 404, { error: 'Neznámý endpoint' });

  // Service worker (aplikace na ploše, offline): verze a seznam souborů z obsahu public/ – server/lib/pwa.js
  if (p === '/sw.js') return serveServiceWorker(req, res, appDirs());

  // Vyhledávače a náhledy odkazů (server/lib/seo.js): adresa webu z PUBLIC_URL, název a popis z server/brand.js
  if (p === '/robots.txt') return sendGenerated(req, res, 200, robotsTxt(config.publicUrl), { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'public, max-age=3600' });
  if (p === '/sitemap.xml') return sendGenerated(req, res, 200, sitemapXml(config.publicUrl, livePaths().map((x) => x.slice(1))), { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=3600' });
  if (p === '/llms.txt') return sendGenerated(req, res, 200, llmsTxt(config.publicUrl, contentLinks()), { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'public, max-age=3600' });
  // Zásady ochrany osobních údajů a podmínky užívání z docs/pravni/*.md, provozovatel a e-mail z prostředí (pravni.js)
  if ((p === '/soukromi' || p === '/podminky') && serveLegal(req, res, p, path.join(config.root, 'docs', 'pravni'), { operator: config.operator, email: config.feedbackEmail, base: config.publicUrl })) return;
  // Obsahové stránky (země, měsíce, trasy z Prahy) vykreslené serverem z dat repozitáře (obsah.js); neznámá adresa → 404 níž.
  // Trasy s ROUTE_PRICES=1 i s nejnižší cenou, kterou server už má v mezipaměti (trasa-ceny.js, nic nestahuje)
  if ((p === '/zeme' || p.startsWith('/zeme/') || p.startsWith('/kam-v-') || p.startsWith('/letenky/')) && serveContent(req, res, p, config.publicUrl, cheapestReturn)) return;
  if (p === '/manifest.webmanifest' && serveManifest(req, res, path.join(PUBLIC, 'manifest.webmanifest'))) return;
  // Krátký odkaz na sdílenou cestu: náhled odkazu (cíl, termín, fotka) a přesměrování do aplikace na /#s=<id>
  if (/^\/c\/[A-Za-z0-9]{8}$/.test(p) && shareStore) {
    // nad limitem adresy nebo při výpadku Upstash stránka bez náhledu – přesměrování do aplikace funguje dál (ta to
    // zkusí znovu přes /api/share/<id>); dřív výpadek dal na odkaz od kamaráda chybu serveru v JSON
    const id = p.slice(3);
    let r = null;
    let down = shareGetLimited(req, id) || shareGetsOver(id);
    if (!down) try { r = await loadShare(shareStore, id); } catch (e) { down = true; console.warn(`krátký odkaz: ${e.message}`); }
    // robot náhledu dostane stránku bez přesměrování (PREVIEW_BOT) – obsah podle User-Agent, proto jen soukromá mezipaměť
    const bot = PREVIEW_BOT.test(req.headers['user-agent'] || '');
    if (r || down) return sendGenerated(req, res, 200, sharePage(id, r || { m: {} }, config.publicUrl, `${config.publicUrl}/${BRAND.image.path}`, { bot }), { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': r ? 'private, max-age=3600' : 'no-store', Vary: 'User-Agent', ...PREVIEW_BUILD });
  }

  // Pozvánka „Jede někdo se mnou?“ (data v adrese, nic se neukládá): náhled odkazu s otázkou, cílem, měsícem a fotkou
  // cíle a přesměrování do aplikace na /#jed=<data>. Fotku hledá jen robot náhledu (člověka stránka hned přesměruje),
  // novou nad limitem adresy ne – vymyšlené cíle v odkazech by jinak vyčerpaly limity fotobank.
  if (p.startsWith('/j/')) {
    const data = p.slice(3), m = inviteMeta(data);
    if (m) {
      const bot = PREVIEW_BOT.test(req.headers['user-agent'] || '');
      if (bot && (photosCached([m.place]) || !rateLimited(req, 60, shareGets))) {
        const ph = await previewPhoto(m.place).catch(() => null);
        if (ph) { m.img = ph.img; m.il = ph.lic; }
      }
      return sendGenerated(req, res, 200, invitePage(data, m, config.publicUrl, `${config.publicUrl}/${BRAND.image.path}`, { bot }), { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'private, max-age=3600', Vary: 'User-Agent', ...PREVIEW_BUILD });
    }
  }

  // Statické soubory
  if (p === '/data/countries.json' || p === '/data/entry.json') {
    // entry.json = vstupní podmínky pro občany ČR; prohlížeč ho načítá až po startu (nezdržuje první vykreslení)
    if (serveFile(req, res, path.join(DATA, p.slice(6)), { maxAge: 3600 })) return;
  }
  // Stránka aplikace s dosazenou verzí (pwa.js podle ní pozná novou verzi i v aplikaci na ploše) a titulkem, popisem
  // a náhledem odkazu (seo.js). Sdílené odkazy do aplikace (#trip=, #plan=, #offer=, zkratky #flights…) vedou sem.
  if (p === '/' || p === '/index.html') return serveIndex(req, res, appDirs(), headTags(config.publicUrl));
  let rel;
  try {
    rel = decodeURIComponent(p);
  } catch {
    return sendText(res, 400, 'Neplatná adresa.');
  }
  const file = path.normalize(path.join(PUBLIC, rel));
  if (!file.startsWith(PUBLIC + path.sep)) return sendText(res, 403, 'Sem přístup není.');
  // Jiná podoba adresy stránky (/%69ndex.html, //index.html, /./index.html) vede na stejný soubor: i ta jen přes
  // serveIndex – syrový index.html by šel bez CSP a bez dosazené verze a štítků
  if (file === INDEX_FILE) return serveIndex(req, res, appDirs(), headTags(config.publicUrl));
  // Skryté soubory a složky (.env, .git, .DS_Store) se nikdy neposílají – kdyby se do public/ dostaly; service worker
  // je taky nebere (pwa.js walk)
  if (/(^|[\\/])\./.test(path.relative(PUBLIC, file))) return serveNotFound(req, res);
  // Kód aplikace (HTML, JS, CSS, manifest) se vždy ověří u serveru (no-cache → levné 304): po nasazení nikdy stará
  // verze – ani z paměti otevřeného panelu, která by soubor s max-age použila bez ptaní. Obrázky, písma a data mapy
  // ve vendor/ mají mezipaměť jako dřív, video na webu (public/video) den. Výjimka: adresa s otiskem obsahu ze stránky (js/app.js?v=…) – ta se už nikdy
  // nezmění, takže ji prohlížeč drží napořád a na server nejde (serveFile, server/lib/pwa.js versionAssets).
  const maxAge = /\.(?:html|js|css|webmanifest)$/.test(rel) ? 0 : rel.startsWith('/vendor/') ? 86400 * 30 : rel.startsWith('/video/') ? 86400 : 60;
  // Jiná stránka z public/ (statistiky.html) má stejnou CSP jako stránka aplikace – bez ní by v ní šel spustit
  // jakýkoli vložený skript. Vložené skripty takové stránky nemají, otisky se tedy nepočítají.
  if (/\.html$/i.test(file)) res.setHeader('Content-Security-Policy', pageCsp(''));
  if (serveFile(req, res, file, { maxAge, version: url.searchParams.get('v') })) return;
  // Neznámá adresa: česká stránka 404 s odkazem do aplikace. Dřív stránka aplikace se stavem 200 – vyhledávačům se pak
  // každá adresa jevila jako kopie úvodní stránky. Aplikace má sekce i sdílené odkazy za # na „/“, takže je to nemění;
  // offline dá service worker na každou adresu bez přípony souboru dál uloženou stránku aplikace (sw.js), online ukáže tuhle 404.
  serveNotFound(req, res);
}

/**
 * Odpověď na chybu, kterou nezachytil endpoint → { status, error, warn }. warn = jeden řádek do logu (chyba cizí
 * služby); bez něj se chyba 5xx (chyba v kódu) vypíše do logu celá.
 */
export function errorReply(e) {
  // Chyba cizí služby (HttpError z request(), nedostupná síť – Upstash, zdroj dat – nebo timeout) není chyba uživatele
  // ani v kódu: 503 a česky, bez adresy API; celý výpis by při výpadku služby jen zahltil log.
  if (e instanceof HttpError || (e instanceof TypeError && e.message === 'fetch failed')) {
    return {
      status: 503,
      error: e.status === 429 ? 'Zdroj dat je teď přetížený – zkus to prosím za minutu.' : 'Zdroj dat teď neodpovídá – zkus to prosím za chvíli.',
      warn: `upstream ${e.status || e.cause?.code || 'síť'}: ${String(e.message).slice(0, 200)}`,
    };
  }
  if (/^Timeout \d+ ms/.test(e?.message || '')) return { status: 503, error: 'Zdroj dat odpovídá příliš pomalu – zkus to prosím za chvíli.', warn: `upstream ${String(e.message).slice(0, 200)}` };
  const status = e?.status >= 400 && e.status < 600 ? e.status : 500;
  // chyba uživatele (400 – UserError, StayQueryError) má český text pro aplikaci; jiná (chyba v kódu) jen do logu
  return { status, error: status < 500 ? e.message : 'Chyba serveru – zkus to prosím za chvíli znovu.', warn: null };
}

export function createServer() {
  // Pomalý klient (hlavičky / tělo po kapkách) nesmí držet spojení minuty: hlavičky do 20 s, celý požadavek do 30 s.
  // Platí jen pro příjem požadavku – dlouhé streamované hledání (odpověď) se tím nezkracuje. Node limity kontroluje
  // jen jednou za connectionsCheckingInterval (výchozí 30 s) – po 5 s, jinak by pomalý klient visel až ~40 s.
  return http.createServer({ headersTimeout: 20e3, requestTimeout: 30e3, connectionsCheckingInterval: 5e3 }, (req, res) => {
    for (const [k, v] of Object.entries(SECURITY_HEADERS)) res.setHeader(k, v); // server/lib/security.js
    // odpověď poslal náš server, ne Render (jeho načítací stránka při probouzení naše hlavičky nemá) – podle ní service
    // worker a pwa.js poznají spící server (public/sw.js fromUs, public/js/pwa.js wakeReply)
    res.setHeader('X-Letsi', '1');
    route(req, res).catch((e) => {
      const r = errorReply(e);
      if (r.warn) console.warn(r.warn);
      else if (r.status >= 500) console.error(e);
      if (!res.headersSent) sendJson(req, res, r.status, { error: r.error });
      else res.end();
    });
  });
}

// Po startu předehřej kurzy a seznamy letišť a vypiš, jestli jsou zdroje dostupné (vidět v logu hostingu).
async function warmUp() {
  await loadRates();
  console.log(`Kurzy: ${fxInfo().source}, 1 EUR = ${fxInfo().eurCzk} Kč`);
  // seznam míst pro našeptávač a Objevuj (~0,2 s) hned po startu, ne až při prvním hledání
  try {
    console.log(`Hledání míst: ${loadPlaces().rows.length} míst (GeoNames)`);
  } catch { /* chybu vypsal loadPlaces; hledání pak jede z vlastních dat a zbytek předehřátí musí proběhnout */ }
  if (config.mock) return;
  refreshFuel().then(() => console.log(`Ceny PHM: ${fuelText('CZ', 'diesel')}`)).catch(() => {});
  for (const p of activeProviders()) {
    try {
      if (p.network) {
        console.log(`${p.name}: OK (${(await p.network()).size} letišť)`);
      } else if (p.id === 'ryanair') {
        const set = await p.stations();
        if (set) console.log(`${p.name}: OK (${set.size} letišť)`);
        else console.warn(`${p.name}: seznam letišť se nepodařilo načíst – ověř /api/diag`);
      } else {
        console.log(`${p.name}: zapnuto`);
      }
    } catch (e) {
      console.warn(`${p.name}: nedostupný – ${e.message}`);
    }
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.join(config.root, 'server', 'index.js')) {
  const server = createServer();
  server.listen(config.port, config.host, () => {
    const prov = providerStatus().filter((x) => x.enabled).map((x) => x.name).join(', ');
    console.log(`ATLAS běží na http://localhost:${config.port}`);
    console.log(config.mock ? '⚠️  DEMO režim (ATLAS_MOCK=1): ceny jsou vymyšlené!' : `Zdroje dat: ${prov}`);
    if (!config.mock && !config.travelpayoutsToken) {
      console.log('Tip: zdarma token z travelpayouts.com (TRAVELPAYOUTS_TOKEN v .env) přidá všechny ostatní aerolinky.');
    }
    if (!config.statsKey) console.warn('⚠️  STATS_KEY není nastavený – souhrnné počty (/api/stats, statistiky.html) může číst kdokoli.');
    warmUp().catch((e) => console.warn('Předehřátí selhalo:', e.message));
  });
  // Hosting při nasazení nové verze posílá SIGTERM – dokonči rozběhnuté požadavky a skonči.
  const shutdown = (sig) => {
    console.log(`${sig}: ukončuji server…`);
    // počty z posledních (až 30) minut by s procesem zmizely – konec až po jejich zápisu (nejvýš 10 s, viz níž)
    const counted = Promise.all([counter.flush(), traces.flush()]); // i záznamy návštěv (stejné okno 30 minut)
    server.close(() => counted.finally(() => process.exit(0)));
    setTimeout(() => process.exit(0), 10000).unref();
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}
