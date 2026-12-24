// Obsahové stránky webu: rozcestník /zeme, země /zeme/<slug>, měsíce /kam-v-<měsíc> a trasy /letenky/praha-<cíl>. Server je vykreslí sám
// z dat repozitáře – seznam zemí a letišť data/obsah.json, podnebí climate.js, cesta z letiště arrival.js, vstup
// data/entry.json, země countries.json, zdraví a zásuvky public/data/pretrip.json – líně při prvním požadavku a drží
// v paměti. Žádný build ani soubor na disku: Render krok sestavení spolehlivě nemá. Fotky zemí jsou hotové soubory
// public/obsah/foto/ s autorem a licencí v data/obsah-foto.json (z Commons, ořezy scripts/build-obsah-foto.mjs).
// Výstup je deterministický (v HTML není datum vykreslení), takže po probuzení serveru vyjde stejný ETag a prohlížeč
// dostane 304. HTML nikdy do public/ – service worker hashuje každý soubor tam do verze aplikace a každá úprava stránky
// by všem ukázala „Je k dispozici nová verze“; sdílené CSS je public/obsah/obsah.css s otiskem ?v=.
// Texty jen z dat, žádné ceny letenek (ani v titulku, popisu a náhledu): modul nesmí načítat search.js, providers/,
// fares.js ani pricelevel.js (hlídá test/obsah.test.js). Na stránce je jen jízdné z letiště do centra a kurz ČNB.
// Výjimka čeká na právníka: se zapnutým ROUTE_PRICES dostane stránka trasy od serveru (serveContent priceOf,
// trasa-ceny.js) nejnižší cenu z mezipaměti – jen do těla stránky, nikdy do <head>, a takovou stránku si nepamatuje.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { BRAND } from '../brand.js';
import { COUNTRY_BY_ISO, METRO_BY_CODE, getAirport } from './airports.js';
import { airportClimate, sourceText } from './climate.js';
import { ARRIVAL_FX, arrivalTransfer } from './arrival.js';
import { haversineKm } from './geo.js';
import { flightMinOf } from './ground.js';
import { tzOffsetMin } from './dates.js';
import { affiliateOn, roamsLikeHome, slug } from './links.js';
import { airlineName } from './airlines.js';
import { contentVersion } from './pwa.js';
import { sendGenerated } from './seo.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const json = (rel) => JSON.parse(readFileSync(path.join(ROOT, rel), 'utf8'));
export const OBSAH = json('data/obsah.json');
export const ENTRY = json('data/entry.json');
export const PRETRIP = json('public/data/pretrip.json');
export const FOTO = json('data/obsah-foto.json').zeme;
const CSS_FILE = path.join(ROOT, 'public', 'obsah', 'obsah.css');

/** Indexace zemí, rozcestníku a měsíců: true = bez noindex a v sitemap (livePaths). false je vrátí do skrytého
    režimu pro kontrolu (noindex, mimo sitemap) – třeba u nové várky stránek, které ještě nejsou hotové. */
export const LIVE = true;
/** Trasy mají vlastní vypínač (stejný význam jako LIVE): jdou do Googlu nezávisle na zemích. */
export const TRASY_LIVE = true;

/** CSP: žádný skript (stránka žádný nemá), styly ze sdíleného CSS a style="--v:…" u sloupců grafu, vše z vlastního
    serveru. JSON-LD by byl datový blok, toho se script-src netýká. */
export const CONTENT_CSP = "default-src 'none'; script-src 'none'; style-src 'self' 'unsafe-inline'; img-src 'self'; font-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";

