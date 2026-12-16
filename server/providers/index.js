// Registr poskytovatelů letenkových dat.
//
// Dva typy:
//  • „explore“ poskytovatelé umí jedním dotazem vrátit nejlevnější lety z letiště kamkoliv
//    (Ryanair, Travelpayouts) → metoda explore(q)
//  • „route“ poskytovatelé umí jen ceny po dnech na konkrétní trase (Wizz Air, demo)
//    → metody destinations(origin) + daily(q); „kamkoliv“ = dotaz na každou trasu zvlášť
// Všichni umí daily(q) pro kalendář a skládání zpátečních cest.
import { config } from '../config.js';
import { ryanair } from './ryanair.js';
import { wizzair } from './wizzair.js';
import { travelpayouts } from './travelpayouts.js';
import { kiwi, kiwiBlocked, kiwiRetryAfter } from './kiwi.js';
import { mockProviders } from './mock.js';
import { liteapiTestKey, liteapiProdKey, liteapiLive } from './stays/index.js';
import { xoteloBlocked, xoteloRetryAfter, xoteloBlockReason } from './stays/xotelo.js';
import { regiojetOn } from '../lib/ground.js';

// color: tečka zdroje a podklad bílé zkratky aerolinky ve výsledcích (FR, W6…) – aspoň 4,5 : 1 (světlá oranžová, tyrkysová
// a šedá měly jen 2,6–3 : 1)
export const PROVIDER_INFO = {
  ryanair: { name: 'Ryanair', color: '#073590', kind: 'live', note: 'živé ceny z ryanair.com' },
  wizzair: { name: 'Wizz Air', color: '#c6007e', kind: 'live', note: 'živé ceny z wizzair.com' },
  // „Ostatní“ jen vedle Ryanairu a Wizz Airu; v čistém režimu (jen Aviasales) by nebylo vedle čeho – jméno dává smysl obojí
  travelpayouts: { name: 'Letenky (Aviasales)', color: '#c25100', kind: 'cached', note: 'Aviasales – ceny z vyhledávání za posledních ~48 h, nutno ověřit' },
  kiwi: { name: 'Kiwi.com (všechny aerolinky)', color: '#008471', kind: 'live', note: 'živé ceny stovek aerolinek vč. kombinací s přestupem – pro konkrétní cíl' },
  'demo-air': { name: 'Demo Air', color: '#64748b', kind: 'demo', note: 'VYMYŠLENÁ ukázková data' },
  'demo-jet': { name: 'Demo Jet', color: '#6b7584', kind: 'demo', note: 'VYMYŠLENÁ ukázková data' },
};

export function activeProviders() {
  if (config.mock) return mockProviders;
  const list = [];
  if (config.ryanair) list.push(ryanair);
  if (config.wizz) list.push(wizzair);
  if (config.travelpayoutsToken) list.push(travelpayouts);
  if (config.kiwi) list.push(kiwi);
  return list;
}

const LITE_WL = 'jen s white-labelem LITEAPI_WHITELABEL a po rozhodnutí majitele';

