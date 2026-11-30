// Odkazy s předvyplněným hledáním (fungují bez klíčů). Uživatel na webu partnera vybere a zaplatí.
import { readFileSync } from 'node:fs';
import { config } from '../config.js';
import { COUNTRY_BY_ISO } from './airports.js';
import { CITY_CS } from './names.js';

const enc = encodeURIComponent;
const pad = (n) => String(n).padStart(2, '0');

// Partnerské programy Travelpayouts: p = ID odkazového nástroje, c = campaign_id (z generátoru odkazů).
// Odkaz bez p/trs/campaign_id tp.media odmítne chybou, proto se obalují jen tyto ověřené značky a jen
// když je nastavený marker i číslo projektu (trs); jinak zůstane přímý odkaz. Projekt musí být
// v daném programu přihlášený (jinak tp.media vrátí 403). Partneři průvodce a Objevuj (auta, odvoz z letiště, eSIM,
// vstupenky, náhrada za zpožděný let) podle generátoru odkazů majitele 30. 11. 2026.
const TP_BRANDS = {
  aviasales: { p: 4114, c: 100 }, booking: { p: 2076, c: 84 }, discovercars: { p: 3555, c: 117 },
  economybookings: { p: 2018, c: 10 }, localrent: { p: 2043, c: 87 }, kiwitaxi: { p: 647, c: 1 }, gettransfer: { p: 4439, c: 147 },
  airalo: { p: 8310, c: 541 }, yesim: { p: 5998, c: 224 }, tiqets: { p: 2074, c: 89 }, klook: { p: 4110, c: 137 }, compensair: { p: 4129, c: 86 },
  // AirHelp hloubkové odkazy nemá: jen hlavní stránka a jiný tvar (tp.media/click s promo_id) – airhelpUrl()
  airhelp: { promo: 8830, c: 120 },
};

export function affiliateOn(brand) {
  return Boolean(TP_BRANDS[brand] && (config.travelpayoutsPrograms || []).includes(brand) && /^\d+$/.test(config.travelpayoutsMarker) && /^\d+$/.test(config.travelpayoutsTrs));
}

/** Partnerský (affiliate) odkaz přes tp.media, je-li pro značku vše nastavené; jinak přímý odkaz. */
export function affiliate(url, brand) {
  if (!affiliateOn(brand) || !TP_BRANDS[brand].p) return url;
  const b = TP_BRANDS[brand];
  const qs = new URLSearchParams({ campaign_id: String(b.c), marker: config.travelpayoutsMarker, p: String(b.p), trs: config.travelpayoutsTrs, sub_id: 'atlas', u: url });
  return `https://tp.media/r?${qs}`;
}

/**
 * Hosté s dětmi (děti 2–11 let a miminka do 2 let z hledání letů): weby, které děti v adrese berou zvlášť (Booking.com
 * group_children, Trip.com a Agoda children), je dostanou zvlášť – věk dětí si web vyžádá; ostatním (Airbnb, Kayak,
 * Hotels.com, Google Hotels, Hostelworld) se děti 2–11 přičtou k dospělým, ať ubytování pojme všechny (miminko spí
 * v postýlce a kapacitu nezabírá). Bez dětí jako dřív.
 */
export const kidsOf = (q) => (q.children || 0) + (q.infants || 0);
export const bedsOf = (q) => q.adults + (q.children || 0);

/** Hledání konkrétního hotelu na Booking.com („název, místo“ + termín, hosté, pokoje) – tlačítko „detail“ u nabídky. */
export function bookingSearchUrl(name, city, q) {
  const p = new URLSearchParams({ ss: `${name}, ${city}`, checkin: q.checkin, checkout: q.checkout, group_adults: String(q.adults), no_rooms: String(q.rooms), ...(kidsOf(q) ? { group_children: String(kidsOf(q)) } : {}), lang: 'cs', selected_currency: 'CZK' });
  return `https://www.booking.com/searchresults.cs.html?${p}`;
}

/** Trip.com podle názvu (searchWord – místo, nebo „hotel, místo“): vyplní hledání i termín a hosty, potvrdí se Hledat. */
export function tripSearchUrl(word, q) {
  return `https://www.trip.com/hotels/list?${new URLSearchParams({ searchWord: word, checkin: q.checkin, checkout: q.checkout, adult: String(q.adults), ...(kidsOf(q) ? { children: String(kidsOf(q)) } : {}), crn: String(q.rooms), curr: 'EUR', locale: 'cs-CZ' })}`;
}

