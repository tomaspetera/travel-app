// Obsahové stránky webu: rozcestník /zeme, země /zeme/<slug> a měsíce /kam-v-<měsíc>. Server je vykreslí sám
// z dat repozitáře – seznam zemí a letišť data/obsah.json, podnebí climate.js, cesta z letiště arrival.js, vstup
// data/entry.json, země countries.json, zdraví a zásuvky public/data/pretrip.json – líně při prvním požadavku a drží
// v paměti. Žádný build ani soubor na disku: Render krok sestavení spolehlivě nemá.
// Výstup je deterministický (v HTML není datum vykreslení), takže po probuzení serveru vyjde stejný ETag a prohlížeč
// dostane 304. HTML nikdy do public/ – service worker hashuje každý soubor tam do verze aplikace a každá úprava stránky
// by všem ukázala „Je k dispozici nová verze“; sdílené CSS je public/obsah/obsah.css s otiskem ?v=.
// Texty jen z dat, žádné ceny letenek (ani v titulku, popisu a náhledu): modul nesmí načítat search.js, providers/,
// fares.js ani pricelevel.js (hlídá test/obsah.test.js). Na stránce je jen jízdné z letiště do centra a kurz ČNB.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { BRAND } from '../brand.js';
import { COUNTRY_BY_ISO, getAirport } from './airports.js';
import { airportClimate, sourceText } from './climate.js';
import { ARRIVAL_FX, arrivalTransfer } from './arrival.js';
import { haversineKm } from './geo.js';
import { flightMinOf } from './ground.js';
import { tzOffsetMin } from './dates.js';
import { slug } from './links.js';
import { contentVersion } from './pwa.js';
import { sendGenerated } from './seo.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const json = (rel) => JSON.parse(readFileSync(path.join(ROOT, rel), 'utf8'));
export const OBSAH = json('data/obsah.json');
export const ENTRY = json('data/entry.json');
export const PRETRIP = json('public/data/pretrip.json');
const CSS_FILE = path.join(ROOT, 'public', 'obsah', 'obsah.css');

/** Stránky jsou zatím jen pro kontrolu: noindex a mimo sitemap. Spuštění indexace (P6) je jen přepnutí na true. */
export const LIVE = false;

/** CSP: žádný skript (stránka žádný nemá), styly ze sdíleného CSS a style="--v:…" u sloupců grafu, vše z vlastního
    serveru. JSON-LD by byl datový blok, toho se script-src netýká. */
export const CONTENT_CSP = "default-src 'none'; script-src 'none'; style-src 'self' 'unsafe-inline'; img-src 'self'; font-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";