/* ---------- drobnosti ---------- */
export const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const NB = ' ';
/** Číslo česky (tisíce dělí pevná mezera, desetinná čárka). */
export const nb = (n, digits = 0) => n.toLocaleString('cs-CZ', { maximumFractionDigits: digits }).replace(/\s/g, NB);
// jednopísmenná předložka či spojka ani číslo před slovem („20 minut“) nezůstane na konci řádku (česká typografie);
// lookbehind mezeru nespotřebuje, takže projdou i dvě za sebou („a z letiště“). V aplikaci totéž dělá app.js tieText.
export const vlna = (s) => s.replace(/(?<=^|[\s(])([aikosuvzAIKOSUVZ]) |(\d) (?=[a-zá-ž])/g, `$1$2${NB}`);
const int = (n) => (n < 0 ? `−${-n}` : String(n));
export const kmTxt = (km) => `${nb(Math.round(km))}${NB}km`;
/** Odhad přímého letu z Prahy (flightMinOf) zaokrouhlený nahoru na 5 minut – odhad nemá působit přesně. */
export const flyMin = (km) => Math.ceil(flightMinOf(km) / 5) * 5;
export const dur = (min) => { const h = Math.floor(min / 60), m = min % 60; return [h && `${h}${NB}h`, m && `${m}${NB}min`].filter(Boolean).join(NB); };
const list = (a) => (a.length > 1 ? `${a.slice(0, -1).join(', ')} a${NB}${a[a.length - 1]}` : a[0] || '');
const dmy = (ymd) => ymd.slice(0, 10).split('-').reverse().map(Number).join(`.${NB}`);
const flagOf = (cc) => String.fromCodePoint(...[...cc].map((c) => 0x1f1a5 + c.charCodeAt(0)));
const MON = ['leden', 'únor', 'březen', 'duben', 'květen', 'červen', 'červenec', 'srpen', 'září', 'říjen', 'listopad', 'prosinec'];
const MON_LOC = ['lednu', 'únoru', 'březnu', 'dubnu', 'květnu', 'červnu', 'červenci', 'srpnu', 'září', 'říjnu', 'listopadu', 'prosinci'];
const MON_S = ['led', 'úno', 'bře', 'dub', 'kvě', 'čvn', 'čvc', 'srp', 'zář', 'říj', 'lis', 'pro'];
const fare = (x) => (Number.isInteger(x) ? nb(x) : x.toFixed(2).replace('.', ','));
const SYM = { EUR: '€', GBP: '£', USD: '$' };
/** Den kurzu ČNB měny: ostatní měny (MAD, EGP…) vyhlašuje ČNB k jinému dni než devizový trh – arrival.json fx.other. */
export const fxDate = (cur) => (ARRIVAL_FX.other?.cur.includes(cur) ? ARRIVAL_FX.other.date : ARRIVAL_FX.date);

/** České názvy měn zemí sady (test hlídá, že má každá země v obsah.json svoji). Kurz jen z arrival.json (ČNB s datem). */
export const CUR_CS = {
  EUR: 'Euro', GBP: 'Britská libra', CHF: 'Švýcarský frank', NOK: 'Norská koruna', SEK: 'Švédská koruna',
  DKK: 'Dánská koruna', ISK: 'Islandská koruna', RON: 'Rumunský leu', RSD: 'Srbský dinár',
  MDL: 'Moldavský leu', ALL: 'Albánský lek', TRY: 'Turecká lira', EGP: 'Egyptská libra', TND: 'Tuniský dinár',
  MAD: 'Marocký dirham', GEL: 'Gruzínský lari', THB: 'Thajský baht', MVR: 'Maledivská rupie', JPY: 'Japonský jen',
  USD: 'Americký dolar', MXN: 'Mexické peso', VND: 'Vietnamský dong', IDR: 'Indonéská rupie', LKR: 'Srílanská rupie',
  CAD: 'Kanadský dolar', DOP: 'Dominikánské peso',
};

/** Režim vstupu jako kind() v public/js/entry.js – stejný klíč a štítek (test je porovná přes node:vm). */
export function entryKind(r) {
  if (!r) return null;
  const via = r.etaName ? `: ${r.etaName}` : '';
  const reg = String(r.etaName || '').replace(/\s*\(.*?\)/g, '').split(/\s+[+–-]\s+/)[0].trim();
  const regName = reg && reg.length <= 12 ? reg : r.visa === 'eta' ? 'registrace' : 'e-vízum';
  switch (r.visa) {
    case 'eu': return { key: 'op', label: 'stačí OP', text: 'EU / Schengen – volný pohyb, stačí občanský průkaz' };
    case 'none': return r.idCard ? { key: 'op', label: 'stačí OP', text: 'Bez víza – stačí i občanský průkaz' } : { key: 'free', label: 'bez víza', text: 'Bez víza – jen s cestovním pasem' };
    case 'eta': return { key: 'eta', label: regName, text: `Nutná online registrace předem${via}` };
    case 'evisa': return { key: 'evisa', label: 'e-vízum', text: `Nutné e-vízum, vyřídíš online předem${via}` };
    case 'voa': return { key: 'voa', label: 'vízum na hranici', text: `Vízum při příletu${r.etaName ? `, nebo předem online${via}` : ''}` };
    case 'visa': return { key: 'visa', label: 'vízum předem', text: `Vízum předem na zastupitelském úřadě${r.etaName ? `; online žádost${via}` : ''}` };
    default: return null;
  }
}
// doklad jako číslo v pásu: krátká hodnota, upřesnění v popisku (hodnota se musí vejít na řádek)
const DOC_DT = { free: 'stačí, bez víza', eta: 'vyřídit online předem', evisa: 'vyřídit online předem', voa: 'vyřídíš při příletu', visa: 'vyřídit předem na úřadě' };
/** Doklad země pro pás a otázku. need = co je potřeba vedle pasu: „vízum na hranici“ se do pásu na telefonu nevejde
    (Egypt, Maledivy) – kde se vyřizuje, říká popisek; v otázce je to krátký verdikt před poznámkou MZV. */
function docOf(cc) {
  const entry = ENTRY.countries.find((x) => x.iso2 === cc), kind = entryKind(entry);
  const need = kind.key === 'free' ? '' : ['voa', 'visa'].includes(kind.key) ? 'vízum' : kind.label;
  const doc = kind.key === 'op' ? ['občanka', entry.visa === 'eu' ? 'stačí, volný pohyb osob' : 'stačí, bez víza'] : [need || 'pas', DOC_DT[kind.key]];
  const faq = (kam) => (kind.key === 'op' ? [`Potřebuju ${kam} pas?`, `Ne, stačí občanka. ${esc(entry.notes)}`] : [`Jaký doklad potřebuju ${kam}?`, `Cestovní pas${need ? ` a${NB}${esc(need)}` : ''}. ${esc(entry.notes)}`]);
  return { entry, kind, need, doc, faq };
}

/* ---------- stránky ---------- */
/** Název země na stránkách: výjimka z obsah.json („Velká Británie“ místo „Spojené království“), jinak countries.json. */
export const nameOf = (cc) => OBSAH.zeme[cc].nazev || COUNTRY_BY_ISO.get(cc).cs;
/** Adresa stránky země: z názvu na stránce (vzorec slug() z links.js), výjimka slug z obsah.json. */
export const countryPath = (cc) => `/zeme/${OBSAH.zeme[cc].slug || slug(nameOf(cc))}`;
/** Adresa stránky měsíce m (1–12): /kam-v-breznu – 6. pád bez diakritiky, stejný vzorec slug() jako u zemí. */
export const monthPath = (m) => `/kam-v-${slug(MON_LOC[m - 1])}`;
/**
 * Trasa z Prahy podle klíče z obsah.json trasy (kód metropole z METROS, jinak IATA): hlavní letiště je první letiště
 * metropole (na něj vede hledání – #hledat=PRG-LON by aplikace nenašla), název z metropole, jinak město z arrival.json,
 * výjimky nazev a kam (ostrovy: „Mallorca“, „na Mallorku“) z obsah.json.
 */
function routeOf(key) {
  const x = OBSAH.trasy[key], m = METRO_BY_CODE.get(key), airports = m ? m.airports : [key], t = arrivalTransfer(airports[0]);
  return { airports, cc: getAirport(airports[0]).cc, gen: t.gen || t.city, nazev: x.nazev || m?.cs || t.city, kam: x.kam || `do ${t.gen || t.city}` };
}
/** Adresa stránky trasy: /letenky/praha-barcelona – stejný vzorec slug() jako u zemí. */
export const routePath = (key) => `/letenky/praha-${slug(routeOf(key).nazev)}`;
// adresa → vykreslení (base = veřejná adresa webu); pořadí = rozcestník, země v pořadí obsah.json, měsíce od ledna, trasy
const PAGES = new Map([['/zeme', (base) => indexHtml(base)], ...Object.keys(OBSAH.zeme).map((cc) => [countryPath(cc), (base) => countryHtml(cc, base)]),
  ...MON.map((_, i) => [monthPath(i + 1), (base) => monthHtml(i + 1, base)]), ...Object.keys(OBSAH.trasy).map((k) => [routePath(k), (base) => routeHtml(k, base)])]);
/** Adresy všech obsahových stránek (pro směrování a test). */
export const contentPaths = () => [...PAGES.keys()];
/** Adresy do sitemap: jen spuštěné stránky – trasy (/letenky/) podle TRASY_LIVE, ostatní podle LIVE. */
export const livePaths = () => contentPaths().filter((p) => (p.startsWith('/letenky/') ? TRASY_LIVE : LIVE));
/** Spuštěné stránky po skupinách s popiskem odkazu – pro /llms.txt (seo.js llmsTxt): [[nadpis, [[popisek, adresa]]]]. */
export function contentLinks() {
  const live = new Set(livePaths());
  return [
    ['Země', Object.keys(OBSAH.zeme).map((cc) => [nameOf(cc), countryPath(cc)])],
    ['Kam v měsíci za teplem', MON_LOC.map((v, i) => [`Kam v ${v}`, monthPath(i + 1)])],
    ['Letenky z Prahy', Object.keys(OBSAH.trasy).map((k) => [`Praha → ${routeOf(k).nazev}`, routePath(k)])],
  ].map(([h, items]) => [h, items.filter(([, p]) => live.has(p))]).filter(([, items]) => items.length);
}
// adresa trasy → klíč trasy (jen stránky tras můžou dostat cenu, serveContent priceOf)
const ROUTE_KEYS = new Map(Object.keys(OBSAH.trasy).map((k) => [routePath(k), k]));
/** Klíče tras do země cc v pořadí obsah.json (stránka země je odkazuje, trasy si je nabízejí navzájem). */
const routesOf = (cc) => Object.keys(OBSAH.trasy).filter((k) => routeOf(k).cc === cc);
/**
 * Další trasy z Prahy pro stránku trasy: nejdřív trasy do stejné země, pak první trasa každé podobné země (similar),
 * nejvýš 6 – stejné propojení jako Podobné země, jen mezi trasami, které opravdu existují.
 */
export function relatedRoutes(key) {
  const cc = routeOf(key).cc;
  return [...routesOf(cc).filter((k) => k !== key), ...similar(cc).map((x) => routesOf(x)[0]).filter(Boolean)].slice(0, 6);
}

const PRG = getAirport('PRG');
/**
 * Letiště stránky se vším, co o něm stránka říká. Jméno z arrival.json, výjimka (mesta) z obsah.json je nesklonná
 * („do Charleroi“), nebo { city, kam } u ostrova („na Džerbu“, „na Bali“). kam = „do/na …“ k pásu a rozcestníku.
 */
function airportRow(iata, cc) {
  const a = getAirport(iata), t = arrivalTransfer(iata), km = haversineKm(PRG.lat, PRG.lon, a.lat, a.lon), own = OBSAH.zeme[cc].mesta?.[iata];
  const o = typeof own === 'string' ? { city: own } : own || {};
  return { iata, a, t, c: airportClimate(iata), km, fly: flyMin(km), city: o.city || t.city, kam: o.kam || `do ${o.city || t.gen || t.city}` };
}
/** Letiště země v pořadí z obsah.json a nejbližší z nich (to je v pásu, v rozcestníku i v popisu). */
const rowsOf = (cc) => OBSAH.zeme[cc].letiste.map((i) => airportRow(i, cc));
const nearest = (rows) => rows.reduce((a, b) => (b.km < a.km ? b : a));
// hlavní město: countries.json má český tvar jen tam, kde se liší od anglického (stejně čte aplikace, app.js)
const capOf = (c) => c.capCs || c.cap;
/** Doporučené měsíce jako úseky v pořadí sezóny: [5,6,9,10] → „květen–červen, září–říjen“, přes Nový rok
    [10,11,12,1,2,3,4] → „říjen–duben“. Úsek začíná měsícem, před kterým doporučený není – celý rok takový měsíc nemá
    (bez výjimky prázdná věta „Nejhezčí je .“), proto „celý rok“ jako monthRanges() v public/js/app.js. */
export function monthRanges(ms) {
  const has = new Set(ms), next = (m) => (m % 12) + 1;
  if (has.size === 12) return 'celý rok';
  return ms.filter((m) => !has.has(((m + 10) % 12) + 1)).map((m) => {
    let end = m;
    while (has.has(next(end)) && next(end) !== m) end = next(end);
    return end === m ? MON[m - 1] : `${MON[m - 1]}–${MON[end - 1]}`;
  }).join(', ');
}
// doklad jedním slovem pro tabulku zemí (jako v aplikaci: občanka, pas, pas + ETA…)
const docShort = (k) => (k.key === 'op' ? 'občanka' : k.key === 'free' ? 'pas' : `pas + ${k.label}`);
const kindOf = (cc) => entryKind(ENTRY.countries.find((x) => x.iso2 === cc));
// názvy měsíců ve větě jako odkazy na stránky měsíců („květen, červen…“, „říjen až duben“ – „až“ ani „a“ měsíc není);
// jen kde je země v tabulce toho měsíce – Island v červenci pod 20 °C by vedl na stránku, kde Island není
const monthLinks = (txt, cc) => txt.replace(/\p{L}+/gu, (w) => {
  const m = MON.indexOf(w) + 1;
  return m && monthRows(m).rows.some((x) => x.cc === cc) ? `<a href="${monthPath(m)}">${w}</a>` : w;
});

/**
 * Okénko s fotkou země (data/obsah-foto.json) a autorem pod ikonou „i“ (<details class="fi">, bez JS) – autor a licence
 * se netisknou, jen po klepnutí (přání majitele). Adresa s otiskem ?v= jako obsah.css (immutable). Pás: alt s popisem
 * a fetchpriority (největší obrázek nahoře), Podobné země: alt="" (název země je v odkazu vedle) a líné načtení.
 */
function photo(cc, size) {
  const f = FOTO[cc], band = size === 'xl';
  if (!f) return '';
  const [w, h] = band ? [116, 181] : [52, 81];
  const v = contentVersion(readFileSync(path.join(ROOT, 'public', 'obsah', 'foto', f.file)));
  // zkratka licence se nezalomí („CC“ na konci řádku a „BY-SA 4.0“ na dalším se čte špatně); v datech zůstává
  // „Public domain“ kvůli commonsCredit(), na české stránce „volné dílo“
  const licTxt = esc(f.lic === 'Public domain' ? 'volné dílo' : f.lic).replace(/ /g, NB).replace(/-/g, '-\u2060'), lic = f.lu ? `<a href="${esc(f.lu)}">${licTxt}</a>` : licTxt;
  // autor a licence na dva řádky jako v maketě: užší bublina od 761 px nepřekryje konec nadpisu; „·“ nezačne řádek.
  // Na telefonu (okénko 68 px) ho otevřená bublina chvíli překryje – užší než nezlomitelná licence být nemůže a nad
  // okénkem i pod ním by kryla drobečky, lištu nebo čísla pásu; otevírá se jen klepnutím a klepnutím zavře
  // web: autor chce u kreditu i odkaz na svůj web (Argenberg – vascoplanet.com); show: autor chce jméno viditelně hned
  // u fotky (Anton Zelenov), ne až pod „i“ – pak pod okénkem „Foto: jméno“ (obal .ofo-c drží šířku okénka)
  const by = `<a href="${esc(f.pg)}">${esc(f.by)}</a>${f.web ? ` / <a href="${esc(f.web)}">${esc(f.web.replace(/^https?:\/\/(www\.)?|\/$/g, ''))}</a>` : ''}`;
  const ofo = `<span class="ofo"><span class="okf ${size}"><img src="/obsah/foto/${f.file}?v=${v}" width="${w}" height="${h}" alt="${band ? esc(f.alt) : ''}"${band ? ' fetchpriority="high"' : ' loading="lazy"'}></span>`
    + `<details class="fi"><summary aria-label="Kdo fotku vyfotil">${ICO.i}</summary><span class="fi-t">Foto: ${by}<br>${lic}${NB}· oříznuto</span></details></span>`;
  return f.show ? `<span class="ofo-c">${ofo}<span class="fo-by">Foto: ${esc(f.by)}</span></span>` : ofo;
}

// doporučené měsíce země ve větě: 5 a víc (Egypt, Thajsko, Mexiko, Maledivy) je úsek přes zimu – „říjen až duben“
// místo výčtu sedmi měsíců; when = „v květnu, červnu…“ (u úseku stejný text)
function monthsOf(c) {
  const long = c.months.length > 4, txt = long ? monthRanges(c.months).replace(/–/g, ' až ') : list(c.months.map((m) => MON[m - 1]));
  return { txt, when: long ? txt : `v${NB}${list(c.months.map((m) => MON_LOC[m - 1]))}` };
}
// rozsah čísel „22–27“, jedno číslo při shodě; pod nulou „−5 až 23“ – „−5–23“ se čte jako minus až minus
const span = (vals) => { const lo = Math.min(...vals), hi = Math.max(...vals); return lo === hi ? int(lo) : `${int(lo)}${lo < 0 ? ' až ' : '–'}${int(hi)}`; };

// Posun proti Česku v polovině ledna a července (zimní a letní čas), rok podle data seznamu – výstup se nemění s dneškem
function shifts(tz) {
  const y = Number(OBSAH.checked.slice(0, 4));
  return [0, 6].map((m) => { const t = Date.UTC(y, m, 15, 12); return tzOffsetMin(tz, t) - tzOffsetMin('Europe/Prague', t); });
}
const hoursTxt = (min) => { const h = Math.abs(min) / 60; return `${min < 0 ? '−' : '+'}${nb(h, 2)}`; };
function shiftFact(rows) {
  const per = rows.map((r) => shifts(r.a.tz)), v = [...new Set(per.flat())];
  // popisek říká, co se mění: jen roční období (Japonsko, Turecko – zima první), jen letiště (Kanáry), nebo obojí
  const bySeason = per.some(([w, s]) => w !== s), byAirport = new Set(per.map(String)).size > 1;
  // půlhodinové pásmo (Srí Lanka „+4,5 / +3,5 h“) by se do sloupce pásu na telefonu nevešlo – pak lomítko bez mezer
  const txt = (a) => { const s = a.map((m) => (m ? hoursTxt(m) : '0')), j = s.join(' / '); return `${j.length > 10 ? s.join('/') : j}${NB}h`; };
  if (v.length > 1) return byAirport ? [txt(v), `časový posun podle letiště${bySeason ? ' a ročního období' : ''}`] : [txt(per[0]), 'časový posun v zimě / v létě'];
  if (!v[0]) return ['žádný', 'stejný čas jako v Česku'];
  const h = Math.abs(v[0]) / 60;
  return [`${hoursTxt(v[0])}${NB}${!Number.isInteger(h) ? 'h' : h === 1 ? 'hodina' : h < 5 ? 'hodiny' : 'hodin'}`, 'časový posun proti Česku'];
}

/** Zdroj vstupu jako v aplikaci (entry.js srcTxt): „ověřeno“ jen u ověřeného záznamu z webu MZV ČR. */
function entrySource(r) {
  const host = new URL(r.source).hostname.replace(/^www\./, '');
  const mzv = /(^|\.)mzv\.gov\.cz$/.test(host);
  const [y, m] = ENTRY.checked.split('-');
  const when = r.verified && mzv ? `ověřeno ${+m}/${y}` : `stav ${+m}/${y}, neověřeno na oficiální stránce`;
  return `${mzv ? `MZV${NB}ČR` : esc(host)} · ${when}${r.validUntil ? ` · platí zatím do ${dmy(r.validUntil)}` : ''} · <a href="${esc(r.source)}">${esc(host)}</a>`;
}

// Klimatický graf: měřítko z dat, aby horké a deštivé země nepřetekly řádek (132 px na teploty, 90 px na srážky)
function climate(rows, months, name) {
  const maxHi = Math.max(1, ...rows.flatMap((r) => r.c.hi)), maxP = Math.max(1, ...rows.flatMap((r) => r.c.p));
  const k = Math.min(3.6, 109 / maxHi), kr = Math.min(0.4, 55 / maxP);
  const dop = (m) => (months.has(m + 1) ? ' dop' : '');
  let chart = `<div class="ax"></div>${rows.map((r) => `<div class="ax mesto">${esc(r.city)}</div><div class="ax a3">srážky</div>`).join('')}<div class="ax"></div>\n`;
  for (let m = 0; m < 12; m++) {
    chart += `<div class="m${dop(m)}"><span>${MON_S[m]}</span></div>${rows.map((r) => `<div class="t${dop(m)}" style="--v:${Math.max(0, r.c.hi[m])}"><b>${int(r.c.hi[m])}°</b><i></i></div><div class="r" style="--v:${r.c.p[m]}"><i></i>${r.c.p[m]}</div>`).join('')}<div class="mb"><span>${MON_S[m]}</span></div>\n`;
  }
  const head = rows.map((r) => `<th>${esc(r.city)}</th>`).join('');
  const body = MON_S.map((s, m) => `<tr${dop(m) ? ' class="dop"' : ''}><td><span>${s}</span>${dop(m) ? '<span class="sr"> – doporučený měsíc</span>' : ''}</td>${rows.map((r) => `<td><b>${int(r.c.hi[m])}${NB}°C</b>${r.c.p[m]}${NB}mm</td>`).join('')}</tr>`).join('\n');
  const bySrc = new Map();
  for (const r of rows) bySrc.set(r.c.src, [...(bySrc.get(r.c.src) || []), esc(r.city)]);
  const src = [...bySrc].map(([s, cities]) => `${list(cities)}: ${esc(sourceText(s))}`).join('; ');
  return `<div class="kl k3" style="--n:${rows.length};--k:${+k.toFixed(3)}px;--kr:${+kr.toFixed(4)}px" aria-hidden="true">
${chart}</div>
<div class="kl3t"><table><caption><span aria-hidden="true">Přes den °C · srážky za měsíc</span><span class="sr">${esc(name)} po měsících: průměrná teplota přes den a srážky za měsíc u ${rows.length > 1 ? 'letišť' : 'letiště'} ${list(rows.map((r) => esc(r.city)))}. Doporučené měsíce jsou zvýrazněné.</span></caption>
<thead><tr><th>Měsíc</th>${head}</tr></thead><tbody>
${body}
</tbody></table></div>
${LEGEND}
<p class="src">${vlna(src)}. Dlouhodobý průměr, ne předpověď.</p>`;
}
const LEGEND = '<div class="legend" aria-hidden="true"><span><i class="p"></i>doporučený měsíc</span><span><i></i>přes den, °C</span><span><i class="r"></i>srážky za měsíc, mm</span></div>';

// Graf trasy (jedno letiště, maketa b): sloupek teploty nejvýš 4,6 px/°C a srážky 0,6 px/mm jako v návrhu, u horkého
// nebo deštivého letiště menší měřítko, ať nepřeteče řádek (190 px teploty, 78 px srážek); na telefonu sloupky leží.
// Pro čtečky tabulka měsíc / teplota / srážky.
function climate1(r, months, name) {
  const k = Math.min(4.6, 150 / Math.max(1, ...r.c.hi)), kr = Math.min(0.6, 50 / Math.max(1, ...r.c.p)), dop = (m) => (months.has(m + 1) ? ' dop' : '');
  return `<div class="kl" style="--k:${+k.toFixed(3)}px;--kr:${+kr.toFixed(4)}px" aria-hidden="true">
<div class="ax"></div><div class="ax a2">Přes den</div><div class="ax a3">Srážky</div>
${MON_S.map((s, m) => `<div class="m${dop(m)}"><span>${s}</span></div><div class="t${dop(m)}" style="--v:${Math.max(0, r.c.hi[m])}"><b>${int(r.c.hi[m])}°</b><i></i></div><div class="r" style="--v:${r.c.p[m]}"><i></i>${r.c.p[m]}${NB}mm</div>`).join('\n')}
</div>
<div class="sr"><table><caption>${esc(name)} po měsících: průměrná teplota přes den a srážky za měsíc u letiště ${esc(r.a.iata)}. Doporučené měsíce jsou označené.</caption>
<thead><tr><th>Měsíc</th><th>Přes den</th><th>Srážky</th></tr></thead><tbody>
${MON.map((n, m) => `<tr><td>${n}${dop(m) ? ', doporučený' : ''}</td><td>${int(r.c.hi[m])}${NB}°C</td><td>${r.c.p[m]}${NB}mm</td></tr>`).join('\n')}
</tbody></table></div>
${LEGEND}
<p class="src">${vlna(`Podnebí: ${esc(sourceText(r.c.src))}. Dlouhodobý průměr, ne předpověď.`)}</p>`;
}

// Nejvyšší / nejnižší hodnota přes letiště a měsíce → { r, v, when: „červenci a srpnu“ } (při shodě letišť první
// v pořadí; měsíce se stejnou hodnotou u toho letiště všechny – „nejtepleji v červenci“ by zamlčel stejně teplý srpen)
function extreme(rows, key, sign) {
  let best = null;
  for (const r of rows) r.c[key].forEach((v) => { if (!best || sign * (v - best.v) > 0) best = { r, v }; });
  const when = best.r.c[key].flatMap((v, m) => (v === best.v ? [MON_LOC[m]] : []));
  // suché letovisko má 0 mm v půlce roku – výčet osmi měsíců by zabral celý odstavec
  best.when = when.length > 4 ? `${when.length} měsících z${NB}12` : list(when);
  return best;
}

/** Stránka země cc → HTML. base = veřejná adresa webu (kanonická adresa a náhled odkazu). */
export function countryHtml(cc, base) {
  const z = OBSAH.zeme[cc], c = COUNTRY_BY_ISO.get(cc), name = nameOf(cc), rel = countryPath(cc);
  const { entry, kind, doc, faq: docFaq } = docOf(cc);
  const rows = rowsOf(cc);
  const near = nearest(rows);
  const far = rows.reduce((a, b) => (b.km > a.km ? b : a));
  const months = new Set(c.months);
  const { txt: monthsTxt, when: monthsWhen } = monthsOf(c);
  const hiRange = span(rows.flatMap((r) => c.months.map((m) => r.c.hi[m - 1]))); // přes den v doporučených měsících
  // stejně daleko (Brusel a Charleroi, 697 km) → jedno číslo, ne „697–697 km“
  const kmRange = Math.round(near.km) !== Math.round(far.km) ? `${nb(Math.round(near.km))}–${kmTxt(far.km)}` : kmTxt(near.km);
  const flyRange = rows.length > 1 && near.fly !== far.fly ? `${dur(near.fly)} až ${dur(far.fly)}` : dur(near.fly);
  const cities = list(rows.map((r) => r.city));

  // „počasí po měsících“ a „kdy jet / letět do …“ lidé hledají (našeptávač Google a Seznamu 12/2026); delší název země
  // (Dominikánská republika) dostane kratší tvar, ať se titulek vejde do 60 znaků
  const title = [`${name} – kdy letět, počasí po měsících a vstup`, `${name} – kdy letět, počasí a vstup`].map((t) => `${t} | ${BRAND.name}`).find((t) => t.length <= 60) || `${name} – kdy letět | ${BRAND.name}`;
  // úvodní věta z čísel stránky; přes 155 znaků (Google víc neukáže) nejdřív bez odhadu letu – věta o měsících je
  // pro hledajícího užitečnější –, a teprve když ani to nestačí, bez měsíců
  const where = `${cities} ${rows.length > 1 ? 'jsou' : 'je'} ${kmRange} od Prahy`, intro = `${where}, přímý let by trval asi ${flyRange}.`;
  // doklad na konec, vejde-li se – „stačí občanka?“ je častá otázka a ve výsledku hledání ušetří proklik
  const docTxt = kind.key === 'op' ? 'Stačí občanka.' : `Potřebuješ ${docShort(kind)}.`;
  const desc = [`${intro} Nejhezčí bývá ${monthsTxt}. ${docTxt}`, `${where}. Nejhezčí bývá ${monthsTxt}. ${docTxt}`, `${intro} Nejhezčí bývá ${monthsTxt}.`,
    `${where}. Nejhezčí bývá ${monthsTxt}.`, intro].find((d) => d.length <= 155) || intro;

  const [shiftV, shiftDt] = shiftFact(rows);
  const facts = [
    [kmTxt(near.km), `z Prahy ${near.kam}${rows.length > 1 ? ', nejblíž' : ''}`],
    [`~${dur(near.fly)}`, `odhad přímého letu ${near.kam}`],
    [shiftV, shiftDt],
    doc,
  ];

  const hot = extreme(rows, 'hi', 1), cold = extreme(rows, 'hi', -1), wet = extreme(rows, 'p', 1), dry = extreme(rows, 'p', -1);
  // 0 mm je dlouhodobý průměr zaokrouhlený dolů, ne „nikdy“ – proto „skoro neprší“ a ne výčet „nejméně v 8 měsících“
  const side = [
    `<b>Nejtepleji v ${hot.when}: ${esc(hot.r.city)}${NB}${int(hot.v)}${NB}°C.</b> Nejchladněji v ${cold.when}: ${esc(cold.r.city)}${NB}${int(cold.v)}${NB}°C.`,
    `<b>Nejvíc prší v ${wet.when}: ${esc(wet.r.city)}${NB}${wet.v}${NB}mm.</b> ${dry.v ? `Nejméně v ${dry.when}: ${esc(dry.r.city)}${NB}${dry.v}${NB}mm.` : `V${NB}${dry.when} skoro neprší (${esc(dry.r.city)}${NB}0${NB}mm).`}`,
  ];

  const airportsTable = airportTrs(rows, (r) => [r.city, [r.iata, r.city === capOf(c) ? 'hlavní město' : (/\(([^)]+)\)/.exec(r.a.cityCs) || [])[1] || (r.a.cityCs !== r.city ? r.a.cityCs : '')].filter(Boolean).join(' · ')]);
  // nadpis sekce odpovídá na její téma (cesta do centra); nejbližší letiště už je v pásu nahoře
  const minRange = span(rows.map((r) => r.t.min));
  const cells = cellsOf(cc);

  // Otázky jen z faktů stránky (bez FAQPage JSON-LD); A, nebo B jen u víc letišť
  const cap = rows.find((r) => r.city === capOf(c)) || rows[0];
  const faq = [
    [`Kdy letět ${z.kam}?`, `Nejhezčí bývá ${monthsWhen}, přes den ${hiRange}${NB}°C. Nejtepleji je v${NB}${hot.when}: ${esc(hot.r.city)}${NB}${int(hot.v)}${NB}°C.`],
    docFaq(z.kam),
  ];
  if (rows.length > 1) {
    const [A, B] = rows;
    // nejteplejší měsíc obou a nejdeštivější z doporučených – tam se letiště liší nejvíc
    const sum = (k, m) => A.c[k][m] + B.c[k][m];
    const mHot = [...Array(12).keys()].reduce((a, m) => (sum('hi', m) > sum('hi', a) ? m : a), 0);
    const mWet = c.months.map((m) => m - 1).reduce((a, m) => (sum('p', m) > sum('p', a) ? m : a));
    // letiště pojmenované jinak než cíl cesty (Charleroi → autobus do Bruselu) řekne, kam ty minuty vedou
    const to = (r) => `~${r.t.min}${NB}min${r.t.city !== r.city ? ` do ${esc(r.t.gen || r.t.city)}` : ''}`;
    faq.push([`${A.city}, nebo ${B.city}?`, `Přes den v${NB}${MON_LOC[mHot]}: ${esc(A.city)}${NB}${int(A.c.hi[mHot])}${NB}°C, ${esc(B.city)}${NB}${int(B.c.hi[mHot])}${NB}°C. Srážky v${NB}${MON_LOC[mWet]}: ${esc(A.city)}${NB}${A.c.p[mWet]}${NB}mm, ${esc(B.city)}${NB}${B.c.p[mWet]}${NB}mm. Z${NB}Prahy: ${esc(A.city)}${NB}${kmTxt(A.km)}, ${esc(B.city)}${NB}${kmTxt(B.km)}. Z${NB}letiště do centra: ${esc(A.city)} ${to(A)}, ${esc(B.city)} ${to(B)}.`]);
  }
  // cíl jízdy z letiště (Houmt Souk, Kuta), ne přejmenované letiště (Džerba, Bali) – „z letiště na Bali“ nedává smysl
  faq.push([`Jak se dostanu z letiště do ${cap.t.gen || cap.t.city}?`, `${esc(ucfirst(cap.t.how))}, asi ${cap.t.min} minut, jízdné ${cap.t.from ? 'od ' : ''}${cur(cap.t.cur, cap.t.fare)}${perTaxi(cap.t)}.`]);

  const [crumbNav, ld] = crumbs([[BRAND.name, '/'], ['Země', '/zeme'], [name, rel, flagOf(cc)]], base);
  const sim = similar(cc), trasy = routesOf(cc);
  // trasy země ve stejném sloupci pod Podobnými zeměmi (vnořený nav s h3 – druhý sloupec .two má jen jeden nadpis h2)
  const trasyNav = trasy.length ? `
<nav class="rel" aria-labelledby="h-trasy"><h3 class="rk" id="h-trasy">Letenky z Prahy</h3>
<ul class="txt">${trasy.map((k) => `<li><a href="${routePath(k)}">Praha → ${esc(routeOf(k).nazev)} <span>kdy letět a${NB}cesta</span></a></li>`).join('')}</ul></nav>` : '';
  const main = `<div class="band"><div class="wrap">
${crumbNav}
<div class="rh">
<div class="rt"><h1${h1Attr(name)}>${esc(name)}</h1>${FOTO[cc] ? `<figure>${photo(cc, 'xl')}</figure>` : ''}</div>
${fk(facts)}
</div>
${searchBar(`-${cc}`, `Najít lety ${esc(z.kam)} v aplikaci ${esc(BRAND.name)}`, esc(name), cityList(rows))}
<p class="stamp">${ICO.info}<span><b>Vstup ${esc(z.kam)}:</b> ${vlna(esc(entry.notes))} ${entrySource(entry)}</span></p>
</div></div>

<section class="sec" aria-labelledby="h-kdy"><div class="wrap">
<div class="op"><h2 id="h-kdy">Kdy letět ${esc(z.kam)}</h2>
<div><p class="odp">Nejhezčí je ${monthLinks(monthsTxt, cc)}.</p><p class="pod">Přes den ${hiRange}${NB}°C.</p></div>
<div class="side">${side.map((p) => `<p>${vlna(p)}</p>`).join('')}</div></div>
${climate(rows, months, name)}
</div></section>

<section class="sec" aria-labelledby="h-kam"><div class="wrap">
<div class="op"><h2 id="h-kam">Letiště a cesta do centra</h2>
<div><p class="odp">Z${NB}letiště do centra za ${minRange}${NB}min.</p><p class="pod">${vlna(`Přímý let by trval asi ${flyRange}, odhad podle vzdálenosti z Prahy.`)}</p></div>
<div class="side"><p><b>Ceny letenek tu neukazuji</b> – rychle stárnou. Najdu je v${NB}aplikaci.</p></div></div>
<table class="tab let3"><thead><tr><th>Letiště</th><th>Z Prahy</th><th>Z letiště do centra</th><th><span class="sr">Hledat</span></th></tr></thead><tbody>
${airportsTable}
</tbody></table>
<p class="src">${fareSrcOf(rows)}</p>
</div></section>

<section class="sec b" aria-labelledby="h-misto"><div class="wrap">
<div class="op b"><h2 id="h-misto">Na místě</h2></div>
${fakta(cells)}
</div></section>

<section class="sec b" aria-labelledby="h-faq"><div class="wrap two">
<div><div class="op b"><h2 id="h-faq">Časté otázky</h2></div>
${faqHtml(faq)}</div>${sim.length ? `
<nav class="rel" aria-labelledby="h-podobne"><div class="op b"><h2 id="h-podobne">Podobné země</h2></div>
<div><ul>
${sim.map((x) => { const d = COUNTRY_BY_ISO.get(x); return `<li class="ph">${photo(x, 's')}<span><a class="rn" href="${countryPath(x)}"><span class="flag" aria-hidden="true">${flagOf(x)}</span>${esc(nameOf(x))}</a><span class="rz">${vlna(`${monthRanges(d.months)} · ceny na místě ${d.cost}${NB}z${NB}5`)}</span></span></li>`; }).join('\n')}
</ul>${trasyNav}</div></nav>` : `
<nav class="rel" aria-labelledby="h-dalsi"><div class="op b"><h2 id="h-dalsi">Další země</h2></div>
<div><ul class="txt"><li><a href="/zeme">Všechny země od A do Z <span>${Object.keys(OBSAH.zeme).length}${NB}zemí</span></a></li></ul>${trasyNav}</div></nav>`}
</div></section>`;

  return pageShell({ rel, title, desc, base, main, ld, on: ['Země', 'true'] });
}

