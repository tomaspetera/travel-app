// LiteAPI (Nuitée) – hotely s živou cenou pro zadané dny a hodnocením hostů.
// Testovací klíč (sand_… / sandbox_…) = smyšlené ceny, v ostrém provozu se nepoužije; ostrý klíč (prod_…) jen
// s white-labelem LITEAPI_WHITELABEL (stays/index.js liteapiLive) – chce firemní údaje, kartu a souhlas s podmínkami
// a hledání je zdarma jen do poměru 5000:1 k rezervacím (README, Ceny hotelů).
//   GET  /v3.0/data/hotels   hotely ve městě (název, poloha, fotka, hvězdy, hodnocení)
//   POST /v3.0/hotels/rates  ceny pro konkrétní hotely, data a obsazenost
import { request, limiter } from '../../lib/http.js';
import { cache } from '../../lib/cache.js';
import { config } from '../../config.js';
import { toCzk } from '../../lib/fx.js';
import { haversineKm } from '../../lib/geo.js';
import { affiliate, affiliateOn, bookingSearchUrl } from '../../lib/links.js';

const API = 'https://api.liteapi.travel/v3.0';
const limit = limiter(2);

const headers = () => ({ 'X-API-Key': config.liteapiKey, accept: 'application/json' });

async function hotelsInCity(cc, city) {
  return cache.wrap(`lite:hotels:${cc}:${city}`, 24 * 3600e3, async () => {
    const qs = new URLSearchParams({ countryCode: cc, cityName: city, limit: '200', minReviewsCount: '10' });
    let j;
    try {
      j = await limit(() => request(`${API}/data/hotels?${qs}`, { headers: headers(), timeoutMs: 20000, retries: 1 }));
    } catch (e) {
      if (e.status !== 400) throw e;
      qs.delete('minReviewsCount'); // starší API filtr nezná
      j = await limit(() => request(`${API}/data/hotels?${qs}`, { headers: headers(), timeoutMs: 20000, retries: 1 }));
    }
    return Array.isArray(j?.data) ? j.data : [];
  });
}

/** Hotely kolem bodu (latitude/longitude/radius v m) – když hledání podle názvu města nic nenajde („Porto Novo“ × „Porto-Novo“). */
async function hotelsNear(cc, lat, lon) {
  return cache.wrap(`lite:near:${cc}:${lat.toFixed(2)}:${lon.toFixed(2)}`, 24 * 3600e3, async () => {
    const qs = new URLSearchParams({ countryCode: cc, latitude: lat.toFixed(5), longitude: lon.toFixed(5), radius: '15000', limit: '200' });
    const j = await limit(() => request(`${API}/data/hotels?${qs}`, { headers: headers(), timeoutMs: 20000, retries: 1 })).catch((e) => {
      if (e.status === 400) return null; // hledání podle polohy API nezná → bez hotelů
      throw e;
    });
    return Array.isArray(j?.data) ? j.data : [];
  });
}

/** Rozdělení dospělých do pokojů (co nejrovnoměrněji), stejné pro cenu i odkaz na rezervaci. */
export function occupancies(q) {
  return Array.from({ length: q.rooms }, (_, i) => ({ adults: Math.floor(q.adults / q.rooms) + (i < q.adults % q.rooms ? 1 : 0), children: [] }));
}

/**
 * Nejlevnější nabídka hotelu z odpovědi /hotels/rates. Nabídka (roomType) platí pro všechny pokoje:
 * offerRetailRate je cena za všechny; jinak se sečtou sazby jednotlivých pokojů (occupancyNumber).
 * Cena nikdy není nižší než doporučená prodejní cena (suggestedSellingPrice, SSP) – pod ní se hotel podle
 * podmínek LiteAPI veřejně nabízet nesmí. SSP je u nabídky součet za všechny sazby, u sazby pole jako retailRate.total.
 */