/* ---------- drobnosti ---------- */
export const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const NB = ' ';
/** Číslo česky (tisíce dělí pevná mezera, desetinná čárka). */
export const nb = (n, digits = 0) => n.toLocaleString('cs-CZ', { maximumFractionDigits: digits }).replace(/\s/g, NB);
// jednopísmenná předložka či spojka nezůstane na konci řádku (česká typografie)
const vlna = (s) => s.replace(/(^|[\s(])([aikosuvzAIKOSUVZ]) /g, `$1$2${NB}`);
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
  USD: 'Americký dolar', MXN: 'Mexické peso',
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

/* ---------- stránky ---------- */
/** Název země na stránkách: výjimka z obsah.json („Velká Británie“ místo „Spojené království“), jinak countries.json. */
export const nameOf = (cc) => OBSAH.zeme[cc].nazev || COUNTRY_BY_ISO.get(cc).cs;
/** Adresa stránky země: z názvu na stránce (vzorec slug() z links.js), výjimka slug z obsah.json. */
export const countryPath = (cc) => `/zeme/${OBSAH.zeme[cc].slug || slug(nameOf(cc))}`;
/** Adresa stránky měsíce m (1–12): /kam-v-breznu – 6. pád bez diakritiky, stejný vzorec slug() jako u zemí. */
export const monthPath = (m) => `/kam-v-${slug(MON_LOC[m - 1])}`;
// adresa → vykreslení (base = veřejná adresa webu); pořadí = rozcestník, země v pořadí obsah.json, měsíce od ledna
const PAGES = new Map([['/zeme', (base) => indexHtml(base)], ...Object.keys(OBSAH.zeme).map((cc) => [countryPath(cc), (base) => countryHtml(cc, base)]),
  ...MON.map((_, i) => [monthPath(i + 1), (base) => monthHtml(i + 1, base)])]);
/** Adresy všech obsahových stránek (pro směrování, test a později sitemap). */
export const contentPaths = () => [...PAGES.keys()];

const PRG = getAirport('PRG');
/** Letiště stránky se vším, co o něm stránka říká. Jméno z arrival.json, výjimka (mesta) z obsah.json je nesklonná. */
function airportRow(iata, cc) {
  const a = getAirport(iata), t = arrivalTransfer(iata), km = haversineKm(PRG.lat, PRG.lon, a.lat, a.lon), own = OBSAH.zeme[cc].mesta?.[iata];
  return { iata, a, t, c: airportClimate(iata), km, fly: flyMin(km), city: own || t.city, gen: own || t.gen || t.city };
}
/** Letiště země v pořadí z obsah.json a nejbližší z nich (to je v pásu, v rozcestníku i v popisu). */
const rowsOf = (cc) => OBSAH.zeme[cc].letiste.map((i) => airportRow(i, cc));
const nearest = (rows) => rows.reduce((a, b) => (b.km < a.km ? b : a));
// hlavní město: countries.json má český tvar jen tam, kde se liší od anglického (stejně čte aplikace, app.js)
const capOf = (c) => c.capCs || c.cap;
/** Doporučené měsíce jako úseky v pořadí sezóny: [5,6,9,10] → „květen–červen, září–říjen“, přes Nový rok
    [10,11,12,1,2,3,4] → „říjen–duben“. Úsek začíná měsícem, před kterým doporučený není. */
export function monthRanges(ms) {
  const has = new Set(ms), next = (m) => (m % 12) + 1;
  return ms.filter((m) => !has.has(((m + 10) % 12) + 1)).map((m) => {
    let end = m;
    while (has.has(next(end)) && next(end) !== m) end = next(end);
    return end === m ? MON[m - 1] : `${MON[m - 1]}–${MON[end - 1]}`;
  }).join(', ');
}
// doklad jedním slovem pro tabulku zemí (jako v aplikaci: občanka, pas, pas + ETA…)
const docShort = (k) => (k.key === 'op' ? 'občanka' : k.key === 'free' ? 'pas' : `pas + ${k.label}`);
const kindOf = (cc) => entryKind(ENTRY.countries.find((x) => x.iso2 === cc));
// názvy měsíců ve větě jako odkazy na stránky měsíců („květen, červen…“, „říjen až duben“ – „až“ ani „a“ měsíc není)
const monthLinks = (txt) => txt.replace(/\p{L}+/gu, (w) => (MON.includes(w) ? `<a href="${monthPath(MON.indexOf(w) + 1)}">${w}</a>` : w));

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
  const txt = (a) => `${a.map((m) => (m ? hoursTxt(m) : '0')).join(' / ')}${NB}h`;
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
<div class="kl3t"><table><caption><span aria-hidden="true">Přes den °C · srážky za měsíc</span><span class="sr">${esc(name)} po měsících: průměrná teplota přes den a srážky za měsíc u letišť ${list(rows.map((r) => esc(r.city)))}. Doporučené měsíce jsou zvýrazněné.</span></caption>
<thead><tr><th>Měsíc</th>${head}</tr></thead><tbody>
${body}
</tbody></table></div>
<div class="legend" aria-hidden="true"><span><i class="p"></i>doporučený měsíc</span><span><i></i>přes den, °C</span><span><i class="r"></i>srážky za měsíc, mm</span></div>
<p class="src">${vlna(src)}. Dlouhodobý průměr, ne předpověď.</p>`;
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
  const entry = ENTRY.countries.find((x) => x.iso2 === cc), kind = entryKind(entry);
  const rows = rowsOf(cc);
  const near = nearest(rows);
  const far = rows.reduce((a, b) => (b.km > a.km ? b : a));
  const months = new Set(c.months);
  // 5 a víc měsíců (Egypt, Thajsko, Mexiko, Maledivy) je úsek přes zimu: „říjen až duben“ místo výčtu sedmi měsíců
  const long = c.months.length > 4;
  const monthsTxt = long ? monthRanges(c.months).replace(/–/g, ' až ') : list(c.months.map((m) => MON[m - 1]));
  const monthsWhen = long ? monthsTxt : `v${NB}${list(c.months.map((m) => MON_LOC[m - 1]))}`;
  const goodHi = rows.flatMap((r) => c.months.map((m) => r.c.hi[m - 1])); // přes den v doporučených měsících
  const lo = Math.min(...goodHi), hi = Math.max(...goodHi);
  // pod nulou „−5 až 23“ – „−5–23“ se čte jako minus až minus
  const hiRange = lo === hi ? int(lo) : `${int(lo)}${lo < 0 ? ' až ' : '–'}${int(hi)}`;
  // stejně daleko (Brusel a Charleroi, 697 km) → jedno číslo, ne „697–697 km“
  const kmRange = Math.round(near.km) !== Math.round(far.km) ? `${nb(Math.round(near.km))}–${kmTxt(far.km)}` : kmTxt(near.km);
  const flyRange = rows.length > 1 && near.fly !== far.fly ? `${dur(near.fly)} až ${dur(far.fly)}` : dur(near.fly);
  const cities = list(rows.map((r) => r.city));

  const title = `${name} – kdy letět, vstup a letiště | ${BRAND.name}`;
  // úvodní věta z čísel stránky; přes 155 znaků (Google víc neukáže) nejdřív bez odhadu letu – věta o měsících je
  // pro hledajícího užitečnější –, a teprve když ani to nestačí, bez měsíců
  const where = `${cities} ${rows.length > 1 ? 'jsou' : 'je'} ${kmRange} od Prahy`, intro = `${where}, přímý let by trval asi ${flyRange}.`;
  const desc = [`${intro} Nejhezčí bývá ${monthsTxt}.`, `${where}. Nejhezčí bývá ${monthsTxt}.`, intro].find((d) => d.length <= 155) || intro;

  const [shiftV, shiftDt] = shiftFact(rows);
  // co je potřeba vedle pasu: „vízum na hranici“ se do pásu na telefonu nevejde (Egypt, Maledivy) – kde se vyřizuje,
  // říká popisek; v otázce je to krátký verdikt před poznámkou MZV (štítek režimu by poznámku jen opakoval)
  const need = kind.key === 'free' ? '' : ['voa', 'visa'].includes(kind.key) ? 'vízum' : kind.label;
  const doc = kind.key === 'op' ? ['občanka', entry.visa === 'eu' ? 'stačí, volný pohyb osob' : 'stačí, bez víza'] : [need || 'pas', DOC_DT[kind.key]];
  const facts = [
    [kmTxt(near.km), `z Prahy do ${near.gen}${rows.length > 1 ? ', nejblíž' : ''}`],
    [`~${dur(near.fly)}`, `odhad přímého letu do ${near.gen}`],
    [shiftV, shiftDt],
    doc,
  ];

  const hot = extreme(rows, 'hi', 1), cold = extreme(rows, 'hi', -1), wet = extreme(rows, 'p', 1), dry = extreme(rows, 'p', -1);
  // 0 mm je dlouhodobý průměr zaokrouhlený dolů, ne „nikdy“ – proto „skoro neprší“ a ne výčet „nejméně v 8 měsících“
  const side = [
    `<b>Nejtepleji v ${hot.when}: ${esc(hot.r.city)}${NB}${int(hot.v)}${NB}°C.</b> Nejchladněji v ${cold.when}: ${esc(cold.r.city)}${NB}${int(cold.v)}${NB}°C.`,
    `<b>Nejvíc prší v ${wet.when}: ${esc(wet.r.city)}${NB}${wet.v}${NB}mm.</b> ${dry.v ? `Nejméně v ${dry.when}: ${esc(dry.r.city)}${NB}${dry.v}${NB}mm.` : `V${NB}${dry.when} skoro neprší (${esc(dry.r.city)}${NB}0${NB}mm).`}`,
  ];

  const fx = ARRIVAL_FX.czk;
  const cur = (code, x) => `${fare(x)}${NB}${SYM[code] || code}`;
  const airportsTable = rows.map((r) => {
    const sub = [r.iata, r.city === capOf(c) ? 'hlavní město' : (/\(([^)]+)\)/.exec(r.a.cityCs) || [])[1] || (r.a.cityCs !== r.city ? r.a.cityCs : '')].filter(Boolean).join(' · ');
    const czk = fx[r.t.cur] ? ` (~${nb(Math.round(r.t.fare * fx[r.t.cur]))}${NB}Kč)` : '';
    return `<tr><td class="cil"><span class="mn">${esc(r.city)}</span><span class="s">${esc(sub)}</span></td>
<td class="km"><b class="num">${kmTxt(r.km)}</b><span class="s">odhad přímého letu ~${dur(r.fly)}</span></td>
<td class="cen">${esc(vlna(r.t.how))}<span class="s num">~${r.t.min}${NB}min · ${r.t.from ? 'od ' : ''}${cur(r.t.cur, r.t.fare)}${czk}</span></td>
<td class="hl r"><a class="go row" href="/#hledat=PRG-${r.iata}" rel="nofollow">Hledat Praha → ${esc(r.city)}</a></td></tr>`;
  }).join('\n');
  const dates = [...new Set(rows.map((r) => r.t.date))].sort();
  // nadpis sekce odpovídá na její téma (cesta do centra); nejbližší letiště už je v pásu nahoře
  const mins = rows.map((r) => r.t.min), minRange = Math.min(...mins) === Math.max(...mins) ? `${mins[0]}` : `${Math.min(...mins)}–${Math.max(...mins)}`;
  const sec = rows.filter((r) => r.t.sec).map((r) => esc(r.city));
  // tři a víc dní ověření (Turecko) jako rozpětí od prvního do posledního
  const checked = dates.length > 1 ? `${dmy(dates[0])} – ${dmy(dates.at(-1))}` : dmy(dates[0]);
  const fxDays = [...new Set(rows.filter((r) => fx[r.t.cur]).map((r) => dmy(fxDate(r.t.cur))))];
  const fareSrc = `Jízdné ověřeno ${checked} u${NB}dopravců${sec.length ? ` (${list(sec)} podle sekundárního zdroje)` : ''}${fxDays.length ? `, kurz ČNB ${list(fxDays)}` : ''}.`;

  // Na místě: šest polí jen z dat. Kurz s datem ČNB z arrival.json – živý kurz by měnil HTML i ETag.
  const rate = fx[c.cur];
  const unit = rate && rate < 1 ? 100 : 1;
  const plug = PRETRIP.plugs[cc], plugT = plug.t.split(',');
  const fit = plugT.some((t) => t === 'E' || t === 'F') ? 'ok' : plugT.includes('C') ? 'part' : 'no';
  const contract = PRETRIP.health.contract[cc];
  const cz = COUNTRY_BY_ISO.get('CZ');
  const cells = [
    ['Měna', CUR_CS[c.cur], rate ? `${unit}${NB}${SYM[c.cur] || c.cur}${NB}=${NB}${nb(rate * unit, 3)}${NB}Kč (ČNB${NB}${dmy(fxDate(c.cur))})` : ''],
    ['Ceny na místě', `${c.cost}${NB}z${NB}5`, `cenová hladina, Česko ${cz.cost}${NB}z${NB}5`],
    ['Bezpečnost', `${c.safety}${NB}z${NB}5`, `hodnocení ${esc(BRAND.name)} podle MZV${NB}ČR k${NB}${dmy(OBSAH.safetyChecked)}${c.safety <= 3 && c.geo ? `. ${esc(c.geo)}` : ''}`],
    PRETRIP.health.ehic.includes(cc) ? ['Zdravotní péče', 'Platí kartička pojišťovny', 'evropský průkaz EHIC']
      : contract ? ['Zdravotní péče', 'Jen nutná péče', esc(contract)] : ['Zdravotní péče', 'Kartička neplatí', 'sjednej si cestovní pojištění'],
    // nařízení EU o roamingu platí v celém EHP, jinde ceník operátora
    PRETRIP.eea.includes(cc) ? ['Volání a data', 'Jako doma', 'roaming v EU a EHP bez příplatku'] : ['Volání a data', 'Podle operátora', 'mimo EU a EHP se roaming platí zvlášť'],
    // stejné pravidlo jako pretrip.js plugOf(): české zástrčky pasují do E i F, plochá europlug i do C
    ['Zásuvky', fit === 'ok' ? 'Jako doma' : fit === 'part' ? 'Jen ploché zástrčky' : 'Potřebuješ adaptér', `typ ${esc(plugT.join(', '))} · ${esc(plug.v)}${NB}V${fit === 'ok' ? ', české zástrčky pasují' : ''}`],
  ];

  // Otázky jen z faktů stránky (bez FAQPage JSON-LD); A, nebo B jen u víc letišť
  const cap = rows.find((r) => r.city === capOf(c)) || rows[0];
  const faq = [
    [`Kdy letět ${z.kam}?`, `Nejhezčí bývá ${monthsWhen}, přes den ${hiRange}${NB}°C. Nejtepleji je v${NB}${hot.when}: ${esc(hot.r.city)}${NB}${int(hot.v)}${NB}°C.`],
    kind.key === 'op' ? [`Potřebuju ${z.kam} pas?`, `Ne, stačí občanka. ${esc(entry.notes)}`] : [`Jaký doklad potřebuju ${z.kam}?`, `Cestovní pas${need ? ` a${NB}${esc(need)}` : ''}. ${esc(entry.notes)}`],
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
  faq.push([`Jak se dostanu z letiště do ${cap.gen}?`, `${esc(cap.t.how[0].toUpperCase() + cap.t.how.slice(1))}, asi ${cap.t.min} minut, jízdné ${cap.t.from ? 'od ' : ''}${cur(cap.t.cur, cap.t.fare)}.`]);

  const [crumbNav, ld] = crumbs([[BRAND.name, '/'], ['Země', '/zeme'], [name, rel, flagOf(cc)]], base);
  const sim = similar(cc);
  const main = `<div class="band"><div class="wrap">
${crumbNav}
<div class="rh">
<div class="rt"><h1${h1Class(name)}>${esc(name)}</h1></div>
<dl class="fk">
${facts.map(([v, dt]) => `<div><dt>${vlna(esc(dt))}</dt><dd class="num">${esc(v)}</dd></div>`).join('\n')}
</dl>
</div>
${searchBar(`-${cc}`, `Hledat lety ${esc(z.kam)} v aplikaci ${esc(BRAND.name)}`, esc(name), cityList(rows))}
<p class="stamp">${ICO.info}<span><b>Vstup ${esc(z.kam)}:</b> ${vlna(esc(entry.notes))} ${entrySource(entry)}</span></p>
</div></div>

<section class="sec" aria-labelledby="h-kdy"><div class="wrap">
<div class="op"><h2 id="h-kdy">Kdy letět ${esc(z.kam)}</h2>
<div><p class="odp">Nejhezčí je ${monthLinks(monthsTxt)}.</p><p class="pod">Přes den ${hiRange}${NB}°C.</p></div>
<div class="side">${side.map((p) => `<p>${vlna(p)}</p>`).join('')}</div></div>
${climate(rows, months, name)}
</div></section>

<section class="sec" aria-labelledby="h-kam"><div class="wrap">
<div class="op"><h2 id="h-kam">Letiště a cesta do centra</h2>
<div><p class="odp">Z${NB}letiště do centra za ${minRange}${NB}min.</p><p class="pod">${vlna(`Přímý let by trval asi ${flyRange}, odhad podle vzdálenosti z Prahy.`)}</p></div>
<div class="side"><p><b>Ceny letenek tu neukazuju</b> – rychle stárnou. Najdu je v${NB}aplikaci.</p></div></div>
<table class="tab let3"><thead><tr><th>Letiště</th><th>Z Prahy</th><th>Z letiště do centra</th><th><span class="sr">Hledat</span></th></tr></thead><tbody>
${airportsTable}
</tbody></table>
<p class="src">${fareSrc}</p>
</div></section>

<section class="sec b" aria-labelledby="h-misto"><div class="wrap">
<div class="op b"><h2 id="h-misto">Na místě</h2></div>
<dl class="fakta">
${cells.map(([dt, v, d]) => `<div><dt>${dt}</dt><dd><b>${esc(v)}</b>${d ? `<span>${vlna(d)}</span>` : ''}</dd></div>`).join('\n')}
</dl>
</div></section>

<section class="sec b" aria-labelledby="h-faq"><div class="wrap two">
<div><div class="op b"><h2 id="h-faq">Časté otázky</h2></div>
<div class="faq">
${faq.map(([q, a], i) => `<details${i ? '' : ' open'}><summary>${esc(q)}<i aria-hidden="true"></i></summary><p>${vlna(a)}</p></details>`).join('\n')}
</div></div>${sim.length ? `
<nav class="rel" aria-labelledby="h-podobne"><div class="op b"><h2 id="h-podobne">Podobné země</h2></div>
<div><ul>
${sim.map((x) => { const d = COUNTRY_BY_ISO.get(x); return `<li><a href="${countryPath(x)}"><span><span class="rn"><span class="flag" aria-hidden="true">${flagOf(x)}</span>${esc(nameOf(x))}</span><span class="rz">${vlna(`${monthRanges(d.months)} · ceny na místě ${d.cost}${NB}z${NB}5`)}</span></span></a></li>`; }).join('\n')}
</ul></div></nav>` : `
<nav class="rel" aria-labelledby="h-dalsi"><div class="op b"><h2 id="h-dalsi">Další země</h2></div>
<div><ul class="txt"><li><a href="/zeme">Všechny země od A do Z <span>${Object.keys(OBSAH.zeme).length}${NB}zemí</span></a></li></ul></div></nav>`}
</div></section>`;

  return pageShell({ rel, title, desc, base, main, ld, zeme: 'true' });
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

// Hledání v pásu: jeden odkaz do aplikace (#hledat=…, nofollow), políčka jsou jen popisky
const searchBar = (hash, aria, kam, kamSub, kdy = 'Kdykoliv', kdySub = 'termín doladíš v aplikaci') => `<a class="search s3" href="/#hledat=${hash}" rel="nofollow" aria-label="${aria}">
<span class="f"><span class="lbl">Odkud</span><span class="v">Z tvého domova</span><span class="s">vybereš v aplikaci</span></span>
<span class="f"><span class="lbl">Kam</span><span class="v">${kam}</span><span class="s">${kamSub}</span></span>
<span class="f"><span class="lbl">Kdy</span><span class="v">${kdy}</span><span class="s">${kdySub}</span></span>
<span class="b"><span class="btn">${ICO.lupa} Najít lety</span></span>
</a>`;

/** Rozcestník /zeme → HTML: tabulka všech zemí (nejhezčí měsíce, doklad, odhad letu k nejbližšímu letišti). */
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
  const tr = all.map((x) => `<tr><td class="fl"><span class="flag" aria-hidden="true">${flagOf(x.cc)}</span></td><td class="cil"><a class="row" href="${countryPath(x.cc)}">${esc(x.name)}</a><span class="s">${cityList(x.rows)}</span></td><td class="mes"><span class="k">Nejhezčí: </span>${monthRanges(x.c.months)}</td><td class="dok"><span class="k">Doklad: </span>${esc(docShort(x.kind))}</td><td class="let num">~${dur(x.near.fly)}<span class="s">do ${esc(x.near.gen)}</span></td><td class="gac r"><span class="ga" aria-hidden="true"></span></td></tr>`).join('\n');

  const main = `<div class="band"><div class="wrap">
${crumbNav}
<div class="rh">
<div class="rt"><h1>Země</h1></div>
<dl class="fk">
${facts.map(([v, dt]) => `<div><dt>${vlna(esc(dt))}</dt><dd class="num">${esc(v)}</dd></div>`).join('\n')}
</dl>
</div>
${searchBar('-', `Hledat lety kamkoliv v aplikaci ${n}`, 'Kamkoliv', 'cíl vybereš v aplikaci')}
</div></div>

<section class="sec" aria-labelledby="h-zeme"><div class="wrap">
<div class="op"><h2 id="h-zeme">Země od A do Z</h2>
<div><p class="odp">S${NB}občankou do ${op} z${NB}${all.length} zemí.</p><p class="pod">${vlna('Kdy je kde nejhezčí, jaký doklad potřebuješ a jak dlouho by trval přímý let z Prahy.')}</p></div>
<div class="side"><p><b>Ceny letenek tu neukazuju</b> – rychle stárnou. Najdu je v${NB}aplikaci.</p></div></div>
<table class="tab zem"><caption class="sr">Země: nejhezčí měsíce, doklad pro občany Česka a odhad přímého letu z Prahy k nejbližšímu letišti</caption>
<thead><tr><th><span class="sr">Vlajka</span></th><th class="on">Země</th><th>Nejhezčí</th><th>Doklad</th><th>Let z Prahy</th><th><span class="sr">Otevřít</span></th></tr></thead>
<tbody>
${tr}
</tbody></table>
<p class="src">${vlna(`Doklad pro občany Česka: MZV ČR, stav ${+m}/${y}. Let je odhad pro přímý let podle vzdálenosti z Prahy k nejbližšímu letišti, ne jízdní řád. Na stránce každé země je podnebí po měsících, letiště a cesta do centra.`)}</p>
</div></section>`;

  return pageShell({ rel, title, desc, base, main, ld, zeme: 'page' });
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
  // stačí-li občanka ve všech nejteplejších (srpen: Řecko, Španělsko, Kypr), řekne to první fakt a třetí ukáže další
  // teplo s občankou – „nejtepleji s občankou“ by jen zopakovalo první fakt
  const allOp = tie.every(isOp), opRest = allOp ? ops.filter((x) => x.hi < top.hi) : ops, opTop = same(opRest, opRest[0]?.hi);
  // při shodě teplot všechny země (jedna by vypadala tepleji než ostatní), jinak země a město; za spojovníkem
  // ve jménu nezalomit (Šarm aš-Šajch)
  const who = (a) => (a.length > 1 ? list(a.map((x) => nameOf(x.cc))) : `${nameOf(a[0].cc)}, ${a[0].r.city.replace(/-/g, '-\u2060')}`);
  const at = (a) => (a.length > 1 ? `${list(a.map((x) => nameOf(x.cc)))} (${a[0].hi}${NB}°C)` : `${nameOf(a[0].cc)} (${a[0].r.city} ${a[0].hi}${NB}°C)`);
  // „zemí“ a „má“ platí od pěti – méně řádků zastaví test (každý měsíc má aspoň 5)
  const count = `${rows.length} zemí z${NB}${all} má v${NB}${v} přes den 20–33${NB}°C`;
  const best = `Nejtepleji ${at(tie)}${allOp ? ', stačí občanka' : ops.length ? `, s${NB}občankou ${at(same(ops, ops[0].hi))}` : ''}.`;
  const title = `Kam v ${v} – teplé země, doklad a let z Prahy | ${BRAND.name}`;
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
  const tr = rows.map((x, i) => { const p = x.r.c.p[m - 1]; return `<tr><td class="fl"><span class="flag" aria-hidden="true">${flagOf(x.cc)}</span></td><td class="cil"><a class="row" href="${countryPath(x.cc)}">${esc(nameOf(x.cc))}</a><span class="s">${esc(x.r.city)}</span></td><td class="tep"><b class="big num${i || !ans ? '' : ' ans'}">${x.hi}${NB}°C</b></td><td class="srz"><span class="k">srážky </span><span class="rain" style="--v:${p}"><i></i>${p}${NB}mm</span></td><td class="dok"><span class="k">doklad </span>${esc(docShort(kindOf(x.cc)))}</td><td class="let num"><span class="k">let </span>~${dur(x.r.fly)}</td><td class="cen"><span class="k">ceny na místě </span>${x.c.cost}${NB}z${NB}5</td><td class="gac r"><span class="ga" aria-hidden="true"></span></td></tr>`; }).join('\n');
  const heat = hot.map((x) => `<a href="${countryPath(x.cc)}">${esc(nameOf(x.cc))}</a> (${esc(x.r.city)} ${x.hi}${NB}°C)`);
  // zdroj podnebí jen jmenovitě u odhadu NASA (jeho výhrada o pobřeží se týká konkrétních míst), stanice souhrnně
  const used = [...rows, ...hot].map((x) => x.r), srcs = ['wmo', 'ghcn', 'manual', 'nasa'].filter((s) => used.some((r) => r.c.src === s));
  const src = srcs.map((s, i) => (s === 'nasa' ? `${list(used.filter((r) => r.c.src === s).map((r) => esc(r.city)))}: ${esc(sourceText(s))}` : esc(i ? sourceText(s).replace('meteostanice u letiště – ', '') : sourceText(s)))).join('; ');

  const main = `<div class="band"><div class="wrap">
${crumbNav}
<div class="rh">
<div class="rt"><h1>Kam v${NB}${v}</h1></div>
<dl class="fk">
${facts.map(([val, dt]) => `<div><dt>${vlna(esc(dt))}</dt><dd class="num">${esc(val)}</dd></div>`).join('\n')}
</dl>
</div>
${searchBar(`--${mm}`, `Hledat lety kamkoliv v ${v} v aplikaci ${esc(BRAND.name)}`, 'Kamkoliv', 'cíl vybereš v aplikaci', Mon, 'nejbližší, dny doladíš v aplikaci')}
</div></div>

<section class="sec" aria-labelledby="h-tep"><div class="wrap">
<div class="op"><h2 id="h-tep">Kam v${NB}${v} za teplem</h2>
<div><p class="odp">${count}.</p><p class="pod">${vlna(`U každé země letiště, kde je v ${v} přes den nejtepleji, ale ne přes 33${NB}°C.`)}</p></div>
<div class="side"><p><b>Ceny letenek tu neukazuju</b> – rychle stárnou. Najdu je v${NB}aplikaci.</p></div></div>
<nav class="filtr mes" aria-label="Kam v jiném měsíci"><div class="chips">${chips}</div></nav>
<table class="tab tep"><caption class="sr">Teplé země v${NB}${v}: teplota přes den, srážky za měsíc, doklad pro občany Česka, odhad přímého letu z Prahy a ceny na místě</caption>
<thead><tr><th><span class="sr">Vlajka</span></th><th>Kam</th><th class="on">Přes den ↓</th><th>Srážky za měsíc</th><th>Doklad</th><th>Let z Prahy</th><th>Ceny na místě</th><th><span class="sr">Otevřít</span></th></tr></thead>
<tbody>
${tr}
</tbody></table>
${heat.length ? `<p class="hor"><b>Horko přes 33${NB}°C</b> na všech letištích ${heat.length > 1 ? 'těchto zemí' : 'země'}: ${list(heat)}.</p>\n` : ''}<p class="src">${vlna(`Podnebí: ${src}. Dlouhodobý průměr, ne předpověď. Doklad pro občany Česka: MZV ČR, stav ${+mo}/${y}. Let je odhad pro přímý let podle vzdálenosti z Prahy, ne jízdní řád. Ceny na místě: cenová hladina 1–5, Česko ${cz.cost} z 5.`)}</p>
</div></section>`;

  return pageShell({ rel, title, desc, base, main, ld });
}

// Nadpis podle nejdelšího slova (to se nezalomí): 10–12 znaků menší, delší ještě menší – víceslovný název se zalomí sám
const h1Class = (name) => { const n = Math.max(...name.split(/\s+/).map((w) => w.length)); return n > 12 ? ' class="s"' : n >= 10 ? ' class="m"' : ''; };

// Ikony Letsi (public/vendor/letsi/ikony) vložené, aby měly barvu textu kolem
const ICO = {
  lupa: '<svg class="ico" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3.9 10.5A6.6 6.6 0 1 0 17.1 10.5A6.6 6.6 0 1 0 3.9 10.5Z"/><path d="M15.3 15.3L20.6 20.6"/></svg>',
  info: '<svg class="ico" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3.25 12A8.75 8.75 0 1 0 20.75 12A8.75 8.75 0 1 0 3.25 12Z"/><path d="M12 11L12 16.5"/><path d="M10.7 7.75A1.3 1.3 0 1 0 13.3 7.75A1.3 1.3 0 1 0 10.7 7.75Z" fill="currentColor" stroke="none"/></svg>',
};

/**
 * Hlavička, patička a <head> každé obsahové stránky. Odkazy jen tam, kde stránka existuje: sekce aplikace za #,
 * /soukromi, /podminky, obsahové stránky. ld = JSON-LD stránky (drobečky). zeme = aria-current položky Země:
 * 'page' na rozcestníku, 'true' na stránce země (je v té sekci, ale odkaz nevede na ni), bez něj (měsíce) nesvítí. Odkaz do aplikace s vyplněním hledání (#hledat=) má rel="nofollow" – robot ho nemá procházet.
 * Patička bez věty o provizi: ta platí jen se zapnutými partnerskými odkazy (plan-faze1 §2.7).
 */
export function pageShell({ rel, title, desc, base, main, ld, zeme }) {
  const url = `${base}${rel}`, n = esc(BRAND.name);
  const meta = (k, v, attr = 'property') => `<meta ${attr}="${k}" content="${esc(v)}">`;
  const css = `/obsah/obsah.css?v=${contentVersion(readFileSync(CSS_FILE))}`;
  const link = (href, text, follow = true) => `<a href="${href}"${follow ? '' : ' rel="nofollow"'}>${text}</a>`;
  return `<!DOCTYPE html>
<html lang="cs">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light">
<meta name="theme-color" content="#F3F4F0">
${LIVE ? '' : '<meta name="robots" content="noindex">\n'}<title>${esc(title)}</title>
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
<nav aria-label="Hlavní">${link('/#flights', 'Lety')}${link('/#hledat=-', 'Kamkoliv', false)}${link('/#recommend', 'Kdy letět')}<a href="/zeme"${zeme ? ` class="on" aria-current="${zeme}"` : ''}>Země</a></nav>
<div class="right"><a class="pill" href="/">Otevřít ${n}</a></div>
<a class="pill tel" href="/">Otevřít ${n}</a>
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
 */
export function serveContent(req, res, p, base) {
  const render = PAGES.get(p);
  if (!render) return false;
  const key = `${p}|${base}`;
  if (!memo.has(key)) memo.set(key, render(base));
  sendGenerated(req, res, 200, memo.get(key), {
    'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'public, max-age=300, s-maxage=86400',
    'Content-Security-Policy': CONTENT_CSP, 'X-Atlas-Build': 'obsah',
  });
  return true;
}