const fx = ARRIVAL_FX.czk;
const cur = (code, x) => `${fare(x)}${NB}${SYM[code] || code}`;
// taxi z letiště (mode taxi): jízdné v arrival.json je cena za auto děleno dvěma – samotné „17,50 $“ by vypadalo jako
// cena pro jednoho, proto vždy říct, že je na osobu ve dvou, a dát k ní cenu za auto
const perTaxi = (t) => (t.mode === 'taxi' ? ` na osobu ve dvou (auto ${cur(t.cur, t.fare * 2)})` : '');
const ucfirst = (s) => s[0].toUpperCase() + s.slice(1);
/** Řádky tabulky letišť (země i trasa): jméno, vzdálenost a odhad letu, cesta do centra, odkaz do aplikace na to
    letiště. label(r) = [jméno, podtitulek]. */
function airportTrs(rows, label) {
  return rows.map((r) => {
    const [mn, sub] = label(r);
    const czk = fx[r.t.cur] ? ` (~${nb(Math.round(r.t.fare * fx[r.t.cur]))}${NB}Kč)` : '';
    return `<tr><td class="cil"><span class="mn">${esc(mn)}</span><span class="s">${esc(sub)}</span></td>
<td class="km"><b class="num">${kmTxt(r.km)}</b><span class="s">odhad přímého letu ~${dur(r.fly)}</span></td>
<td class="cen">${esc(vlna(r.t.how))}<span class="s num">~${r.t.min}${NB}min · ${r.t.from ? 'od ' : ''}${cur(r.t.cur, r.t.fare)}${czk}${perTaxi(r.t)}</span></td>
<td class="hl r"><a class="go row" href="/#hledat=PRG-${r.iata}" rel="nofollow">Hledat Praha → ${esc(mn)}</a></td></tr>`;
  }).join('\n');
}
/** Zdroj jízdného pod tabulkou letišť: dny ověření (tři a víc jako rozpětí – Turecko), sekundární zdroj, den kurzu ČNB. */
function fareSrcOf(rows) {
  const dates = [...new Set(rows.map((r) => r.t.date))].sort(), sec = rows.filter((r) => r.t.sec).map((r) => esc(r.city));
  const checked = dates.length > 1 ? `${dmy(dates[0])} – ${dmy(dates.at(-1))}` : dmy(dates[0]);
  const fxDays = [...new Set(rows.filter((r) => fx[r.t.cur]).map((r) => dmy(fxDate(r.t.cur))))];
  return `Jízdné ověřeno ${checked} u${NB}dopravců${sec.length ? ` (${list(sec)} podle sekundárního zdroje)` : ''}${fxDays.length ? `, kurz ČNB ${list(fxDays)}` : ''}.`;
}
/** Na místě / Dobré vědět: šest polí země jen z dat [štítek, hodnota, podrobnost (HTML)]. Kurz s datem ČNB
    z arrival.json – živý kurz by měnil HTML i ETag. */