export function cheapestRate(entry) {
  const first = (v) => (Array.isArray(v) ? v[0] : v);
  // neznámý kurz → null, ne částka v cizí měně vydávaná za Kč
  const czk = (p) => toCzk(p.amount, p.currency || 'EUR');
  const sameCur = (a, b) => (a.currency || 'EUR') === (b.currency || 'EUR');
  // a levnější než b; cena s neznámým kurzem nikdy nevyhraje nad cenou, kterou lze převést (hotel by pak bez ceny zmizel)
  const cheaper = (a, b) => {
    if (sameCur(a, b)) return a.amount < b.amount;
    const x = czk(a);
    const y = czk(b);
    return x != null && (y == null || x < y);
  };
  // vyšší z ceny a SSP (i s měnou); SSP chybí / 0 → cena; jiná měna → porovnání v Kč, bez kurzu → null (nejde
  // ověřit, že cena není pod SSP). Nesmyslná cena (0, záporná) → null i bez SSP: jinak by jako „nejlevnější“
  // vytlačila platnou nabídku (hotel by zmizel) a v součtu pokojů s SSP typu pokoje shodila celé hledání
  const atLeastSsp = (price, ssp) => {
    if (!(price?.amount > 0)) return null;
    if (!(ssp?.amount > 0)) return price;
    if (!sameCur(ssp, price) && (czk(ssp) == null || czk(price) == null)) return null;
    return (sameCur(ssp, price) ? ssp.amount > price.amount : czk(ssp) > czk(price)) ? { amount: ssp.amount, currency: ssp.currency } : price;
  };
  let best = null;
  for (const rt of entry?.roomTypes || []) {
    let cand = null;
    if (rt.offerRetailRate?.amount) {
      const p = atLeastSsp(rt.offerRetailRate, rt.suggestedSellingPrice);
      if (p) cand = { amount: p.amount, currency: p.currency, rate: rt.rates?.[0] }; // záporná cena z API + SSP → null, ne pád
    } else {
      const perRoom = new Map(); // occupancyNumber → nejlevnější sazba (už s ohledem na SSP sazby)
      for (const r of rt.rates || []) {
        const t = atLeastSsp(first(r.retailRate?.total), first(r.retailRate?.suggestedSellingPrice));
        if (!t?.amount) continue;
        const k = r.occupancyNumber ?? 1;
        if (!perRoom.has(k) || cheaper(t, perRoom.get(k).t)) perRoom.set(k, { r, t });
      }
      if (perRoom.size) {
        const parts = [...perRoom.values()];
        const cur = parts[0].t.currency;
        // sazby pokojů v různých měnách (jedna dorovnaná na SSP v jiné měně) se sčítají v Kč; bez kurzu některé
        // z nich součet neznámý → nabídka bez ceny (null by se jinak v součtu tiše počítala jako 0 Kč)
        const sum = parts.every((x) => sameCur(x.t, parts[0].t))
          ? { amount: parts.reduce((s, x) => s + x.t.amount, 0), currency: cur }
          : parts.every((x) => czk(x.t) != null) ? { amount: parts.reduce((s, x) => s + czk(x.t), 0), currency: 'CZK' } : null;
        const p = atLeastSsp(sum, rt.suggestedSellingPrice);
        if (p) cand = { amount: p.amount, currency: p.currency, rate: parts[0].r };
      }
    }
    if (cand && (!best || cheaper(cand, best))) best = cand;
  }
  return best;
}

function whiteLabelUrl(hotelId, q) {
  const occ = Buffer.from(JSON.stringify(occupancies(q))).toString('base64');
  const p = new URLSearchParams({ checkin: q.checkin, checkout: q.checkout, occupancies: occ });
  return `https://${config.liteapiWhitelabel.replace(/^https?:\/\//, '').replace(/\/$/, '')}/hotels/${encodeURIComponent(hotelId)}?${p}`;
}

/**
 * hotels: statická data z /data/hotels; extra: blok hotels[] z odpovědi /hotels/rates (bývá v něm
 * hodnocení a počet recenzí) – sloučí se podle id, novější údaje mají přednost.
 */
