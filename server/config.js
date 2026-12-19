// Konfigurace z proměnných prostředí (volitelně ze souboru .env v kořeni projektu).
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { BRAND } from './brand.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const envFile = path.join(root, '.env');
if (existsSync(envFile)) {
  for (const line of readFileSync(envFile, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^(['"])(.*)\1$/, '$2');
  }
}

const env = process.env;
// Číslo z proměnné prostředí, jinak výchozí d: i z mezer (Number(' ') je 0 – SEARCH_RATE_LIMIT by vypnul limit) a ze
// záporného čísla (limit −1 by odmítl každé hledání, PORT −1 shodil start). 0 zůstává (= bez limitu).
export const num = (v, d) => {
  const s = String(v ?? '').trim();
  const n = Number(s);
  return s !== '' && Number.isFinite(n) && n >= 0 ? n : d;
};
// Jedna obyčejná adresa (bez mezer, čárek a znaků, které by v mailto: odkazu přidaly další adresáty nebo hlavičky).
export const cleanEmail = (v) => { const s = String(v || '').trim(); return /^[\w.+-]{1,64}@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,24}$/i.test(s) ? s : ''; };
// Odkaz na platbu pro 💛 Podpořit ATLAS (SUPPORT_URL): jen platební odkaz Stripe (buy.stripe.com/…, Payment Link) bez
// ?dotazu – aplikace u něj píše, že platbu zpracovává Stripe; cokoli jiného → '' (tlačítko se neukáže).
export const cleanPayUrl = (v) => { const s = String(v || '').trim(); return /^https:\/\/buy\.stripe\.com\/[A-Za-z0-9_-]{4,80}$/.test(s) ? s : ''; };
// Provozovatel do ℹ️ O aplikaci (OPERATOR, např. „Jan Novák, IČO 12345678, Praha“): jeden řádek obyčejného textu, nejvýš
// 200 znaků – bez řídicích a neviditelných znaků (i C1, měkké rozdělení, směr textu) a zalomení; zkrácení po znacích,
// ne po půlkách emoji. V aplikaci se vypíše jako text (escapovaný).
export const cleanOperator = (v) => Array.from(String(v || '').replace(/[\u0000-\u001f\u007f-\u009f\u00ad\u061c\u200b-\u200f\u2028-\u202e\u2060-\u2064\u2066-\u2069\ufeff]/g, ' ').replace(/\s+/g, ' ').trim()).slice(0, 200).join('').trim();
// Veřejná adresa webu (PUBLIC_URL): http(s) bez lomítka na konci, bez ?dotazu a #; cokoli jiného → '' (pak výchozí).
export const cleanSiteUrl = (v) => {
  try {
    const u = new URL(String(v || '').trim());
    return /^https?:$/.test(u.protocol) && !u.username && !u.password ? (u.origin + u.pathname).replace(/\/+$/, '') : '';
  } catch {
    return '';
  }
};

export const config = {
  root,
  port: num(env.PORT, 8080),
  host: env.HOST || '0.0.0.0',
  // ATLAS_MOCK=1 → generovaná ukázková data (offline demo, testy). V UI je jasně označeno.
  mock: env.ATLAS_MOCK === '1' || process.argv.includes('--demo'),
  ryanair: env.RYANAIR_ENABLED !== '0',
  wizz: env.WIZZ_ENABLED !== '0',
  // Kiwi.com MCP (zdarma, bez klíče) – živé ceny všech aerolinek pro konkrétní cíl.
  kiwi: env.KIWI_ENABLED !== '0',
  travelpayoutsToken: env.TRAVELPAYOUTS_TOKEN || '',
  travelpayoutsMarker: env.TRAVELPAYOUTS_MARKER || '',
  // Číslo projektu (trs) z app.travelpayouts.com → Profile → Sources; bez něj zůstanou odkazy přímé.
  travelpayoutsTrs: env.TRAVELPAYOUTS_TRS || '',
  // programy Travelpayouts, do kterých je projekt přijatý – jen ty se obalí partnerským odkazem (jinak tp.media vrátí
  // 403 a odkaz nefunguje); Booking.com a DiscoverCars přidat, až je Travelpayouts schválí
  travelpayoutsPrograms: (env.TRAVELPAYOUTS_PROGRAMS || 'aviasales').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean),
  // Trh Aviasales, z jehož hledání se berou ceny (cz, de, gb, …); prázdné = výchozí trh API.
  travelpayoutsMarket: (env.TRAVELPAYOUTS_MARKET ?? 'cz').toLowerCase(),
  // Fotky měst na kartách (pexels.com/api – zdarma, 200 dotazů/h): profesionální snímky na výšku. Bez klíče Wikimedia.
  pexelsKey: env.PEXELS_API_KEY || '',
  // Krátké odkazy na sdílenou cestu (/c/…, server/lib/shortlinks.js): Upstash Redis zdarma (console.upstash.com →
  // databáze → REST API). Bez nich aplikace posílá dlouhý odkaz s cestou za # jako dřív.
  upstashUrl: /^https:\/\/[\w.-]+$/.test((env.UPSTASH_REDIS_REST_URL || '').trim()) ? env.UPSTASH_REDIS_REST_URL.trim() : '',
  upstashToken: (env.UPSTASH_REDIS_REST_TOKEN || '').trim(),
  // Klíč ke statistikám (/api/stats, stránka statistiky.html): s ním počty uvidí jen ten, kdo klíč zná; bez něj jsou
  // veřejné jako dřív (server to při startu vypíše).
  statsKey: (env.STATS_KEY || '').trim(),
  // Totéž z Unsplash (unsplash.com/developers – zdarma, v ukázkovém režimu 50 dotazů/h): když Pexels klíč nemá nebo
  // fotku nenajde. Fotky se vkládají přímo z Unsplash a u fotky je autor s odkazem (podmínky Unsplash API).
  unsplashKey: env.UNSPLASH_ACCESS_KEY || '',
  // Mapy.com (developer.mapy.com – zdarma 250 000 kreditů měsíčně): turistická mapa u tras pěšky a na kole, hledání míst
  // v Objevuj a záloha plánovače tras (server/lib/mapy.js). Bez klíče vše jako dřív (OpenFreeMap, vlastní seznam míst,
  // BRouter).
  mapyKey: (env.MAPY_API_KEY || '').trim(),
  // Strop kreditů Mapy.com za hodinu (dlaždice 1, hledání / trasa / výškový profil 4): 340 × 720 h ≈ 245 000 < 250 000
  // zdarma – volné kredity nedojdou ani při zneužití; nad stropem se Mapy.com do konce hodiny vynechá.
  mapyMaxPerHour: num(env.MAPY_MAX_PER_HOUR, 340),
  // Hotely s cenou a hodnocením (liteapi.travel): testovací sand_…/sandbox_… se v ostrém provozu nepoužije,
  // ostrý prod_… jen s LITEAPI_WHITELABEL (stays/index.js liteapiLive).
  liteapiKey: env.LITEAPI_KEY || '',
  // White-label rezervační stránka LiteAPI (např. moje.nuitee.link) – bez ní se ostrý klíč nepoužije. Ořezaná: samé
  // mezery by pojistkou prošly a odkaz na rezervaci by byl „https:// /hotels/…“.
  liteapiWhitelabel: (env.LITEAPI_WHITELABEL || '').trim(),
  // Orientační ceny hotelů z TripAdvisoru přes Xotelo (zdarma, bez klíče, bez provizí) – když se nepoužívá LiteAPI.
  // XOTELO=off vypne (zůstanou odkazy na partnery).
  xotelo: !/^(off|0|false|no)$/i.test(String(env.XOTELO ?? '').trim()),
  // Kolik odletových letišť nejvýše prohledat v jednom dotazu.
  maxOrigins: num(env.MAX_ORIGINS, 8),
  // Wizz Air nemá „kamkoliv“ endpoint → 1 dotaz na trasu; strop na jedno hledání.
  wizzMaxCalls: num(env.WIZZ_MAX_CALLS, 60),
  // Ochrana veřejně nasazeného serveru: max. počet hledání z jedné IP za 10 minut (0 = bez limitu).
  searchesPer10Min: num(env.SEARCH_RATE_LIMIT, 40),
  // Nával uživatelů (server/lib/crowd.js): kolik různých hledání smí běžet naráz (jedno = 1–2 s procesoru a desítky MB
  // paměti; čekání na aerolinky nic nestojí) a kolik dalších čeká ve frontě – nad ní se nové hledání slušně odmítne
  // (503 „zkus to za chvíli“) místo pádu celého serveru. Stejné hledání, které už běží, se jen připojí (nepočítá se).
  // Výchozí 4 + 20 na Render zdarma (0,1 CPU, 512 MB): víc hledání naráz tam nic nezrychlí, jen zabere paměť;
  // na větším plánu zvýšit (docs/skalovani.md).
  searchConcurrency: Math.max(1, num(env.SEARCH_CONCURRENCY, 4)),
  searchQueue: Math.max(0, num(env.SEARCH_QUEUE, 20)),
  // Kolik hledání smí mít jedna adresa rozběhnutých naráz (běží i čekají ve frontě) – jinak by jedna adresa v rámci
  // limitu (40 za 10 min) zaplnila celou frontu a ostatní by chvíli dostávali 503. Nad stropem 429 „počkej, až doběhnou“.
  // Aplikace v jednom okně pustí sama naráz nejvýš 7 hledání (radar při rychlém přepínání Kdykoliv / Víkendy / 3 víkendy
  // svátků – předchozí se neruší, výsledek se uloží – + hledání v Letech + ruční kontrola hlídané ceny), běžně 1–3.
  // Výchozí 8 = jeden uživatel nic nepozná (ani se dvěma zařízeními za jednou adresou). 0 = bez stropu.
  searchPerClient: Math.max(0, num(env.SEARCH_PER_CLIENT, 8)),
  // Hotový úplný výsledek hledání (server/index.js completeResult) dostane i další se stejným dotazem do tolika sekund –
  // radar na přehledu posílá z jednoho domova pořád tentýž dotaz. Ceny zdrojů jsou v mezipaměti 20–30 min, nové hledání
  // by dalo totéž. 0 = vypnuto. Paměť nejvýš SEARCH_RESULT_MB (hotové řádky odpovědi, radar ~3 MB).
  searchResultTtlS: Math.max(0, num(env.SEARCH_RESULT_TTL, 120)),
  searchResultMb: Math.max(1, num(env.SEARCH_RESULT_MB, 24)),
  // Úplný výsledek radaru (radar: true) po SEARCH_RESULT_TTL ještě do tolika sekund od spočítání: další se stejným dotazem
  // ho dostane hned i se stářím („Aktualizováno … (před 12 min)“) a server ho jednou přepočítá na pozadí – jen na
  // skutečný požadavek, nikdy časovačem (server/index.js revalidate). Na Renderu zdarma trvá výpočet radaru při návalu
  // minuty, nový návštěvník by jinak čekal. Ceny zdrojů jsou v mezipaměti 20–30 min. Nejvýš 30 min – aplikace radar
  // starší 30 min sama hledá znovu (starší by jí nebyl k ničemu). Paměť ve stejném stropu SEARCH_RESULT_MB. 0 = vypnuto.
  searchStaleS: Math.min(1800, Math.max(0, num(env.SEARCH_STALE_TTL, 1800))),
  // Hledání ve frontě (nebo zdroj, který dlouho mlčí): po tolika ms bez řádku pošle server znamení { type: 'wait' } –
  // aplikace hledání bez dat vzdává po 2 minutách (public/js/pwa.js API_WAIT); 20 s je s velkou rezervou.
  searchPingMs: 20e3,
  // Přepočty trasy přes víc míst (každý až 8 nových tras z veřejného BRouteru): z jedné IP za 10 minut 3× tolik
  // co hledání, zvlášť; nad limitem přepočet odpoví bez nových tras (z mezipaměti, jinak odhad), ne chybou.
  rechecksPer10Min: 3 * num(env.SEARCH_RATE_LIMIT, 40),
  // živé ověření ceny (/api/verify – průvodce cestou, ceny z mezipaměti ve výpisu): vlastní limit, ne z hledání
  verifiesPer10Min: num(env.VERIFY_RATE_LIMIT, num(env.SEARCH_RATE_LIMIT, 40)),
  // Objevuj (místa, program, výlety, kolo, pěšky): vlastní limit, do hledání se nepočítá; odpověď celá z mezipaměti
  // serveru (stejné místo podruhé, návrat do Objevuj) se nepočítá vůbec
  explorePer10Min: num(env.EXPLORE_RATE_LIMIT, 3 * num(env.SEARCH_RATE_LIMIT, 40)),
  // Dlaždice Mapy.com přes server (/api/tiles/mapy/…): z jedné IP za 10 minut nejvýš tolik dlaždic (každá jde na
  // Mapy.com – podmínky zakazují dlaždice ukládat).
  tilesPer10Min: num(env.TILES_RATE_LIMIT, 300),
  // Fotky měst (/api/photos): z jedné IP za 10 minut nejvýš tolik dotazů, které nejdou celé z mezipaměti serveru. Pexels
  // (200/h) i Unsplash (50/h) mají strop pro celý server – náhodné názvy by ho jinak vyčerpaly všem. Běžný uživatel se
  // k limitu nepřiblíží (dávka fotek = až 30 karet).
  photosPer10Min: num(env.PHOTOS_RATE_LIMIT, 60),
  // Předpověď počasí (/api/weather – MET Norway): z jedné IP za 10 minut nejvýš tolik míst mimo mezipaměť serveru.
  // MET dovolí celé aplikaci do 20 dotazů za sekundu; výsledky hledání a radar chtějí až 40 míst najednou.
  weatherPer10Min: num(env.WEATHER_RATE_LIMIT, 300),
  // 💬 Napsat nám v ℹ️ O aplikaci: kam vede mailto. Bez adresy (nebo s neplatnou) se tlačítko neukáže – adresa
  // jen v proměnné prostředí, v kódu žádná.
  feedbackEmail: cleanEmail(env.FEEDBACK_EMAIL),
  // 💛 Podpořit ATLAS v ℹ️ O aplikaci a ve shrnutí cesty: dobrovolný příspěvek přes platební odkaz Stripe (částku si člověk
  // zvolí na stránce Stripe). Server platby nezpracovává ani nevidí; bez odkazu se tlačítko neukáže.
  supportUrl: cleanPayUrl(env.SUPPORT_URL),
  // Provozovatel v ℹ️ O aplikaci (komerční web ho musí uvádět): jen z proměnné prostředí – osobní údaje v kódu nejsou.
  operator: cleanOperator(env.OPERATOR),
  // Veřejná adresa webu pro kanonickou adresu, náhledy odkazů a sitemap.xml (server/lib/seo.js). Až bude vlastní doména
  // (.cz), stačí PUBLIC_URL na Renderu; bez ní výchozí z server/brand.js.
  publicUrl: cleanSiteUrl(env.PUBLIC_URL) || BRAND.url,
};