function cellsOf(cc) {
  const c = COUNTRY_BY_ISO.get(cc), rate = fx[c.cur];
  const unit = rate && rate < 1 ? 100 : 1;
  const plug = PRETRIP.plugs[cc], plugT = plug.t.split(',');
  const fit = plugT.some((t) => t === 'E' || t === 'F') ? 'ok' : plugT.includes('C') ? 'part' : 'no';
  const contract = PRETRIP.health.contract[cc];
  const cz = COUNTRY_BY_ISO.get('CZ');
  return [
    ['Měna', CUR_CS[c.cur], rate ? `${unit}${NB}${SYM[c.cur] || c.cur}${NB}=${NB}${nb(rate * unit, 3)}${NB}Kč (ČNB${NB}${dmy(fxDate(c.cur))})` : ''],
    ['Ceny na místě', `${c.cost}${NB}z${NB}5`, `cenová hladina, Česko ${cz.cost}${NB}z${NB}5`],
    ['Bezpečnost', `${c.safety}${NB}z${NB}5`, `hodnocení ${esc(BRAND.name)} podle MZV${NB}ČR k${NB}${dmy(OBSAH.safetyChecked)}${c.safety <= 3 && c.geo ? `. ${esc(c.geo)}` : ''}`],
    PRETRIP.health.ehic.includes(cc) ? ['Zdravotní péče', 'Platí kartička pojišťovny', 'evropský průkaz EHIC']
      : contract ? ['Zdravotní péče', 'Jen nutná péče', esc(contract)] : ['Zdravotní péče', 'Kartička neplatí', 'sjednej si cestovní pojištění'],
    // nařízení EU o roamingu platí v celém EHP a od 1. 1. 2026 i v Moldavsku a na Ukrajině (roamsLikeHome, stejné
    // pravidlo jako karta eSIM ve Shrnutí); jinde ceník operátora
    PRETRIP.eea.includes(cc) ? ['Volání a data', 'Jako doma', 'roaming v EU a EHP bez příplatku']
      : roamsLikeHome(cc) ? ['Volání a data', 'Jako doma', 'roaming bez příplatku jako v EU (od 1. 1. 2026)']
        : ['Volání a data', 'Podle operátora', 'mimo EU a EHP se roaming platí zvlášť'],
    // stejné pravidlo jako pretrip.js plugOf(): české zástrčky pasují do E i F, plochá europlug i do C
    ['Zásuvky', fit === 'ok' ? 'Jako doma' : fit === 'part' ? 'Jen ploché zástrčky' : 'Potřebuješ adaptér', `typ ${esc(plugT.join(', '))} · ${esc(plug.v)}${NB}V${fit === 'ok' ? ', české zástrčky pasují' : ''}`],
  ];
}
const fakta = (cells) => `<dl class="fakta">
${cells.map(([dt, v, d]) => `<div><dt>${dt}</dt><dd><b>${esc(v)}</b>${d ? `<span>${vlna(d)}</span>` : ''}</dd></div>`).join('\n')}
</dl>`;
const fk = (facts) => `<dl class="fk">
${facts.map(([v, dt]) => `<div><dt>${vlna(esc(dt))}</dt><dd class="num">${esc(v)}</dd></div>`).join('\n')}
</dl>`;
const faqHtml = (faq) => `<div class="faq">
${faq.map(([q, a], i) => `<details${i ? '' : ' open'}><summary>${esc(q)}<i aria-hidden="true"></i></summary><p>${vlna(a)}</p></details>`).join('\n')}
</div>`;

// způsob dopravy z arrival.json / access.js → ikona Letsi a slovo; metro a tramvaj nemají vlastní ikonu (vlak),
// taxi jede autem
const MODE = { bus: ['autobus', 'Autobus'], train: ['vlak', 'Vlak'], metro: ['vlak', 'Metro'], tram: ['vlak', 'Tramvaj'], taxi: ['auto', 'Taxi'] };
const jak = (t) => `<span class="jak">${ICO[MODE[t.mode][0]]}${/^MHD\b/.test(t.how) ? 'MHD' : MODE[t.mode][1]}</span>`;
// věta pod štítkem: „MHD“ už říká štítek (jak), číslo se nerozdělí od jednotky (Kč, min) na konci řádku
const legTxt = (s) => esc(vlna(ucfirst(s.replace(/^MHD\s*–\s*/, '')).replace(/(\d) (Kč|min)/g, `$1${NB}$2`)));