/** Hledání Expedia Group (Hotels.com, Expedia): destination = místo, nebo „hotel, místo“, s termínem, hosty a pokoji. */
export function expediaSearchUrl(host, destination, q) {
  return `https://${host}/Hotel-Search?${new URLSearchParams({ destination, startDate: q.checkin, endDate: q.checkout, adults: String(bedsOf(q)), rooms: String(q.rooms) })}`;
}

/** Google Hotels: hledání (místo, nebo konkrétní hotel – pak jeho živé ceny u všech webů) na termín a hosty (ts). */
export function googleHotelsUrl(text, q) {
  const gts = googleHotelsTs(q.checkin, q.checkout, bedsOf(q));
  return `https://www.google.com/travel/search?q=${enc(text)}&hl=cs&curr=CZK${gts ? `&ts=${gts}` : ''}`;
}

// Hostelworld: stránka města /hostels/<kontinent>/<země>/<město>/ (jiný kontinent nebo název země sám přesměruje,
// „united-kingdom“ → „england“); data hledání z adresy nebere. Města s hostely na ní mají odkaz na hledání webu s ID
// města – searchStays ho dohledá (partnerids.js): s ID vede odkaz na hledání /pwa/s s termínem a hosty; místo bez
// hostelů (stránka 404 nebo „0 Hostels“) na stránku země s poznámkou a až na konec seznamu.
const HW_CONT = { Evropa: 'europe', Afrika: 'africa', Asie: 'asia', 'Severní Amerika': 'north-america', 'Jižní Amerika': 'south-america', 'Oceánie': 'oceania' };
// Tvoří i adresy obsahových stránek /zeme/<slug> (obsah.js) – změna by přesunula už zveřejněné stránky.
export const slug = (x) => String(x || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
// ID místa u partnera (z partnerids.js): kladné celé číslo, jinak nic.
const partnerId = (x) => (Number.isInteger(x) && x > 0 ? x : null);

/** Anglický název místa bez upřesnění za čárkou („Springfield, Illinois“ → „Springfield“). */
const cityPart = (q) => String(q.cityEn || q.city || '').split(',')[0].trim();

/** Stránka města na Hostelworldu, nebo null (neznámá země či kontinent). */
function hostelworldCityPage(q) {
  const c = COUNTRY_BY_ISO.get(q.cc);
  const city = slug(cityPart(q));
  return HW_CONT[c?.cont] && c?.en && city ? `https://www.hostelworld.com/hostels/${HW_CONT[c.cont]}/${slug(c.en)}/${city}/` : null;
}

/**
 * Pod čím partneři místo znají – pro dohledání jejich ID (partnerids.js). Trip.com: anglický název bez diakritiky,
 * pomlčka jako mezera („Porto-Novo“ najde jen Porto Novo na Kapverdách, „Porto Novo“ i město v Beninu; u „Aix en
 * Provence“ nebo „Baden Baden“ na tvaru nezáleží – ověřeno 10/2026). Agoda: stránka města /city/<název>-<kód země>.html
 * (anglicky: „prague-cz“ ano, „praha-cz“ ne). Hostelworld: stránka města (tatáž adresa jako odkaz bez ID).
 */
export function stayPartnerKeys(q) {
  const name = cityPart(q);
  const trip = plainName(name);
  const cc = /^[A-Z]{2}$/.test(q.cc || '') ? q.cc.toLowerCase() : '';
  return { trip: trip || null, agoda: slug(name) && cc ? `${slug(name)}-${cc}` : null, hostelworld: hostelworldCityPage(q) };
}

/** Název bez diakritiky, pomlčky jako mezery („Kutná Hora“ → „Kutna Hora“, „Porto-Novo“ → „Porto Novo“). */
function plainName(x) {
  return String(x || '').normalize('NFD').replace(/\p{M}/gu, '').replace(/[-‐–]+/g, ' ').replace(/\s+/g, ' ').trim();
}

// Kayak zná zemi pod svým názvem – kde se liší od našeho anglického (Czechia), jeho jméno. Česká verze webu
// (cz.kayak.com) má stejné adresy jako kayak.com a otevře se česky s cenami v Kč (ověřeno 10/2026: hotely i auta).
const KAYAK_COUNTRY = { CZ: 'Czech Republic', US: 'United States' };
const KAYAK = 'https://www.cz.kayak.com';

/**
 * Google Hotels: parametr ts (termín, počet dospělých, měna) – zpráva protobuf v base64url, formát odpozorovaný
 * z adres, které Google sám vytváří (ověřeno 10/2026 v Chromu na 5 termínech vč. přelomu roku). Délky jsou
 * jednobajtové – nad 127 nocí nebo 30 dospělých null (odkaz pak jen s místem). Kdyby ho Google změnil, místo v q platí dál.
 */
export function googleHotelsTs(checkin, checkout, adults, currency = 'CZK') {
  const date = (iso) => {
    const [y, m, d] = String(iso).split('-').map(Number);
    return [0x08, (y & 0x7f) | 0x80, y >> 7, 0x10, m, 0x18, d];
  };
  const nights = Math.round((Date.parse(checkout) - Date.parse(checkin)) / 864e5);
  const n = Number(adults);
  if (!(nights >= 1 && nights <= 127) || !Number.isInteger(n) || n < 1 || n > 30) return null;
  const guests = [...Array.from({ length: n }, () => [0x0a, 0x02, 0x08, 0x03]).flat(), 0x10, 0x00];
  const d1 = date(checkin);
  const d2 = date(checkout);
  const dates = [0x0a, d1.length, ...d1, 0x12, d2.length, ...d2];
  const stay = [0x12, dates.length, ...dates, 0x18, nights, 0x32, 0x02, 0x10, 0x00];
  const f3 = [0x0a, 0x02, 0x1a, 0x00, 0x12, stay.length, ...stay];
  const cur = [...Buffer.from(currency)];
  const f5 = [0x0a, cur.length + 2, 0x3a, cur.length, ...cur, 0x1a, 0x00];
  return Buffer.from([0x08, 0x01, 0x12, guests.length, ...guests, 0x1a, f3.length, ...f3, 0x2a, f5.length, ...f5])
    .toString('base64url');
}

/**
 * Odkazy na partnery ubytování. q: { city, cityEn, cc, country, checkin, checkout, adults, children, infants, rooms }
 * ids: ID místa u partnerů dohledaná na serveru (partnerids.js) – { trip, agoda, hostelworld }: číslo = ID,
 * hostelworld false = Hostelworld v místě hostely nemá (404 nebo „0 Hostels“ → stránka země na konci seznamu); cokoli
 * jiného = odkaz bez ID.
 * prefill: 'full' = místo, termín i hosté předvyplněné; 'city' = jen místo (data zadáš na webu); 'none' = úvodní stránka.
 * Ověřeno 10/2026 ve skutečném Chromu: Booking.com, Airbnb, Kayak (si „Město-Země“ přeloží na své ID místa; česká
 * verze v Kč) a Google Hotels (termín a hosté v ts) předvyplní vše. Trip.com s ID města (cityId) rovnou ukáže nabídky,
 * jen s názvem (searchWord) vyplní místo, termín i hosty do formuláře a hledání se potvrdí tlačítkem (anglicky; koruny
 * Trip.com neumí – s curr=CZK ukázal dolary, proto eura: curr=EUR ověřeno 27. 10. 2026 v Chromu „€147“). Agoda s ID města otevře hledání s termínem a hosty, bez něj jen úvodní stránku.
 * Hostelworld s ID města hledání s termínem a hosty, bez něj stránku města (data z adresy nebere), místo bez hostelů
 * (false) stránku země na konci seznamu. Hotels.com: formát hledání Expedia Group (z ověřovacího prostředí ho
 * zablokovala ochrana proti robotům).
 */
export function stayLinks(q, ids = {}) {
  // Partnerské weby spolehlivěji poznají anglický název („Milan, Italy“) než český.
  const c = COUNTRY_BY_ISO.get(q.cc);
  const countryEn = c?.en || '';
  const cityEn = q.cityEn || q.city;
  const place = [cityEn, countryEn || q.country].filter(Boolean).join(', ');
  const nights = q.nights || Math.round((Date.parse(q.checkout) - Date.parse(q.checkin)) / 864e5);
  const booking = (extra) => new URLSearchParams({
    ss: place,
    checkin: q.checkin,
    checkout: q.checkout,
    group_adults: String(q.adults),
    no_rooms: String(q.rooms),
    group_children: String(kidsOf(q)),
    lang: 'cs',
    selected_currency: 'CZK',
    ...extra,
  });
  const airbnb = new URLSearchParams({ checkin: q.checkin, checkout: q.checkout, adults: String(bedsOf(q)) });
  const airbnbSlug = [cityEn, countryEn].filter(Boolean).join('--');
  // Trip.com: s ID města (cityId) hned nabídky (Cotonou 132 ubytování), jen s názvem (searchWord) 0 výsledků, dokud
  // uživatel nepotvrdí Hledat.
  const tripId = partnerId(ids.trip);
  const trip = tripId
    ? { note: 'silný v Asii', url: `https://www.trip.com/hotels/list?${new URLSearchParams({ cityId: String(tripId), checkin: q.checkin, checkout: q.checkout, crn: String(q.rooms), adult: String(q.adults), children: String(kidsOf(q)), curr: 'EUR', locale: 'cs-CZ' })}` }
    : { note: 'silný v Asii – potvrď Hledat', url: tripSearchUrl(place, q) };
  // Kayak: „Město-Země“ anglicky s pomlčkami (Porto-Novo-Benin) – samotné jméno pošle Lagos do Portugalska a Porto Novo
  // na Kapverdy, tvar „Město, Země“ s čárkou skončí na úvodní stránce bez místa i dat (ověřeno 10/2026 v Chromu).
  const kayakPlace = [String(cityEn).split(',')[0], KAYAK_COUNTRY[q.cc] || countryEn]
    .filter(Boolean).join(' ').replace(/[/;,]/g, ' ').trim().replace(/\s+/g, '-');
  const kayak = `${KAYAK}/hotels/${enc(kayakPlace)}/${q.checkin}/${q.checkout}/${bedsOf(q)}adults`;
  const gts = googleHotelsTs(q.checkin, q.checkout, bedsOf(q));
  // Hostelworld: s ID města vlastní hledání webu (místo doplní samo); místo bez hostelů (404 nebo „0 Hostels“, Lagos,
  // Mikulov) stránka země – i stránka města by s daty nic nenašla. Měnu bere web jinak podle IP (z USA ukázal USD),
  // currency=CZK ji nastaví na Kč (ověřeno 24. 10. 2026 v Chromu: „From CZK 613“).
  const hwId = partnerId(ids.hostelworld);
  const hwPage = hostelworldCityPage(q);
  const hwNone = Boolean(hwPage) && ids.hostelworld === false;
  const hostelworld = hwId
    ? { note: 'hostely a levná lůžka', prefill: 'full', url: `https://www.hostelworld.com/pwa/s?${new URLSearchParams({ type: 'city', id: String(hwId), from: q.checkin, to: q.checkout, guests: String(bedsOf(q)), currency: 'CZK' })}` }
    : hwNone
      ? { note: 'v místě hostely nemá – zkus jinde v zemi', prefill: 'none', url: hwPage.replace(/[\w-]+\/$/, '') }
      : hwPage
        ? { note: 'hostely a levná lůžka – zadej data', prefill: 'city', url: hwPage }
        : { note: 'hostely a levná lůžka – zadej místo a data', prefill: 'none', url: 'https://www.hostelworld.com/' };
  // Agoda: bez ID města jen úvodní stránka (na stránku města se termín ani hosté přidat nedají). Jazyk volí podle
  // prohlížeče (cs-cz), měnu podle IP (z USA USD) – currency=CZK ceny v Kč (ověřeno 24. 10. 2026 v Chromu).
  const agodaId = partnerId(ids.agoda);
  const agoda = agodaId
    ? { note: 'silná v Asii', prefill: 'full', url: `https://www.agoda.com/search?${new URLSearchParams({ city: String(agodaId), checkIn: q.checkin, checkOut: q.checkout, los: String(nights), rooms: String(q.rooms), adults: String(q.adults), children: String(kidsOf(q)), currency: 'CZK' })}` }
    : { note: 'silná v Asii – zadej místo a data', prefill: 'none', url: 'https://www.agoda.com/cs-cz/' };
  const links = [
    // nflt=review_score=80 → jen hodnocení 8+, order=price → od nejlevnějšího.
    { id: 'booking', name: 'Booking.com', note: 'hodnocení 8+, od nejlevnějšího', prefill: 'full', url: affiliate(`https://www.booking.com/searchresults.cs.html?${booking({ order: 'price', nflt: 'review_score=80' })}`, 'booking'), sponsored: affiliateOn('booking') },
    { id: 'booking-best', name: 'Booking.com', note: 'nejlepší poměr hodnocení a ceny', prefill: 'full', url: affiliate(`https://www.booking.com/searchresults.cs.html?${booking({ order: 'review_score_and_price' })}`, 'booking'), sponsored: affiliateOn('booking') },
    { id: 'airbnb', name: 'Airbnb', note: 'apartmány a soukromí', prefill: 'full', url: `https://www.airbnb.cz/s/${enc(airbnbSlug)}/homes?${airbnb}` },
    { id: 'trip', name: 'Trip.com', note: trip.note, prefill: 'full', url: trip.url },
    { id: 'hotelscom', name: 'Hotels.com', note: 'hotely (Expedia)', prefill: 'full', url: expediaSearchUrl('www.hotels.com', place, q) },
    { id: 'kayak', name: 'Kayak', note: 'srovnání cen více webů', prefill: 'full', url: kayak },
    { id: 'google', name: 'Google Hotels', note: gts ? 'srovnání cen' : 'srovnání cen – zadej data', prefill: gts ? 'full' : 'city', url: googleHotelsUrl(`hotels ${place}`, q) },
    { id: 'hostelworld', name: 'Hostelworld', ...hostelworld },
    { id: 'agoda', name: 'Agoda', ...agoda },
  ];
  // místo bez hostelů: Hostelworld (jen stránka země) až na konec
  return hwNone ? [...links.filter((l) => l.id !== 'hostelworld'), links.find((l) => l.id === 'hostelworld')] : links;
}

/**
 * Datum a čas „YYYY-MM-DDTHH:MM“ → části, zaokrouhlené na krok step minut (60 = celá hodina, 30 = půlhodina):
 * up = nahoru (i přes půlnoc na další den), jinak dolů.
 */
export function carTimeParts(dt, step = 1, up = false) {
  const [d0, t = '10:00'] = String(dt).split('T');
  const [y0, m0, day0] = d0.split('-').map(Number);
  const [hh0, mm0] = t.split(':').map(Number);
  const min = (hh0 || 0) * 60 + (mm0 || 0);
  const r = (up ? Math.ceil(min / step) : Math.floor(min / step)) * step;
  const x = new Date(Date.UTC(y0, m0 - 1, day0, 0, r));
  return { d: x.toISOString().slice(0, 10), y: x.getUTCFullYear(), m: x.getUTCMonth() + 1, day: x.getUTCDate(), hh: x.getUTCHours(), mm: x.getUTCMinutes() };
}

/**
 * q: { pickup (IATA), dropoff (IATA), pickupName, from 'YYYY-MM-DDTHH:MM', to, age, pickupCity?, dropoffCity? }
 * pickupCity / dropoffCity (cars.js): vyzvednutí / vrácení ve městě – srovnávače hledají na nejbližším letišti
 * (city.iata), pobočky ve městě ukáže Google Mapy.
 */
export function carLinks(q) {
  // Srovnávače berou jen celé hodiny (Kayak) nebo půlhodiny (Rentalcars): vyzvednutí se zaokrouhlí nahoru a vrácení
  // dolů – rezervace tak nezačne dřív, než přiletíš (přílet 13:10 + 45 min nedá vyzvednutí ve 13:00 před přistáním),
  // neskončí až po odletu a pronájem nevyjde o den delší, než ukazuje průvodce.
  const pu = q.pickupCity?.iata || q.pickup;
  const dro = q.dropoffCity?.iata || q.dropoff;
  q = { ...q, pickup: pu, dropoff: dro };
  const drop = q.dropoff && q.dropoff !== q.pickup ? q.dropoff : null;
  // Kayak: /cars/{PU}[/{DO}]/{datum}-{hodina}h/… – hodina celá (16:30 → 17h vyzvednutí, 16h vrácení), řazení od
  // nejlevnějšího; česká verze v Kč (cz.kayak.com/cars/BGY/MXP/… ověřeno 10/2026: místa, termín i řazení stejně jako
  // na kayak.com).
  const ka = carTimeParts(q.from, 60, true);
  const kb = carTimeParts(q.to, 60);
  const kayak = `${KAYAK}/cars/${q.pickup}${drop ? `/${drop}` : ''}/${ka.d}-${ka.hh}h/${kb.d}-${kb.hh}h?sort=price_a`;
  // Rentalcars.com a Booking.com Cars mají stejné vyhledávání; letiště se zadává kódem IATA (ftsType=A),
  // minuty jen 0 nebo 30, čísla bez úvodních nul, řazení podle ceny.
  const a = carTimeParts(q.from, 30, true);
  const b = carTimeParts(q.to, 30);
  const label = q.pickupName || q.pickup;
  const dropLabel = drop ? q.dropoffName || drop : label;
  const rc = new URLSearchParams({
    location: '', dropLocation: '',
    locationIata: q.pickup, dropLocationIata: drop || q.pickup,
    locationName: label, dropLocationName: dropLabel,
    ftsType: 'A', dropFtsType: 'A',
    puDay: String(a.day), puMonth: String(a.m), puYear: String(a.y), puHour: String(a.hh), puMinute: String(a.mm),
    doDay: String(b.day), doMonth: String(b.m), doYear: String(b.y), doHour: String(b.hh), doMinute: String(b.mm),
    driversAge: String(q.age || 30),
    filterCriteria_sortBy: 'PRICE', filterCriteria_sortAscending: 'true',
  });
  // Pobočky ve městě (vyzvednutí / vrácení ve městě): hledání na Google Mapách – zdokumentovaný tvar Maps URLs
  // (developers.google.com/maps/documentation/urls/get-started, akce search; stejné api=1 jako trasy v stayplan.js).
  const cities = [q.pickupCity, q.dropoffCity].filter((c, i, a) => c && a.findIndex((x) => x && x.name === c.name) === i);
  const maps = cities.map((c, i) => ({
    id: `mapy${i}`, name: `Půjčovny – ${c.name}`, note: 'pobočky ve městě na Google Mapách',
    url: `https://www.google.com/maps/search/?${new URLSearchParams({ api: '1', query: [`půjčovna aut ${c.name}`, COUNTRY_BY_ISO.get(c.cc)?.cs].filter(Boolean).join(', ') })}`,
  }));
  return [
    { id: 'kayak', name: 'Kayak', note: 'srovnání půjčoven, seřazeno od nejlevnějšího', url: kayak },
    { id: 'rentalcars', name: 'Rentalcars.com', note: 'velký výběr na letištích, od nejlevnějšího', url: `https://www.rentalcars.com/search-results?${rc}&preflang=cs&prefcurrency=CZK` },
    { id: 'bookingcars', name: 'Booking.com Cars', note: 'stejná nabídka v rozhraní Booking.com', url: `https://cars.booking.com/search-results?${rc}&preflang=cs&prefcurrency=CZK` },
    // DiscoverCars neumí předvyplněné hledání (odkazy na výsledky jsou vázané na relaci) → jen úvodní stránka.
    { id: 'discovercars', name: 'DiscoverCars', note: 'srovnání půjčoven – letiště a data zadej na webu', url: affiliate('https://www.discovercars.com/', 'discovercars'), sponsored: affiliateOn('discovercars') },
    // Economybookings: stránky letišť mají v adrese kontinent a město (/car-rental/europe/italy/rome/fco), které z kódu
    // letiště neodvodíme, a web robotům odpovídá 403 (tvar se nedal ověřit) → jen úvodní stránka.
    { id: 'economybookings', name: 'Economybookings', note: 'srovnání půjčoven – letiště a data zadej na webu', url: affiliate('https://www.economybookings.com/', 'economybookings'), sponsored: affiliateOn('economybookings') },
    ...localrentLink(q.pickupCc),
    ...maps,
  ];
}

// Localrent (místní půjčovny) jen v zemích ze seznamu na jeho úvodní stránce – stránka země /cs/<země>/ (všech 54
// ověřeno 30. 11. 2026: 200); název země jako slug anglického názvu, kromě těchto. Jinde Localrent auta nemá.
const LOCALRENT = new Set('AL AR AM AT AZ BG CL CN HR CY CZ EG FJ FI FR GE DE GR HU IS IN ID IT JM JO KZ KR KG MK MY MT MQ MU MX MD ME MA OM PL PT QA RE RO RS SC SI ES TZ TH TN TR AE UZ VN'.split(' '));
const LOCALRENT_SLUG = { CZ: 'czech', KR: 'korea', MK: 'macedonia', AE: 'uae', MQ: 'martinique', RE: 'reunion' };
function localrentLink(cc) {
  const s = LOCALRENT.has(cc) && (LOCALRENT_SLUG[cc] || slug(COUNTRY_BY_ISO.get(cc)?.en));
  if (!s) return [];
  return [{ id: 'localrent', name: 'Localrent', note: `místní půjčovny – ${COUNTRY_BY_ISO.get(cc)?.cs || 'země vyzvednutí'}, místo a data zadej na webu`, url: affiliate(`https://www.localrent.com/cs/${s}/`, 'localrent'), sponsored: affiliateOn('localrent') }];
}

/**
 * Odvoz z letiště objednaný předem. Kiwitaxi i GetTransfer mají stránky letišť s názvem, který z kódu letiště neodvodíme
 * (kiwitaxi.com/en/italy/rome-fiumicino-airport, gettransfer.com/cs/directions/france/nice/airports/cote-d-azur) →
 * úvodní stránka, letiště a adresu zadá uživatel.
 */
export function transferLinks() {
  return [
    { id: 'kiwitaxi', name: 'Kiwitaxi', note: 'odvoz z letiště objednaný předem – letiště a adresu zadej na webu', url: affiliate('https://kiwitaxi.com/', 'kiwitaxi'), sponsored: affiliateOn('kiwitaxi') },
    { id: 'gettransfer', name: 'GetTransfer', note: 'nabídky řidičů na tvoji trasu – letiště a adresu zadej na webu', url: affiliate('https://gettransfer.com/cs', 'gettransfer'), sponsored: affiliateOn('gettransfer') },
  ];
}

// Roaming jako doma (nařízení EU 2022/612): EU a EHP (public/data/pretrip.json eea), od 1. 1. 2026 i Moldavsko
// a Ukrajina (europa.eu Your Europe – Mobile roaming costs, ověřeno 30. 11. 2026) a francouzská nejvzdálenější území
// EU s vlastním kódem letišť (Guadeloupe, Francouzská Guyana, Martinik, Réunion, Mayotte, Svatý Martin – podle Arcep).
const EEA = JSON.parse(readFileSync(new URL('../../public/data/pretrip.json', import.meta.url), 'utf8')).eea;
const ROAM_HOME = new Set([...EEA, 'MD', 'UA', 'GP', 'GF', 'MQ', 'RE', 'YT', 'MF']);
export const roamsLikeHome = (cc) => ROAM_HOME.has(cc);

// eSIM: stránka země u Airalo /cs/<země>-esim a u Yesim /cs/country/<země>/ – slug anglického názvu země, ověřený proti
// mapě webu obou partnerů (sitemap 30. 11. 2026). Jiný slug, nebo '' = země tam stránku nemá → ten partner eSIM pro ni
// neprodává a odkaz se nenabídne (úvodní stránka by sliboval, co nemá).
const none = (list) => Object.fromEntries(list.split(' ').map((k) => [k, '']));
const AIRALO = { CG: 'congo', PS: 'palestine-state-of', CI: 'cote-divoire', MK: 'macedonia', US: 'united-states', ...none('BI DJ ER YE SS KI KM CU LY MH MR FM MM PW GQ RU SM KP SO ST SY TM TV IR SB') };
const YESIM = { CG: 'congo', WS: 'western-samoa', MK: 'macedonia', US: 'united-states', ...none('BI DJ ER GN GW SS KI KM LB LY MH MR FM NA NR PW GQ SM KP SO CF ST SY TG TM TV TL SB') };

/** Datová eSIM pro zemi mimo oblast roamingu jako doma; v ní (a u neznámé země) nic. */
export function esimLinks(cc) {
  const c = COUNTRY_BY_ISO.get(cc);
  if (!c || roamsLikeHome(cc)) return [];
  const a = AIRALO[cc] ?? slug(c.en);
  const y = YESIM[cc] ?? slug(c.en);
  return [
    a && { id: 'airalo', name: 'Airalo', note: `eSIM s daty – ${c.cs}`, url: affiliate(`https://www.airalo.com/cs/${a}-esim`, 'airalo'), sponsored: affiliateOn('airalo') },
    y && { id: 'yesim', name: 'Yesim', note: `eSIM s daty – ${c.cs}`, url: affiliate(`https://yesim.app/cs/country/${y}/`, 'yesim'), sponsored: affiliateOn('yesim') },
  ].filter(Boolean);
}

// České jméno města → anglické (CITY_CS obráceně) pro Klook, který česky nehledá; Tiqets česky umí (Řím → Řím, Itálie).
// Víc anglických jmen pro jedno české (Copenhagen i Copenhague, Corfu i Kerkyra) → platí první, proto obráceně.
const CITY_EN = new Map(Object.entries(CITY_CS).reverse().map(([en, cs]) => [cs, en]));
/** Vstupenky a výlety ve městě: hledání podle názvu (Tiqets v češtině, Klook anglicky; ověřeno 30. 11. 2026). */
export function tourLinks(city) {
  const name = String(city || '').split(/[,(]/)[0].trim();
  if (!name) return [];
  return [
    { id: 'tiqets', name: 'Tiqets', note: `vstupenky do muzeí a památek – ${name}`, url: affiliate(`https://www.tiqets.com/cs/search?q=${enc(name)}`, 'tiqets'), sponsored: affiliateOn('tiqets') },
    { id: 'klook', name: 'Klook', note: `výlety a vstupenky – ${name} (web anglicky)`, url: affiliate(`https://www.klook.com/search/result/?query=${enc(CITY_EN.get(name) || name)}`, 'klook'), sponsored: affiliateOn('klook') },
  ];
}

/** AirHelp: jen hlavní stránka; partnerský odkaz má tvar tp.media/click (marker a trs jen z config). */
export function airhelpUrl() {
  if (!affiliateOn('airhelp')) return 'https://www.airhelp.com/cs/';
  const qs = new URLSearchParams({ shmarker: config.travelpayoutsMarker, promo_id: String(TP_BRANDS.airhelp.promo), source_type: 'link', type: 'click', campaign_id: String(TP_BRANDS.airhelp.c), trs: config.travelpayoutsTrs });
  return `https://tp.media/click?${qs}`;
}

/** Náhrada za zpožděný nebo zrušený let: služby, které nárok vymáhají za tebe (za poplatek z náhrady). */
export function delayLinks() {
  return [
    { id: 'compensair', name: 'Compensair', note: 'vyřídí nárok za tebe, při úspěchu si strhne poplatek', url: affiliate('https://www.compensair.com/cs/', 'compensair'), sponsored: affiliateOn('compensair') },
    { id: 'airhelp', name: 'AirHelp', abbr: 'AH', note: 'vyřídí nárok za tebe, při úspěchu si strhne poplatek', url: airhelpUrl(), sponsored: affiliateOn('airhelp') },
  ];
}

/**
 * Partnerské odkazy průvodce a Objevuj (/api/partners): cc = země cesty čárkou (nejvýš 5, eSIM jen mimo oblast
 * roamingu jako doma), city = místo v Objevuj (vstupenky). Odvoz z letiště a náhrada za let nezávisí na místě.
 */
export function partnerLinks(raw = {}) {
  const ccs = [...new Set(String(raw.cc || '').toUpperCase().split(','))].filter((c) => /^[A-Z]{2}$/.test(c)).slice(0, 5);
  const city = String(raw.city || '').replace(/[\u0000-\u001f<>"'`]/g, '').trim().slice(0, 80);
  return {
    transfers: transferLinks(),
    delay: delayLinks(),
    esim: ccs.map((cc) => ({ cc, links: esimLinks(cc) })).filter((x) => x.links.length),
    tours: tourLinks(city),
  };
}
