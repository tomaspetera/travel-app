// Registr poskytovatelů ubytování (cena + hodnocení). Bez nich aplikace nabídne jen odkazy s předvyplněným hledáním
// (server/lib/links.js).
//
// Rozhraní poskytovatele: { id, name, search(q, { fresh, onNearby }) → Promise<Stay[]>, probe?() → Promise<string> (ostrý
// test /api/diag), refresh? (umí fresh – ceny znovu, ne z mezipaměti: „Aktualizovat ceny“) }; onNearby() = ceny budou
// z okolí (malé místo bez hotelů) – searchStays rozběhne ubytování v místě z OpenStreetMap hned
// Stay: { id, provider, name, type, stars, rating (0–10), reviews, address, lat, lon, distanceKm,
//         photo, priceTotalCzk, pricePerNightCzk, bookUrl, bookSponsored (partnerský odkaz → štítek „partnerský odkaz“), freeCancellation, breakfast }
// Xotelo navíc: rating5 (TripAdvisor 0–5), reviewsUrl (stránka na TripAdvisoru), rates [{ code, name, totalCzk,
// perNightCzk, tax, site, url, sponsored }] (ceny u jednotlivých webů s odkazem na hotel, nejlevnější první; Booking.com
// vždy, má-li nabídku), ratesAt (kdy se ceny zjistily, ms); bookUrl = odkaz nejlevnější nabídky.
import { config } from '../../config.js';
import { liteapi } from './liteapi.js';
import { xotelo } from './xotelo.js';
import { demoStays } from './demo.js';

// Testovací klíč LiteAPI (sand_… nebo sandbox_…) vrací smyšlené hotely a ceny – v ostrém provozu je neukazovat
// (vybraný „hotel“ by se započítal do ceny cesty); ceny pak dává Xotelo, jinak zůstanou odkazy na partnery
// s předvyplněným termínem. Ukázkové hotely jen v demo režimu.
export const liteapiTestKey = () => /^sand(box)?_/i.test(config.liteapiKey || '');
/** Klíč v tvaru ostrého (prod_…) – sám nestačí, viz liteapiLive; /api/health podle něj pozná klíč v cizím tvaru. */
export const liteapiProdKey = () => /^prod_/i.test(config.liteapiKey || '');
/**
 * Ostrý klíč LiteAPI (prod_…) jen s white-labelem (LITEAPI_WHITELABEL): licence LiteAPI je jen k rezervacím přes
 * LiteAPI a hledání nad poměr 5000:1 k rezervacím smí Nuitée účtovat (README, Ceny hotelů). Jiný klíč nebo ostrý bez
 * white-labelu se nepoužije – radši bez cen hotelů než mimo licenci a s poplatky. Pak má přednost před Xotelem.
 */
export const liteapiLive = () => liteapiProdKey() && Boolean(config.liteapiWhitelabel);

/**
 * DEMO → ukázková data; ostrý klíč LiteAPI s white-labelem → LiteAPI; jinak Xotelo (zdarma, bez klíče), pokud není
 * XOTELO=off. Ubytování z OpenStreetMap (osm.js, bez ceny) sem nepatří – searchStays ho přidá sám, kde jiný zdroj nic
 * nemá (i s XOTELO=off), jen ne u LiteAPI.
 */
export function stayProviders() {
  if (config.mock) return [demoStays];
  if (liteapiLive()) return [liteapi];
  return config.xotelo ? [xotelo] : [];
}