export function providerStatus() {
  if (config.mock) {
    return mockProviders.map((p) => ({ id: p.id, ...PROVIDER_INFO[p.id], enabled: true }));
  }
  return [
    { id: 'ryanair', ...PROVIDER_INFO.ryanair, enabled: config.ryanair, blocked: ryanair.isBlocked(), retryAfter: ryanair.retryAfter() },
    { id: 'wizzair', ...PROVIDER_INFO.wizzair, enabled: config.wizz, blocked: wizzair.isBlocked() },
    { id: 'kiwi', ...PROVIDER_INFO.kiwi, enabled: config.kiwi, blocked: kiwiBlocked(), retryAfter: kiwiRetryAfter() },
    {
      // ostrý klíč LiteAPI jen s white-labelem (stays/index.js liteapiLive) – hint řekne proč, klíč sám nestačí
      id: 'liteapi', name: 'Hotely (LiteAPI)', color: '#7c3aed', kind: 'stays', note: 'hotely s cenou a hodnocením hostů', enabled: liteapiLive(),
      hint: !config.liteapiKey ? `Volitelné: ostrý klíč LiteAPI (prod_…) → LITEAPI_KEY, ${LITE_WL}${config.xotelo ? ' (pak má přednost před TripAdvisorem)' : ''}`
        : liteapiTestKey() ? `Testovací klíč LiteAPI (sand_… / sandbox_…) vrací smyšlené hotely – Letsi je neukazuje${config.xotelo ? ' (ceny hotelů dává TripAdvisor přes Xotelo)' : ', jen odkazy na partnery'}. Ostrý klíč (prod_…) jde ${LITE_WL}.`
          // klíč v cizím tvaru (třeba s mezerou na začátku) by nešel ani s white-labelem – důvod je tvar, ne white-label
          : !liteapiProdKey() ? `Klíč LiteAPI má neznámý tvar (ostrý začíná prod_…, testovací sand_… nebo sandbox_…) a nepoužije se${config.xotelo ? ' – ceny hotelů dává TripAdvisor přes Xotelo' : ''}`
          : !liteapiLive() ? `Klíč LiteAPI se nepoužije: podmínky LiteAPI počítají s rezervací přes LiteAPI, takže ostrý klíč (prod_…) jde ${LITE_WL}${config.xotelo ? ' – ceny hotelů dává TripAdvisor přes Xotelo' : ''}` : null,
    },
    {
      // Xotelo: neoficiální bezplatné API nad TripAdvisorem – když se nepoužívá LiteAPI (stays/index.js).
      id: 'xotelo', name: 'Hotely (TripAdvisor)', color: '#00aa6c', kind: 'stays', tag: 'orientačně',
      note: 'orientační ceny hotelů z TripAdvisoru (Booking.com, Agoda, Trip.com…) a hodnocení – zdarma, bez klíče, přes neoficiální API Xotelo',
      enabled: config.xotelo && !liteapiLive(),
      // pojistka po chybách (429, 401/403, výpadek): na chvíli vynecháno, ukazují se jen odkazy
      blocked: xoteloBlocked(), retryAfter: xoteloRetryAfter(), reason: xoteloBlockReason() || null,
      hint: !config.xotelo ? 'Vypnuto (XOTELO=off) – bez LiteAPI zůstanou u ubytování odkazy na partnery a ubytování z OpenStreetMap (bez ceny)'
        : liteapiLive() ? 'Nepoužívá se – ceny hotelů dává LiteAPI'
          : xoteloBlocked() ? `Xotelo ${xoteloBlockReason()} – teď se vynechává (u ubytování odkazy na partnery a ubytování z OpenStreetMap bez ceny), znovu se zkusí za ${Math.max(1, Math.round(xoteloRetryAfter() / 60))} min` : null,
    },
    {
      // Ubytování z OpenStreetMap (Nominatim, stays/osm.js): bez ceny, kde jiný zdroj nic nemá – i s XOTELO=off, ne u LiteAPI.
      id: 'osm', name: 'Ubytování (OpenStreetMap)', color: '#7ebc6f', kind: 'stays', tag: 'bez ceny',
      note: 'ubytování v místě bez ceny (názvy, typ, hvězdičky) tam, kde jiný zdroj nic nemá – © přispěvatelé OpenStreetMap, přes Nominatim, zdarma, bez klíče',
      enabled: !liteapiLive(),
      hint: liteapiLive() ? 'Nepoužívá se – ubytování dává LiteAPI' : null,
    },
    {
      id: 'travelpayouts', ...PROVIDER_INFO.travelpayouts, enabled: Boolean(config.travelpayoutsToken),
      blocked: travelpayouts.isBlocked(), retryAfter: travelpayouts.retryAfter(),
      hint: config.travelpayoutsToken ? null : 'Zdarma token na travelpayouts.com → TRAVELPAYOUTS_TOKEN v .env přidá stovky dalších aerolinek',
    },
    // Živé spoje RegioJetu (lib/ground.js) mají vlastní vypínač REGIOJET_LIVE – proměnné letů ani hotelů ho nevypnou,
    // tak ať je stav vidět v /api/health a O aplikaci. kind 'ground': front-end ho nepočítá mezi zdroje cen letů.
    { id: 'regiojet', name: 'RegioJet', kind: 'ground', note: 'živé spoje vlak/bus na vyžádání', enabled: regiojetOn() },
  ];
}