/**
 * Stránka trasy z Prahy (plan-faze3 §3) → HTML: pás s fakty a hledáním do hlavního letiště, kdy letět (podnebí hlavního
 * letiště, doporučené měsíce země), celá cesta z centra do centra (MHD Praha → PRG z access.js, odhad přímého letu,
 * letiště → centrum z arrival.json, součet zaokrouhlený na desítky), další letiště metropole, Dobré vědět, otázky.
 * Bez cen letenek a bez tvrzení, že přímý let existuje (data o linkách v repozitáři nejsou).
 */
export function routeHtml(key, base, price = null) {
  const r = routeOf(key), cc = r.cc, c = COUNTRY_BY_ISO.get(cc), name = r.nazev, rel = routePath(key), country = nameOf(cc);
  // letiště trasy: ta z metropole, která mají cestu do centra v tabulce (jen u nich stránka zná jízdné a zdroj)
  const rows = r.airports.filter((i) => arrivalTransfer(i)?.basis === 'table').map((i) => airportRow(i, cc)), A = rows[0], t = A.t;
  const { entry, kind, need, doc, faq: docFaq } = docOf(cc), months = new Set(c.months), mo = monthsOf(c), hiRange = span(c.months.map((m) => A.c.hi[m - 1]));
  const hot = extreme([A], 'hi', 1), cold = extreme([A], 'hi', -1), wet = extreme([A], 'p', 1), dry = extreme([A], 'p', -1);
  const P = arrivalTransfer('PRG'), from = t.from && !t.typ ? 'od ' : '';
  // letiště → centrum v Kč kurzem ČNB jako v tabulce letišť (7,45 € → 182 Kč); u jízdného „od“ (Stansted Express)
  // běžná cena typ, je-li – součet má být, co člověk obvykle zaplatí
  const kc = Math.round((t.typ > 0 ? t.typ : t.fare) * fx[t.cur]), fareTxt = t.typ > 0 ? `běžně ${cur(t.cur, t.typ)}` : `${from}${cur(t.cur, t.fare)}`;
  // na osobu a jeden směr: MHD v Praze (Kč) + letiště → centrum, součet na desítky (46 + 182 → 230)
  const total = Math.round((P.czk + kc) / 10) * 10;
  const [py, pm] = OBSAH.prgChecked.split('-');
  const docTxt = kind.key === 'op' ? 'stačí občanka' : `potřebuješ ${docShort(kind)}`;

  const title = `Letenky Praha → ${name} – kdy letět | ${BRAND.name}`;
  const intro = `Praha → ${name}: ${kmTxt(A.km)}, přímý let by trval asi ${dur(A.fly)}, z${NB}letiště do centra ${t.min}${NB}min, ${docTxt}.`;
  const desc = [`${intro} Kdy letět a cesta z centra do centra.`, intro].find((d) => d.length <= 155) || intro;
  const facts = [
    [kmTxt(A.km), 'vzdušnou čarou z Prahy'],
    [`~${dur(A.fly)}`, 'odhad přímého letu podle vzdálenosti'],
    [`~${t.min}${NB}min`, `z letiště ${A.iata} do centra`],
    doc,
  ];
  // posun není v pásu (tam je cesta do centra), proto v Dobré vědět. Doklad v pásu nemá zdroj – tady s MZV a dnem
  // ověření jako na stránce země (jazyk §5.9). Cenová hladina a zásuvky zůstanou na stránce země (šest polí)
  const [shiftV, shiftDt] = shiftFact([A]);
  const cells = [['Doklad', kind.key === 'op' ? 'Stačí občanka' : `Cestovní pas${need ? ` a${NB}${need}` : ''}`, entrySource(entry)],
    ['Časový posun', ucfirst(shiftV), shiftDt.replace(/^časový posun /, '')], ...cellsOf(cc).filter(([dt]) => !['Ceny na místě', 'Zásuvky'].includes(dt))];
  const hledat = `/#hledat=PRG-${A.iata}`;
  // pořadí podle plan-faze3 §3.2: otázka na cenu poslední, otevřená první odpověď má být užitečná (kdy letět)
  const faq = [
    [`Kdy letět ${r.kam}?`, `Nejhezčí bývá ${mo.when} (doporučení pro celou zemi). ${esc(A.city)} přes den ${hiRange}${NB}°C, nejtepleji v${NB}${hot.when}: ${int(hot.v)}${NB}°C.`],
    docFaq(r.kam),
    [`Jak se dostanu z letiště do centra ${r.gen}?`, `${esc(ucfirst(t.how))}, asi ${t.min} minut, jízdné ${fareTxt} (~${nb(kc)}${NB}Kč)${perTaxi(t)}.`],
    [`Kolik stojí letenka Praha → ${name}?`, `Záleží na termínu a dopravci. ${price ? `Nejnižší cenu, kterou znám, máš nahoře – je orientační. Aktuální cenu najdu` : 'Ceny letenek tu neukazuji – rychle stárnou. Najdu je'} v${NB}aplikaci.<br><a class="go" href="${hledat}" rel="nofollow">Hledat Praha → ${esc(name)}</a>`],
  ];
  const [crumbNav, ld] = crumbs([[BRAND.name, '/'], ['Země', '/zeme'], [country, countryPath(cc)], [`Praha → ${name}`, rel]], base);
  // „Kam v měsíci“ jen tam, kde stránka měsíce zemi opravdu nabízí (Island v srpnu je doporučený, ale pod 20 °C)
  const kamM = c.months.filter((m) => monthRows(m).rows.some((x) => x.cc === cc));
  // Kam dál: další trasy (relatedRoutes) a stejný cíl z Brna a Vídně – hledání vždy na hlavní letiště, ne kód metropole
  // (aplikace by ap:LON tiše zahodila); „Do Lisabonu odjinud“, u ostrovů výjimka kam („Na Maltu odjinud“)
  const dalsi = relatedRoutes(key);
  const flies = rows.map((x) => x.fly), [f0, f1] = [Math.min(...flies), Math.max(...flies)], flyRange = f0 === f1 ? dur(f0) : `${dur(f0)} až ${dur(f1)}`;

  const main = `<div class="band"><div class="wrap">
${crumbNav}
<div class="rh">
<div class="rt"><h1${h1Class(name)}>Praha<span class="ar" aria-hidden="true">→</span><span class="sr"> – </span><br>${esc(name)}</h1></div>
${fk(facts)}
</div>
${price ? priceBar(price, A.iata) : `${searchBar(`PRG-${A.iata}`, `Najít lety z Prahy ${esc(r.kam)} v aplikaci ${esc(BRAND.name)}`, esc(name), `letiště ${A.iata}`, { from: 'Praha', fromSub: 'letiště PRG' })}
<p class="nema">${OCI}<span><b>Ceny letenek tu neukazuji</b> – rychle stárnou. Najdu je v${NB}aplikaci, až klepneš na Najít lety.</span></p>`}
</div></div>

<section class="sec" aria-labelledby="h-kdy"><div class="wrap">
<div class="op"><h2 id="h-kdy">Kdy letět ${esc(r.kam)}</h2>
<div><p class="odp">Nejhezčí je ${monthLinks(mo.txt, cc)}.</p><p class="pod">${vlna(`Přes den ${hiRange}${NB}°C. Doporučené měsíce jsou pro celou zemi – víc na stránce <a href="${countryPath(cc)}">${esc(country)}</a>.`)}</p></div>
<div class="side"><p>${vlna(`<b>Nejtepleji v ${hot.when}, ${int(hot.v)}${NB}°C.</b> Nejchladněji v ${cold.when}, ${int(cold.v)}${NB}°C.`)}</p><p>${vlna(`<b>Nejvíc prší v ${wet.when}, ${wet.v}${NB}mm.</b> ${dry.v ? `Nejméně v ${dry.when}, ${dry.v}${NB}mm.` : `V${NB}${dry.when} skoro neprší.`}`)}</p></div></div>
${climate1(A, months, name)}
</div></section>

<section class="noc" aria-labelledby="h-cesta"><div class="wrap">
<div class="op"><h2 id="h-cesta">Celá cesta z centra do centra</h2>
<p class="odp">${vlna(`Na letiště a z letiště připočítám asi ${from}${nb(total)}${NB}Kč na osobu a směr.`)}</p>
</div>
<div class="cesta" style="grid-template-columns:minmax(250px,${P.min}fr) minmax(0,${A.fly}fr) minmax(250px,${t.min}fr)">
<div class="leg"><span class="od prvni">Praha<small>centrum</small></span>
${jak(P)}
<span class="kol num">~${P.min}${NB}min<span>${nb(P.czk)}${NB}Kč</span></span><p>${legTxt(`${P.how}.`)}</p></div>
<div class="leg let"><span class="od">Letiště Václava Havla<small>PRG</small></span>
<span class="jak">${ICO.let}Let PRG → ${A.iata}</span>
<span class="kol num">~${dur(A.fly)}</span><p>${vlna(`Odhad přímého letu podle vzdálenosti ${kmTxt(A.km)}, ne jízdní řád.`)}</p></div>
<div class="leg"><span class="od">Letiště<small>${A.iata}</small></span><span class="do">${esc(t.city)}<small>centrum</small></span>
${jak(t)}
<span class="kol num">~${t.min}${NB}min<span>~${nb(kc)}${NB}Kč</span></span><p>${legTxt(`${t.how}, ${fareTxt}${perTaxi(t)}.`)}</p></div>
</div>
<p class="src">${vlna(`Jízdné ověřeno: Praha ${+pm}/${py}, ${esc(t.city)} ${dmy(t.date)} (${esc(new URL(t.src).hostname.replace(/^www\./, ''))}${t.sec ? ', sekundární zdroj' : ''}) · kurz ČNB ${dmy(fxDate(t.cur))} · součet zaokrouhlený na desítky korun.`)}</p>
</div></section>
${rows.length > 1 ? `
<section class="sec" aria-labelledby="h-let"><div class="wrap">
<div class="op"><h2 id="h-let">Letiště ${esc(r.gen)}</h2>
<div><p class="odp">Z${NB}${A.iata} do centra ~${t.min}${NB}min, z${NB}${list(rows.slice(1).map((x) => x.iata))} ${span(rows.slice(1).map((x) => x.t.min))}${NB}min.</p><p class="pod">${vlna(`Přímý let by trval asi ${flyRange}, odhad podle vzdálenosti z Prahy.`)}</p></div></div>
<table class="tab let3"><thead><tr><th>Letiště</th><th>Z Prahy</th><th>Z letiště do centra</th><th><span class="sr">Hledat</span></th></tr></thead><tbody>
${airportTrs(rows, (x) => [x.a.cityCs, x.iata])}
</tbody></table>
<p class="src">${fareSrcOf(rows)}</p>
</div></section>
` : ''}
<section class="sec b" aria-labelledby="h-dobre"><div class="wrap">
<div class="op b"><h2 id="h-dobre">Dobré vědět</h2></div>
${fakta(cells)}
</div></section>

<section class="sec b" aria-labelledby="h-faq"><div class="wrap two">
<div><div class="op b"><h2 id="h-faq">Časté otázky</h2></div>
${faqHtml(faq)}</div>
<nav class="rel" aria-labelledby="h-dalsi"><div class="op b"><h2 id="h-dalsi">Kam dál</h2></div>
<div><ul class="txt"><li><a href="${countryPath(cc)}">${esc(country)} <span>podnebí, letiště a${NB}vstup</span></a></li></ul>
${kamM.length ? `<h3 class="rk">Kam v doporučených měsících</h3>
<ul class="txt">${kamM.map((m) => `<li><a href="${monthPath(m)}">Kam v${NB}${MON_LOC[m - 1]} <span>${esc(A.city)} ${int(A.c.hi[m - 1])}${NB}°C</span></a></li>`).join('')}</ul>` : ''}${dalsi.length ? `
<nav class="rel" aria-labelledby="h-trasy"><h3 class="rk" id="h-trasy">Další trasy z${NB}Prahy</h3>
<ul class="txt">${dalsi.map((k) => `<li><a href="${routePath(k)}">Praha → ${esc(routeOf(k).nazev)} <span>${esc(nameOf(routeOf(k).cc))}</span></a></li>`).join('')}</ul></nav>` : ''}
<nav class="rel" aria-labelledby="h-odjinud"><h3 class="rk" id="h-odjinud">${esc(ucfirst(r.kam))} odjinud</h3>
<ul class="txt">${[['BRQ', 'Z Brna'], ['VIE', 'Z Vídně']].map(([o, z]) => `<li><a href="/#hledat=${o}-${r.airports[0]}" rel="nofollow">${z} <span>${o} → ${r.airports[0]}</span></a></li>`).join('')}</ul></nav></div></nav>
</div></section>`;

  return pageShell({ rel, title, desc, base, main, ld, on: ['Lety', 'true'], live: TRASY_LIVE });
}