export function mapHotels(hotels, ratesData, q, center, extra = []) {
  const byId = new Map(hotels.map((h) => [h.id, h]));
  for (const x of extra || []) {
    if (!x?.id) continue;
    const fresh = Object.fromEntries(Object.entries(x).filter(([, v]) => v != null && v !== ''));
    if (fresh.review_count != null && fresh.reviewCount == null) fresh.reviewCount = fresh.review_count;
    byId.set(x.id, { ...byId.get(x.id), ...fresh });
  }
  const out = [];
  for (const entry of ratesData || []) {
    const h = byId.get(entry.hotelId);
    if (!h) continue;
    const best = cheapestRate(entry);
    if (!best) continue;
    const total = toCzk(best.amount, best.currency || 'EUR');
    if (!(total > 0)) continue;
    const rating = Number(h.rating);
    const lat = Number(h.latitude);
    const lon = Number(h.longitude);
    out.push({
      id: `lite:${h.id}`,
      provider: 'liteapi',
      name: h.name,
      type: 'hotel',
      typeLabel: Number(h.stars) ? `${Math.round(Number(h.stars))}★ hotel` : 'ubytování',
      stars: Number(h.stars) || null,
      rating: Number.isFinite(rating) && rating > 0 ? Math.round((rating > 10 ? rating / 10 : rating) * 10) / 10 : null,
      reviews: Number(h.reviewCount ?? h.review_count ?? h.reviewsCount) || 0,
      address: h.address || '',
      lat: Number.isFinite(lat) ? lat : null,
      lon: Number.isFinite(lon) ? lon : null,
      distanceKm: center && Number.isFinite(lat) ? Math.round(haversineKm(center.lat, center.lon, lat, lon) * 10) / 10 : null,
      photo: h.thumbnail || h.main_photo || null,
      priceTotalCzk: total,
      pricePerNightCzk: Math.round(total / q.nights),
      freeCancellation: /RFN|refundable/i.test(best.rate?.cancellationPolicies?.refundableTag || '') && !/NRFN|non/i.test(best.rate?.cancellationPolicies?.refundableTag || ''),
      breakfast: /breakfast|snídan/i.test(best.rate?.boardName || ''),
      // hledání hotelu na Booking.com anglickým názvem místa jako u ostatních zdrojů („Hotel Duomo, Milan“, ne „…, Milán“)
      bookUrl: config.liteapiWhitelabel ? whiteLabelUrl(h.id, q) : affiliate(bookingSearchUrl(h.name, q.cityEn || q.city, q), 'booking'),
      bookSponsored: !config.liteapiWhitelabel && affiliateOn('booking'), // partnerský odkaz – karta ho označí štítkem „partnerský odkaz“
    });
  }
  return out;
}

export const liteapi = {
  id: 'liteapi',
  name: 'LiteAPI',
  // Sandbox klíč (sand_… nebo sandbox_…) vrací testovací hotely a ceny – stejně jako liteapiTestKey() v stays/index.js.
  testData: () => /^sand(box)?_/i.test(config.liteapiKey),
  async search(q) {
    if (!q.cityEn || !q.cc) throw new Error('chybí město nebo země');
    let hotels = await hotelsInCity(q.cc, q.cityEn);
    if (!hotels.length && q.lat != null) hotels = await hotelsNear(q.cc, q.lat, q.lon);
    if (!hotels.length) return [];
    // Nejlépe hodnocené napřed – ceny se zjišťují pro max. 100 hotelů.
    const rev = (h) => Number(h.reviewCount ?? h.review_count) || 0;
    const ids = [...hotels]
      .sort((a, b) => (Number(b.rating) || 0) * Math.log10(rev(b) + 10) - (Number(a.rating) || 0) * Math.log10(rev(a) + 10))
      .slice(0, 100)
      .map((h) => h.id);
    const body = {
      hotelIds: ids,
      checkin: q.checkin,
      checkout: q.checkout,
      occupancies: occupancies(q),
      currency: 'EUR',
      guestNationality: 'CZ',
      maxRatesPerHotel: 1,
      timeout: 6,
    };
    const j = await limit(() => request(`${API}/hotels/rates`, { method: 'POST', body, headers: headers(), timeoutMs: 25000, retries: 0 }));
    const center = q.lat != null ? { lat: q.lat, lon: q.lon } : null;
    return mapHotels(hotels, j?.data, q, center, j?.hotels);
  },
};