/**
 * Drobečky a jejich BreadcrumbList z jednoho seznamu [název, adresa, vlajka?] – vyhledávač vidí přesně to, co člověk.
 * Poslední položka je tato stránka (bez odkazu, aria-current); v JSON-LD mají všechny absolutní adresu.
 */
function crumbs(items, base) {
  const nav = items.map(([n, rel, flag], i) => (i < items.length - 1 ? `<a href="${rel}">${esc(n)}</a><span aria-hidden="true">›</span>`
    : `<span aria-current="page">${flag ? `<span class="flag" aria-hidden="true">${flag}</span>` : ''}${esc(n)}</span>`)).join('');
  const ld = { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: items.map(([n, rel], i) => ({ '@type': 'ListItem', position: i + 1, name: n, item: `${base}${rel}` })) };
  return [`<nav class="crumbs" aria-label="Drobečková navigace">${nav}</nav>`, ld];
}

/** Průměrné denní maximum hlavního (prvního) letiště v doporučených měsících – „jak teplo tam bývá, když se tam jezdí“. */
export function warmth(cc) {
  const ms = COUNTRY_BY_ISO.get(cc).months, hi = airportClimate(OBSAH.zeme[cc].letiste[0]).hi;
  return ms.reduce((s, m) => s + hi[m - 1], 0) / ms.length;
}
/**
 * Podobné země (plan-faze2 §3.1): stejný světadíl, aspoň jeden společný doporučený měsíc a cenová hladina ±1, jen země
 * s vlastní stránkou; navíc podobné teplo v doporučených měsících (nejvýš o 8 °C – Maledivy 31 °C nejsou jako Japonsko
 * 18 °C). Nejdřív víc společných měsíců, pak blíž od sebe (první letiště) – abeceda dávala Estonsku Chorvatsko místo
 * Lotyšska; nejvýš 4. Prázdné pole = blok není.
 */
export function similar(cc) {
  const c = COUNTRY_BY_ISO.get(cc), good = new Set(c.months), A = getAirport(OBSAH.zeme[cc].letiste[0]), w = warmth(cc);
  return Object.keys(OBSAH.zeme).filter((x) => x !== cc).map((x) => {
    const d = COUNTRY_BY_ISO.get(x), B = getAirport(OBSAH.zeme[x].letiste[0]);
    return { x, d, shared: d.months.filter((m) => good.has(m)).length, km: haversineKm(A.lat, A.lon, B.lat, B.lon) };
  }).filter((o) => o.d.cont === c.cont && o.shared && Math.abs(o.d.cost - c.cost) <= 1 && Math.abs(warmth(o.x) - w) <= 8)
    .sort((a, b) => b.shared - a.shared || a.km - b.km)
    .slice(0, 4).map((o) => o.x);
}

// seznam měst „Bangkok · Phuket · Čiang Mai“: víceslovné jméno se nezalomí, oddělovač zůstane u města před ním
const cityList = (rows) => rows.map((r) => esc(r.city).replace(/ /g, NB)).join(`${NB}· `);

// Hledání v pásu: jeden odkaz do aplikace (#hledat=…, nofollow), políčka jsou jen popisky. Odkud jen u trasy (Praha),
// jinde domov vybere aplikace
const searchBar = (hash, aria, kam, kamSub, { kdy = 'Kdykoliv', kdySub = 'termín doladíš v aplikaci', from = 'Z tvého domova', fromSub = 'vybereš v aplikaci' } = {}) => `<a class="search s3" href="/#hledat=${hash}" rel="nofollow" aria-label="${aria}">
<span class="f"><span class="lbl">Odkud</span><span class="v">${from}</span><span class="s">${fromSub}</span></span>
<span class="f"><span class="lbl">Kam</span><span class="v">${kam}</span><span class="s">${kamSub}</span></span>
<span class="f"><span class="lbl">Kdy</span><span class="v">${kdy}</span><span class="s">${kdySub}</span></span>
<span class="b"><span class="btn">${ICO.lupa} Najít lety</span></span>
</a>`;

// Věta pod cenou trasy – jediné místo, kde stránka říká, odkud a jak stará cena je (pro posouzení právníkem)
const PRICE_STAMP = (time) => `Cena je načtená z${NB}mezipaměti Aviasales ${time}. Aviasales ji zaznamenalo při hledání v${NB}posledních ~48${NB}h – je orientační, před nákupem ji ověř.`;
const DOW = ['ne', 'po', 'út', 'st', 'čt', 'pá', 'so'];
const dm = (ymd) => `${DOW[new Date(`${ymd}T00:00:00Z`).getUTCDay()]}${NB}${+ymd.slice(8, 10)}.${NB}${+ymd.slice(5, 7)}.`;
const noci = (n) => `${n}${NB}${n === 1 ? 'noc' : n < 5 ? 'noci' : 'nocí'}`;
const p2 = (n) => String(n).padStart(2, '0');
/** Okamžik načtení ceny pražským časem: <time datetime="2026-11-28T09:40+01:00">28. 11. 2026 v 9:40</time>. */
function pragueTime(ms) {
  const off = tzOffsetMin('Europe/Prague', ms), d = new Date(ms + off * 60000), a = Math.abs(off);
  const iso = `${d.toISOString().slice(0, 16)}${off < 0 ? '-' : '+'}${p2(Math.floor(a / 60))}:${p2(a % 60)}`;
  return `<time datetime="${iso}">${d.getUTCDate()}.${NB}${d.getUTCMonth() + 1}.${NB}${d.getUTCFullYear()} v${NB}${d.getUTCHours()}:${p2(d.getUTCMinutes())}</time>`;
}
/**
 * Pruh s nejnižší zpáteční cenou z mezipaměti (price z trasa-ceny.js cheapestReturn) místo hledání: cena konečná
 * včetně poplatků a daní, zavazadla zvlášť (EU 1008/2008 čl. 23), tlačítko otevře v aplikaci stejný termín k ověření.
 * main = hlavní letiště trasy; přílet jinam (BGY u Milána) ukáže kódem.
 */
function priceBar(price, main) {
  const how = price.direct ? `Přímý${price.carrier ? ` · ${esc(airlineName(price.carrier))}` : ''}` : 'S přestupem';
  const href = `/#hledat=PRG-${price.to}-${price.out}-${price.back}`;
  return `<div class="pbar">
<div class="c cena">${OCI}<span><span class="lbl">Nejníž, co znám</span><span class="v">${nb(price.czk)}${NB}Kč</span><span class="s">za osobu, tam i${NB}zpět, <span>vč. poplatků a${NB}daní</span></span></span></div>
<div class="c"><span class="lbl">Termín</span><span><span class="v">${dm(price.out)} – ${dm(price.back)}</span><span class="s">${noci(price.nights)}</span></span></div>
<div class="c"><span class="lbl">Let</span><span><span class="v">${how}</span><span class="s">${price.to === main ? `PRG → ${esc(price.to)}` : `přílet na ${esc(price.to)}`}</span></span></div>
<div class="c"><span class="lbl">Zavazadla</span><span><span class="v">Jen malé zavazadlo pod sedadlo</span><span class="s">kabinový kufr a${NB}kufr k${NB}odbavení zvlášť, příplatek ukáže aplikace</span></span></div>
<div class="b"><a class="btn" href="${esc(href)}" rel="nofollow">${ICO.lupa} Ověřit cenu v${NB}${esc(BRAND.name)}</a></div>
</div>
<p class="stamp">${ICO.info}<span>${PRICE_STAMP(pragueTime(price.fetchedAt))}${affiliateOn('aviasales') ? ' Odkazy na prodejce v aplikaci jsou partnerské.' : ''}</span></p>`;
}

/** Rozcestník /zeme → HTML: tabulka všech zemí (nejhezčí měsíce, doklad, odhad letu k nejbližšímu letišti) a pod ní
    Kam v měsíci – odkazy na všech 12 stránek měsíců, jinak by na ně vyhledávač z rozcestníku nedošel. */
export function indexHtml(base) {
  const rel = '/zeme', n = esc(BRAND.name);
  const all = Object.keys(OBSAH.zeme).map((cc) => {
    const entry = ENTRY.countries.find((x) => x.iso2 === cc), rows = rowsOf(cc);
    return { cc, name: nameOf(cc), c: COUNTRY_BY_ISO.get(cc), kind: entryKind(entry), rows, near: nearest(rows) };
  }).sort((a, b) => a.name.localeCompare(b.name, 'cs'));
  const op = all.filter((x) => x.kind.key === 'op').length;
  const byFly = [...all].sort((a, b) => a.near.km - b.near.km), close = byFly[0], far = byFly[byFly.length - 1];
  const [y, m] = ENTRY.checked.split('-');

  const title = `Země – kdy kam letět, vstup a letiště | ${BRAND.name}`;
  const desc = `${all.length} zemí: kdy je kde nejhezčí, jaký doklad potřebuješ a odhad přímého letu z Prahy. S občankou do ${op} z nich.`;
  const facts = [
    [String(all.length), 'zemí od A do Z'],
    [String(op), 'z nich stačí občanka'],
    [`~${dur(close.near.fly)}`, `nejblíž: ${close.near.city}, odhad přímého letu`],
    [`~${dur(far.near.fly)}`, `nejdál: ${far.near.city}, odhad přímého letu`],
  ];
  const [crumbNav, ld] = crumbs([[BRAND.name, '/'], ['Země', rel]], base);
  const tr = all.map((x) => `<tr><td class="fl"><span class="flag" aria-hidden="true">${flagOf(x.cc)}</span></td><td class="cil"><a class="row" href="${countryPath(x.cc)}">${esc(x.name)}</a><span class="s">${cityList(x.rows)}</span></td><td class="mes"><span class="k">Nejhezčí: </span>${monthRanges(x.c.months)}</td><td class="dok"><span class="k">Doklad: </span>${esc(docShort(x.kind))}</td><td class="let num">~${dur(x.near.fly)}<span class="s">${esc(x.near.kam)}</span></td><td class="gac r"><span class="ga" aria-hidden="true"></span></td></tr>`).join('\n');

  const main = `<div class="band"><div class="wrap">
${crumbNav}
<div class="rh">
<div class="rt"><h1>Země</h1></div>
${fk(facts)}
</div>
${searchBar('-', `Najít lety kamkoliv v aplikaci ${n}`, 'Kamkoliv', 'cíl vybereš v aplikaci')}
</div></div>

<section class="sec" aria-labelledby="h-zeme"><div class="wrap">
<div class="op"><h2 id="h-zeme">Země od A do Z</h2>
<div><p class="odp">S${NB}občankou do ${op} z${NB}${all.length} zemí.</p><p class="pod">${vlna('Kdy je kde nejhezčí, jaký doklad potřebuješ a jak dlouho by trval přímý let z Prahy.')}</p></div>
<div class="side"><p><b>Ceny letenek tu neukazuji</b> – rychle stárnou. Najdu je v${NB}aplikaci.</p></div></div>
<table class="tab zem"><caption class="sr">Země: nejhezčí měsíce, doklad pro občany Česka a odhad přímého letu z Prahy k nejbližšímu letišti</caption>
<thead><tr><th><span class="sr">Vlajka</span></th><th class="on">Země</th><th>Nejhezčí</th><th>Doklad</th><th>Let z Prahy</th><th><span class="sr">Otevřít</span></th></tr></thead>
<tbody>
${tr}
</tbody></table>
<p class="src">${vlna(`Doklad pro občany Česka: MZV ČR, stav ${+m}/${y}. Let je odhad pro přímý let podle vzdálenosti z Prahy k nejbližšímu letišti, ne jízdní řád. Na stránce každé země je podnebí po měsících, letiště a cesta do centra.`)}</p>
</div></section>

<section class="sec b"><div class="wrap">
<nav class="rel" aria-labelledby="h-mesice"><div class="op b"><h2 id="h-mesice">Kam v měsíci</h2></div>
<div><ul class="txt">${MON_LOC.map((v, i) => `<li><a href="${monthPath(i + 1)}">Kam v${NB}${v}</a></li>`).join('')}</ul></div></nav>
</div></section>`;

  return pageShell({ rel, title, desc, base, main, ld, on: ['Země', 'page'] });
}

/** Teplo na stránkách měsíců: meze jako v aplikaci – 20 °C z warmRows, 33 °C je W.seaHot (public/js/recs.js). */
export const WARM = [20, 33];
/**
 * Řádky stránky měsíce m (plan-faze2 §4): země sady s bezpečností ≥ 3 a z jejích letišť to nejteplejší, kde je v měsíci
 * přes den 20–33 °C; od nejteplejší, při shodě kratší let a abeceda. Vlastní výpočet nad letišti z obsah.json, ne
 * Recs.rank() ani mainAirport (Turecko = Ankara) – číslo je tak stejné jako v tabulce podnebí na stránce země.
 * hot = země, kde jsou přes 33 °C všechna letiště (řádek Horko), s nejchladnějším z nich. near = nejbližší letiště v pásmu
 * ze všech, ne jen z řádků: řádek ukazuje nejteplejší letiště země (Chorvatsko v srpnu Split, blíž je teplý Záhřeb).
 */
export function monthRows(m) {
  const rows = [], hot = [], warm = [], hi = (r) => r.c.hi[m - 1], inBand = (r) => hi(r) >= WARM[0] && hi(r) <= WARM[1];
  for (const cc of Object.keys(OBSAH.zeme)) {
    const c = COUNTRY_BY_ISO.get(cc);
    if (!(c.safety >= 3)) continue;
    const ap = rowsOf(cc).sort((a, b) => hi(b) - hi(a)), ok = ap.find(inBand);
    // Horko jen když jsou přes 33 °C všechna letiště – tak to tvrdí text pod tabulkou; při shodě teplot vyhraje
    // letiště dřív v obsah.json (řazení je stabilní: Bangkok, ne Phuket)
    const heat = ap.every((r) => hi(r) > WARM[1]) && ap.find((r) => hi(r) === hi(ap.at(-1)));
    if (ok || heat) (ok ? rows : hot).push({ cc, c, r: ok || heat, hi: hi(ok || heat) });
    for (const r of ap.filter(inBand)) warm.push({ cc, c, r, hi: hi(r) });
  }
  const by = (a, b) => b.hi - a.hi || a.r.fly - b.r.fly || nameOf(a.cc).localeCompare(nameOf(b.cc), 'cs');
  return { rows: rows.sort(by), hot: hot.sort(by), near: warm.reduce((a, b) => (b.r.km < a.r.km ? b : a)) };
}

/** Stránka měsíce m (1–12) → HTML: teplé země ze sady, pás se 4 fakty, pruh 12 měsíců, řádek Horko. */
export function monthHtml(m, base) {
  const rel = monthPath(m), v = MON_LOC[m - 1], mm = String(m).padStart(2, '0'), { rows, hot, near } = monthRows(m);
  const all = Object.keys(OBSAH.zeme).length, cz = COUNTRY_BY_ISO.get('CZ'), [y, mo] = ENTRY.checked.split('-');
  const isOp = (x) => kindOf(x.cc).key === 'op', same = (a, h) => a.filter((x) => x.hi === h);
  const top = rows[0], tie = same(rows, top.hi), ops = rows.filter(isOp); // řádky jsou od nejteplejšího
  // stačí-li občanka ve všech nejteplejších (do 11/2026 srpen: Řecko, Španělsko, Kypr; s Vietnamem v sadě teď žádný
  // měsíc), řekne to první fakt a třetí ukáže další teplo s občankou – „nejtepleji s občankou“ by jen zopakovalo
  // první fakt
  const allOp = tie.every(isOp), opRest = allOp ? ops.filter((x) => x.hi < top.hi) : ops, opTop = same(opRest, opRest[0]?.hi);
  // při shodě teplot všechny země (jedna by vypadala tepleji než ostatní), jinak země a město; za spojovníkem
  // ve jménu nezalomit (Šarm aš-Šajch)
  const who = (a) => (a.length > 1 ? list(a.map((x) => nameOf(x.cc))) : `${nameOf(a[0].cc)}, ${a[0].r.city.replace(/-/g, '-\u2060')}`);
  const at = (a) => (a.length > 1 ? `${list(a.map((x) => nameOf(x.cc)))} (${a[0].hi}${NB}°C)` : `${nameOf(a[0].cc)} (${a[0].r.city} ${a[0].hi}${NB}°C)`);
  // „zemí“ a „má“ platí od pěti – méně řádků zastaví test (každý měsíc má aspoň 5)
  const count = `${rows.length} zemí z${NB}${all} má v${NB}${v} přes den 20–33${NB}°C`;
  const best = `Nejtepleji ${at(tie)}${allOp ? ', stačí občanka' : ops.length ? `, s${NB}občankou ${at(same(ops, ops[0].hi))}` : ''}.`;
  // „kam v březnu za teplem“ je nejčastější doplnění v našeptávači Google i Seznamu (12/2026)
  const title = `Kam v ${v} za teplem – doklad a let z Prahy | ${BRAND.name}`;
  const desc = [`${count}. ${best} Doklad a odhad letu z Prahy.`, `${count}. ${best}`, `${count}.`].find((d) => d.length <= 155);
  const facts = [
    [`${top.hi}${NB}°C`, `nejtepleji do 33${NB}°C${allOp ? ', stačí občanka' : ''}: ${who(tie)}`],
    [`~${dur(near.r.fly)}`, `nejbližší teplo: ${who([near])} ${near.hi}${NB}°C, odhad přímého letu`],
    // bez občankové země vůbec „nikam“; když jsou občankové jen ty nejteplejší, třetí fakt odpadne (řekl to první)
    opTop.length ? [`${opTop[0].hi}${NB}°C`, `${allOp ? 's občankou taky' : 'nejtepleji s občankou'}: ${who(opTop)}`] : !ops.length && ['nikam', 'v teple jen s občankou'],
    [String(rows.length), `teplých zemí z ${all}`],
  ].filter(Boolean);
  const [crumbNav, ld] = crumbs([[BRAND.name, '/'], [`Kam v ${v}`, rel]], base);
  const Mon = MON[m - 1][0].toUpperCase() + MON[m - 1].slice(1);
  const chips = MON.map((n, i) => `<a class="chip${i + 1 === m ? ' on" aria-current="page' : ''}" href="${monthPath(i + 1)}">${n}</a>`).join('');
  // nejteplejší dostane Pistácii, jen když je sám – při shodě by jedna ze stejných zemí vypadala tepleji
  const ans = tie.length === 1;
  // sloupek srážek: 1 px na mm do 80 mm, nad tím měřítko podle nejdeštivější země stránky (--mm) – se stropem 80 px by
  // 87 mm a 317 mm vypadaly stejně
  const mmPx = 80 / Math.max(80, ...rows.map((x) => x.r.c.p[m - 1]));
  const tr = rows.map((x, i) => { const p = x.r.c.p[m - 1]; return `<tr><td class="fl"><span class="flag" aria-hidden="true">${flagOf(x.cc)}</span></td><td class="cil"><a class="row" href="${countryPath(x.cc)}">${esc(nameOf(x.cc))}</a><span class="s">${esc(x.r.city)}</span></td><td class="tep"><b class="big num${i || !ans ? '' : ' ans'}">${x.hi}${NB}°C</b></td><td class="srz"><span class="k">srážky </span><span class="rain" style="--v:${p}"><i></i>${p}${NB}mm</span></td><td class="dok"><span class="k">doklad </span>${esc(docShort(kindOf(x.cc)))}</td><td class="let num"><span class="k">let </span>~${dur(x.r.fly)}</td><td class="cen"><span class="k">ceny na místě </span>${x.c.cost}${NB}z${NB}5</td><td class="gac r"><span class="ga" aria-hidden="true"></span></td></tr>`; }).join('\n');
  const heat = hot.map((x) => `<a href="${countryPath(x.cc)}">${esc(nameOf(x.cc))}</a> (${esc(x.r.city)} ${x.hi}${NB}°C)`);
  // zdroj podnebí jen jmenovitě u odhadu NASA (jeho výhrada o pobřeží se týká konkrétních míst), stanice souhrnně
  const used = [...rows, ...hot].map((x) => x.r), srcs = ['wmo', 'ghcn', 'manual', 'nasa'].filter((s) => used.some((r) => r.c.src === s));
  const src = srcs.map((s, i) => (s === 'nasa' ? `${list(used.filter((r) => r.c.src === s).map((r) => esc(r.city)))}: ${esc(sourceText(s))}` : esc(i ? sourceText(s).replace('meteostanice u letiště – ', '') : sourceText(s)))).join('; ');

  const main = `<div class="band"><div class="wrap">
${crumbNav}
<div class="rh">
<div class="rt"><h1>Kam v${NB}${v}</h1></div>
${fk(facts)}
</div>
${searchBar(`--${mm}`, `Najít lety kamkoliv v ${v} v aplikaci ${esc(BRAND.name)}`, 'Kamkoliv', 'cíl vybereš v aplikaci', { kdy: Mon, kdySub: 'nejbližší, dny doladíš v aplikaci' })}
</div></div>

<section class="sec" aria-labelledby="h-tep"><div class="wrap">
<div class="op"><h2 id="h-tep">Kam v${NB}${v} za teplem</h2>
<div><p class="odp">${count}.</p><p class="pod">${vlna(`U každé země letiště, kde je v ${v} přes den nejtepleji, ale ne přes 33${NB}°C.`)}</p></div>
<div class="side"><p><b>Ceny letenek tu neukazuji</b> – rychle stárnou. Najdu je v${NB}aplikaci.</p></div></div>
<nav class="filtr mes" aria-label="Kam v jiném měsíci"><div class="chips">${chips}</div></nav>
<table class="tab tep" style="--mm:${+mmPx.toFixed(3)}px"><caption class="sr">Teplé země v${NB}${v}: teplota přes den, srážky za měsíc, doklad pro občany Česka, odhad přímého letu z Prahy a ceny na místě</caption>
<thead><tr><th><span class="sr">Vlajka</span></th><th>Kam</th><th class="on">Přes den ↓</th><th>Srážky za měsíc</th><th>Doklad</th><th>Let z Prahy</th><th>Ceny na místě</th><th><span class="sr">Otevřít</span></th></tr></thead>
<tbody>
${tr}
</tbody></table>
${heat.length ? `<p class="hor"><b>Horko přes 33${NB}°C</b> na všech letištích ${heat.length > 1 ? 'těchto zemí' : 'země'}: ${list(heat)}.</p>\n` : ''}<p class="src">${vlna(`Podnebí: ${src}. Dlouhodobý průměr, ne předpověď. Doklad pro občany Česka: MZV ČR, stav ${+mo}/${y}. Let je odhad pro přímý let podle vzdálenosti z Prahy, ne jízdní řád. Ceny na místě: cenová hladina 1–5, Česko ${cz.cost} z 5.`)}</p>
</div></section>`;

  return pageShell({ rel, title, desc, base, main, ld });
}

// Nadpis podle nejdelšího slova (to se nezalomí): 10–12 znaků menší, delší ještě menší – víceslovný název se zalomí sám
const longest = (name) => Math.max(...name.split(/\s+/).map((w) => w.length));
const h1Class = (name) => { const n = longest(name); return n > 12 ? ' class="s"' : n >= 10 ? ' class="m"' : ''; };
// stránka země: --n = délka nejdelšího slova, podle ní se nadpis na úzkém telefonu zmenší, aby se vešel vedle okénka s fotkou
const h1Attr = (name) => `${h1Class(name)} style="--n:${longest(name)}"`;

// Ikony Letsi (public/vendor/letsi/ikony) vložené, aby měly barvu textu kolem
const ICO = {
  lupa: '<svg class="ico" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3.9 10.5A6.6 6.6 0 1 0 17.1 10.5A6.6 6.6 0 1 0 3.9 10.5Z"/><path d="M15.3 15.3L20.6 20.6"/></svg>',
  info: '<svg class="ico" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3.25 12A8.75 8.75 0 1 0 20.75 12A8.75 8.75 0 1 0 3.25 12Z"/><path d="M12 11L12 16.5"/><path d="M10.7 7.75A1.3 1.3 0 1 0 13.3 7.75A1.3 1.3 0 1 0 10.7 7.75Z" fill="currentColor" stroke="none"/></svg>',
  autobus: '<svg class="ico" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5.3 17L4.15 17C3.41 17 3 16.59 3 15.85L3 8C3 6.08 4.08 5 6 5L18 5C19.92 5 21 6.08 21 8L21 15.85C21 16.59 20.59 17 19.85 17L18.7 17"/><path d="M9.7 17L14.3 17"/><path d="M3 10L21 10"/><path d="M16 5L16 10"/><path d="M5.3 17A2.2 2.2 0 1 0 9.7 17A2.2 2.2 0 1 0 5.3 17Z"/><path d="M14.3 17A2.2 2.2 0 1 0 18.7 17A2.2 2.2 0 1 0 14.3 17Z"/></svg>',
  vlak: '<svg class="ico" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9.2 3L14.8 3C17.49 3 19 4.51 19 7.2L19 12.8C19 15.49 17.49 17 14.8 17L9.2 17C6.51 17 5 15.49 5 12.8L5 7.2C5 4.51 6.51 3 9.2 3Z"/><path d="M5 10L19 10"/><path d="M10.65 13.5A1.35 1.35 0 1 0 13.35 13.5A1.35 1.35 0 1 0 10.65 13.5Z" fill="currentColor" stroke="none"/><path d="M8.5 17L6.5 21"/><path d="M15.5 17L17.5 21"/></svg>',
  let: '<svg class="ico" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18.61 4.33L17.84 4.36C17.6 4.36 17.46 4.42 17.29 4.59L14.67 7.21C14.48 7.41 14.31 7.47 14.03 7.44L6.13 6.7C5.86 6.68 5.69 6.74 5.49 6.93L5.04 7.38C4.66 7.77 4.77 8.26 5.28 8.44L10.11 10.16C10.75 10.39 10.88 11 10.4 11.48L8.3 13.59C8.08 13.8 7.88 13.86 7.58 13.81L5.39 13.39C5.16 13.34 5.01 13.39 4.85 13.55L4.54 13.86C4.23 14.17 4.26 14.55 4.63 14.79L6.52 16.03C6.56 16.06 6.58 16.07 6.61 16.11L7.89 17.39C7.93 17.42 7.94 17.44 7.97 17.48L9.21 19.37C9.45 19.74 9.83 19.77 10.14 19.46L10.45 19.15C10.61 18.99 10.66 18.84 10.61 18.61L10.19 16.42C10.14 16.12 10.2 15.92 10.41 15.7L12.52 13.6C13 13.12 13.61 13.25 13.84 13.89L15.56 18.72C15.74 19.23 16.23 19.34 16.62 18.96L17.07 18.51C17.26 18.31 17.32 18.14 17.3 17.87L16.56 9.97C16.53 9.69 16.59 9.52 16.79 9.33L19.41 6.71C19.58 6.54 19.64 6.4 19.64 6.16L19.67 5.39C19.69 4.71 19.29 4.31 18.61 4.33Z"/></svg>',
  auto: '<svg class="ico" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5.3 17L4.15 17C3.41 17 3 16.59 3 15.85L3 13.36C3 12.76 3.25 12.41 3.81 12.22L5.76 11.55C6.09 11.44 6.26 11.3 6.42 10.99L8.2 7.73C8.49 7.21 8.84 7 9.43 7L14.57 7C15.16 7 15.51 7.21 15.8 7.73L17.58 10.99C17.74 11.3 17.91 11.44 18.24 11.55L20.19 12.22C20.75 12.41 21 12.76 21 13.36L21 15.85C21 16.59 20.59 17 19.85 17L18.7 17"/><path d="M9.7 17L14.3 17"/><path d="M5.3 17A2.2 2.2 0 1 0 9.7 17A2.2 2.2 0 1 0 5.3 17Z"/><path d="M14.3 17A2.2 2.2 0 1 0 18.7 17A2.2 2.2 0 1 0 14.3 17Z"/></svg>',
  // jen „i“ bez kroužku – kroužek dělá tlačítko autora fotky (.fi summary)
  i: '<svg class="ico" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 11L12 16.5"/><path d="M10.7 7.75A1.3 1.3 0 1 0 13.3 7.75A1.3 1.3 0 1 0 10.7 7.75Z" fill="currentColor" stroke="none"/></svg>',
};
// Oči ze znaku Letsi u věty o cenách (jazyk.md §5.3): statické, zorničky míří na tlačítko Najít lety
const OKNO = 'M-2.56 -50H2.56C21.39 -50 32 -39.39 32 -20.56V20.56C32 39.39 21.39 50 2.56 50H-2.56C-21.39 50 -32 39.39 -32 20.56V-20.56C-32 -39.39 -21.39 -50 -2.56 -50Z';
const OCI = `<svg class="oci" viewBox="-120 -87 240 174" aria-hidden="true"><defs><clipPath id="okna-n"><path d="${OKNO}" transform="translate(-48 0)"/><path d="${OKNO}" transform="translate(48 0)"/></clipPath></defs><path d="M-51.36 -87H-44.64Q-21.61 -87 -5.87 -78.18Q-3.13 -76.65 0 -76.65Q3.13 -76.65 5.87 -78.18Q21.61 -87 44.64 -87H51.36Q84.28 -87 102.14 -69.14Q120 -51.28 120 -18.36V18.36Q120 51.28 102.14 69.14Q84.28 87 51.36 87L44.64 87Q21.61 87 5.87 78.18Q3.13 76.65 0 76.65Q-3.13 76.65 -5.87 78.18Q-21.61 87 -44.64 87H-51.36Q-84.28 87 -102.14 69.14Q-120 51.28 -120 18.36V-18.36Q-120 -51.28 -102.14 -69.14Q-84.28 -87 -51.36 -87Z" fill="#14161F"/><g class="hl"><path class="okno" d="${OKNO}" transform="translate(-48 0)"/><path class="okno" d="${OKNO}" transform="translate(48 0)"/><g clip-path="url(#okna-n)"><g class="zor"><circle cx="-48" r="20"/><circle cx="48" r="20"/></g></g></g></svg>`;

/**
 * Hlavička, patička a <head> každé obsahové stránky. Odkazy jen tam, kde stránka existuje: sekce aplikace za #,
 * /soukromi, /podminky, obsahové stránky. ld = JSON-LD stránky (drobečky). on = [položka hlavní nabídky, aria-current]:
 * ['Země', 'page'] na rozcestníku, ['Země', 'true'] na stránce země a ['Lety', 'true'] na trase (je v té sekci, ale
 * odkaz nevede na ni), bez něj (měsíce) nesvítí nic. live = indexace (trasy mají vlastní TRASY_LIVE). Odkaz do aplikace s vyplněním hledání (#hledat=) má rel="nofollow" – robot ho nemá procházet.
 * Patička bez věty o provizi: ta platí jen se zapnutými partnerskými odkazy (plan-faze1 §2.7).
 */
export function pageShell({ rel, title, desc, base, main, ld, on, live = LIVE }) {
  const url = `${base}${rel}`, n = esc(BRAND.name);
  const meta = (k, v, attr = 'property') => `<meta ${attr}="${k}" content="${esc(v)}">`;
  const css = `/obsah/obsah.css?v=${contentVersion(readFileSync(CSS_FILE))}`;
  const link = (href, text, follow = true, cur = '') => `<a href="${href}"${cur ? ` class="on" aria-current="${cur}"` : ''}${follow ? '' : ' rel="nofollow"'}>${text}</a>`;
  const top = (href, text, follow) => link(href, text, follow, on?.[0] === text ? on[1] : '');
  return `<!DOCTYPE html>
<html lang="cs">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light">
<meta name="theme-color" content="#F3F4F0">
${live ? '' : '<meta name="robots" content="noindex">\n'}<title>${esc(title)}</title>
${meta('description', desc, 'name')}
<link rel="canonical" href="${esc(url)}">
${meta('og:type', 'website')}
${meta('og:site_name', BRAND.name)}
${meta('og:locale', 'cs_CZ')}
${meta('og:url', url)}
${meta('og:title', title)}
${meta('og:description', desc)}
${meta('og:image', `${base}/${BRAND.image.path}`)}
${meta('og:image:width', BRAND.image.width)}
${meta('og:image:height', BRAND.image.height)}
${meta('og:image:alt', BRAND.image.alt)}
${meta('twitter:card', 'summary_large_image', 'name')}
<link rel="icon" href="/vendor/letsi/favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="${css}">
${ld ? `<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>\n` : ''}</head>
<body>
<a class="skip" href="#obsah">Přeskočit na obsah</a>
<header class="top"><div class="wrap">
<a class="logo" href="/"><img src="/vendor/letsi/letsi-logo-hlavni.svg" alt="${n}" width="113" height="25"></a>
<nav aria-label="Hlavní">${top('/#flights', 'Lety')}${top('/#hledat=-', 'Kamkoliv', false)}${top('/#recommend', 'Kdy letět')}${top('/zeme', 'Země')}</nav>
<div class="right"><a class="pill" href="/">${ICO.lupa} Hledat lety</a></div>
<a class="pill tel" href="/">${ICO.lupa} Hledat lety</a>
</div></header>
<main id="obsah">
${main}
</main>
<footer><div class="wrap"><div class="cols">
<div><a class="logo" href="/"><img src="/vendor/letsi/letsi-logo-negativ.svg" alt="${n}" width="117" height="26"></a><p class="about">Levné letenky ze všech letišť v${NB}okolí, i${NB}s${NB}cestou na letiště.</p></div>
<div><h2>Letenky</h2><ul><li>${link('/#flights', 'Lety')}</li><li>${link('/#hledat=-', 'Kamkoliv', false)}</li><li>${link('/#recommend', 'Kdy letět')}</li></ul></div>
<div><h2>Svět</h2><ul><li>${link('/zeme', 'Země')}</li><li>${link('/#map', 'Mapa')}</li><li>${link('/#explore', 'Objevuj')}</li></ul></div>
<div><h2>Moje</h2><ul><li>${link('/#dashboard', 'Přehled')}</li><li>${link('/#trip', 'Cesty')}</li></ul></div>
<div><h2>O ${n}</h2><ul><li>${link('/soukromi', 'Soukromí')}</li><li>${link('/podminky', 'Podmínky')}</li></ul></div>
</div><div class="bottom"><span>Česko · čeština · Kč</span><span>${n} letenky neprodává.</span><span>© ${n}</span></div></div></footer>
</body>
</html>
`;
}

const memo = new Map();
/**
 * GET/HEAD obsahové stránky: false = adresa není (propadne na statiku a 404). Vykreslí se jednou na adresu webu,
 * pak jen ETag z paměti. Mezipaměť 5 min v prohlížeči, den ve sdílené (začne platit až s vlastním Cloudflare před
 * serverem). X-Atlas-Build: verze, kterou žádný service worker nemá – starý by stránku jinak uložil jako aplikaci.
 * priceOf({ key, airports }) → cena trasy z mezipaměti serveru, nebo null (trasa-ceny.js; sám nic nestahuje). Stránka
 * s cenou se vykreslí pokaždé znovu, do memo nejde a sdílená mezipaměť ji nesmí držet (cena stárne, vypínač se vypne).
 */
export function serveContent(req, res, p, base, priceOf) {
  const render = PAGES.get(p);
  if (!render) return false;
  const headers = { 'Content-Type': 'text/html; charset=utf-8', 'Content-Security-Policy': CONTENT_CSP, 'X-Atlas-Build': 'obsah' };
  const rk = ROUTE_KEYS.get(p);
  const price = rk && priceOf ? priceOf({ key: rk, airports: routeOf(rk).airports }) : null;
  if (price) {
    sendGenerated(req, res, 200, routeHtml(rk, base, price), { ...headers, 'Cache-Control': 'private, no-cache' });
    return true;
  }
  const key = `${p}|${base}`;
  if (!memo.has(key)) memo.set(key, render(base));
  sendGenerated(req, res, 200, memo.get(key), { ...headers, 'Cache-Control': 'public, max-age=300, s-maxage=86400' });
  return true;
}
