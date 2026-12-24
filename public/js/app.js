/* ATLAS – jádro aplikace: navigace, přehled, mapa, země, cesty (Moje cesty), doporučení.
   Vyhledávání letů je v flights.js. */

/* ================= HELPERS ================= */
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
/* Omezit pohyb (nastavení systému): plynulé rolování z kódu (behavior: 'smooth' – asi 50 míst: nahoru, k výsledku, k poli)
   skočí rovnou na místo. CSS prefers-reduced-motion na rolování z JS nedosáhne; jedno místo místo úprav každého volání. */
function calmScroll(w, proto) {
  const mq = w.matchMedia ? w.matchMedia('(prefers-reduced-motion: reduce)') : null;
  if (!mq) return;
  const calm = o => (mq.matches && o && typeof o === 'object' && o.behavior === 'smooth' ? { ...o, behavior: 'auto' } : o);
  for (const [obj, names] of [[w, ['scrollTo', 'scrollBy', 'scroll']], [proto, ['scrollIntoView', 'scrollTo', 'scrollBy', 'scroll']]]) {
    for (const k of names) {
      const f = obj[k];
      if (typeof f === 'function') obj[k] = function (o, ...rest) { return f.call(this, calm(o), ...rest); };
    }
  }
}
calmScroll(window, Element.prototype);
const norm = s => (s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim();
const flag = iso => iso && iso.length === 2 ? String.fromCodePoint(...[...iso.toUpperCase()].map(c => 0x1F1E6 + c.charCodeAt(0) - 65)) : '🏳️';
const enc = encodeURIComponent;
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// Do odkazů jen http(s) – sdílený odkaz na cestu nebo odpověď API nesmí podstrčit javascript: apod.
const safeUrl = u => /^https?:\/\//i.test(String(u ?? '').trim()) ? String(u).trim() : '#';
// URL do CSS url('…') – uvozovky a závorky zakódovat, aby nešlo vyskočit z hodnoty.
const cssUrl = u => safeUrl(u).replace(/['"()\\\s]/g, c => '%' + c.charCodeAt(0).toString(16).padStart(2, '0'));
const MNS = ['led', 'úno', 'bře', 'dub', 'kvě', 'čvn', 'čvc', 'srp', 'zář', 'říj', 'lis', 'pro'];
/** Nejlepší měsíce jako rozsahy: [1,2,3,7,8,9] → „led–bře · čvc–zář“, přes konec roku [11,12,1,2] → „lis–úno“ (ne jen první tři). */
function monthRanges(ms) {
  const set = new Set((ms || []).filter(m => m >= 1 && m <= 12));
  if (!set.size) return '';
  if (set.size === 12) return 'celý rok';
  const start = [...set].sort((a, b) => a - b).filter(m => !set.has(m === 1 ? 12 : m - 1));
  return start.map(m0 => { let m = m0; while (set.has(m === 12 ? 1 : m + 1)) m = m === 12 ? 1 : m + 1; return m === m0 ? MNS[m0 - 1] : `${MNS[m0 - 1]}–${MNS[m - 1]}`; }).join(' · ');
}
const MNS_FULL = ['leden', 'únor', 'březen', 'duben', 'květen', 'červen', 'červenec', 'srpen', 'září', 'říjen', 'listopad', 'prosinec'];
const MNS_LOC = ['v lednu', 'v únoru', 'v březnu', 'v dubnu', 'v květnu', 'v červnu', 'v červenci', 'v srpnu', 'v září', 'v říjnu', 'v listopadu', 'v prosinci']; // „odlet v listopadu“
// stránky serveru „Kam v měsíci“ (server/lib/obsah.js monthPath) celými adresami – test hlídá, že každá existuje
const MON_WEB = ['/kam-v-lednu', '/kam-v-unoru', '/kam-v-breznu', '/kam-v-dubnu', '/kam-v-kvetnu', '/kam-v-cervnu', '/kam-v-cervenci', '/kam-v-srpnu', '/kam-v-zari', '/kam-v-rijnu', '/kam-v-listopadu', '/kam-v-prosinci'];
const CONTS = ['Evropa', 'Asie', 'Afrika', 'Severní Amerika', 'Jižní Amerika', 'Oceánie'];
const pad = n => String(n).padStart(2, '0');
const fmtYMD = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const fmtDate = s => { if (!s) return ''; const [, m, d] = s.split('-'); return `${+d}.${+m}.`; };
// „733 Kč“ s pevnou mezerou – na telefonu se „Kč“ neodtrhne od částky na další řádek (Je to dobrá cena?, z letišť od …)
const czk = n => n == null || !isFinite(n) ? '—' : Math.round(n).toLocaleString('cs-CZ') + '\u00a0Kč';

let COUNTRIES = [];
const byIso = {}, byM49 = {}, byEn = {};
let TOT = 197; const CONT_TOT = {};

/* ================= STATE ================= */
const LS = 'atlas_v1';
let S = load();
function load() { try { const d = JSON.parse(localStorage.getItem(LS)); if (d) return migrateGeo(migratePrices(fixState(Object.assign(defState(), d)), d.pv)); } catch (e) { } return defState(); }
// Poškozený uložený stav (ručně, starou verzí): seznam, který seznamem není, by shodil Přehled (S.trips.filter…) –
// opraví se jen to pole, ostatní data zůstanou. Prázdná místa v Mých cestách, hlídání, Nedávno a odložených pryč
// (x.tripId, w.id, r.form na null shodí start); v domově a formuláři jen místa s id (render výběru míst čte p.flag).
function fixState(s) {
  for (const k of ['visited', 'trips', 'watch', 'recent', 'fav', 'mute', 'pins', 'viewed']) if (!Array.isArray(s[k])) s[k] = [];
  for (const k of ['trips', 'watch', 'recent', 'pins']) s[k] = s[k].filter(x => x && typeof x === 'object' && !Array.isArray(x));
  // obsah cest: Moje cesty čtou t.days[d].map, x.done v Sbaleno a t.start.localeCompare – jedna ručně upravená cesta
  // by jinak shodila celý seznam (zálohy, přenos a odkazy cesty čistí už samy)
  for (const t of s.trips) {
    if (!t.days || typeof t.days !== 'object' || Array.isArray(t.days)) t.days = {};
    for (const d in t.days) if (!Array.isArray(t.days[d])) delete t.days[d];
    t.checklist = (Array.isArray(t.checklist) ? t.checklist : []).filter(x => x && typeof x === 'object' && typeof x.t === 'string');
    for (const k of ['start', 'end', 'name', 'dest']) if (t[k] != null && typeof t[k] !== 'string') t[k] = '';
  }
  for (const k of ['home', 'form']) if (s[k] && Array.isArray(s[k].from)) s[k] = { ...s[k], from: s[k].from.filter(p => p && typeof p.id === 'string') };
  return s;
}
// 📍 Moje poloha jde ven jen na ~1 km (SearchHelp.myPlace, 2 desetinná místa) – na letiště do 150 km to stačí. Dřív
// uložený domov, formulář, Nedávno a hlídané ceny měly 4 místa (~11 m, skoro adresa domu v logu serveru): při načtení zaokrouhlit.
// Deklarace funkce, ne const: load() běží výš (let S = load()) a const by tam ještě neexistovalo – výjimku by catch
// v load() spolkl a vrátil prázdný stav, který první save() uloží přes všechna data uživatele.
function coarseGeo(p) { const m = p && /^geo:(-?[\d.]+),(-?[\d.]+)\|Moje poloha$/.exec(p.id || ''); return m ? { ...p, id: `geo:${(+m[1]).toFixed(2)},${(+m[2]).toFixed(2)}|Moje poloha` } : p; }
function migrateGeo(s) {
  const fix = o => (o && Array.isArray(o.from) ? { ...o, from: o.from.map(coarseGeo) } : o);
  const forms = a => (Array.isArray(a) ? a.map(r => (r && r.form ? { ...r, form: fix(r.form) } : r)) : a);
  return { ...s, home: fix(s.home), form: fix(s.form), recent: forms(s.recent), watch: forms(s.watch) };
}
// Ceny letů jsou od pv 2 jen za letenku (+ zavazadla), dřív i s dopravou na letiště a do města: uložené karty radaru
// se načtou znovu a „naposledy prohlížené“ ceny zapomenou – jinak by vedle nových cen vypadaly dráž („zlevnilo“).
// Hlídané ceny si nový základ vezmou při příští kontrole (Alerts, w.pv), odložené nabídky se přepočítají (Pins).
// pv = verze uloženého stavu (před doplněním výchozích hodnot – defState už pv 2 má).
function migratePrices(s, pv) {
  if (pv === 2) return s;
  return { ...s, pv: 2, radar: null, viewed: (s.viewed || []).map(x => (x && typeof x === 'object' ? { ...x, czk: null } : x)) };
}
// theme: null = podle systému, dokud uživatel motiv nepřepne (themeOf)
function defState() { return { visited: [], trips: [], theme: null, mapStyle: 'light', geo: {}, weather: {}, fx: null, home: null, watch: [], form: null, recent: [], radar: null, radarMode: 'all', radarHoliday: null, backupAt: null, accessOwn: {}, fav: [], mute: [], pins: [], viewed: [], pv: 2 }; }
// Plné úložiště: uvolnit místo po uložených výsledcích posledního hledání (flights.js) – stav aplikace má přednost.
// Vrací, jestli se stav uložil (💾 obnova ze zálohy při plném úložišti nic nesloučí).
// Nejde uložit ani tak (úložiště plné nebo zablokované): jednou za návštěvu to říct – jinak by změny vypadaly
// uložené a po zavření zmizely; při každém dalším uložení už ne (ukládá se při každé změně).
let saveWarned = false;
function save() {
  try {
    const s = JSON.stringify(S);
    try { localStorage.setItem(LS, s); } catch (e) { localStorage.removeItem('atlas_last'); localStorage.setItem(LS, s); }
    return true;
  } catch (e) {
    if (!saveWarned && typeof toast === 'function') {
      saveWarned = true;
      toast('Prohlížeč teď nic neukládá – změny po zavření zmizí. Uvolni místo, nebo si stáhni zálohu (soukromé okno po zavření zapomene všechno).', 'err', 9000,
        window.Backup ? { label: 'Záloha', run: () => Backup.open() } : null);
    }
    return false;
  }
}
let curIso = null;
const visited = new Set(S.visited);
function setVisited(iso, on) { on ? visited.add(iso) : visited.delete(iso); S.visited = [...visited]; save(); refreshStats(); paintMap(); if (window.Flights && Flights.refreshVisited) Flights.refreshVisited(); }

function initCountries(list) {
  COUNTRIES = list;
  COUNTRIES.forEach(c => { byIso[c.iso2] = c; byM49[String(c.m49).padStart(3, '0')] = c; byEn[norm(c.en)] = c; });
  Object.entries({ 'united states of america': 'US', 'dem. rep. congo': 'CD', 'democratic republic of the congo': 'CD', 'dominican rep.': 'DO', 'central african rep.': 'CF', 'eq. guinea': 'GQ', 'bosnia and herz.': 'BA', 'n. macedonia': 'MK', 's. sudan': 'SS', 'solomon is.': 'SB', 'republic of the congo': 'CG', 'congo': 'CG', "côte d'ivoire": 'CI', 'ivory coast': 'CI', 'korea': 'KR', 'dem. rep. korea': 'KP', 'lao pdr': 'LA', 'viet nam': 'VN', 'russian federation': 'RU', 'syria': 'SY', 'moldova': 'MD', 'brunei': 'BN', 'the gambia': 'GM', 'swaziland': 'SZ', 'timor-leste': 'TL', 'east timor': 'TL', 'kosovo': 'XK', 'macedonia': 'MK', 'czech rep.': 'CZ', 'czechia': 'CZ', 'w. sahara': 'EH', 'falkland is.': 'FK', 'fr. s. antarctic lands': 'TF', 'n. cyprus': 'CY', 'somaliland': 'SO', 'palestine': 'PS', 'eswatini': 'SZ', 'turkiye': 'TR', 'türkiye': 'TR' })
    .forEach(([k, v]) => { if (byIso[v]) byEn[norm(k)] = byIso[v]; });
  TOT = COUNTRIES.length;
  CONTS.forEach(k => CONT_TOT[k] = COUNTRIES.filter(c => c.cont === k).length);
}

/* ================= NAV / SHELL ================= */
const NAV = [['dashboard', 'Přehled', 'Levné lety a tvoje cesty', 'M3 12l9-9 9 9M5 10v10h14V10'],
['flights', 'Lety', 'Levné letenky ze všech letišť v okolí', 'M22 2L11 13M22 2l-7 20-4-9-9-4 20-7z'],
['trip', 'Cesty', 'Moje cesty a průvodce: let, ubytování, auto, program', 'M9 6V4h6v2M3 7h18v13H3zM8 7v13M16 7v13'],
['explore', 'Objevuj', 'Co vidět a kam vyrazit kdekoliv na světě', 'M12 2a7 7 0 017 7c0 5-7 13-7 13S5 14 5 9a7 7 0 017-7zM12 11.5a2.5 2.5 0 100-5 2.5 2.5 0 000 5z'],
['map', 'Mapa', 'Moje mapa – kde jsem byl/a', 'M9 20l-5.5 2.5V5L9 2.5m0 17.5l6-3m-6 3V2.5m6 14.5l5.5 2.5V5L15 2.5m0 14.5V2.5m-6 0l6 3'],
['countries', 'Země', 'Země – vstup, sezóna, ceny', 'M12 2a10 10 0 100 20 10 10 0 000-20zM2 12h20M12 2c2.5 2.7 4 6.3 4 10s-1.5 7.3-4 10c-2.5-2.7-4-6.3-4-10s1.5-7.3 4-10z'],
['recommend', 'Doporučení', 'Kam se vyplatí jet právě teď', 'M12 2l2.4 7.4H22l-6 4.3 2.3 7.3-6.3-4.6L5.7 21 8 13.7 2 9.4h7.6z']];
let activeView = 'dashboard';
// Web na počítači v prohlížeči (lišta nahoře, patička): stejný dotaz jako media odkazu css/desktop-web.css – nainstalovaná
// aplikace a telefon ho nesplní. JS se podle něj rozhoduje jen tam, kde by jinak dělal práci navíc i na telefonu.
const WEB_MQ = '(min-width:1024px) and (display-mode: browser)';
// Web na telefonu a tabletu v prohlížeči (css/mobile-web.css): stejný dotaz jako media jeho odkazu v index.html.
// Nainstalovaná aplikace (display-mode standalone) ho nesplní nikdy, počítač od 1024 px má WEB_MQ.
const WEBM_MQ = '(max-width:1023px) and (display-mode: browser)';
// web v prohlížeči na počítači nebo na telefonu: Přehled jako úvodní stránka webu – obří nadpis, hledání
// s Kdy a Kdo, tabulka za teplem. Nainstalovaná aplikace ho nesplní.
const webNow = () => matchMedia(WEB_MQ).matches || matchMedia(WEBM_MQ).matches;
// Web: nadpis Přehledu „Kam [kukátko] to bude?“ – kukátko mezi slovy (kukatko.js hostPrehled použije připravený .kuk-host;
// připojí se až po DOMContentLoaded, proto hned tady). Aplikace má dál statický nadpis z index.html.
// shortcut: nadpis se rozhodne jen při startu – po roztažení okna přes 1024 px zůstane původní, platí až po obnovení stránky
if (webNow()) { const h = $('#heroGreet'); h.classList.add('kuk-s'); h.innerHTML = 'Kam <span class="kuk-host k-znacka" aria-hidden="true"></span> <span>to bude?</span>'; }
// web na telefonu (maketa 01b): řádek „Od minula“ hned pod kartou zlevnění, nad pásem s hledáním – ne až pod ním
if (matchMedia(WEBM_MQ).matches) $('#heroBox').before($('#newsLine'));
function ico(d) { return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg>`; }
/** Ikona rozhraní Letsi místo emoji (public/vendor/letsi/ikony/<n>.svg, maska a velikost v atlas.css .ico / .i-<n>).
 *  Vždy aria-hidden: přístupný název nese text tlačítka (manuál: ikona stojí s textem). */
const ikona = n => `<span class="ico i-${n}" aria-hidden="true"></span>`;
function buildNav() {
  // U přehledu odznak „zlevnilo“ z hlídaných cen (plní flights.js). Nadpisy skupin (NAV_GROUP) ukazuje jen panel Letsi na
  // počítači (desktop.css) – sedm sekcí pod sebou bez členění se hůř hledá.
  $('#nav').innerHTML = NAV.map(n => (NAV_GROUP[n[0]] ? `<div class="nav-h" aria-hidden="true">${NAV_GROUP[n[0]]}</div>` : '') + `<div class="nav-item" data-view="${n[0]}">${ico(n[3])}<span>${n[1]}</span>${n[0] === 'map' ? '<span class="nav-badge" id="navBadge" hidden></span>' : n[0] === 'dashboard' ? '<span class="nav-badge drop" id="navDrops" title="Hlídané ceny, které od minule zlevnily" hidden></span>' : ''}</div>`).join('');
  // Na mobilu dole pět pevných míst: Přehled, Lety, Cesty, Objevuj a ⋯ Další (ostatní sekce a nastavení). Lišta je
  // jediná pevná orientace (i v návodech), proto se podle používání nepřeskládá (dřív ji řadil počet otevření a
  // Objevuj z ní mizel).
  // tlačítka (ne <div>): čtečka obrazovky je ohlásí jako tlačítka a jdou vybrat Tabem; jméno z popisku pod ikonou,
  // u Přehledu i tečka „zlevnilo“
  const mi = k => (n => `<button type="button" class="mi" data-view="${k}" title="${n[1]}">${ico(n[3])}<span>${n[1]}</span>${k === 'dashboard' ? '<i class="mi-dot" id="mobDrops" hidden><span class="sr-only"> – zlevnilo</span></i>' : ''}</button>`)(NAV.find(n => n[0] === k));
  $('#mobileNav').innerHTML = ['dashboard', ...navBar].map(mi).join('')
    + `<button type="button" class="mi" id="moreNav" title="Další" aria-label="Další – ostatní sekce, domov, záloha a vzhled">${ico('M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6h-6zM14 14h6v6h-6z')}<span>Další</span></button>`;
  $$('[data-view]').forEach(el => el.onclick = () => tabGo(el.dataset.view));
  // Postranní panel (počítač, tablet – na telefonu skrytý): sekce přidá krok historie jako na webu – Zpět prohlížeče
  // vrátí na sekci, odkud uživatel přišel (ne vždy na Přehled), a tam, kde na ní byl. Z klávesnice Tab + Enter.
  $$('.nav-item').forEach(el => {
    el.tabIndex = 0; el.setAttribute('role', 'link');
    el.onclick = () => tabGo(el.dataset.view, { drill: true });
    el.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); el.click(); } };
  });
  // Lišta a patička webu: sekce s krokem historie (Zpět vrátí, kde uživatel byl) jako panel – obecné [data-view] výš by
  // dalo tabGo bez kroku a odkaz by navíc přepsal adresu. Ctrl/⌘/Shift+klik na odkaz nechá prohlížeči: nová karta
  // otevře sekci z #hash při startu.
  $$('.web-only a[data-view], .web-only [data-act]').forEach(el => el.onclick = e => {
    if (el.href && (e.ctrlKey || e.metaKey || e.shiftKey || e.button)) return;
    e.preventDefault(); webAct(el);
  });
  $$('.world-tabs [data-w]').forEach(b => b.onclick = () => go(b.dataset.w, { keepScroll: true }));
  $('#moreNav').onclick = openMore;
  $('#menuBtn').onclick = openMore;
}
/** Patička webu: stránky serveru „Kam v měsíci“ na tři příští měsíce (index v MON_WEB od 0 = příští měsíc po dnešním). */
function webFootMonths() {
  const mes = +todayLocal().slice(5, 7);
  $('#wfMes').innerHTML = [0, 1, 2].map(k => (mes + k) % 12).map(i => `<li><a href="${MON_WEB[i]}">Kam ${MNS_LOC[i]}</a></li>`).join('');
}
/** Odkaz nebo tlačítko v liště či patičce webu: sekce (data-view), nebo akce stávajících funkcí (data-act). */
function webAct(el) {
  const v = el.dataset.view;
  if (v) return tabGo(v, { drill: true });
  switch (el.dataset.act) {
    case 'anywhere': return window.Flights && Flights.searchTo([]); // jako tip „Hledat kamkoliv“; bez domova se zeptá odkud
    case 'watch': // bez hlídání by Přehled nic o hlídání neukázal – hlídat se začíná u výsledků v Letech
      if (!(S.watch || []).length) { tabGo('flights', { drill: true }); return toast('Zatím nic nehlídáš – ulož hledání tlačítkem Hlídat cenu'); }
      return $('#webWatch').click();
    case 'home': return $('#homeChip').click();
    case 'about': // data-sec: rovnou na oddíl okna (nadpis .ab-h v about.js)
      if (!window.About) return;
      About.open();
      if (el.dataset.sec) $$('#modal .ab-h').find(h => h.textContent === el.dataset.sec)?.scrollIntoView({ block: 'start' });
      return;
    case 'wn': return whatsNewOpen();
    case 'video': return videoOpen();
  }
}
/** Video „Koukni, jak funguji“ (public/video; tlačítko v hlavičce webu a řádek v Další): okno s videem, které se hned
    spustí – otevřelo ho klepnutí, takže smí i se zvukem. Obrazovka na výšku (telefon) dostane video na výšku, jinak na
    šířku. Video se neukládá (6–7 MB), bez internetu to okno řekne; zavřené okno ho zastaví (modalShow). */
function videoOpen() {
  const t = matchMedia('(orientation: portrait)').matches, f = `video/jak-letsi-funguje-${t ? '9x16' : '16x9'}`;
  const off = navigator.onLine === false, L = 'target="_blank" rel="noopener"';
  modalOpen(`<div class="modal-body vid-sheet ${t ? 'vid-t' : 'vid-w'}"><h3>Jak Letsi funguje</h3>
    ${off ? '' : `<video controls playsinline poster="${f}.webp" src="${f}.mp4"></video>`}
    <p class="vid-off"${off ? '' : ' hidden'}>Video potřebuje internet. Pusť si ho, až budeš online.</p>
    <p class="faint vid-src">Ceny ve videu jsou jen ukázka. Fotky z Wikimedia Commons: <a href="https://commons.wikimedia.org/wiki/File:Town_hall_in_Szczecin,_September_2022_01.jpg" ${L}>Štětín</a> (Szczecinolog, <a href="https://creativecommons.org/licenses/by-sa/4.0/deed.cs" ${L}>CC BY-SA 4.0</a>), <a href="https://commons.wikimedia.org/wiki/File:Athens_Acropolis_at_Daybreak.jpg" ${L}>Atény</a> (Andrew Parlette, <a href="https://creativecommons.org/licenses/by/4.0/deed.cs" ${L}>CC BY 4.0</a>), <a href="https://commons.wikimedia.org/wiki/File:02_Pecs,_Hungary_-_Great_Synagogue.jpg" ${L}>Pécs</a> (Tupungato, <a href="https://creativecommons.org/licenses/by/3.0/deed.cs" ${L}>CC BY 3.0</a>). Mapy © přispěvatelé OpenStreetMap, počasí MET Norway.</p></div>`, { x: true });
  const v = $('#modal video');
  if (!v) return;
  // soubor nešel načíst (výpadek sítě): místo černého obdélníku věta, proč video nehraje
  v.onerror = () => { v.replaceWith(''); $('#modal .vid-off').hidden = false; };
  v.play().catch(() => {}); // prohlížeč přehrání odmítl (úsporný režim…) – zůstane tlačítko Přehrát
}
// nadpisy skupin v postranním panelu (před kterou sekcí); pro čtečku jen vzhled – sekce mají vlastní jména
const NAV_GROUP = { dashboard: 'Cestování', map: 'Svět' };
// sekce mimo Přehled, jejichž otevření se počítá (S.navUse – tipy na Přehledu); world = Mapa a Země
const NAV_PICK = ['flights', 'trip', 'explore', 'world', 'recommend'];
// sekce ve spodní liště (pevně) a sekce v ⋯ Další: [název, popis, ikona Letsi]
const navBar = ['flights', 'trip', 'explore'];
const NAV_INFO = { world: ['Svět', 'Mapa procestovaných zemí a průvodce zeměmi', 'mapa'], recommend: ['Doporučení', 'Kam se vyplatí jet právě teď', 'super-cena'], explore: ['Objevuj', 'Co vidět a kam vyrazit kdekoliv na světě', 'kompas'] };
// ☰ na webu v telefonu (WEBM_MQ): bez spodní lišty všechny sekce jako odkazy – [sekce nebo akce webAct, ikona Letsi, název, popis]
// názvy jako maketa 03 a lišta webu na počítači (Země, Mapa), ne celé nadpisy stránek – do řádku ☰ se vejde krátké slovo
const WEBM_SECS = [['flights', 'let', 'Lety', 'Hledání ze všech letišť v okolí'], ['anywhere', 'super-cena', 'Kamkoliv', 'Nejlevnější cíle z tvého okolí'],
  ['recommend', 'kalendar', 'Kdy letět', 'Teplo a ceny po měsících'], ['countries', 'jazyk', 'Země', 'Vstup, sezóna a ceny'],
  ['map', 'mapa', 'Mapa', 'Tvoje procestované země'], ['trip', 'moje-cesty', 'Cesty', 'Uložené cesty a plán dovolené'],
  ['explore', 'kompas', 'Objevuj', 'Co vidět a kam vyrazit'], ['watch', 'hlidam', 'Hlídané ceny', '']];
/** Řádek sekce v ☰ webu na telefonu: odkaz na sekci (data-view), Kamkoliv a Hlídané ceny jako akce webAct (data-act). */
function webmSec([k, i, t, sub]) {
  const act = k === 'anywhere' || k === 'watch';
  if (k === 'watch') { const n = +$('#webWatch').dataset.n || 0; sub = !n ? 'zatím nic nehlídáš' : `${n} ${n === 1 ? 'hlídaná cena' : n <= 4 ? 'hlídané ceny' : 'hlídaných cen'}`; }
  // otevřená sekce: ☰ nahrazuje spodní lištu, ta ji čtečce i očima ukazuje (aria-current, mobile-web.css)
  return `<a class="btn ghost" href="#${act ? (k === 'watch' ? 'dashboard' : 'flights') : k}" data-${act ? 'act' : 'view'}="${k}"${!act && k === activeView ? ' aria-current="page"' : ''}>${ikona(i)} ${t} <span class="faint">${esc(sub)}</span></a>`;
}
let navLast = null;
/** Otevření sekce do počtů (staré se časem vytrácí – nad 200 otevření se vše vydělí dvěma). Lištu už neřadí –
 *  slouží tipům na Přehledu (co uživatel ještě nezkusil). */
function navCount(v) {
  const k = WORLD_VIEWS.includes(v) ? 'world' : v;
  if (k === navLast || !NAV_PICK.includes(k)) { navLast = k; return; }
  navLast = k;
  const u = { ...(S.navUse || {}) };
  u[k] = (u[k] || 0) + 1;
  if (Object.values(u).reduce((a, b) => a + b, 0) > 200) for (const x of Object.keys(u)) u[x] = Math.floor(u[x] / 2);
  S.navUse = u; save();
}
/** Kód letiště z místa domova („ap:PRG“ nebo „Praha (PRG)“), jinak '' (země, město bez kódu). */
const homeCode = x => ((/^[a-z]+:([A-Z]{3})$/.exec((x && x.id) || '') || /\(([A-Z]{3})\)/.exec((x && x.label) || '') || [])[1] || '');
/**
 * Řádek Domovské letiště nahoře v Další: kód prvního letiště velkým písmem značky („PRG“), pod názvem místo a okruh,
 * vpravo Změnit. Místo bez kódu (země) má ikonu domova, bez domova výzva Nastavit.
 */
function homeRow(h) {
  const f = (h && h.from) || [];
  if (!f.length) return `<button type="button" class="btn ghost" id="moreHome">${ikona('domov')} Nastavit domovské letiště <span class="faint">odkud obvykle létáš</span></button>`;
  const code = homeCode(f[0]), r = h.radius ?? 200;
  const name = esc(f.map(x => String(x.label || '').replace(/\s*\([A-Z]{3}\)$/, '')).join(', '));
  return `<button type="button" class="btn ghost more-home${code ? ' has-code' : ''}" id="moreHome">${code ? `<b class="mh-code" aria-hidden="true">${code}</b>` : ikona('domov')} Domovské letiště `
    + `<span class="faint">${name} · ${r ? `okruh ${r} km` : 'jen toto letiště'}</span><span class="mh-go" aria-hidden="true">Změnit</span></button>`;
}
/**
 * ⋯ Další jako Nastavení v telefonu: nahoře domovské letiště, pak skupiny Sekce · Moje data · Vzhled · O Letsi.
 * Řádek = ikona, název, krátký popis a šipka (nebo přepínač). Položky modulů (přenos, Plus, O aplikaci, plocha) si
 * řádek přidají samy do své skupiny (addToMenu).
 */
function openMore() {
  const row = (attr, i, t, sub) => `<button type="button" class="btn ghost" ${attr}>${ikona(i)} ${t} <span class="faint">${esc(sub)}</span></button>`;
  const grp = (h, id, html = '') => `<div class="more-h" id="${id}H">${h}</div><div class="mg" id="${id}" role="group" aria-labelledby="${id}H">${html}</div>`;
  // Sekce mimo lištu: na telefonu Svět a Doporučení; bez spodní lišty (web v prohlížeči) jen Objevuj – Země, Mapa
  // a Kdy letět (= Doporučení) má web v liště nahoře. Spodní lišta je position:fixed – offsetParent má vždy null.
  // Web na telefonu nemá lištu žádnou: všechny sekce (webmSec).
  const webm = matchMedia(WEBM_MQ).matches;
  modalOpen(`<div class="modal-body more-sheet"><h3>Další</h3>
    <div class="mg">${homeRow(S.home)}</div>
    ${grp('Sekce', 'mgSec', webm ? WEBM_SECS.map(webmSec).join('') : ($('#mobileNav').getClientRects().length ? ['world', 'recommend'] : ['explore']).map(k => row(`data-mv="${k === 'world' ? lastWorld : k}"`, NAV_INFO[k][2], NAV_INFO[k][0], NAV_INFO[k][1])).join(''))}
    ${grp('Moje data', 'mgData')}${grp('Vzhled', 'mgLook')}${grp('O Letsi', 'mgAbout')}</div>`, { x: true });
  const m = $('#modal'), data = $('#mgData', m), look = $('#mgLook', m), about = $('#mgAbout', m);
  if (window.Otazky) Otazky.addToMenu(m); // Testovací verze · Napiš, co ti vadí (otazky.js)
  $$('[data-mv]', m).forEach(b => b.onclick = () => { modalClose(); go(b.dataset.mv); });
  // odkazy sekcí webu na telefonu jako lišta webu (buildNav): krok historie, Ctrl/⌘/Shift+klik nechá prohlížeči
  $$('#mgSec a', m).forEach(a => a.onclick = e => {
    if (e.ctrlKey || e.metaKey || e.shiftKey || e.button) return;
    e.preventDefault(); modalClose(); webAct(a);
    // fokus na nadpis nové stránky – zavřené okno by ho vrátilo na ☰ a čtečka by stránku neohlásila; akce, která fokus
    // dala jinam (Kamkoliv do pole hledání) nebo otevřela další okno, ho má mít
    const f = document.activeElement;
    if (!$('#modalBg').classList.contains('show') && (!f || f === document.body || $('#modalBg').contains(f))) headFocus();
  });
  // domov mění nastavení radaru na Přehledu – stejná cesta jako čip domova nahoře (flights.js updateHomeChip)
  $('#moreHome', m).onclick = () => { modalClose(); $('#homeChip').click(); };
  if (window.Transfer) Transfer.addToMenu(data); // Přenést do jiného zařízení – odkaz nebo soubor (transfer.js)
  if (window.Backup) {
    data.insertAdjacentHTML('beforeend', `<button type="button" class="btn ghost" id="moreBk">${ikona('stahnout')} Záloha do souboru <span class="faint">stáhnout, obnovit</span></button>`);
    $('#moreBk').onclick = () => { modalClose(); Backup.open(); };
  }
  // Být tester (otazky.js) před Pomáhat se zlepšováním – poznámka pod skupinou patří k tomu, má mu zůstat hned pod ním
  if (window.Otazky) Otazky.addSwitch(data);
  if (window.Count && Count.consent) { // souhlas s podrobným měřením – ve výchozím stavu vypnuto (count.js)
    data.insertAdjacentHTML('beforeend', helpBtn('moreHelp'));
    data.insertAdjacentHTML('afterend', `<p class="faint more-foot">${HELP_TXT}</p>`);
    helpSwitch($('#moreHelp'));
  }
  // motiv: přepínač v postranním panelu je na telefonu skrytý; okno zůstane otevřené a motiv se změní hned pod ním
  look.insertAdjacentHTML('beforeend', `<button type="button" class="btn ghost" role="switch" aria-checked="${themeNow() === 'dark'}" id="moreTheme">${ikona('motiv')} Tmavý režim <span class="faint">vzhled aplikace</span></button>`);
  $('#moreTheme').onclick = e => { $('#themeToggle').click(); e.currentTarget.setAttribute('aria-checked', String(themeNow() === 'dark')); };
  if (window.Pwa) Pwa.addToMenu(look); // Přidat Letsi na plochu (pwa.js), jen když to jde
  about.insertAdjacentHTML('beforeend', `<button type="button" class="btn ghost" id="moreVid">${ikona('prehrat')} Koukni, jak funguji <span class="faint">video o Letsi, 1:19</span></button>`);
  $('#moreVid').onclick = () => { modalClose(); videoOpen(); };
  about.insertAdjacentHTML('beforeend', `<button type="button" class="btn ghost" id="moreWn">${ikona('novinky')} Co je nového <span class="faint">novinky</span></button>`);
  $('#moreWn').onclick = () => { modalClose(); whatsNewOpen(); };
  if (window.Plus) Plus.addToMenu(about); // Plus: co je zdarma a co chystáme navíc (plus.js)
  if (window.About) About.addToMenu(about); // O aplikaci a soukromí (about.js)
  // přepínač jako v nastavení telefonu (jen vzhled – stav nese aria-checked)
  $$('[role="switch"]', m).forEach(b => b.insertAdjacentHTML('beforeend', '<i class="sw" aria-hidden="true"></i>'));
}
/* ---------- 🤝 Pomáhat se zlepšováním (souhlas, count.js Count.consent) ----------
   Přepínač v Další a v O aplikaci (about.js), karta na Přehledu (helpCard). Odvolání musí jít stejně snadno jako
   udělení, proto stejný přepínač na obou místech. */
// věk: souhlas se službou informační společnosti dává sám až od 15 let (§ 7 zák. 110/2019 Sb., zásady 3.7)
const HELP_TXT = 'Záznam obrazovek a hlavních akcí při návštěvě, bez textu, míst a cen. Smaže se do 31 dnů. Zapnutím potvrzuješ, že ti je aspoň 15 let.';
const helpBtn = id => `<button type="button" class="btn ghost" id="${id}" role="switch" aria-checked="${Count.helping()}">${ikona('cestujici')} Pomáhat se zlepšováním <span class="faint">${Count.helping() ? 'zapnuto' : 'vypnuto'}</span></button>`;
/** Přepínač b (z helpBtn): klepnutí zapne nebo vypne; vypnutí platí hned a smaže záznam téhle návštěvy (count.js). */
function helpSwitch(b) {
  if (!b) return;
  b.onclick = () => {
    const on = !Count.helping();
    Count.consent(on);
    // volba padla tady → karta „Pomůžeš mi…?“ na Přehledu pryč, jinak by její „Ne, díky“ souhlas potichu zrušilo
    const card = $('#whatsNew');
    if (card && $('[data-help]', card)) { card.hidden = true; card.innerHTML = ''; }
    b.setAttribute('aria-checked', String(on));
    $('.faint', b).textContent = on ? 'zapnuto' : 'vypnuto';
    toast(on ? 'Zapnuto. Díky, že pomáháš!' : 'Vypnuto. Záznam téhle návštěvy je smazaný.');
  };
}
const WORLD_VIEWS = ['map', 'countries'];
// sekce z adresy (#…); planner = dřívější Plánovač, teď Moje cesty v Cestě (go)
const isView = v => v === 'planner' || NAV.some(n => n[0] === v);
let lastWorld = 'map';
/* ---------- Zpět (tlačítko a gesto telefonu, šipka prohlížeče) ----------
   Zpět nesmí aplikaci zavřít uprostřed práce. Sekce otevřená z lišty (Lety, Cesta, Objevuj…) má nad Přehledem jeden
   krok historie (atlasV = hloubka nad Přehledem) – Zpět z ní vrátí na Přehled a teprve z něj aplikace skončí, jako
   aplikace s lištou dole na Androidu; přepínání sekcí v liště krok jen přepíše (Zpět neprochází všechno, co uživatel
   kdy otevřel). Sekce otevřená z obsahu (Naplánovat celou cestu → Cesta, Uložit do plánovače) přidá krok navíc – Zpět
   vrátí tam, odkud uživatel přišel (k výsledkům, do Shrnutí). Stejně sekce z postranního panelu na počítači: šipka Zpět
   prohlížeče vrací na předchozí sekci jako na webu (Lety → Země → Zpět = Lety), Přehled z panelu vrátí všechny kroky.
   Průvodce Cestou má nad sebou ještě krok průvodce (atlasT): Zpět vrací po krocích, kterými uživatel prošel (histTrip). Otevřené okno (list zespodu) má vlastní krok
   (atlasM): Zpět ho zavře a sekce pod ním zůstane. Náhled cíle si krok řídí sám (flights.js dpOpen, atlasDp).
   Okno zavřené jinak (✕, klepnutí vedle, stažení dolů, Escape) svůj krok vrátí přes history.back() – ten je
   asynchronní: zápisy do historie, které přijdou mezitím (go() hned po modalClose(), další okno), počkají na jeho
   popstate, jinak by návrat skončil na staré adrese a hashchange přepnul pohled zpátky. */
const hist = { modal: false, mq: null, step: false, trail: [], sub: null, subAt: 0, backs: 0, queue: [], t: 0 };
// Posun stránky po Zpět řídí aplikace (sekce tam, kde uživatel byl – viewStep, okno a náhled stránkou nehýbou):
// automatická obnova prohlížeče by skočila na posun z dřívějška i ve chvíli, kdy se mezitím přepnula sekce (okno
// zavřené a hned jiná sekce) a nová sekce by začala uprostřed. Nové kroky ruční obnovu přebírají od aktuálního.
try { history.scrollRestoration = 'manual'; } catch (e) { /* starý prohlížeč */ }
function histFlush() { clearTimeout(hist.t); hist.backs = 0; const q = hist.queue; hist.queue = []; q.forEach(f => f()); }
// n kroků zpět jedním přesunem (jeden popstate)
function histBack(n = 1) {
  hist.backs++;
  clearTimeout(hist.t); hist.t = setTimeout(histFlush, 700); // pojistka, kdyby popstate nepřišel
  history.go(-n);
}
/** Zápis do historie hned, nebo až po rozběhnutém návratu (histBack). */
function histDo(f) { if (hist.backs) hist.queue.push(f); else f(); }
const histDepth = st => (st && st.atlasV ? Math.max(1, Math.round(+st.atlasV) || 1) : 0);
/**
 * Co udělat s historií při přepnutí na sekci v (st = history.state, hash = location.hash, drill = otevřeno z obsahu,
 * ne z lišty) → { back, how }: back = kolik kroků vrátit (k Přehledu nebo ke kroku sekce z lišty), how = pak
 * 'replace' (přepsat adresu kroku), 'push' (nový krok sekce nad Přehledem), 'drill' (krok navíc nad aktuální sekcí)
 * nebo '' (nic).
 */
function viewHist(v, st, hash, drill = false) {
  const d = histDepth(st);
  if (v === 'dashboard') return { back: d, how: 'replace' };
  if (hash.slice(1) === v) return { back: 0, how: '' };
  if (drill) return { back: 0, how: 'drill' };
  return d ? { back: d - 1, how: 'replace' } : { back: 0, how: 'push' };
}
// y = posun stránky, ze které se odchází (Přehled pod sekcí, výsledky pod Cestou): krok si ho pamatuje a Zpět na něj
// vrátí (hashchange) – jinak by se uživatel po Zpět hledal od začátku výpisu
function viewStep(v, drill, y = null) {
  const { back, how } = viewHist(v, history.state, location.hash, drill);
  const at = st => ({ ...st, y: y == null ? undefined : y }); // bez posunu ani starý – patřil jiné sekci
  if (back) { hist.step = false; hist.trail = []; hist.sub = null; histBack(back); } // odchod z Cesty: kroky průvodce začnou znovu
  if (how) histDo(() => {
    const st = history.state;
    if (how === 'replace') { if (location.hash.slice(1) !== v) history.replaceState(st, '', '#' + v); return; }
    if (how === 'drill') { history.replaceState(at(st), ''); return history.pushState({ atlasV: histDepth(st) + 1 }, '', '#' + v); }
    // pod sekcí vždy Přehled (i když aplikace začala jinde – zkratka, sdílený odkaz): Zpět vrátí tam
    history.replaceState(at(st), '', '#dashboard');
    history.pushState({ atlasV: 1 }, '', '#' + v);
  });
}
/**
 * Cesta kroků průvodce po přechodu z kroku cur na step: návrat na krok, kterým uživatel už prošel, ji zkrátí (Zpět
 * pak nekrouží mezi dvěma kroky), jinak se cur přidá na konec.
 */
const trailNext = (trail, cur, step) => { const i = trail.indexOf(step); return i >= 0 ? trail.slice(0, i) : [...trail, cur]; };
/**
 * Průvodce Cestou přešel z kroku cur na step (Pokračovat, lišta kroků, ⚡ – trip.js): Zpět telefonu se pak vrátí na cur,
 * ne rovnou pryč z Cesty. Cesta kroků platí, dokud je v historii krok průvodce – po odchodu z Cesty nebo obnovení
 * stránky začíná znovu.
 */
function histTrip(cur, step) {
  if (!cur || cur === step || activeView !== 'trip' || hist.modal) return;
  hist.trail = trailNext(hist.step ? hist.trail : [], cur, step);
  tripEntry(hist.trail.length > 0);
}
function tripEntry(on) {
  if (on === hist.step) return;
  hist.step = on;
  if (!on) return histBack();
  histDo(() => {
    let st = history.state;
    // Cesta bez kroku sekce (aplikace otevřená rovnou v ní): Přehled pod ní jako u sekce z lišty
    if (!histDepth(st)) { history.replaceState(st, '', '#dashboard'); history.pushState(st = { atlasV: 1 }, '', '#trip'); }
    history.pushState({ atlasV: histDepth(st) + 1, atlasT: 1 }, '', '#trip');
  });
}
/**
 * Krok uvnitř sekce (Objevuj: 🔎 Prozkoumat z přehledu země): Zpět telefonu zavolá back() a sekce se vrátí, odkud
 * uživatel přišel (přehled země), místo odchodu na Přehled. back() → false = návrat už nemá smysl (mezitím jiné
 * místo), Zpět pak pokračuje o krok dál. Nový krok nahradí předchozí – Zpět vrací jen o jeden.
 */
function histSub(back) {
  if (hist.modal || typeof back !== 'function') return;
  const had = Boolean(hist.sub);
  hist.sub = back;
  if (had) return;
  histDo(() => {
    let st = history.state;
    // sekce bez kroku (aplikace otevřená rovnou v ní): Přehled pod ní jako u sekce z lišty
    if (!histDepth(st)) { history.replaceState(st, '', '#dashboard'); history.pushState(st = { atlasV: 1 }, '', '#' + activeView); }
    history.pushState({ atlasV: hist.subAt = histDepth(st) + 1, atlasS: 1 }, '', '#' + activeView);
  });
}
/**
 * Seznam Moje cesty místo průvodce („‹ Moje cesty“, záložka Cesty – trip.js showMine, mine): kroky průvodce a krok
 * uvnitř sekce pryč z historie. Jinak by Zpět ze seznamu jednou „nic neudělalo“ (krok průvodce, který už není vidět)
 * a na Přehled vedlo až to druhé.
 */
function histTop() {
  histDo(() => {
    // vrátit jen kroky navrchu historie (krok průvodce a pod ním krok seznamu – hloubka z histSub): po odbočce z Cest
    // jinam (panel na počítači, odkaz) a zpátky leží pod jinou sekcí a návrat by z Cest odešel tam
    const st = history.state, d = histDepth(st);
    const top = hist.step && st && st.atlasT ? 1 : 0, n = top + (hist.sub && hist.subAt === d - top && (top || (st && st.atlasS)) ? 1 : 0);
    hist.step = false; hist.trail = []; hist.sub = null;
    if (n && !hist.modal) histBack(n);
  });
}
/**
 * Cesta po výběru letu (trip.js start). back = výběr dokončil odbočku z Cesty (↩ Jiný let, let vyměněný u téže cesty):
 * zpátky na její krok pod Lety – nový krok navrch přidal po každé výměně dva (Lety a Cesta) a Zpět mezi nimi kroužilo.
 * Jinak krok Cesty nad výsledky (Zpět vrátí k nim) bez kroků průvodce: patřily cestě před výběrem – nové cestě by Zpět
 * ukázal kroky, kterými neprošla, a přepnul ji na ně (krok průvodce, který v historii zůstane, histPop přeskočí).
 */
function tripShow(back) {
  const st = history.state;
  // jen z kroku Letů (bez okna či náhledu navrch a rozběhnutého návratu) – jinak by návrat skončil jinde než v Cestě
  if (back && location.hash === '#flights' && histDepth(st) && !st.atlasM && !st.atlasDp && !hist.backs) { go('trip', { noHash: true }); return histBack(); }
  hist.step = false; hist.trail = [];
  go('trip', { drill: true });
}
function histPop() {
  if (hist.backs) { // návrat, který si aplikace sama vyžádala
    if (--hist.backs > 0) return;
    // skončil na kroku průvodce z doby před obnovením stránky (obnoveno s oknem otevřeným nad průvodcem – start):
    // ještě o krok, jinak by další Zpět „nic neudělal“ (níž)
    if (history.state && history.state.atlasT && !hist.step) return histBack();
    return histFlush();
  }
  // Zpět při otevřeném okně: krok okna už je pryč – jen ho zavřít
  const modal = hist.modal;
  if (hist.modal) { hist.modal = false; modalShow(false); }
  const st = history.state;
  // odkaz vložený do otevřené stránky (#sync=, #trip=, #plan=… – nový krok bez stavu aplikace) není Zpět: průvodce by
  // jinak couvl o krok a uložil se (autoSave) – zpětný přenos by změnil cestu, i když se nic neslučuje; odkaz zpracuje hashchange
  if (!st && /^#[a-z]+=/.test(location.hash)) return;
  // Zpět z kroku průvodce: předchozí krok, kterým uživatel prošel (krok, na kterém cesta už je, se přeskočí); krok
  // průvodce se vrátí, dokud je kam couvat – nebylo-li kam, Zpět pokračuje o krok dál (výsledky, Přehled). Jen když je
  // průvodce vidět: odkaz (#sync=…) přepne jinam bez kroku historie a Zpět, které pak zavře jeho náhled, by skrytý
  // průvodce vrátil o krok a uložil (autoSave) – cesta by se změnila, i když se nic neslučovalo. Stejně odkaz #plan=
  // otevřený v Cestě: náhled plánu nad seznamem Moje cesty, Zpět ho zavře na kroku bez stavu aplikace – krok průvodce
  // se proto vrací jen z kroku sekce pod krokem průvodce (st.atlasV) a jen když je průvodce opravdu vykreslený
  // (#tripStep – seznam Moje cesty ho nemá) a Zpět nezavíralo okno
  if (hist.step && activeView === 'trip' && !modal && histDepth(st) && !st.atlasT && $('#tripStep')) {
    hist.step = false;
    let prev, moved = false;
    while (!moved && (prev = hist.trail.pop())) moved = Boolean(window.Trip && Trip.stepTo && Trip.stepTo(prev));
    if (moved) tripEntry(hist.trail.length > 0); else histBack();
    return;
  }
  // Zpět z kroku uvnitř sekce (histSub): sekce se vrátí sama, jinak o krok dál. Jen když Zpět krok sekce opravdu
  // opustilo (pod něj) – zavření náhledu cíle v Letech nad ním by jinak spotřebovalo krok navíc (Zpět naprázdno).
  if (hist.sub && !(st && st.atlasS) && histDepth(st) < hist.subAt) {
    const back = hist.sub;
    hist.sub = null;
    if (!back()) histBack();
    return;
  }
  // krok okna, které už otevřené není (Zpět z náhledu otevřeného nad oknem, náhled po přepnutí pohledu z něj, Vpřed
  // v prohlížeči), a krok průvodce, ke kterému už cesta kroků není (stránka se mezitím obnovila – Zpět z plánovače,
  // kam cestu uložilo Shrnutí): přeskočit – jinak by další Zpět „nic neudělal“
  if (st && ((st.atlasM || st.atlasDp) && !$('#modalBg').classList.contains('show') || st.atlasT && !hist.step || st.atlasS && !hist.sub)) histBack();
}
window.addEventListener('popstate', histPop);
/** Adresa se změnila (Zpět, Vpřed, odkaz na sekci): přepnout na její sekci. */
function hashView() {
  // Zpět na první krok bez # (aplikace otevřená na adrese bez sekce) = Přehled
  const v = location.hash.slice(1) || 'dashboard';
  if (v === 'now') return showNow(); // zkratka „Na cestě“ v už otevřené aplikaci
  if (v === activeView || !isView(v)) return;
  // Zpět na sekci: tam, kde uživatel byl (posun uložený v kroku – viewStep), jinak nahoru
  const y = history.state && Number.isFinite(history.state.y) ? history.state.y : null;
  tabGo(v, { noHash: true, keepScroll: y != null }); // Cesty se dvěma a více cestami = Moje cesty jako z lišty
  if (y != null) window.scrollTo(0, y);
}
/*
 * Lety → Přehled → Lety ze spodní lišty: výpis výsledků tam, kde uživatel skončil – dřív go() vždy vyjel nahoru (posun si
 * pamatoval jen krok historie pro Zpět, viewStep). Při odchodu z Letů se uloží posun a první řádek výpisu (mark); při
 * návratu se posun vrátí, jen když je výpis pořád týž – nové hledání ho vyprázdní (startSearch v flights.js), takže
 * jiný první řádek = nové výsledky – a nic se nehledá. Odeslání formuláře hledání (submit) uložený posun zahodí.
 */
let flKept = null;
const flMark = () => { const r = $('#results'); return (r && r.firstElementChild) || null; };
const flKeep = (y, mark) => (y > 0 && mark ? { y, mark } : null);
const flBack = (kept, mark, busy) => (kept && mark && kept.mark === mark && !busy ? kept.y : null);
document.addEventListener('submit', () => { flKept = null; }, true);
// Cesta bez rozpracované cesty ukáže Moje cesty, jsou-li nějaké (trip.js render) – ve statistikách jako Moje cesty
const tripMine = (trip, trips) => !trip && Array.isArray(trips) && trips.some(Boolean);
// kolik cest je v Mých cestách: uložené a rozpracovaná z průvodce, není-li mezi nimi (trip.js entryOf – podle tripId)
const tripCount = (trip, trips) => { const l = Array.isArray(trips) ? trips.filter(Boolean) : []; return l.length + (trip && !l.some(x => x.tripId && x.tripId === trip.created) ? 1 : 0); };
// Sekce z lišty nebo panelu. Cesty se dvěma a více cestami = seznam Moje cesty (rozpracovaná nahoře s „pokračovat ›“):
// rovnou průvodce jedné z nich schovával ostatní za odkaz „‹ Moje cesty“. S jednou cestou průvodce jako dřív.
const tabGo = (v, opts = {}) => go(v, v === 'trip' && tripCount(S.trip, S.trips) >= 2 ? { ...opts, mine: true } : opts);
function go(v, opts = {}) {
  // Plánovač je 🧳 Moje cesty v záložce Cesta: staré odkazy (#planner, zástupce na ploše) i „Otevřít plán →“ vedou
  // na seznam cest – i když je v průvodci rozpracovaná cesta
  if (v === 'planner') { v = 'trip'; opts = { ...opts, mine: true }; }
  // otevřený panel Kdy (datepick.js, počítač) by zůstal ve skryté sekci a jeho posluchače na dokumentu by dál braly Escape
  window.DatePick?.close();
  // kde uživatel byl – Zpět ho tam vrátí (viewStep); bez nového kroku historie (start, Zpět) se posun nečte: čtení
  // scrollY si vynutí rozvržení celé stránky ještě před vykreslením sekce (při startu na telefonu desítky ms navíc)
  const from = activeView, y0 = opts.noHash ? 0 : Math.round(window.scrollY || 0);
  if (from === 'flights' && v !== 'flights') flKept = flKeep(Math.round(window.scrollY || 0), flMark());
  if (from === 'flights' && v !== 'flights') window.reflight = window.reflightDrill = null; // „Změnit let“ (editTrip), ↩ Jiný let: z Letů odešel bez výběru
  // návrat na Lety (ne Zpět – ten má posun v kroku historie): uložený posun, je-li výpis pořád týž
  const flY = v === 'flights' && from !== 'flights' && !opts.noHash && !opts.keepScroll ? flBack(flKept, flMark(), Boolean(window.Flights && Flights.busy && Flights.busy())) : null;
  if (v === 'flights') flKept = null;
  if (flY != null) opts = { ...opts, keepScroll: true };
  activeView = v;
  if (window.Count) Count.view(v, opts.mine || (v === 'trip' && tripMine(S.trip, S.trips))); // souhrnný počet otevření sekce (count.js) – bez údajů o uživateli
  if (v !== 'dashboard') nowAsk = false;
  const a0 = document.activeElement; // před přepnutím: pak už může být na <body>
  $$('.view').forEach(s => s.classList.toggle('active', s.id === 'view-' + v));
  // aktivní sekce i pro čtečku obrazovky (aria-current) – jen barvou by ji nepoznala
  const cur = (el, on) => { el.classList.toggle('active', on); if (on) el.setAttribute('aria-current', 'page'); else el.removeAttribute('aria-current'); };
  $$('.nav-item').forEach(el => cur(el, el.dataset.view === v));
  // v liště webu svítí Země i na Mapě – jedna sekce Svět, mezi nimi přepínač .world-tabs (panel má Mapu zvlášť)
  $$('.web-nav [data-view]').forEach(el => cur(el, el.dataset.view === v || (el.dataset.view === 'countries' && v === 'map')));
  // sekce mimo lištu webu (Objevuj) rozsvítí Další (vidět jen na webu, desktop-web.css)
  $('#menuBtn')?.classList.toggle('active', v !== 'dashboard' && !$('.web-nav a.active'));
  // sekce mimo lištu (z ⋯ Další) rozsvítí Další
  const inBar = v === 'dashboard' || navBar.includes(WORLD_VIEWS.includes(v) ? 'world' : v);
  $$('.mobile-nav .mi').forEach(el => cur(el, el.dataset.view === v || (el.id === 'moreNav' && !inBar)));
  navCount(v);
  if (WORLD_VIEWS.includes(v)) { lastWorld = v; $$('.world-tabs [data-w]').forEach(b => { b.classList.toggle('on', b.dataset.w === v); b.setAttribute('aria-pressed', String(b.dataset.w === v)); }); }
  // Mapa a Země jsou jedna sekce Svět (přepínač nahoře, v liště i v menu „Svět“) – nadpis Svět, ne „Mapa“; podnadpis
  // podle karty (na počítači jsou v panelu zvlášť a pod stejným „Svět“ se nedalo poznat, co je co)
  const nv = NAV.find(x => x[0] === v); $('#pageTitle').textContent = WORLD_VIEWS.includes(v) ? NAV_INFO.world[0] : nv[1]; $('#pageSub').textContent = nv[2];
  // web: nadpis pro čtečku podle viditelného řádku .web-lead (ten je aria-hidden) – lišta webu i stránka říkají „Kdy letět“
  // a „Země“, čtečka by slyšela „Doporučení“ a „Svět“. Řádek „Kdy letět – počasí…“ = nadpis – podnadpis
  const wl = (matchMedia(WEB_MQ).matches || matchMedia(WEBM_MQ).matches) && $(`#view-${v}>.web-lead`);
  if (wl) { const [t, ...sub] = wl.textContent.split(' – '); $('#pageTitle').textContent = t; $('#pageSub').textContent = sub.join(' – '); }
  // i left: 0 – posun na (0, 0) prohlížeč provede bez vynuceného rozvržení stránky (jen top by si ho vyžádal)
  if (!opts.keepScroll) window.scrollTo({ top: 0, left: 0, behavior: 'smooth' });
  if (flY != null) {
    window.scrollTo(0, flY);
    // hledání spuštěné hned po přepnutí (Flights.searchTo: go('flights') a pak startSearch) výpis vyprázdní – pak nahoru
    const m = flMark();
    requestAnimationFrame(() => { if (activeView === 'flights' && flMark() !== m) window.scrollTo({ top: 0, left: 0, behavior: 'smooth' }); });
  }
  if (!opts.noHash) histDo(() => viewStep(v, opts.drill, from === 'dashboard' || opts.drill ? y0 : null));
  if (v === 'map') initMap();
  if (v === 'countries') renderCountries();
  if (v === 'recommend') renderRecs();
  if (v === 'dashboard') renderDash();
  if (v === 'trip') lazyView('trip', '#tripRoot', () => (opts.mine ? Trip.mine() : Trip.render()));
  if (v === 'flights' && window.Flights && Flights.ageCheck) Flights.ageCheck(Boolean(opts.keepScroll)); // výsledky hledání z dřívějška: 🕘 kdy byly
  if (v === 'explore') lazyView('places', '#exploreRoot', () => Places.renderExplore($('#exploreRoot')));
  viewFocus(a0); // až po vykreslení – Objevuj si nadpis překreslí a fokus na starém by spadl na <body>
}
/**
 * Fokus zůstal v sekci, kterou go() právě schovalo (Najít lety, „Otevřít vyhledávač →“ na Přehledu): prohlížeč by ho
 * pustil na začátek stránky a Tab i čtečka by začaly odtamtud. Proto na nadpis nové sekce – h1 ve fotce, je-li vidět,
 * jinak název v liště. Hledání, které hned naběhne, ho přesune dál na průběh (flights.js startSearch).
 * Totéž z patičky webu: stránka sjede nahoru, ale fokus by zůstal dole a další Tab by s ní skočil zpátky do patičky.
 */
function viewFocus(a) {
  if (!a || !a.closest || !(a.closest('.view:not(.active)') || a.closest('.web-foot'))) return;
  // stejné tlačítko i v nové sekci (přepínač Svět Mapa ↔ Země) – Tab pak pokračuje odtamtud, ne od nadpisu
  // dvojče jen u přepínače Svět (Mapa ↔ Země) – dlaždice z Přehledu má dvojče v Letech, fokus ale patří k průběhu hledání
  const sel = a.matches && a.matches('.world-tabs [data-w]') && kbSel(a), twin = sel && $('.view.active ' + sel);
  if (twin && twin.getClientRects().length) return twin.focus({ preventScroll: true });
  headFocus();
}
/** Fokus na nadpis otevřené sekce: h1 ve fotce, je-li vidět, jinak název v liště (viewFocus, sekce z ☰ webu na telefonu). */
function headFocus() {
  const h = $('.view.active h1'), el = h && h.getClientRects().length ? h : $('#pageTitle');
  el.tabIndex = -1; el.focus({ preventScroll: true });
}
/** fn s modulem, který se stahuje až po startu (lazy.js): načtený → hned jako dřív, jinak po načtení; bez zavaděče hned. */
const withMod = (mod, fn) => (window.Lazy ? Lazy.run(mod, fn) : fn());
/**
 * Sekce z modulu, který se stahuje až po startu (lazy.js): načtený → vykreslit hned jako dřív; jinak „Načítám…“ a po
 * načtení vykreslit, je-li sekce pořád otevřená. Modul se nenačetl (výpadek sítě) → hláška a tlačítko Zkusit znovu.
 */
function lazyView(mod, root, render) {
  if (!window.Lazy || Lazy.has(mod)) return render();
  const el = $(root), v = activeView;
  if (el && !el.childElementCount) el.innerHTML = '<div class="card"><div class="faint">⏳ Načítám…</div></div>';
  Lazy.need(mod).then(() => { if (activeView === v) render(); }, () => {
    if (activeView !== v || !el) return;
    el.innerHTML = '<div class="card"><div class="note warn">⚠️ <div>Tahle část aplikace se nenačetla – zkontroluj připojení.</div></div><div class="row" style="margin-top:12px"><button type="button" class="btn primary" data-lazy-retry>Zkusit znovu</button></div></div>';
    $('[data-lazy-retry]', el).onclick = () => { el.innerHTML = ''; lazyView(mod, root, render); };
  });
}
// act = { label, run, ico }: tlačítko v hlášce (↩ Vrátit) – hláška pak vydrží déle, ať se na něj stihne klepnout;
// ico = název ikony Letsi před popiskem (emoji v tlačítku ne)
function toast(msg, kind, ms = 2600, act = null) {
  const t = $('#toast');
  t.innerHTML = (kind === 'err' ? '⚠️ ' : kind === 'info' ? '👆 ' : `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6L9 17l-5-5"/></svg>`) + (act ? `<span>${esc(msg)}</span><button type="button" class="toast-act">${act.ico ? ikona(act.ico) + ' ' : ''}${esc(act.label)}</button>` : esc(msg));
  if (act) $('.toast-act', t).onclick = () => { t.classList.remove('show'); act.run(); };
  // s fokusem na ↩ Vrátit (Tab) počká – zmizelé tlačítko by fokus pustilo na začátek stránky
  const hide = () => { if (t.classList.contains('show') && t.contains(document.activeElement)) t._t = setTimeout(hide, 1000); else t.classList.remove('show'); };
  t.classList.add('show'); clearTimeout(t._t); t._t = setTimeout(hide, act ? Math.max(ms, 6000) : ms);
}
/**
 * Hlášení jen pro čtečku obrazovky (#srSay, role status – zdvořile, nepřeruší): začátek a konec hledání, kdy se na
 * obrazovce mění průběh a výsledky, ale fokus zůstává jinde. Průběžné stavy (až 4× za s) se nehlásí. Text se vloží
 * až po vyprázdnění – stejné hlášení dvakrát po sobě („Hledám…“) čtečka přečte znovu.
 */
function say(msg) {
  const el = $('#srSay'); if (!el) return;
  el.textContent = ''; clearTimeout(el._t);
  el._t = setTimeout(() => { el.textContent = String(msg || ''); }, 60);
}
/**
 * Našeptávač mimo Odkud/Kam (Objevuj, místo do trasy cesty): nabídka .pi-dd s řádky .pi-opt, šipkami vybraný má třídu
 * on. Pro čtečku obrazovky combobox jako Odkud/Kam (listbox, option, aria-activedescendant) – stav se čte z nabídky samé,
 * takže se nemusí měnit každé místo, které ji otevírá, zavírá nebo překresluje. Prázdná nabídka („Nic nenalezeno“) se
 * přečte (#srSay), jinak by čtečka jen ohlásila rozbalení.
 */
function comboAria(input, dd, name) {
  const id = dd.id;
  input.setAttribute('role', 'combobox'); input.setAttribute('aria-autocomplete', 'list'); input.setAttribute('aria-controls', id);
  dd.setAttribute('role', 'listbox'); dd.setAttribute('aria-label', `Návrhy – ${name}`);
  let said = '';
  const sync = () => {
    const open = !dd.hidden;
    let act = null;
    $$('.pi-opt', dd).forEach((o, i) => {
      o.id = `${id}-${i}`; o.setAttribute('role', 'option');
      const on = o.classList.contains('on'); o.setAttribute('aria-selected', String(on)); if (on) act = o;
    });
    input.setAttribute('aria-expanded', String(open));
    if (open && act) input.setAttribute('aria-activedescendant', act.id); else input.removeAttribute('aria-activedescendant');
    const empty = open && !act && $('.pi-empty', dd), msg = empty ? empty.textContent.trim() : '';
    if (msg && msg !== said) say(msg);
    said = msg;
  };
  new MutationObserver(sync).observe(dd, { childList: true, attributes: true, attributeFilter: ['hidden'] });
  sync();
}
/* Přepínače (.seg – Tam i zpět / Jen tam, Flexibilně, Týden, Kdykoliv / Víkendy…, dny v týdnu, ± dny): vybraná
   možnost se pozná jen barvou (třída on, nastavují ji desítky míst ve všech modulech). Pro čtečku obrazovky stav
   aria-pressed podle třídy – jedno hlídání tříd a nově vykreslených přepínačů místo úprav u každého z nich. */
const SEG_BTN = '.seg>button,.dow>button,.ex-cats>button';
function segPressed(b) { const on = String(b.classList.contains('on')); if (b.getAttribute('aria-pressed') !== on) b.setAttribute('aria-pressed', on); }
/* Název sekce v horní liště (Cesta, Země, Plánovač…) je pro čtečku nadpis stránky 1. úrovně – navigace po nadpisech
   začínala až nadpisy 2. úrovně v obsahu. Sekce s vlastním h1 ve fotce (Přehled, Lety, Objevuj bez místa) ho nemají
   dvakrát. Role místo <h1>: lišta vypadá stejně (h1 má jiné písmo); hlídá ho stejné sledování změn jako přepínače. */
function pageHeading() {
  // h1 ve fotce schovaný v CSS (Lety po hledání: sbalený formulář schová fotku s nadpisem; na telefonu i vracející se
  // uživatel) se nepočítá – jinak by stránka s výsledky neměla nadpis 1. úrovně žádný. Rozměry jen u fotky .fl-hero: čtení
  // rozvržení při každé změně stránky zdvojnásobilo přepočty stylu při startu (Přehled, h1 tam schovaný nebývá)
  const t = $('#pageTitle'), h = $('.view.active h1'), own = Boolean(h && (!h.closest('.fl-hero') || h.getClientRects().length));
  if (!t || (t.getAttribute('role') === 'heading') !== own) return;
  if (own) { t.removeAttribute('role'); t.removeAttribute('aria-level'); } else { t.setAttribute('role', 'heading'); t.setAttribute('aria-level', '1'); }
}
/* Jednopísmenná předložka a spojka („v pondělí“, „a 2 další“) ani číslo před slovem („6 h“) nezůstane na konci řádku:
   pevná mezera ve všem, co se na stránku vykreslí (stejné hlídání jako přepínače), místo úprav stovek textů. Dvakrát
   kvůli dvěma za sebou („a v pondělí“) – bez lookbehind, který starší Safari nezná (app.js by se nenačetl). */
const NB = /(^|[\s(„])([aikosuvzAIKOSUVZ])[ \n]+|(\d)[ \n]+(?=[a-zá-ž°%€]|Kč)/g;
const nb = s => s.replace(NB, '$1$2$3\u00a0').replace(NB, '$1$2$3\u00a0');
function tieText(root) {
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let n = root.nodeType === 3 ? root : w.nextNode(); n; n = w.nextNode()) {
    const t = nb(n.data);
    // option bez value a textarea mají v textu svou hodnotu – ta se změnit nesmí
    if (t !== n.data && !(n.parentNode && /^(OPTION|TEXTAREA|SCRIPT|STYLE)$/.test(n.parentNode.nodeName))) n.data = t;
  }
}
new MutationObserver(recs => {
  for (const r of recs) {
    if (r.type === 'attributes') { if (r.target.matches && r.target.matches(SEG_BTN)) segPressed(r.target); continue; }
    r.addedNodes.forEach(tieText);
    for (const n of r.addedNodes) if (n.nodeType === 1) { if (n.matches(SEG_BTN)) segPressed(n); n.querySelectorAll(SEG_BTN).forEach(segPressed); }
  }
  pageHeading();
}).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['class'] });
$$(SEG_BTN).forEach(segPressed);
pageHeading();
tieText(document.body);

/* theme */
// Motiv zvolený přepínačem ('light' / 'dark'), jinak podle systému: nový uživatel má S.theme null (světlý telefon =
// světlý ATLAS). Kdo ATLAS používal dřív, má uložený motiv – i výchozí tmavý, který nejde odlišit od zvoleného – a ten
// mu zůstane. Stejné pravidlo jako skript na začátku index.html (motiv hned při startu, bez probliknutí).
const themeOf = (t, sysLight) => (t === 'light' || t === 'dark' ? t : sysLight ? 'light' : 'dark');
const sysLightMq = window.matchMedia ? window.matchMedia('(prefers-color-scheme: light)') : null;
const themeNow = () => themeOf(S.theme, Boolean(sysLightMq && sysLightMq.matches));
// přepínač v panelu: stálý název „Tmavý režim“ a stav v aria-pressed (dřív text ukazoval stav – „Světlý režim“ ve
// světlém, klepnutí ale zapnulo tmavý); ve světlém motivu tedy říká totéž co akce v ⋯ Další
function applyTheme() { const t = themeNow(); document.documentElement.dataset.theme = t; $('#themeToggle').setAttribute('aria-pressed', String(t === 'dark')); }
function themeRepaint() { applyTheme(); if (window.Flights) Flights.repaintMap(); if (window.Places) Places.retheme(); }
$('#themeToggle').onclick = () => { S.theme = themeNow() === 'dark' ? 'light' : 'dark'; save(); themeRepaint(); };
// přepínač v postranním panelu i z klávesnice (Tab + Enter / mezerník)
$('#themeToggle').onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.currentTarget.click(); } };
// malá tlačítka dole v postranním panelu mají text jen pro čtečku – popisek při najetí a fokusu (CSS [data-tip]) z něj;
// tlačítka přidávají i moduly a pwa.js (až po app.js), proto až při prvním najetí
['mouseover', 'focusin'].forEach(t => $('.side-tools').addEventListener(t, e => { const b = e.target.closest('.side-tools>*'); if (b && !b.dataset.tip) b.dataset.tip = b.textContent.trim(); }));
// bez vlastní volby motiv sleduje systém i za běhu (telefon večer sám přepne na tmavý)
if (sysLightMq) {
  const sysChanged = () => { if (themeOf(S.theme, true) !== themeOf(S.theme, false)) themeRepaint(); };
  if (sysLightMq.addEventListener) sysLightMq.addEventListener('change', sysChanged); else if (sysLightMq.addListener) sysLightMq.addListener(sysChanged);
}
/* mapy: světlé (čitelné i na slunci, výchozí) nebo tmavé – přepínač u mapy světa platí pro všechny mapy v aplikaci */
const MOON = 'M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z', SUN = 'M12 7a5 5 0 1 0 0 10a5 5 0 1 0 0-10zM12 1v2M12 21v2M4.2 4.2l1.4 1.4M18.4 18.4l1.4 1.4M1 12h2M21 12h2M4.2 19.8l1.4-1.4M18.4 5.6l1.4-1.4';
function applyMapStyle() {
  const dark = S.mapStyle === 'dark';
  document.documentElement.dataset.map = dark ? 'dark' : 'light';
  const b = $('#mapStyle'); if (!b) return;
  b.title = dark ? 'Světlá mapa (čitelná i na slunci)' : 'Tmavá mapa'; b.setAttribute('aria-label', b.title); b.innerHTML = ico(dark ? SUN : MOON);
}
$('#mapStyle').onclick = () => { S.mapStyle = S.mapStyle === 'dark' ? 'light' : 'dark'; save(); applyMapStyle(); if (window.Places) Places.retheme(); };

/* ================= STATS ================= */
// odznak u Mapy v panelu: „3 země“ – samotné „0“ nikdo nečetl jako počet navštívených zemí; bez nich žádný
const visBadge = n => (n > 0 ? `${n} ${n <= 4 ? 'země' : 'zemí'}` : '');
function stats() {
  // jen země z dat: kód, který v nich není (obnova zálohy bez načtených zemí, starší data), seznam navštívených
  // v refreshStats neukáže a nejde odebrat – počet a procenta by s ním nesouhlasily; data se nenačetla → všechny
  const v = [...visited].filter(i => byIso[i] || !COUNTRIES.length); const conts = new Set(v.map(i => byIso[i]?.cont).filter(Boolean));
  return { count: v.length, pct: Math.round(v.length / TOT * 100), conts: conts.size };
}
function refreshStats() {
  const st = stats();
  const badge = $('#navBadge'); if (badge) { badge.textContent = visBadge(st.count); badge.hidden = !st.count; }
  if ($('#mapPct')) {
    $('#mapPct').textContent = st.pct + ' %'; $('#mapBar').style.width = st.pct + '%'; $('#mapCount').textContent = st.count; $('#mapCont').textContent = st.conts;
    const chip = $('#mapChip'), zemi = n => n >= 1 && n <= 4 ? 'země' : 'zemí';
    if (chip) chip.innerHTML = `<span><b>${st.pct} %</b> světa · ${st.count} ${zemi(st.count)}</span><small>${st.count ? 'klepni na zemi pro detail' : 'klepni na zemi, kde jsi byl/a'}</small>`;
    const vl = $('#visitedList');
    if (vl) {
      const v = [...visited].filter(i => byIso[i]).sort((a, b) => byIso[a].cs.localeCompare(byIso[b].cs, 'cs'));
      vl.innerHTML = v.length ? v.map(i => `<button type="button" class="pill" data-vi="${i}">${flag(i)} ${esc(byIso[i].cs)}</button>`).join('')
        : '<span class="faint">Zatím žádná – klepni na zemi v mapě, nebo ji napiš do „Přidat zemi“ pod mapou.</span>';
      $$('[data-vi]', vl).forEach(b => b.onclick = () => openCountry(b.dataset.vi));
    }
    // země z proběhlých cest, které na mapě chybí: jedním klepnutím navštívené (jako 🗺️ u cesty v Mých cestách) –
    // vracející se uživatel jinak otevře Svět s 0 % i po cestě
    const mt = $('#mapTrips');
    if (mt) {
      const miss = pastMissing();
      mt.hidden = !miss.length;
      mt.innerHTML = miss.length ? `🧳 <div>Z proběhlých cest na mapě chybí – klepni a přidej:<div class="mtr-ccs">${miss.map(cc => `<button type="button" class="pill" data-tvi="${cc}">${flag(cc)} ${esc(byIso[cc].cs)} ＋</button>`).join('')}</div></div>` : '';
      $$('[data-tvi]', mt).forEach(b => b.onclick = () => { const cc = b.dataset.tvi; setVisited(cc, true); toast('Přidáno: ' + byIso[cc].cs); });
    }
    $('#contBars').innerHTML = CONTS.map(c => { const tot = CONT_TOT[c] || 1; const n = [...visited].filter(i => byIso[i]?.cont === c).length; const p = Math.round(n / tot * 100); return `<div class="cont-row"><div class="ct"><span>${c}</span><b>${n}/${tot}</b></div><div class="progress"><span style="width:${p}%"></span></div></div>`; }).join('');
  }
}

/* ================= DASHBOARD ================= */
/** Dnešek (místní) a počet dní mezi dny YYYY-MM-DD. */
const todayLocal = () => fmtYMD(new Date());
const daysTo = (a, b) => Math.round((Date.parse(b + 'T12:00:00Z') - Date.parse(a + 'T12:00:00Z')) / 864e5);
const inDays = d => (d === 1 ? 'zítra' : `za ${d} ${d <= 4 ? 'dny' : 'dní'}`);
/** Karta „Naplánované cesty“: nejbližší cesta s odpočtem a co ještě zbývá zařídit (bez upozornění – vidět na Přehledu);
 *  null, když jediná nadcházející je nahoře v ↩ Pokračuj nebo 📍 Dnes na cestě (byla by jen druhá karta téhož). */
function nextTripStat() {
  const now = todayLocal();
  const up = S.trips.map((t, i) => ({ t, i })).filter(x => x.t && x.t.start && (x.t.end || x.t.start) >= now).sort((a, b) => a.t.start.localeCompare(b.t.start));
  // rozpracovanou cestu z průvodce ukazuje nahoře karta ↩ Pokračuj (s odpočtem a Pokračovat), probíhající nebo do 2 dnů
  // karta 📍 Dnes na cestě (i „zbývá zařídit“; renderNow před dlaždicemi) – tady ta další, ne podruhé
  const rs = window.Flights && Flights.resumeTrip ? Flights.resumeTrip() : null;
  const next = up.find(x => !nowIdx.includes(x.i) && !(rs && x.t.tripId && x.t.tripId === rs.t.created));
  if (!next && up.length) return null;
  // jen proběhlé cesty: „Naplánované cesty 2“ by po návratu tvrdilo, že nějaké ještě čekají (cesta bez data není proběhlá)
  const allPast = S.trips.length && S.trips.every(t => t && (t.end || t.start) && (t.end || t.start) < now);
  if (!next) return [allPast ? 'Moje cesty' : 'Naplánované cesty', `${S.trips.length}`, allPast ? 'všechny proběhly – naplánuj další' : S.trips.length ? 'Mrkni do Mých cest' : 'Začni plánovat', '<button type="button" class="linkbtn nt-open" data-gop>Moje cesty →</button>'];
  const t = next.t, d = daysTo(now, t.start);
  const todo = (t.checklist || []).filter(x => !x.done && /^Zařídit/i.test(x.t || '')).length;
  const when = d <= 0 ? 'právě probíhá' : inDays(d);
  // „zbývá zařídit“ jen před cestou – na cestě (i v den odletu) už pojištění ani EHIC nikdo nezařizuje
  return [next === up[0] ? 'Nejbližší cesta' : 'Další cesta', `<span class="nt-name">${t.iso && byIso[t.iso] ? flag(t.iso) + ' ' : ''}${esc(t.dest && t.dest !== '—' ? t.dest : t.name)}</span>`,
    `${when}${todo && d > 0 ? ` · zbývá zařídit ${todo}` : ''}`, `<button type="button" class="linkbtn nt-open" data-nt="${next.i}">Otevřít plán →</button>`];
}

/* ---------- 📍 Dnes na cestě ----------
   Karta nahoře na Přehledu od 2 dnů před odjezdem do konce uložené cesty (i zkratka aplikace „Na cestě“ → #now): řádky
   průběhu cesty na dnešek (Trip.timeline – stejné jako ve shrnutí průvodce), ubytování, posun času, 🔖 rezervace.
   Vše z localStorage – funguje i bez signálu, žádné dotazy na server ani partnery (jen předpověď počasí MET Norway přes
   api/weather, uložená taky v localStorage – nowWx). */
// převod tam a zpět: Date.parse propustí i 2026-11-31 (= 1. 12.); na jednom řádku – testy ho berou z app.js po řádcích
const okYmd = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(Date.parse(s + 'T00:00:00Z')) && new Date(s + 'T00:00:00Z').toISOString().slice(0, 10) === s;
const ymdPlus = (ymd, n) => new Date(Date.parse(ymd + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);
/** Místní čas 'YYYY-MM-DDTHH:MM' v zóně tz v okamžiku now (ms); bez známé zóny čas zařízení. */
const wallAt = (tz, now) => {
  const off = tz && window.Ics ? Ics.tzOffset(tz, now) : null, d = new Date(now);
  return off == null ? `${fmtYMD(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}` : new Date(now + off * 6e4).toISOString().slice(0, 16);
};
/* 🚆 Vlaky a busy: čas odjezdu (průvodce ho u přejezdů mezi místy nezná), nástupiště, vůz / místo a kód jízdenky
   zapsané v plánovači (t.rides – PlanShare.rides; úsek = den + odkud + kam). */
const ridesOf = t => (window.PlanShare && t ? PlanShare.rides(t.rides, { kod: true, raw: true }) : []);
// místní čas 'YYYY-MM-DDTHH:MM' + min minut (příjezd odhadem z délky přejezdu)
const dtPlus = (dt, min) => new Date(Date.parse(dt + ':00Z') + min * 6e4).toISOString().slice(0, 16);
/** Úsek vlakem / busem (tvar groundBrief) se zapsaným: čas odjezdu (přepíše ten z plánu), příjezd odhadem, nástupiště… */
function rideOn(g, r) {
  if (!r) return g;
  const dep = r.dep ? `${g.date}T${r.dep}` : g.dep ? String(g.dep).slice(0, 16) : null, same = String(g.dep || '').slice(0, 16) === (dep || ''), min = g.min || r.min || null;
  return { ...g, dep, arr: same ? g.arr || null : dep && min ? dtPlus(dep, min) : null, ...(same ? {} : { arrEst: true }), fromTz: g.fromTz || r.tz, toTz: g.toTz || r.tz, plat: r.plat, seat: r.seat, kod: r.kod || '', noted: true };
}
/**
 * Vlak / bus z plánovače (t.ground) se zapsaným časem, nástupištěm a místem, k tomu zapsané vlaky a busy bez úseku
 * v plánu (přejezdy mezi místy trasy z průvodce, sdílený plán) – ty jen s časem odjezdu (ride: true). Podle odjezdu.
 */
function tripGround(t) {
  const rs = ridesOf(t), K = window.PlanShare ? PlanShare.rideKey : () => '', used = new Set();
  const gs = (Array.isArray(t.ground) ? t.ground : []).filter(g => g && typeof g === 'object').map(g => {
    const r = rs.find(x => !used.has(x) && K(x) === K(g));
    if (r) used.add(r);
    return rideOn(g, r);
  });
  const extra = rs.filter(r => !used.has(r) && r.dep).map(r => ({ ...rideOn({ from: r.from, to: r.to, date: r.date, dep: null, arr: null, kind: r.kind, min: r.min, fromTz: r.tz, toTz: r.tz }, r), ride: true }));
  const k = g => String(g.dep || `${g.date}T12:00`);
  return [...gs, ...extra].sort((a, b) => k(a).localeCompare(k(b)));
}
/**
 * Spoje cesty z plánovače (lety t.legs, vlak / bus t.ground a zapsané vlaky a busy – tripGround) podle odjezdu (bez času
 * jako v poledne). at = okamžik odjezdu (ms; bez času nebo zóny null – odpočet ani „Sbaleno“ si čas nevymýšlí), sw = kdy
 * je cesta v cíli spoje: přílet, bez něj odjezd, spoj bez času až o půlnoci po dni odjezdu (ten den ještě doma).
 */
function tripLegs(t) {
  const list = [...(Array.isArray(t.legs) ? t.legs : []), ...tripGround(t).map(g => ({ ...g, ground: true }))].filter(l => l && okYmd(l.date));
  const utc = (v, tz) => (v && tz && window.Ics ? Ics.localToUtc(String(v).slice(0, 16), tz) : null);
  return list.map(l => {
    const at = utc(l.dep, l.fromTz);
    return { l, at, sw: utc(l.arr, l.toTz) ?? at ?? utc(`${ymdPlus(l.date, 1)}T00:00`, l.fromTz || l.toTz), k: String(l.dep || `${l.date}T12:00`) };
  }).sort((a, b) => a.k.localeCompare(b.k));
}
/** Zóna místa, kde cesta v okamžiku now je: do prvního příletu zóna odjezdu (doma, i v letadle), pak cíl posledního spoje. */
function tripZone(t, now) {
  const ls = tripLegs(t);
  let tz = ls.length ? ls[0].l.fromTz || null : null;
  for (const x of ls) if (x.sw != null && x.sw <= now) tz = x.l.toTz || null;
  return tz;
}
/** Spoj zpět (tripLegs): u cesty z průvodce druhý ze dvou (let / vlak zpět), jinak Trip.legBack – poslední končí, kde první
 *  začal. Vlaky a busy zapsané v plánovači mezi místy trasy (ride) se nepočítají. */
const tripBack = (t, all) => { const ls = all.filter(x => !x.l.ride); return ls.length > 1 && ((t.wizard && ls.length === 2) || (window.Trip && Trip.legBack && Trip.legBack(ls[0].l, ls.at(-1).l))) ? ls.at(-1) : null; };
/**
 * Cesta pro kartu „📍 Dnes na cestě“: od 2 dnů před odjezdem do posledního dne cesty včetně. „Dnes“ = den v místě, kde
 * cesta právě je (zóna ze spojů – v Lisabonu je po půlnoci pražského času ještě včera), jinak den zařízení. Cesty bez
 * data a skončené se nepočítají. Návrat přes půlnoc (dálkový let zpět) – do dne příletu. Víc cest najednou:
 *  1. spoj, který právě letí / jede nebo odjíždí do 24 h (nejbližší) – ráno odletu i večer před dalším odletem;
 *  2. probíhající: cesta se spoji, z průvodce nebo s letem před výletem z plánovače či z Objevuj, pak naposledy začatá
 *     (výlet uprostřed delší cesty), pak dřív končící;
 *  3. nejbližší odjezd;
 *  4. cesta, ze které se už vrátil (spoj zpět přistál) – zbytek dne jen, když není nic jiného.
 * Ostatní probíhající cesty (výlet z plánovače v den letu) jsou v also – karta je ukáže pod dnešními řádky.
 * → { t, i, today, tz, on, day, days, until, end, home, also: [{ t, i, today }] } | null
 */
function tripNow(trips, now = Date.now()) {
  const all = [];
  (Array.isArray(trips) ? trips : []).forEach((t, i) => {
    if (!t || typeof t !== 'object' || !okYmd(t.start)) return;
    const ls = tripLegs(t), arr = ls.length ? String(ls.at(-1).l.arr || '').slice(0, 10) : '', end0 = okYmd(t.end) && t.end >= t.start ? t.end : t.start;
    const end = okYmd(arr) && arr > end0 && daysTo(end0, arr) <= 2 ? arr : end0, tz = tripZone(t, now);
    let today = wallAt(tz, now).slice(0, 10);
    // po odletu už ne „před odjezdem“ (přes datovou hranici se přiletí „včera“)
    if (today < t.start && ls.some(x => x.l.date >= t.start && x.at != null && x.at <= now)) today = t.start;
    const until = daysTo(today, t.start);
    if (today > end || until > 2) return;
    const back = tripBack(t, ls), home = Boolean(back && back.sw != null && back.sw <= now);
    // spoj právě na cestě (= teď) nebo s odjezdem do 24 h
    let soon = null;
    if (!home) for (const y of ls) {
      const v = y.at == null ? null : y.at > now ? (y.at - now <= 864e5 ? y.at : null) : y.sw != null && y.sw > now ? now : null;
      if (v != null && (soon == null || v < soon)) soon = v;
    }
    all.push({ t, i, today, tz, on: until <= 0, day: 1 - Math.min(0, until), days: daysTo(t.start, end) + 1, until: Math.max(0, until), end, home,
      soon, sub: ls.length > 0 || Boolean(t.wizard) || Boolean(String(t.flight || '').trim()) });
  });
  const tier = x => (x.soon != null ? 0 : x.home ? 3 : x.on ? 1 : 2);
  const better = (a, b) => {
    const ta = tier(a), tb = tier(b);
    if (ta !== tb) return ta < tb;
    if (ta === 0 && a.soon !== b.soon) return a.soon < b.soon;
    if (ta === 2) return a.t.start !== b.t.start ? a.t.start < b.t.start : a.sub && !b.sub;
    if (a.sub !== b.sub) return a.sub;
    return a.t.start !== b.t.start ? a.t.start > b.t.start : a.end < b.end;
  };
  let best = null;
  for (const x of all) if (!best || better(x, best)) best = x;
  if (!best) return null;
  const { soon, sub, ...x } = best;
  return { ...x, also: all.filter(y => y !== best && y.on && !y.home).slice(0, 2).map(y => ({ t: y.t, i: y.i, today: y.today })) };
}
/**
 * Řádky průběhu cesty (Trip.timeline) a cesta z průvodce. Ta je pročištěná jako při „Otevřít v průvodci“, jen apostrofy
 * a uvozovky zůstanou (Castel Sant'Angelo jako v Itineráři) – karta všechno escapuje.
 */
const tripWiz = t => { if (!t.wizard || !window.Trip) return null; try { return Trip.sanitizeTrip(JSON.parse(JSON.stringify(t.wizard)), { quotes: true }); } catch (e) { return null; } };
function tripRows(t) {
  const w = tripWiz(t);
  // u cesty z průvodce: aktivity přidané v plánovači (ty od průvodce jsou v jeho programu) a ty od průvodce, které
  // v plánovači smazal nebo přejmenoval (z programu dne pryč – karta ukáže totéž co Itinerář); bez genDays nepoznám které
  const own = {}, drop = {}, arr = v => (Array.isArray(v) ? v : []);
  if (w && t.genDays && typeof t.genDays === 'object') {
    const pd = t.days && typeof t.days === 'object' ? t.days : {};
    for (const d of new Set([...Object.keys(pd), ...Object.keys(t.genDays)])) {
      const a = arr(pd[d]), gen = arr(t.genDays[d]), mine = a.filter(v => !gen.includes(v)), gone = gen.filter(v => !a.includes(v));
      if (mine.length) own[d] = mine;
      if (gone.length) drop[d] = gone;
    }
  }
  let all = [];
  // vlaky a busy s časem, nástupištěm a místem z plánovače: u cesty z průvodce v přejezdu, jinak jako úsek t.ground
  try { all = window.Trip ? Trip.timeline(w || { ...t, ground: tripGround(t) }, { own, drop, rides: ridesOf(t) }) : []; } catch (e) { all = []; }
  return { w, all };
}
/**
 * Které dnešní řádky už proběhly (karta je ztlumí, neschová): řádek s časem, jehož poslední čas v textu („LIS 10:00 →
 * PRG 14:35“ = přílet) je dřív než teď, a řádek bez času před ním (metro na letiště před odletem, program dne před
 * večerním odletem). Po návratu domů (home) proběhlo všechno.
 */
function pastRows(rows, hm, home) {
  const out = rows.map(() => Boolean(home));
  if (home) return out;
  let later = false;
  for (let k = rows.length - 1; k >= 0; k--) {
    const m = [...String(rows[k][2]).replace(/<[^>]*>/g, '').matchAll(/\b(\d{1,2}):(\d{2})\b(\s*\+\d)?/g)].at(-1);
    // přílet „03:45 +1“ (noční let, vlak po půlnoci) končí až zítra – dnes neproběhl, ani když je ráno po 3:45
    if (m && !m[3]) later = later || `${m[1].padStart(2, '0')}:${m[2]}` < hm;
    out[k] = later;
  }
  return out;
}
/**
 * Obsah karty pro cestu z tripNow: řádky průběhu cesty na dnešek a první zítřejší (před odjezdem všechny až do dne
 * odjezdu), místo a ubytování (u trasy přes víc míst to dnešní; jen v cíli – po příletu a do odjezdu zpět), posun času
 * proti Praze, nejbližší odjezd (do 24 h), co ze „Sbaleno“ ještě zbývá (před odjezdem), dnešek ostatních probíhajících
 * cest (x.also) a 🔖 rezervace – i těch cest.
 */
function nowParts(x, now = Date.now()) {
  const t = x.t, { w, all } = tripRows(t), also0 = Array.isArray(x.also) ? x.also : [];
  const tomorrow = ymdPlus(x.today, 1), pl = w && window.Trip ? Trip.placeOn(w, x.today) : null;
  const ls = tripLegs(t), first = ls[0] || null, back = tripBack(t, ls), ahead = ls.find(l => l.at != null && l.at > now) || null;
  // den přeletu / přejezdu mezi místy trasy (Řím → Barcelona večer): navigace do hotelu dalšího místa až po příjezdu –
  // dřív celý den „🏨 Hostel Barcelona · navigovat“, i když cestovatel byl ještě v Římě
  const pl1 = pl && x.on && x.day > 1 ? Trip.placeOn(w, ymdPlus(x.today, -1)) : null;
  const hop = Boolean(pl1 && pl1.name !== pl.name && ls.some(l => l.l.date === x.today && l.sw != null && l.sw > now));
  // právě ve vzduchu (noční let po půlnoci, přestup): dnešní řádky let nemají – karta řekne přílet
  const air = ls.find(l => !l.l.ground && l.at != null && l.sw != null && l.at <= now && l.sw > now) || null;
  // v cíli: po příletu (spoj bez času – už v den odjezdu) a do odjezdu zpět; doma navigace do hotelu nemá smysl
  const there = (!first || first.at == null || first.sw == null || first.sw <= now) && !(back && back.at != null && back.at <= now);
  // posun času proti Praze: tam, kde cesta je (před odjezdem v cíli prvního spoje)
  const tz = x.on ? x.tz : first && first.l.toTz, off = tz && window.Ics ? Ics.tzOffset(tz, now) : null, cz = window.Ics ? Ics.tzOffset('Europe/Prague', now) : null;
  const shift = off != null && cz != null ? off - cz : 0;
  // „odlet“ jen u cesty s letem (spoje, průvodce bez vlaku, text letu); jinak (autem, z Objevuj, ručně) „odjezd“
  const ft = String(t.flight || '').trim(), fly = ls.length ? ls.some(l => !l.l.ground) : w ? !(w.overland && w.overland.on) : Boolean(ft) && !/^🚆/u.test(ft);
  const ck = (Array.isArray(t.checklist) ? t.checklist : []).filter(c => c && !c.done), zar = c => /^Zařídit/i.test(c.t || '');
  // rezervace této cesty, pod nimi ostatních probíhajících (stejná dvakrát jen jednou)
  const seen = new Set(), refs = window.Backup ? [t, ...also0.map(y => y.t)].flatMap(z => Backup.cleanRefs(z.refs)).filter(r => !seen.has(r.co + '\n' + r.kod) && seen.add(r.co + '\n' + r.kod)) : [];
  const rows = all.filter(r => (x.on ? r[0] === x.today : r[0] >= x.today && r[0] <= t.start));
  // den přejezdu na trase přes víc míst: odkud kam („Lisabon → Porto“) – ráno je cestovatel ještě v předchozím místě
  const pl0 = pl && x.on && x.day > 1 ? Trip.placeOn(w, ymdPlus(x.today, -1)) : null;
  // půjčené auto (průvodce) k navigaci do hotelu i ve Waze jen ve dny auta: od vyzvednutí, v den vrácení jen do něj a jen
  // ve městě, kde se spí (auto vrácené ráno před vlakem do dalšího místa ne); auto bez časů (starší cesty) jako dřív
  const car = w && w.car && w.car.mode !== 'skip' ? w.car : null, cf = String((car && car.from) || ''), ct = String((car && car.to) || ''), wall = wallAt(x.tz, now);
  const carOn = Boolean(car) && (!okYmd(cf.slice(0, 10)) || !okYmd(ct.slice(0, 10)) || (x.today >= cf.slice(0, 10)
    && (x.today < ct.slice(0, 10) || (x.today === ct.slice(0, 10) && wall < ct.slice(0, 16) && !(car.doCity && pl && car.doCity.name !== pl.name)))));
  // online check-in dalšího letu (Ryanair, Wizz Air – Ics.checkin): do kdy ho stihnout, dokud je otevřený (místní čas odletu)
  const ci = ahead && !ahead.l.ground && window.Ics ? Ics.checkin({ carrier: ahead.l.carrier, dep: String(ahead.l.dep || '').slice(0, 16), fromTz: ahead.l.fromTz }) : null;
  const ciEnd = ci ? ahead.at - ci.closeH * 36e5 : 0;
  // 🌤️ předpověď (cesta z průvodce – poloha míst): kde dnes jsi (v den přejezdu i odkud), zítřejší další místo trasy;
  // večer před odjezdem cíl na den odjezdu. Po návratu nic (a bez míst ani dotaz na počasí).
  const wx = [];
  if (w && pl && window.Trip && Trip.placePt && !x.home) {
    const add = (on, date, tag) => { const q = Trip.placePt(w, on); if (q && !wx.some(y => y.name === q.name && y.date === date)) wx.push({ ...q, date, tag }); };
    if (x.on) {
      if (pl0 && pl0.name !== pl.name) add(ymdPlus(x.today, -1), x.today, 'dnes');
      add(x.today, x.today, 'dnes');
      if (x.day < x.days && Trip.placeOn(w, tomorrow).name !== pl.name) add(tomorrow, tomorrow, 'zítra');
    } else if (x.until === 1) add(t.start, t.start, 'zítra');
  }
  const past = x.on && x.tz ? pastRows(rows, wall.slice(11, 16), x.home) : rows.map(() => false);
  // za letu řádek právě letícího letu neproběhl: přílet v něm je v místním čase cíle (zóna cesty se přepne až po
  // přistání) – let na západ byl jinak ztlumený, ještě než přistál. Dřívější řádky jsou v čase odletu, ztlumené zůstanou.
  if (air && x.on && x.tz && !x.home) {
    const k = rows.findIndex(r => ['🛫', '✈️', '🛬'].includes(r[1]) && String(r[2]).replace(/<[^>]*>/g, '').startsWith(`${esc(air.l.from)} ${String(air.l.dep).slice(11, 16)} `));
    if (k >= 0) past[k] = false;
  }
  return {
    wx,
    rows, next: x.on ? all.find(r => r[0] === tomorrow) || null : null, past,
    place: pl ? pl.name : t.dest && t.dest !== '—' ? t.dest : t.name, from: pl0 && pl0.name !== pl.name ? pl0.name : '', verb: fly ? 'odlet' : 'odjezd', spoje: Boolean(ls.length || w || ft),
    // car = ten den s půjčeným autem → k navigaci do hotelu i Waze
    hotel: x.on && there && pl && pl.hotel && !hop ? { name: pl.hotel, ...(pl.near ? { near: pl.near } : {}), q: [pl.hotel, pl.city, pl.country].filter(Boolean).join(', '), ...(carOn ? { car: true } : {}) } : null,
    shift, clock: shift ? wallAt(tz, now).slice(11, 16) : '',
    // ck = do kdy je online check-in otevřený ('YYYY-MM-DDTHH:MM' v zóně odletu)
    air: air ? { l: air.l, min: Math.ceil((air.sw - now) / 6e4), hm: String(air.l.arr || '').slice(11, 16) } : null,
    ahead: ahead && ahead.at - now <= 864e5 ? { l: ahead.l, min: Math.ceil((ahead.at - now) / 6e4), ...(ciEnd > now ? { ck: wallAt(ahead.l.fromTz, ciEnd) } : {}) } : null,
    // před odjezdem (v den odjezdu do prvního spoje)
    todo: !x.on || (x.day === 1 && !(first && first.at != null && first.at <= now)) ? { zar: ck.filter(zar).length, bal: ck.filter(c => !zar(c)).length } : null,
    also: also0.map(y => ({ i: y.i, name: String(y.t.name || y.t.dest || ''), rows: tripRows(y.t).all.filter(r => r[0] === y.today) })),
    refs,
  };
}
// odpočet „za 2 h 5 min“: jednotka s pevnou mezerou, na úzkém telefonu se neodtrhne od čísla
const hmTxt = m => (m >= 60 ? `${Math.floor(m / 60)}\u00a0h${m % 60 ? ` ${m % 60}\u00a0min` : ''}` : `${m}\u00a0min`);
const dowLbl = ymd => { const d = new Date(ymd + 'T12:00:00'); return `${['ne', 'po', 'út', 'st', 'čt', 'pá', 'so'][d.getDay()]} ${d.getDate()}. ${d.getMonth() + 1}.`; };
const canCopy = () => Boolean(navigator.clipboard && navigator.clipboard.writeText);
/**
 * „vlak do Porta“: 2. pád jednoslovného jména místa jen tam, kde je koncovka jistá (Porto → Porta, Praha → Prahy,
 * Florencie zůstane); jinak null a karta napíše „Lisabon → Porto“ (Lisabonu, ale Říma – podle koncovky se nepozná).
 */
const doGen = s => {
  const n = String(s || '').trim();
  if (!/^\p{Lu}\p{Ll}+$/u.test(n)) return null;
  if (/[bcčdďfghjklmnňprřsštťvzž]o$/u.test(n)) return n.slice(0, -1) + 'a';
  if (/[bdfghklmnprstvz]a$/u.test(n) && !/gna$/u.test(n)) return n.slice(0, -1) + 'y';
  return /ie$/u.test(n) ? n : null;
};
/** Řádek nejbližšího vlaku / busu: „🚆 Vlak do Porta v 10:42 – za 1 h 20 min · nástupiště 4 · vůz 3, místo 45 · nádraží
 *  v mapě“ (odjezd až zítra – den předem: „zítra v 10:42“). */
function rideAhead(l, today) {
  const k = String(l.kind || ''), bus = /bus/.test(k) && !/vlak/.test(k), g = doGen(l.to);
  const what = `${bus ? '🚌 Bus' : /bus/.test(k) ? '🚆 Spoj' : '🚆 Vlak'} ${g ? `do ${esc(g)}` : `${esc(l.from)} → ${esc(l.to)}`}`;
  // nádraží v mapě: zapsané (z plánu „hl.n.“), jinak hledání nádraží ve městě odjezdu
  const q = l.fromStation ? `${l.fromStation}, ${l.from}` : `${bus ? 'autobusové nádraží' : 'vlakové nádraží'} ${l.from}`;
  return `${what} ${String(l.dep).slice(0, 10) > today ? 'zítra ' : ''}v\u00a0<b>${String(l.dep).slice(11, 16).replace(/^0/, '')}</b> – <b data-nw="cd"></b>${l.plat ? ` · nástupiště\u00a0<b>${esc(l.plat)}</b>` : ''}${l.seat ? ` · ${esc(l.seat)}` : ''}${l.kod ? ` · kód <b>${esc(l.kod)}</b>` : ''}`
    + ` · <a href="${esc(safeUrl(`https://www.google.com/maps/search/?api=1&query=${enc(q)}`))}" target="_blank" rel="noopener">${bus ? '🚏' : '🚉'}\u00a0nádraží\u00a0↗</a>`;
}
/** Karta „📍 Dnes na cestě“ (HTML). Hodiny a odpočet se doplňují každou minutu do [data-nw] (renderNow). */
function nowCard(x, p) {
  const t = x.t, tag = d => (d === x.today ? 'dnes' : d === ymdPlus(x.today, 1) ? 'zítra' : dowLbl(d));
  // den programu: trasa od ubytování pěšky (Google Maps i Mapy.com), celodenní výlet spoji – jako v programu (places.js)
  const walk = r => {
    const m = r[3], u = m && m.day.items.length && m.plan.center && window.Places && Places.dayRoute ? Places.dayRoute(m.plan.center, m.day) : null;
    return u && u.url ? ` <span class="nw-walk">${u.trip ? '🚆 cesta na výlet' : u.hike ? '🥾 túra' : '🗺️ trasa pěšky'}: <a href="${esc(safeUrl(u.url))}" target="_blank" rel="noopener">Google Maps ↗</a>${u.mapy ? ` · <a href="${esc(safeUrl(u.mapy))}" target="_blank" rel="noopener">Mapy.com ↗</a>` : ''}</span>` : '';
  };
  const row = (r, d, past) => `<li${past ? ' class="nw-past"' : ''}><span class="nw-i">${r[1]}</span><span>${d ? `<span class="nw-d">${tag(r[0])}</span>` : ''}${r[2]}${walk(r)}</span></li>`;
  // po návratu domů (poslední den, spoj zpět přistál) už ne „na cestě“ – karta zůstane do půlnoci kvůli kódům a plánu
  const head = x.home ? `${ikona('domov')} Zpátky doma · <b>${esc(p.place)}</b> <span class="faint">· den ${x.day} z ${x.days}</span>`
    : x.on ? `${ikona('misto')} Dnes na cestě · den ${x.day} z ${x.days} · ${p.from ? `${esc(p.from)} → ` : ''}<b>${esc(p.place)}</b>`
    : `${ikona('kalendar')} ${x.until === 1 ? 'Zítra' : `Za ${x.until} dny`} ${p.verb} · <b>${esc(p.place)}</b> <span class="faint">${dowLbl(t.start)}</span>`;
  const h = Math.abs(p.shift) / 60, shift = `o ${String(h).replace('.', ',')}\u00a0h ${p.shift < 0 ? 'méně' : 'víc'} než v Praze`;
  // online check-in: řádek 📲 v průběhu cesty je jen v den otevření – večer předem a ráno odletu čas zavření tady
  // (pevné mezery: „do zítra 4:25“ se na úzkém telefonu neroztrhne)
  const ck = p.ahead && p.ahead.ck ? ` · online check-in do\u00a0${p.ahead.ck.slice(0, 10) > x.today ? 'zítra\u00a0' : ''}<b>${p.ahead.ck.slice(11, 16).replace(/^0/, '')}</b>` : '';
  // 🌤️ předpověď z mezipaměti (renderNow – nowWx): místo dnes, zítřejší další místo; stará nebo bez signálu „předpověď z 7:15“
  const wx = p.wxNow && window.Weather ? p.wxNow.rows.map((r, k, a) => `<span class="nw-wx">${r.tag === 'zítra' ? 'zítra ' : ''}${esc(r.name)} ${Weather.badge(r.w)}${k === a.length - 1 && p.wxNow.from ? ` <span class="faint">předpověď z\u00a0${esc(p.wxNow.from)}</span>` : ''}</span>`) : [];
  const meta = [
    p.air ? `<span>✈️ Let ${esc(p.air.l.from)} → ${esc(p.air.l.to)} · přílet${p.air.hm ? ` <b>${p.air.l.arrEst ? '~' : ''}${esc(p.air.hm.replace(/^0/, ''))}</b> <span class="faint">místního času</span>` : ''}, za\u00a0${hmTxt(p.air.min)}</span>` : '',
    p.ahead ? `<span>${p.ahead.l.ground ? rideAhead(p.ahead.l, x.today) : `✈️ Odlet ${esc(p.ahead.l.from)} → ${esc(p.ahead.l.to)} <b data-nw="cd"></b>${ck}`}</span>` : '',
    ...wx,
    p.shift && !x.home ? `<span>🕐 ${x.on ? 'Místní čas <b data-nw="clock"></b> – ' : 'V cíli je '}${shift}</span>` : '',
    p.hotel ? `<span>🏨 ${esc(p.hotel.name)}${p.hotel.near ? ` <span class="faint">(${esc(p.hotel.near)})</span>` : ''}${window.Places && Places.gmDir ? ` · <a href="${esc(safeUrl(Places.gmDir('', [p.hotel.q], 'transit')))}" target="_blank" rel="noopener">navigovat ↗</a>` : ''}${p.hotel.car && window.SearchHelp ? ` <a class="app-chip" href="${esc(safeUrl(window.SearchHelp.wazeUrl({ q: p.hotel.q })))}" target="_blank" rel="noopener" title="Najít ubytování ve Waze a navigovat autem">${ikona('auto')} Waze</a>` : ''}</span>` : '',
  ].filter(Boolean);
  // před odjezdem řádky po dnech (dnes, zítra, den odjezdu)
  // dnešek ostatních probíhajících cest (výlet z plánovače či z Objevuj v den letu) – jedním řádkem s odkazem na plán
  const also = (p.also || []).map(a => `<li class="nw-also"><span class="nw-i">📌</span><span><span class="nw-d">také dnes</span><b>${esc(a.name)}</b>${a.rows.map(r => ` · ${/^(📍|📝)$/u.test(r[1]) ? '' : `${r[1]} `}${r[2]}`).join('')} · <button type="button" class="linkbtn" data-nw-plan="${a.i}">Otevřít plán →</button></span></li>`).join('');
  const body = p.rows.map((r, k) => `${x.on || (k && p.rows[k - 1][0] === r[0]) ? '' : `<li class="nw-day">${tag(r[0])}</li>`}${row(r, false, p.past && p.past[k])}`).join('') || (x.on && also ? '' : `<li class="faint"><span class="nw-i">🌤️</span><span>${x.on ? 'Dnes nic naplánovaného' : p.spoje ? 'Časy spojů v plánu nemáš – ověř je v rezervaci' : 'Do odjezdu nic naplánovaného'}</span></li>`);
  const refs = p.refs.length ? `<div class="nw-refs">${p.refs.map(r => `<div class="nw-ref"><span>🔖${r.co ? ` ${esc(r.co)}` : ''}</span>${r.kod ? `<code>${esc(r.kod)}</code>${canCopy() ? `<button type="button" class="nw-copy" data-copy="${esc(r.kod)}" aria-label="Zkopírovat kód ${esc(r.kod)}">Kopírovat</button>` : ''}` : ''}${r.pozn ? `<span class="faint">${esc(r.pozn)}</span>` : ''}</div>`).join('')}</div>` : '';
  const todo = p.todo && (p.todo.zar || p.todo.bal) ? `<div class="nw-todo">🧾 Před cestou zbývá ${[p.todo.zar && `zařídit ${p.todo.zar}`, p.todo.bal && `sbalit ${p.todo.bal}`].filter(Boolean).join(' a ')} · <button type="button" class="linkbtn" data-nw-plan="${x.i}">odškrtat v plánu →</button></div>` : '';
  return `<div class="card now-card" id="nowCard" tabindex="-1" role="region" aria-label="Dnes na cestě">
    <div class="nw-top"><div class="nw-h">${head}</div><button type="button" class="linkbtn nw-open" data-nw-plan="${x.i}">Celý plán →</button></div>
    ${meta.length ? `<div class="nw-meta">${meta.join('')}</div>` : ''}
    <ul class="nw-rows">${x.on ? body + also : also + body}${p.next ? row(p.next, true).replace('<li>', '<li class="nw-next">') : ''}</ul>${refs}${todo}</div>`;
}
/** #now bez cesty na kartu: krátce, že žádná neprobíhá, a nejbližší naplánovaná. */
function nowNone() {
  const today = todayLocal(), n = S.trips.map((t, i) => ({ t, i })).filter(y => y.t && okYmd(y.t.start) && y.t.start > today).sort((a, b) => a.t.start.localeCompare(b.t.start))[0];
  return `<div class="card now-card none" id="nowCard" tabindex="-1" role="region" aria-label="Na cestě"><div class="nw-h">${ikona('misto')} Žádná cesta právě neprobíhá</div><div class="nw-meta"><span>${n
    ? `Nejbližší: <b>${esc(n.t.dest && n.t.dest !== '—' ? n.t.dest : n.t.name)}</b> ${fmtDate(n.t.start)} (${inDays(daysTo(today, n.t.start))}) · <button type="button" class="linkbtn" data-nw-plan="${n.i}">Otevřít plán →</button>`
    : 'Naplánovanou cestu zatím nemáš · <button type="button" class="linkbtn" data-nw-go="planner">Moje cesty →</button>'}</span></div></div>`;
}
/** Cesta poskládaná v průvodci, ale neuložená do plánovače (Trip.unsavedNow): karta by na cestě nic neukázala –
 *  nabídnout uložení jedním klepnutím (bez něj by „Dnes na cestě“ tvrdil, že cestu nemáš). Sdílená (otevřená
 *  z odkazu kamaráda) jako jeho cesta – kdo jen prohlíží, nemá číst „Cesta … právě probíhá“ jako svou. */
function nowUnsaved(today) {
  const u = window.Trip && Trip.unsavedNow ? Trip.unsavedNow(today) : null;
  if (!u) return '';
  const d = daysTo(today, u.start);
  return `<div class="card now-card none" id="nowCard" tabindex="-1" role="region" aria-label="Na cestě"><div class="nw-h">${ikona('misto')} ${u.shared ? 'Sdílená cesta' : 'Cesta'} ${u.cc ? flag(u.cc) + ' ' : ''}${esc(u.label)} ${d > 0 ? 'začíná ' + inDays(d) : 'právě probíhá'}</div><div class="nw-meta"><span>${u.shared ? 'Od kamaráda – jedeš taky? Ulož si ji' : 'Ještě není v Mých cestách – ulož ji'} a tady uvidíš na každý den program, ubytování a spoje, i bez signálu. <button type="button" class="linkbtn" data-nw-save>Uložit do Mých cest</button></span></div></div>`;
}
/* 🌤️ Počasí na kartě: předpověď MET Norway (Weather.forecast – jeden dotaz na všechna místa karty) uložená
   v localStorage, ať je vidět i bez signálu. Jen když karta místa chce (na cestě, den před odjezdem) – jinak žádný dotaz.
   { 'lat,lon': { den: [kód, max, min, srážky %, kdy staženo (ms)] } } */
const NWX_LS = 'atlas_nowwx', NWX_TTL = 2 * 36e5; // dnešní předpověď se přes den moc nemění – nejvýš jednou za 2 h
let nwxMem = null, nwxBusy = false, nwxFail = 0;
function nwxLoad() {
  if (!nwxMem) { try { const v = JSON.parse(localStorage.getItem(NWX_LS)); nwxMem = v && typeof v === 'object' && !Array.isArray(v) ? v : {}; } catch (e) { nwxMem = {}; } }
  return nwxMem;
}
/**
 * Předpověď míst karty (nowParts → wx) z mezipaměti → { rows: [{ name, tag, w: { code, hi, lo, pop } }], from }: místo
 * bez předpovědi na ten den vynechá; from = kdy byla stažená ('7:15', jiný den '23. 10. 21:40' v místním čase cesty),
 * když je starší než 2 h (nová se nestáhla) nebo je telefon bez signálu – jinak ''.
 */
function nowWx(pts, cache, now, { tz = null, offline = false } = {}) {
  const rows = [], ats = [];
  for (const q of Array.isArray(pts) ? pts : []) {
    const c = cache && window.Weather ? cache[Weather.key(q.lat, q.lon)] : null, d = c && typeof c === 'object' ? c[q.date] : null;
    if (!Array.isArray(d) || !d.slice(0, 3).every(Number.isFinite) || !(d[4] > 0)) continue;
    rows.push({ name: q.name, tag: q.tag, w: { code: d[0], hi: d[1], lo: d[2], pop: Number.isFinite(d[3]) ? d[3] : null } });
    ats.push(d[4]);
  }
  const at = ats.length ? Math.min(...ats) : 0, wl = wallAt(tz, at);
  const from = !rows.length || !(offline || now - at >= NWX_TTL) ? '' : `${wl.slice(0, 10) === wallAt(tz, now).slice(0, 10) ? '' : `${+wl.slice(8, 10)}.\u00a0${+wl.slice(5, 7)}.\u00a0`}${wl.slice(11, 16).replace(/^0/, '')}`;
  return { rows, from };
}
/** Chybějící nebo starší než 2 h předpověď míst karty: stáhnout, uložit (starší než 3 dny pryč) a kartu překreslit. */
function nowWxFetch(pts, now) {
  if (nwxBusy || !window.Weather || !pts.length || navigator.onLine === false || now - nwxFail < 6e5) return;
  const cache = nwxLoad(), need = pts.filter(q => { const d = (cache[Weather.key(q.lat, q.lon)] || {})[q.date]; return !Array.isArray(d) || !(now - d[4] < NWX_TTL); });
  if (!need.length) return;
  nwxBusy = true;
  // telefon na pražském čase v Lisabonu po půlnoci: v cíli je ještě včera (den karty) – rozsah předpovědi od dne cíle,
  // jinak by Weather den „v minulosti“ vynechal a počasí mezi 0 a 1 h z karty zmizelo
  const first = need.map(q => q.date).sort()[0], dn = first < fmtYMD(new Date(now)) ? new Date(`${first}T12:00:00`) : new Date(now);
  Weather.forecast(need.map(q => ({ lat: q.lat, lon: q.lon, date: q.date })), { now: dn }).then(res => {
    const at = now; // okamžik vykreslení karty (s ním se pak porovnává stáří)
    res.forEach((w, k) => { if (w) { const key = Weather.key(need[k].lat, need[k].lon); cache[key] = { ...(cache[key] || {}), [need[k].date]: [w.code, w.hi, w.lo, w.pop, at] }; } });
    if (!res.some(Boolean)) { nwxFail = at; return; }
    for (const [key, days] of Object.entries(cache)) {
      for (const [d, v] of Object.entries(days || {})) if (!Array.isArray(v) || !(at - v[4] < 3 * 864e5)) delete days[d];
      if (!days || !Object.keys(days).length) delete cache[key];
    }
    try { localStorage.setItem(NWX_LS, JSON.stringify(cache)); } catch (e) { /* plné úložiště – předpověď aspoň do zavření */ }
    renderNow();
  }, () => { nwxFail = now; }).finally(() => { nwxBusy = false; });
}
// odpočet do odjezdu a místní čas do [data-nw] karty (renderNow každou minutu, náhled ve Shrnutí jednou)
const nwTick = p => ({ cd: p.ahead ? 'za ' + hmTxt(p.ahead.min) : '', clock: p.clock.replace(/^0/, '') });
// nowAsk: otevřeno přes #now – bez cesty aspoň poznámka; nowIdx: cesty v kartě, i „také dnes“ (dlaždice Nejbližší
// cesta je neopakuje)
let nowAsk = false, nowShown = '', nowIdx = [];
/** Karta nahoře na Přehledu; překreslí se jen při změně, hodiny a odpočet se jen přepíšou (výběr kódu zůstane). */
function renderNow() {
  const el = $('#nowTrip'); if (!el) return;
  const now = Date.now();
  let x = null, p = null, h = '';
  // poškozená uložená cesta nesmí rozbít Přehled – karta se pak jen neukáže
  try {
    x = tripNow(S.trips, now); p = x && nowParts(x, now);
    if (p && p.wx.length) p.wxNow = nowWx(p.wx, nwxLoad(), now, { tz: x.tz, offline: navigator.onLine === false });
    h = p ? nowCard(x, p) : nowUnsaved(todayLocal()) || (nowAsk ? nowNone() : '');
  } catch (e) { p = null; h = ''; }
  nowIdx = p && x ? [x.i, ...(x.also || []).map(y => y.i)] : [];
  if (h !== nowShown) {
    nowShown = h; el.innerHTML = h; el.hidden = !h;
    $$('[data-nw-plan]', el).forEach(b => b.onclick = () => openTrip(+b.dataset.nwPlan));
    $$('[data-nw-go]', el).forEach(b => b.onclick = () => go(b.dataset.nwGo));
    // uložit cestu z průvodce a zůstat na Přehledu – karta se hned překreslí na „Dnes na cestě“ (i dlaždice cest)
    $$('[data-nw-save]', el).forEach(b => b.onclick = () => { Trip.saveToPlanner({ stay: true, now: true }); renderDashStats(); });
    $$('[data-copy]', el).forEach(b => b.onclick = () => navigator.clipboard.writeText(b.dataset.copy).then(() => toast('Zkopírováno: ' + b.dataset.copy), () => toast('Kód se nepodařilo zkopírovat – podrž na něm prst', 'err')));
  }
  if (!p) return;
  if (p.wx.length) nowWxFetch(p.wx, now);
  const cd = $('[data-nw="cd"]', el), clock = $('[data-nw="clock"]', el), v = nwTick(p);
  if (cd && p.ahead) cd.textContent = v.cd;
  if (clock) clock.textContent = v.clock;
}
/**
 * Náhled karty ve Shrnutí cesty (trip.js): uložená cesta t na začátku 1. dne (půlnoc v místě odjezdu) tímtéž kódem jako
 * karta na Přehledu (tripNow → nowParts → nowCard), ať se nerozejdou. Jen tahle cesta a bez předpovědi (na ten den ještě
 * není). Tlačítka neaktivní (náhled nic nemění), bez id (skutečná karta může být zároveň na Přehledu), čtečce „Náhled
 * karty“. '' = nejde.
 */
function nowPreview(t) {
  try {
    const tz = (tripLegs(t)[0] || { l: {} }).l.fromTz, at = `${t.start}T00:00`;
    const now = (tz && window.Ics && Ics.localToUtc(at, tz)) || new Date(at).getTime(), x = tripNow([t], now), p = x && nowParts(x, now);
    return p ? nowCard(x, p).replace(' id="nowCard"', '').replace('aria-label="Dnes na cestě"', 'aria-label="Náhled karty Dnes na cestě"').replace(/<(button) /g, '<$1 disabled ')
      .replace(/<b data-nw="(cd|clock)"><\/b>/g, (m, k) => `<b data-nw="${k}">${nwTick(p)[k]}</b>`) : '';
  } catch (e) { return ''; }
}
/**
 * Potřebuje Přehled při startu průvodce (trip.js, stahuje se až po startu – lazy.js)? Rozpracovaná cesta z průvodce
 * (↩ Pokračuj, neuložená cesta na kartě „Dnes na cestě“; ne sestavená a uložená v plánovači) nebo cesta v okně karty
 * „Dnes na cestě“ (průběh dne – Trip.timeline). Zda se karta ukáže, na průvodci nezávisí (tripNow bez něj).
 */
function tripSoon() {
  try {
    const w = S.trip, saved = w && w.step === 'summary' && w.created && (S.trips || []).some(x => x && x.tripId === w.created);
    return Boolean((w && w.flight && w.flight.out && !saved) || tripNow(S.trips));
  } catch (e) { return true; }
}
/** Zkratka aplikace „Na cestě“ (#now): Přehled s kartou nahoře (bez probíhající cesty poznámka s nejbližší cestou). */
function showNow() {
  nowAsk = true;
  go('dashboard');
  const c = $('#nowCard'); if (c) c.focus({ preventScroll: true });
}
/* ---------- ✨ Co je nového ----------
   Novinky a kde je v aplikaci najít (nejnovější nahoře), poslední na konci položky = id: WN_ID, se kterým přibyla
   (podle něj se pozná, co uživatel už viděl). Po aktualizaci je ukáže lišta dole a okno Co je nového (Další /
   postranní panel) – jen ty od posledního otevření. Archiv se nevede: novinky starší než ~6 týdnů z pole mažeme.
   WN_ID = verze sady (O aplikaci ji ukazuje, uvítání nováčka se k ní váže). První prvek = ikona Letsi (ikona()), ne emoji. */
const WN_ID = '2026-12-18a';
const WHATS_NEW = [
  ['misto', 'Náhled karty Dnes na cestě', 've <b>Shrnutí</b> cesty pod Průběhem cesty klepni na <b>Ukázat náhled</b> a uvidíš, co ti karta <b>Dnes na cestě</b> ukáže na <b>Přehledu</b> 1. den cesty – program, ubytování i spoje.', '2026-12-18a'],
  ['let', 'Zpáteční ze dvou letenek', 'v <b>Letech</b> do konkrétního cíle ukážu cenu, i když Aviasales zná jen let tam a let zpět zvlášť – složím ji ze dvou jednosměrných letenek. Každou kupuješ zvlášť a cena je orientační.', '2026-12-17a'],
  ['kalendar', 'Termín v kalendáři', 'pole <b>Kdy</b> teď otevře kalendář – klepni na den odletu a pak na den návratu. Ve <b>Flexibilně</b> vybereš příští 2 týdny, 2 měsíce nebo celý měsíc. Funguje v <b>Letech</b> i v hledání na <b>Přehledu</b>.', '2026-12-05a'],
  ['kompas', 'Odvoz z letiště, eSIM a vstupenky', 'v průvodci cestou najdeš u letu odvoz z letiště, u auta další půjčovny a ve <b>Shrnutí</b> datovou eSIM pro země, kde neplatí roaming jako doma, a pomoc s náhradou za zpožděný let, v <b>Objevuj</b> vstupenky a výlety ve městě.', '2026-11-30b'],
  ['stahnout', 'Letsi na telefonu jako web', 'v prohlížeči teď sekce najdeš v menu <b>☰</b> vpravo nahoře a tlačítkem <b>Nainstalovat</b> si přidáš aplikaci na plochu, otevře se přes celou obrazovku. Máš-li Letsi na ploše, nic se pro tebe nemění.', '2026-11-30a'],
  ['kalendar', 'Prodloužené víkendy a kam za teplem', 'na počítači v prohlížeči najdeš na konci <b>Přehledu</b> nejbližší prodloužené víkendy – klikni na <b>Kam?</b> a najdu lety na ty dny –, kam letět tenhle měsíc za teplem a časté otázky. Místo levého panelu je tam nahoře lišta s hlavními sekcemi.', '2026-11-29a'],
  ['napoveda', 'Řekni mi, co ti vadí', 'Letsi je zatím testovací verze. Pod <b>Další</b> (na počítači v prohlížeči vpravo nahoře, v nainstalované aplikaci vlevo dole) najdeš <b>Napiš, co ti vadí</b> a na <b>Přehledu</b> se občas zeptám na jednu krátkou otázku – nejvýš jednou denně a jde ji zavřít <b>Teď ne</b>.', '2026-11-27a'],
  ['novinky', 'ATLAS je teď Letsi', 'nový vzhled, kukátko, které hledá s tebou, nové ikony a adresa letsi.cz. Cesty a nastavení z dřívější adresy se sem samy nepřenesou – zálohu ze souboru obnovíš přes <b>Další</b> → <b>Záloha do souboru</b> (na počítači v prohlížeči je Další vpravo nahoře, v nainstalované aplikaci vlevo dole v <b>O aplikaci a soukromí</b>).', '2026-11-26c'],
  ['cestujici', 'Pomáhat se zlepšováním', 'když chceš, zapni pod <b>Další</b> → <b>Pomáhat se zlepšováním</b> (na počítači v prohlížeči je Další vpravo nahoře, v nainstalované aplikaci vlevo dole v <b>O aplikaci a soukromí</b>). Aplikace pak posílá, které obrazovky otevíráš a jaké hlavní akce děláš – nikdy co píšeš, kam jedeš, ceny ani nic o tobě. Záznam se smaže do 31 dnů a vypneš to tamtéž. Ve výchozím stavu je to vypnuté.', '2026-11-26b'],
  ['oblibene', 'Letsi Plus', 'podívej se, co zůstane zdarma a co chystáme navíc – a řekni nám, kolik by ti stálo za to. Najdeš to pod <b>Další</b> → <b>Letsi Plus</b> (na počítači v prohlížeči vpravo nahoře, v nainstalované aplikaci vlevo dole).', '2026-11-26a'],
  ['let', 'Letenku už máš?', 'na <b>Přehledu</b> doplníš zbytek cesty – trasu, ubytování i program.', '2026-11-26a'],
  ['skryt', 'Soukromí', 'počítám jen souhrnné denní počty, žádné sledování jednotlivců, pokud sám nezapneš Pomáhat se zlepšováním. Podrobnosti pod <b>Další</b> (na počítači v prohlížeči vpravo nahoře, v nainstalované aplikaci vlevo dole) → <b>O aplikaci a soukromí</b>.', '2026-11-25a'],
];
// Úplně nový uživatel (nic uloženého): místo seznamu novinek krátké „Vítej“ ve 3 krocích – novinky by ho jen zahltily.
// Uvítání vydrží celou první návštěvu, dokud ho uživatel neskryje: atlas_wn = WN_ID + WN_NEW. Bez toho by po výběru
// domova nebo prvním hledání (už „není nový“) místo uvítání vyskočily novinky – pro někoho, kdo aplikaci otevřel
// před minutou, nic nového. Novinky pak uvidí až s další sadou (jiné WN_ID). Při dalším otevření se skryje samo
// (wnAtStart), když už uživatel hledal.
const WN_NEW = '+vitej';
const firstVisit = seen => seen == null && !S.home && !S.trip && !S.trips.length && !S.recent.length && !S.watch.length;
/** Co ukázat v kartě novinek: 'welcome' (uvítání), 'news' (novinky), '' (nic – skryté). seen = atlas_wn. */
const wnMode = (seen, id = WN_ID) => (seen === id ? '' : seen === id + WN_NEW || firstVisit(seen) ? 'welcome' : 'news');
/**
 * Při startu, dřív než odkaz něco uloží: úplně nový uživatel má dostat uvítání, i když přišel z odkazu kamaráda (cesta
 * #trip=, plán #plan=, nabídka, „Jede někdo se mnou?“) nebo rovnou na Lety. Přehled se vykreslí až po importu cesty
 * nebo prvním hledání – firstVisit by pak vrátil false a nováček by místo „Vítej“ dostal desítky novinek o funkcích,
 * které nikdy neviděl. Přenos z jiného zařízení (#sync=) nováček není. Kdo se vrací a už hledal lety (Nedávno) nebo
 * hlídá cenu, uvítání viděl celou první návštěvu – skryje se samo jako po „Rozumím“ (WN_ID, žádné novinky navíc):
 * na telefonu by jinak nad radarem odsouvalo hlídané ceny o čtyři obrazovky níž a vítalo ho návodem na první hledání.
 * → nová hodnota atlas_wn, nebo null (beze změny).
 */
const wnAtStart = (seen, hash, id = WN_ID) => (!/^#sync=/.test(String(hash || '')) && firstVisit(seen) ? id + WN_NEW : seen === id + WN_NEW && (S.recent.length || S.watch.length) ? id : null);
/**
 * Uvítání ještě během první návštěvy: nováček, který už hlídá cenu (prošel hledání až po ♡) nebo má cestu v Mých
 * cestách (hledání → Naplánovat celou cestu → průvodce), návod na první hledání nepotřebuje – při návratu na Přehled by
 * nad radarem jen odsouval jeho hlídanou cenu a rozpracovanou cestu. → true = skrýt jako „Rozumím“.
 * Mizí jen při vykreslení Přehledu (návrat z Letů, Cest), ne pod rukama; při dalším startu rozhoduje wnAtStart.
 */
// uvítání: odkud jsou ceny a kde se kupuje (About.buyLine – podle /api/health) + že je to zdarma
const wcHow = h => `${window.About && About.buyLine ? About.buyLine(h) : ''} Zdarma, bez placených pozic.`.trim();
const wnDoneNow = (mode, s) => mode === 'welcome' && ((s.watch || []).length > 0 || (s.trips || []).length > 0);
/** Kam „Začít hledat“ v uvítání dá kurzor: Přehled se ptá na domov (askHome – čipy pod Odkud) a Odkud je prázdné → 'from', jinak 'to' (Kam). */
const wcGoTo = (askHome, fromCount) => (askHome && !fromCount ? 'from' : 'to');
let wnFirst = false; // v tomhle otevření se ukázalo uvítání: 💡 tipy až příště (renderDashTip) – dvě rady naráz zahltí
// novinka se ukazuje nejvýš 14 dní od vydání (id = datum), pak už nikomu – kdo ji neviděl, dostane jen čerstvé (majitel 27. 11.)
const WN_DAYS = 14;
// „~350 Kč“, „~3 h 25“ v textu novinek s pevnou mezerou – na úzkém telefonu se jednotka neodtrhne od čísla
const wnUnit = s => s.replace(/(\d) (?=(Kč|km|h|min|°C)(?![\p{L}]))/gu, '$1\u00a0').replace(/(\d\u00a0h) (?=\d)/g, '$1\u00a0');
const wnLi = ([ic, title, text]) => `<li><span class="wn-ic" aria-hidden="true">${ikona(ic)}</span><div><b>${esc(title)}</b> – ${wnUnit(text)}</div></li>`;
/** Karta na Přehledu už jen pro nováčka (uvítání); novinky ukazuje lišta (whatsNewPop) a menu (whatsNewOpen). */
function renderWhatsNew() {
  const el = $('#whatsNew'); if (!el) return;
  let seen = null; try { seen = localStorage.getItem('atlas_wn'); } catch (e) { /* soukromé okno */ }
  const mode = wnMode(seen);
  if (mode === 'welcome') wnFirst = true;
  const done = wnDoneNow(mode, S);
  if (done) try { localStorage.setItem('atlas_wn', WN_ID); } catch (e) { /* soukromé okno */ }
  el.hidden = mode !== 'welcome' || done;
  if (el.hidden) return helpCard(el);
  if (mode === 'welcome' && seen !== WN_ID + WN_NEW) try { localStorage.setItem('atlas_wn', WN_ID + WN_NEW); } catch (e) { /* soukromé okno */ }
  const hide = () => {
    try { localStorage.setItem('atlas_wn', WN_ID); } catch (e) { /* nevadí */ }
    el.hidden = true;
  };
  el.classList.add('welcome');
  // na domov se uvítání neptá – čipy měst jsou přímo pod Odkud v hledání nahoře (flights.js paintHomeAsk); dvě pole
  // Odkud nad sebou nováčka mátla, které vyplnit
  el.innerHTML = `<h2 class="wc-h">Vítej! Najdu levné letenky a\u00a0poskládám z\u00a0nich celou cestu.</h2>
    <p class="faint wc-how" style="font-size:12.5px;margin:-6px 0 12px">${wcHow(null)}</p>
    <ol class="wc-steps">
      <li><span class="wc-n">1</span><div><b>Napiš, odkud a kam</b><small>město, „kamkoliv“ nebo celou větu – třeba „k\u00a0moři v\u00a0květnu do\u00a05000“</small></div></li>
      <li><span class="wc-n">2</span><div><b>Vyber let</b><small>nahoře jsou nejvýhodnější podle ceny a\u00a0časů, cestu na letiště ukážu zvlášť</small></div></li>
      <li><span class="wc-n">3</span><div><b>Poskládej cestu</b><small>ubytování, auto, program a\u00a0shrnutí s\u00a0odkazy k\u00a0rezervaci</small></div></li>
    </ol>
    <div class="row wrap" style="gap:8px"><button type="button" class="btn primary" id="wcGo">Začít hledat</button><button type="button" class="btn ghost" id="wnHide">Rozumím</button></div>`;
  // věta o cenách podle zdrojů na serveru (čistý režim: orientační z Aviasales, ne porovnání u aerolinek) – do odpovědi
  // /api/health věta, která platí v obou režimech
  if (window.Flights && Flights.warm) Promise.resolve(Flights.warm()).then(h => { const p = $('.wc-how', el); if (p) p.textContent = wcHow(h); }, () => {});
  $('#wcGo').onclick = () => {
    // bez domova i bez Odkud by první hledání skončilo „Zadej, odkud letíš“ – uvítání zůstane a kurzor jde do Odkud
    if (wcGoTo(Boolean($('#heroHomeAsk:not([hidden])')), $$('#heroFrom .pi-chip').length) === 'from') {
      const fi = $('#heroFrom input'); if (fi) { fi.scrollIntoView({ block: 'center', behavior: 'smooth' }); fi.focus({ preventScroll: true }); }
      return;
    }
    hide();
    const inp = $('#heroTo input'); if (inp) { inp.scrollIntoView({ block: 'center', behavior: 'smooth' }); inp.focus({ preventScroll: true }); }
  };
  $('#wnHide').onclick = hide;
}
/**
 * Karta „Pomůžeš mi aplikaci vylepšit?“ na místě uvítání – žádné okno při prvním otevření. Až od další návštěvy
 * (ne při té, kdy se ukázalo uvítání – wnFirst): nováček má nejdřív poznat, co aplikace umí, a otázka uprostřed
 * prvního hledání by ho od úkolu odváděla. Na Přehledu je klid a karta se dá přejít. Obě tlačítka stejně výrazná,
 * obě kartu natrvalo schovají (atlas_help se zapíše až klepnutím, count.js consent); bez volby se ukazuje dál.
 */
function helpCard(el) {
  let chosen = true; try { chosen = localStorage.getItem('atlas_help') != null; } catch (e) { /* soukromé okno: neptat se */ }
  if (chosen || wnFirst || !window.Count || !Count.consent) return;
  el.classList.remove('welcome');
  el.hidden = false;
  // krátce (dlouhý odstavec byl největší věc na Přehledu a působil podezřele); plné znění pod Podrobnosti v O aplikaci
  el.innerHTML = `<h3 class="help-h">Pomůžeš mi aplikaci vylepšit?</h3>
    <p class="help-t">Zaznamenám jen, které obrazovky otevíráš a jaké hlavní akce děláš – nikdy, co píšeš, kam jedeš, ceny ani jméno či IP adresu. Smaže se do 31 dnů a platí, dokud to nevypneš v Další nebo v O aplikaci a soukromí; zapnutím potvrzuješ, že ti je aspoň 15 let.</p>
    <div class="row wrap" style="gap:8px;align-items:center"><button type="button" class="btn" data-help="1">Zapnout</button><button type="button" class="btn" data-help="0">Ne, díky</button><button type="button" class="linkbtn" id="helpMore">Podrobnosti</button></div>`;
  $$('[data-help]', el).forEach(b => b.onclick = () => {
    const on = b.dataset.help === '1';
    Count.consent(on);
    el.hidden = true; el.innerHTML = '';
    if (on) toast('Zapnuto. Díky! Vypnout to jde kdykoli v Další nebo v O aplikaci a soukromí.');
    else say('Dobře, záznam návštěvy nezapínám. Počítají se jen souhrnné denní počty bez vazby na tebe. Změnit to jde v Další nebo v O aplikaci a soukromí.'); // karta tiše zmizí – čtečka by nevěděla, že volba platí; „nic nezaznamenávám“ by lhalo – server počítá otevření a hledání i bez souhlasu (zásady 3.6)
  });
  // rovnou k přepínači – v okně je až dole pod zdroji a daty
  $('#helpMore', el).onclick = () => { if (!window.About) return; About.open(); const b = $('#abHelp'); if (b) b.scrollIntoView({ block: 'center' }); };
}
/* Lišta „Co je nového“ po aktualizaci: novinky od posledního otevření, jednou – atlas_wn_top = id (WN_ID) nejnovější
   novinky, kterou už uživatel viděl. Při startu se ukážou jen novější (nejvýš WN_POP, zbytek „a 2 další ›“) a
   zapamatují se, jakmile je lišta vidět: další otevření je už neukáže, ani když ji zavře bez čtení – nic se
   nehromadí jako dřív karta. */
const WN_TOP_LS = 'atlas_wn_top';
const WN_POP = 3;
/**
 * Id poslední viděné novinky: top = atlas_wn_top, seen = atlas_wn (uvítání, dřívější „Rozumím“ u karty). Nové jsou
 * položky s větším id (wnNew).
 * - nováček (uvítání) nic – novinky o funkcích, které nezná, by ho zahltily;
 * - dřívější uživatel bez atlas_wn_top: kartu s aktuální sadou skryl (seen = id) → nic, jinak jen nejnovější;
 * - dřívější zápis „WN_ID\nnázev“ → WN_ID (i když novinka s tím názvem už je smazaná – kdo má staré WN_ID, dostane
 *   jen to, co v poli zůstalo); nejstarší zápis jen s názvem → id té novinky, neznámý název → nic.
 */
function wnSeenId(top, seen, list = WHATS_NEW, id = WN_ID) {
  if (wnMode(seen, id) === 'welcome') return id;
  if (top == null) return seen === id || !list[1] ? id : list[1][3];
  const s = String(top), d = s.split('\n')[0];
  if (/^\d{4}-\d\d-\d\d/.test(d)) return d;
  const x = list.find(n => n[1] === s);
  return x ? x[3] : id;
}
/** Novinky, které uživatel ještě neviděl (id je datum, porovnává se jako text) a nejsou starší než WN_DAYS. */
const wnNew = (since, list = WHATS_NEW, now = Date.now()) => list.filter(x => x[3] > since && Date.parse(x[3].slice(0, 10)) >= now - WN_DAYS * 864e5);
// id poslední viděné novinky při startu (null: localStorage nejde) – okno pak ukáže tytéž novinky jako lišta, i když
// je lišta mezitím zapsala za viděné
let wnSinceMem;
function wnSince() {
  if (wnSinceMem === undefined) try { wnSinceMem = wnSeenId(localStorage.getItem(WN_TOP_LS), localStorage.getItem('atlas_wn')); } catch (e) { wnSinceMem = null; }
  return wnSinceMem;
}
// starší verze stránky (z mezipaměti, než se načte nová) nic nepřepíše – nová verze by pak tutéž novinku ukázala znovu
const wnMark = () => { if (wnSince() != null && wnSince() <= WN_ID) try { localStorage.setItem(WN_TOP_LS, WN_ID); } catch (e) { /* nevadí */ } };
/** Lišta novinek počká: na Přehledu je vidět karta v #whatsNew (souhlas s měřením, uvítání). */
const wnHold = (card, view) => view === 'dashboard' && Boolean(card) && !card.hidden;
function whatsNewPop() {
  const since = wnSince();
  // soukromé okno: bez paměti by lišta vyskočila při každém otevření; starší verze stránky nic neukáže
  if (since == null || since > WN_ID) return;
  const fresh = wnNew(since), f = { show: fresh.slice(0, WN_POP), more: Math.max(0, fresh.length - WN_POP) };
  if (!f.show.length) return wnMark();
  // okno Co je nového otevřené, zatímco lišta čekala na kartu (wnMark), už tytéž novinky ukázalo – podruhé ne
  try { if (localStorage.getItem(WN_TOP_LS) === WN_ID) return; } catch (e) { /* soukromé okno: sem nedojde (since null) */ }
  // karta souhlasu na Přehledu: lišta by ji zakryla (na 360×780 i Kam a Najít lety) – počká, až karta zmizí nebo
  // uživatel odejde z Přehledu; viděná se do té doby neoznačí (zavřená aplikace je ukáže při dalším otevření)
  if (wnHold($('#whatsNew'), activeView)) return void setTimeout(whatsNewPop, 2000);
  const bar = document.createElement('div');
  bar.className = 'wn-pop';
  bar.setAttribute('role', 'region');
  bar.setAttribute('aria-label', 'Co je nového');
  bar.setAttribute('aria-live', 'polite'); // čtečka ohlásí, že se lišta objevila (jako lišta nové verze)
  const n = f.show.length + f.more;
  bar.innerHTML = `<div class="wn-pop-h"><b>${ikona('novinky')} ${n > 1 ? 'Novinky' : 'Novinka'} od minula</b><button type="button" class="pwa-x" aria-label="Zavřít">×</button></div>
    <ul class="wn-list">${f.show.map(wnLi).join('')}</ul>
    <div class="wn-pop-f"><button type="button" class="linkbtn" data-wn-all>${f.more ? `a ${f.more} ${f.more < 5 ? 'další' : 'dalších'} ›` : 'Celé znění ›'}</button><button type="button" class="btn sm primary" data-wn-ok>OK</button></div>`;
  // Esc zavře lištu odkudkoli (fokus bývá na stránce pod ní – v liště je až na konci pořadí Tabu); zachytává se dřív
  // než Esc pro okno (app.js init), jinak by po zavření okna zavřel i lištu, která za ním byla schovaná
  const onEsc = e => { if (e.key === 'Escape' && shown()) close(); };
  const close = () => { bar.remove(); document.removeEventListener('keydown', onEsc, true); };
  $('.pwa-x', bar).onclick = close;
  $('[data-wn-ok]', bar).onclick = close;
  $('[data-wn-all]', bar).onclick = () => { close(); whatsNewOpen(); };
  // novinka zkrácená na 3 řádky: celá klepnutím i z klávesnice (Tab, Enter / mezerník), čtečka ví, že jde rozbalit
  $$('.wn-list li>div', bar).forEach(d => {
    d.tabIndex = 0; d.setAttribute('role', 'button'); d.setAttribute('aria-expanded', 'false');
    const tog = () => d.setAttribute('aria-expanded', String(d.parentElement.classList.toggle('open')));
    d.onclick = tog;
    d.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); tog(); } };
  });
  document.addEventListener('keydown', onEsc, true);
  document.body.append(bar); // za oknem (#modalBg): otevřené okno ji skryje (pwa.css .modal-bg.show ~ .wn-pop)
  // viděno, až je lišta opravdu vidět – schovaná za lištou nové verze by se po „Obnovit“ ztratila (nová verze už by ji
  // měla za viděnou), za oknem by ji uživatel nespatřil
  const shown = () => getComputedStyle(bar).display !== 'none';
  if (shown()) return wnMark();
  const t = setInterval(() => { if (!bar.isConnected) clearInterval(t); else if (shown()) { clearInterval(t); wnMark(); } }, 1000);
}
/**
 * Okno Co je nového (Další → Co je nového, postranní panel na počítači, „a 2 další ›“ v liště): jen novinky od
 * minulého otevření (nejvýš 14 dní staré); když nic nového, jen to krátce řekne. Otevřením jsou viděné (wnMark).
 */
function whatsNewOpen() {
  const fresh = wnNew(wnSince() ?? WN_ID);
  wnMark();
  modalOpen(`<div class="modal-body"><h3>${ikona('novinky')} Co je nového</h3>${fresh.length
    ? `<p class="faint" style="margin:0 0 4px">Co přibylo od minula a kde to v aplikaci najdeš.</p>
    <ul class="wn-list">${fresh.map(wnLi).join('')}</ul>`
    : '<p style="margin:0 0 10px">Od minula nic nového.</p>'}
    <button type="button" class="btn ghost" data-close>Zavřít</button></div>`, { x: true });
  $$('#modal [data-close]').forEach(b => { b.onclick = () => modalClose(); });
}
/* ---------- 🕘 Od minula ----------
   Karta nahoře na Přehledu po návratu jiný den (since.js): co se od poslední návštěvy změnilo pro uživatele – bez
   upozornění v telefonu a bez dotazů na server, jen z uloženého stavu. Stav okna v atlas_since (ne v záloze – patří
   k zařízení). Kopie v paměti jako u atlas_tip: když localStorage nejde zapsat, ✕ platí aspoň do obnovení stránky. */
const SINCE_LS = 'atlas_since';
let sinceMem = null;
function sinceLoad() {
  if (!sinceMem) { try { sinceMem = JSON.parse(localStorage.getItem(SINCE_LS)) || {}; } catch (e) { sinceMem = {}; } }
  return sinceMem;
}
function sinceSave(m) { sinceMem = m; try { localStorage.setItem(SINCE_LS, JSON.stringify(m)); } catch (e) { /* soukromé okno – platí kopie v paměti */ } }
/** Při startu: návrat po dni otevře okno „Od minula“; propadlé odložené nabídky zachytit dřív, než je aplikace uklidí. */
function sinceStart() {
  if (!window.Since) return;
  try {
    const g = Since.gate(sinceLoad(), Date.now());
    if (g.from) { const gone = Since.gonePins(g.mem.gone, S.pins, todayLocal()); if (gone.length) g.mem.gone = gone; }
    sinceSave(g.mem);
  } catch (e) { /* poškozený stav – karta se jen neukáže */ }
}
// poslední návštěva = kdy uživatel aplikaci naposledy opustil (skrytý panel, zavřená aplikace); návrat do aplikace,
// kterou telefon nechal na pozadí (bez nového načtení stránky), je taky návrat – okno „Od minula“ se otevře i tak
document.addEventListener('visibilitychange', () => {
  if (!window.Since) return;
  if (document.hidden) return sinceSave({ ...sinceLoad(), last: Date.now() });
  sinceStart();
  if (window.Flights && Flights.renderNews) Flights.renderNews(); else renderSince();
});
let sinceShown = '';
const sinceNb = s => esc(s).replace(/check-in/g, 'check\u2011in'); // „check-in“ se na konci řádku nerozdělí
/**
 * Karta „Od minula“ (nejvýš 3 řádky, klepnutí vede na místo, ✕ skryje, dokud se řádek nezmění). Volá ji i
 * Flights.renderNews (po kontrole hlídané ceny, novém radaru) – 📉 karta už ukazuje svoje hlídání (data-wid), to se
 * neopakuje. Dokud je karta vidět nebo ji uživatel v tomhle okně zavřel ✕, řádek „Od minula“ pod hledáním mlčí
 * (data-quiet → renderNews) – jinak by po ✕ hned ukázal totéž znovu.
 */
function renderSince() {
  const el = $('#sinceCard'); if (!el || !window.Since) return;
  const m = sinceLoad(), now = Date.now(), drop = $('#dropCard');
  let lines = [];
  const open = Boolean(m.from && m.at && now - m.at < Since.CFG.hold);
  if (open) {
    try {
      lines = Since.digest({
        from: m.from, now, today: todayLocal(), watch: S.watch, trips: S.trips, gone: m.gone, hid: m.hid,
        skip: drop && !drop.hidden && drop.dataset.wid ? [drop.dataset.wid] : [],
        radar: window.Flights && Flights.radarNow ? Flights.radarNow() : null,
      });
    } catch (e) { lines = []; }
  }
  const h = lines.length ? `<div class="card since-card" role="region" aria-label="Od minula">
    <div class="sc-top"><span class="sc-h">${ikona('historie')} Od minula <span class="faint">· naposledy ${sinceNb(Since.dayRef(m.from, now))}</span></span><button type="button" class="dt-x" id="scX" title="Skrýt – ukážu, až bude něco nového" aria-label="Skrýt Od minula">✕</button></div>
    <ul class="sc-rows">${lines.map((l, k) => `<li><button type="button" class="sc-row" data-sc="${k}"><span class="sc-i" aria-hidden="true">${l.ico}</span><span class="sc-t"><b>${sinceNb(l.b)}:</b> ${sinceNb(l.t)}</span><span class="sc-go" aria-hidden="true">›</span></button></li>`).join('')}</ul></div>` : '';
  el.hidden = !h;
  el.dataset.quiet = h || (open && m.shut === m.at) ? '1' : '';
  if (h === sinceShown) return;
  sinceShown = h; el.innerHTML = h;
  if (!h) return;
  $$('[data-sc]', el).forEach(b => b.onclick = () => sinceGo(lines[+b.dataset.sc].go));
  $('#scX').onclick = () => {
    const cur = sinceLoad();
    sinceSave({ ...cur, hid: [...(cur.hid || []), ...lines.map(l => l.sig)].slice(-Since.CFG.hidCap), shut: cur.at });
    if (window.Flights && Flights.renderNews) Flights.renderNews(); else renderSince();
  };
}
function sinceGo(g) {
  const to = sel => { const x = $(sel); if (x) x.scrollIntoView({ behavior: 'smooth', block: 'start' }); return Boolean(x); };
  if (g.to === 'watch') to(`#watchList [data-w="${CSS.escape(String(g.id))}"]`) || to('#watchHead');
  else if (g.to === 'trip') openTrip(g.i);
  else if (g.to === 'radar') to('#radarHead');
  else if (g.to === 'search' && window.Flights) Flights.searchTo(g.places.map(p => ({ id: p.id, label: p.label, flag: p.cc ? flag(p.cc) : '' })));
  else go('flights');
}
/* ---------- 💡 Věděl jsi? ----------
   Jeden tip denně na funkci, kterou uživatel ještě nepoužil – poznáno jen z toho, co už je uložené (S a Objevuj).
   Ne při prvním spuštění (bez domova a hledání), skrytý tip se už neukáže. atlas_tip = { day, id, hid: [skryté] }.
   used(s, x): x.explore = Objevuj má uložený stav; ok(s, today): tip má smysl (Na cestě jen s cestou před sebou). */
const tipNext = (s, today) => (s.trips || []).map((t, i) => ({ t, i })).filter(y => y.t && /^\d{4}-\d{2}-\d{2}$/.test(y.t.start || '') && (y.t.end || y.t.start) >= today)
  .sort((a, b) => a.t.start.localeCompare(b.t.start))[0] || null;
const DASH_TIPS = [
  { id: 'any', ico: '🌍', h: 'Kamkoliv', t: 'nech pole Kam prázdné a ukážu levné cíle z tvých letišť; v 📅 Kalendáři uvidíš nejlevnější den.', btn: 'Hledat kamkoliv',
    used: s => (s.recent || []).some(e => e && e.form && Array.isArray(e.form.to) && !e.form.to.length && e.form.trip !== 'multi'), run: () => (window.Flights ? Flights.searchTo([]) : go('flights')) },
  { id: 'watch', ico: '♡', h: 'Hlídání ceny', t: 'nad výsledky hledání klepni na Hlídat – tady na Přehledu pak uvidíš, kdy cesta zlevní.', btn: 'Otevřít Lety',
    used: s => (s.watch || []).length > 0, run: () => go('flights') },
  { id: 'pin', ico: '📌', h: 'Odložené nabídky', t: '📌 Odložit u nabídky ji schová na později – pak je porovnáš vedle sebe a pošleš k výběru.', btn: 'Otevřít Lety',
    used: s => (s.pins || []).length > 0, run: () => go('flights') },
  { id: 'auto', ico: '⚡', h: 'Hotová cesta', t: 'v průvodci cestou vyber let a klepni na „Poskládej celou cestu za mě“ – ubytování i program vyberu za tebe.', btn: 'Otevřít Cesty',
    used: s => Boolean(s.trip) || (s.trips || []).some(t => t && t.wizard), run: () => go('trip') },
  { id: 'explore', ico: '🧭', h: 'Objevuj', t: 'napiš město nebo „Lisabon na 3 dny“ – ukážu, co tam vidět, a naplánuji program po dnech.', btn: 'Otevřít Objevuj',
    used: (s, x) => Boolean(x.explore || (s.navUse && s.navUse.explore)), run: () => go('explore') },
  { id: 'now', ico: '📍', h: 'Na cestě', t: 'ulož si k cestě kód rezervace – od 2 dnů před odjezdem ho uvidíš nahoře na Přehledu s programem dne, i bez signálu.', btn: 'Přidat rezervaci',
    ok: (s, today) => Boolean(tipNext(s, today)), used: s => (s.trips || []).some(t => t && Array.isArray(t.refs) && t.refs.length),
    run: () => { const n = tipNext(S, todayLocal()); if (n) openTrip(n.i); } },
];
/** Dnešní tip → položka DASH_TIPS nebo null. Týž den týž tip (po skrytí už žádný), další den další nepoužitý v pořadí.
 *  x.radar = na Přehledu je vidět Kam letět levně – levné cíle odevšad už ukazuje, tip 🌍 Kamkoliv by říkal totéž. */
function tipPick(s, x, mem, today) {
  if (!s.home || !s.home.from || !s.home.from.length || !(s.recent || []).length) return null;
  const m = mem && typeof mem === 'object' ? mem : {}, hid = Array.isArray(m.hid) ? m.hid : [];
  const ok = DASH_TIPS.filter(t => !hid.includes(t.id) && !(x.radar && t.id === 'any') && (!t.ok || t.ok(s, today)) && !t.used(s, x));
  if (m.day === today) return ok.find(t => t.id === m.id) || null;
  const k = DASH_TIPS.findIndex(t => t.id === m.id);
  return ok.find(t => DASH_TIPS.indexOf(t) > k) || ok[0] || null;
}
// Kopie atlas_tip v paměti: když localStorage nejde číst ani zapsat (soukromé okno, zablokované úložiště), ✕ by se
// jinak nezapsalo a skrytý tip by se vrátil při dalším vykreslení Přehledu – takhle zůstane skrytý aspoň do obnovení.
// Co se v tomhle sezení zapsalo, platí před tím, co je v úložišti (zápis tam mohl selhat).
let tipMem = null;
function renderDashTip() {
  const el = $('#dashTip'); if (!el) return;
  if (wnFirst) { el.hidden = true; el.innerHTML = ''; return; } // první návštěva: stačí uvítání (renderWhatsNew)
  // karta souhlasu s měřením (helpCard v #whatsNew) je vidět: dvě prosby naráz ne – tip až po volbě
  const wn = $('#whatsNew'); if (wn && !wn.hidden) { el.hidden = true; el.innerHTML = ''; return; }
  // dnes je na Přehledu krátká otázka (otazky.js) – tip počká, ať nejsou dvě karty naráz
  if (typeof Otazky !== 'undefined' && Otazky.pending()) { el.hidden = true; el.innerHTML = ''; return; }
  let mem = null, explore = false;
  try { mem = JSON.parse(localStorage.getItem('atlas_tip')); explore = localStorage.getItem('atlas_explore_v1') != null; } catch (e) { /* soukromé okno, poškozený zápis */ }
  if (tipMem) mem = tipMem;
  const today = todayLocal(), tip = tipPick(S, { explore, radar: Boolean(S.home?.from?.length) }, mem, today), hid = mem && Array.isArray(mem.hid) ? mem.hid : [];
  const put = m => { tipMem = m; try { localStorage.setItem('atlas_tip', JSON.stringify(m)); } catch (e) { /* nevadí – platí kopie v paměti */ } };
  el.hidden = !tip;
  if (!tip) { el.innerHTML = ''; return; }
  if (!mem || mem.day !== today || mem.id !== tip.id) put({ day: today, id: tip.id, hid });
  el.innerHTML = `<span class="dt-ic" aria-hidden="true">${tip.ico}</span><div class="dt-b"><b>Věděl jsi? ${esc(tip.h)}</b> – ${esc(tip.t)}
    <div><button type="button" class="btn sm" id="dtGo">${esc(tip.btn)}</button></div></div><button type="button" class="dt-x" id="dtX" title="Skrýt tip" aria-label="Skrýt tip">✕</button>`;
  $('#dtGo').onclick = () => tip.run();
  $('#dtX').onclick = () => { put({ day: today, id: null, hid: [...hid, tip.id] }); el.hidden = true; };
}
/** Přehled v otevřené aplikaci: každou minutu karta Dnes na cestě, nový den (půlnoc, návrat z pozadí ráno) celý Přehled. */
function dashTick() {
  if (activeView !== 'dashboard' || document.hidden) return;
  const d = todayLocal();
  if (d === dashTick.day) return renderNow();
  dashTick.day = d;
  renderSince();
  renderDashStats();
  renderWebHome(); // web: víkend, který o půlnoci skončil, pryč – jeho „Kam?“ by jinak potichu hledalo výchozí termín
}
function renderDash() {
  dashTick.day = todayLocal();
  renderSince();
  renderDashStats();
  renderWhatsNew();
  // krátká otázka testerům (otazky.js): ne při uvítání ani vedle karty souhlasu s měřením – dvě prosby naráz ne
  if (window.Otazky) Otazky.render($('#askCard'), wnFirst || !$('#whatsNew').hidden);
  renderDashTip();
  if (window.Plus) Plus.renderCard($('#plusCard'), wnFirst); // 📒 sešit 14 dní před odletem (plus.js)
  const hp = $('#heroPlan'); if (hp) hp.onclick = () => go('trip');
  // ✈️ letenka koupená jinde: průvodce bez hledání letu (formulář v trip.js, modul se načítá až na požádání)
  const ho = $('#heroOwn'); if (ho) ho.onclick = () => { go('trip'); if (window.Lazy) Lazy.run('trip', () => Trip.haveTicket()); else if (window.Trip) Trip.haveTicket(); };
  $$('.link[data-go]').forEach(l => { l.onclick = () => go(l.dataset.go); kbClick(l); });
  if (window.Flights) { Flights.renderResume(); Flights.renderQuick(); Flights.renderWatch(); Flights.renderRadar(); Flights.renderFav(); Flights.renderPins(); }
  renderWebHome();
}
/* ---------- 🖥️ web v prohlížeči: konec Přehledu (obal .web-home ukáže jen desktop-web.css a mobile-web.css) ----------
   Prodloužené víkendy a letiště okolí se kreslí vždy do skrytého obalu – je to levné a bez dotazu. Tabulka „za
   teplem“ jen na webu (webNow – počítač i telefon v prohlížeči): nainstalovaná aplikace by podnebí počítala (v jiném
   měsíci i stahovaly) zbytečně. shortcut: po roztažení okna do šířky webu se tabulka ukáže až při dalším otevření
   Přehledu – kdyby to vadilo, poslouchat změnu matchMedia(WEB_MQ). */
function renderWebHome() {
  if (!window.SearchHelp || !$('#whLw')) return;
  // pět víkendů jako maketa (pět sloupců se vejde i do 1024 px); do 400 dní, ať je vidět i léto a podzim. Od zítřka:
  // víkend od dneška už „Kam?“ nenajde (holidayDates – odlet nejdřív zítra, rozsah by skončil dřív, než začne)
  const lws = SearchHelp.longWeekends(SearchHelp.addDays(todayLocal(), 1), 5, 400), ys = [...new Set(lws.map(x => x.start.slice(0, 4)))];
  // bez pevného roku v textu: jen roky zobrazených víkendů (v prosinci „2026–2027“)
  $('#whLwH').textContent = 'Prodloužené víkendy' + (ys.length ? ` ${ys[0]}${ys.length > 1 ? '–' + ys.at(-1) : ''}` : '');
  // datum s dnem v týdnu jako maketa („čt 24. 12. – ne 27. 12.“): na první pohled je vidět, kdy se odjíždí a vrací
  const day = x => `${SearchHelp.dowList([new Date(x + 'T12:00:00Z').getUTCDay()])} ${SearchHelp.dm(x)}`;
  $('#whLw').innerHTML = lws.map((lw, i) => {
    const n = lw.nights + 1, when = `${day(lw.start)} – ${day(lw.end)}`;
    // název svátku z kódu (czHolidays) napřed kvůli čtečce, datum nad ním jen vzhledem (desktop-web.css)
    return `<li><h3>${esc(lw.name)}</h3><span class="wh-kdy">${when}</span><span class="wh-dn"><b>${n}</b> ${n < 5 ? 'dny' : 'dní'} volna</span>`
      + `<strong>${lw.bridge ? '1 den dovolené' : 'bez dovolené'}</strong><button type="button" class="wh-go" data-lw="${i}">Kam?<span class="sr-only"> ${esc(lw.name)}, ${when}</span></button></li>`;
  }).join('');
  // Kamkoliv na termín víkendu jako karta radaru Svátky; formulář s předvolbou 🎉 Svátky (Flights.searchTo propustí len)
  $$('#whLw [data-lw]').forEach(b => b.onclick = () => window.Flights && Flights.searchTo([], { ...SearchHelp.holidayDates(lws[+b.dataset.lw], todayLocal()), len: 'holiday' }));
  webAirports();
  if (webNow()) renderWarm();
}
/** Letiště, která radar z domova prošel (S.radar….ap, města apc) – bez radaru (nový uživatel, bez domova) seznam není.
    Volá ho i flights.js po uložení výsledku radaru (první načtení, nový domov). */
function webAirports() {
  const el = $('#whAp'), r = S.radar && (S.radar[S.radarMode] || S.radar.all || S.radar.weekend), ap = (r && r.ap) || [];
  if (!el) return;
  el.hidden = !ap.length;
  // pod kódem město jako maketa – samotné „PED KLV“ většině lidí nic neřekne; starší uložený výsledek města nemá
  el.innerHTML = ap.slice(0, 8).map(c => `<li>${esc(c)}${r.apc && r.apc[c] ? `<small>${esc(r.apc[c])}</small>` : ''}</li>`).join('');
}
let whEntryWait = false; // čeká se na vstupní podmínky (entry.js) – jedno překreslení, ne jedno za každé otevření Přehledu
/** „Kam v {měsíci} za teplem“: měsíc tipů na Přehledu (Recs.defaultMonth – podnebí už stahují tipy), Recs.warmRows. */
function renderWarm() {
  const m = Recs.defaultMonth(), season = seasonOf(m, 'web', () => { if (activeView === 'dashboard') renderWarm(); });
  // jen oblíbené cíle z Česka (Recs.POPULAR): jinak by v zimě celou tabulku zabrala nejteplejší západní Afrika, kam
  // se z Česka skoro nelétá (v prosinci Gambie, Togo, Benin… před Egyptem a Kanárami)
  const rows = Recs.warmRows(COUNTRIES, season, m, 60).filter(r => Recs.POPULAR.has(r.cc)).slice(0, 6);
  $('#whWarm').hidden = !rows.length;
  if (!rows.length) return;
  if (window.Entry && !Entry.ready() && !whEntryWait) { whEntryWait = true; Entry.whenReady(() => { whEntryWait = false; if (activeView === 'dashboard') renderWarm(); }); }
  // řádek z oblasti u moře (Kanáry, Rudé moře): hledá se do oblasti jako ✈️ Najít lety v Doporučení, jinak do země
  const sea = r => { const s = season[r.cc]; return s && s.sea && s.sea.iata === r.iata ? s.sea : null; };
  const cs = r => (byIso[r.cc] && byIso[r.cc].cs) || r.cc;
  // doklad pro občana ČR slovy jako v maketě; bez dat vstupních podmínek pomlčka (doplní se po načtení)
  const doc = r => { const k = window.Entry && Entry.ready() && Entry.kind(Entry.get(r.cc)); return !k ? '' : k.key === 'op' ? 'občanka' : k.key === 'free' ? 'pas' : 'pas + ' + k.label; };
  const deg = r => `${r.hi}\u00a0°C`, name = r => (sea(r) ? r.city : cs(r));
  // délka přímého letu z Prahy (odhad z warmRows) na 5 minut – přesnější by vypadala jako jízdní řád
  const hm = min => { const x = Math.round(min / 5) * 5, h = Math.floor(x / 60), mm = x % 60; return '~' + [h && `${h}\u00a0h`, mm && `${mm}\u00a0min`].filter(Boolean).join(' '); };
  // nejteplejší můžou být dva (v prosinci Rudé moře i Kanáry 24 °C) – Pistácie i věta patří všem, ne jen prvnímu řádku
  const top = rows.filter(r => r.hi === rows[0].hi), op = rows.find(r => doc(r) === 'občanka');
  // občanka stačí i do nejteplejšího: jediný → „– stačí občanka“, shoda → „Stejně teplo s občankou“ (bez opakování)
  const solo = op && top.length === 1 && op === rows[0], tie = op && top.length > 1 && top.includes(op);
  const rest = (tie ? top.filter(r => r !== op) : top).map(name), list = rest.length > 1 ? rest.slice(0, -1).join(', ') + ' a ' + rest.at(-1) : rest[0];
  const second = !op || solo ? '' : tie ? `Stejně teplo s\u00a0občankou: ${esc(name(op))}.` : `S\u00a0občankou: ${esc(name(op))}, ${deg(op)}.`;
  $('#whWarmH').textContent = `Kam ${MNS_LOC[m - 1]} za teplem`;
  // dvě věty na dva řádky (desktop-web.css) – zalomení uprostřed by nechalo „S“ na konci řádku
  $('#whWarmOdp').innerHTML = `<span>Nejtepleji: ${esc(list)}, ${deg(rows[0])}${solo ? ' – stačí občanka' : ''}.</span>` + (second && ` <span>${second}</span>`);
  $('#whWarmCap').textContent = `Teplé cíle ${MNS_LOC[m - 1]}: teplota přes den, srážky, doklad a délka letu z Prahy`;
  $('#whWarmJiny').href = MON_WEB[m % 12]; // stránka příštího měsíce, na ní volba všech dvanácti
  // čtečka slyší u tlačítka i oblast, kam se hledá (Španělsko → Kanárské ostrovy); proužek srážek až od 2 mm – při 0 mm
  // by před číslem zbyla čárka
  $('#whWarmRows').innerHTML = rows.map((r, i) => `<tr><td><button type="button" class="wh-row" data-wr="${i}"><span class="wh-fl" aria-hidden="true">${flag(r.cc)}</span>${esc(cs(r))}<span class="sr-only">, ${sea(r) ? esc(r.city) + ', ' : ''}lety ${MNS_LOC[m - 1]}</span></button>${r.city !== cs(r) ? `<span class="wh-s">${esc(r.city)}</span>` : ''}</td>`
    + `<td><b class="wh-big${r.hi === rows[0].hi ? ' wh-ans' : ''}">${deg(r)}</b></td>`
    + `<td>${r.p == null ? '–' : `<span class="wh-rain" style="--v:${r.p}">${r.p >= 2 ? '<i></i>' : ''}${r.p}\u00a0mm</span>`}</td>`
    + `<td>${doc(r) || '–'}</td><td>${hm(r.flightMin)}</td><td><span class="wh-ga" aria-hidden="true"></span></td></tr>`).join('');
  // klik kamkoliv do řádku = tlačítko se zemí (klávesnice a čtečka jdou na tlačítko). Ne ::after přes řádek: Safari
  // nebere <tr> jako obal absolutně umístěných prvků a překryvy by ležely přes horní část stránky
  $('#whWarmRows').onclick = e => {
    const b = e.target.closest('tr')?.querySelector('.wh-row'), r = b && rows[+b.dataset.wr], s = r && sea(r);
    if (r) recFly({ fly: s && s.rg ? { id: 'rg:' + s.rg, label: s.name } : { id: 'cc:' + r.cc, label: cs(r) }, c: { iso2: r.cc } }, m);
  };
  $('#whWarmSrc').textContent = 'Teplota: dlouhodobý průměr denních maxim u letiště (meteostanice 1991–2020, jinde NASA POWER), ne předpověď.'
    + (window.Entry && Entry.ready() ? ` Doklad: MZV ČR, ověřeno ${Entry.checkedTxt()}.` : '') + ' Let z Prahy je odhad podle vzdálenosti.';
}
/** Dlaždice a „Kam vyrazit“ na přehledu (po změně navštívených zemí nebo cest – bez radaru a hlídaných cen). */
function renderDashStats() {
  renderNow();
  // tipy na měsíc, na který se teď plánuje (od 20. dne už příští), bez navštívených zemí; s počasím, až dorazí
  const st = stats(), m = Recs.defaultMonth();
  const season = seasonOf(m, 'dash', () => { if (activeView === 'dashboard') renderDashStats(); });
  const recs = recsFor(m, { season, skip: visited, n: 4 }).list;
  const w = (S.watch || []).length;
  // jen dlaždice, ve kterých něco je (nový uživatel neuvidí řadu nul); tip měsíce ne – je níž v Tipech na …
  const tiles = [
    st.count ? ['Navštívené země', `${st.count}<small> / ${TOT}</small>`, `${st.pct} % světa`, `<div class="progress"><span style="width:${st.pct}%"></span></div>`] : null,
    w ? ['Hlídané ceny', `<span id="watchStatVal">${w}</span>`, `<span id="watchStatSub">${window.Flights ? Flights.watchStatTxt() : ''}</span>`, ''] : null,
    S.trips.length ? nextTripStat() : null,
  ].filter(Boolean);
  $('#statGrid').hidden = !tiles.length;
  $('#statGrid').innerHTML = tiles.map(s => `<div class="card stat"><div class="lab">${s[0]}</div><div class="val">${s[1]}</div><div class="sub">${s[2]}</div>${s[3] || ''}</div>`).join('');
  paintHero();
  $('#dashRecsH').textContent = 'Tipy na ' + MNS_FULL[m - 1];
  $('#dashRecs').innerHTML = recs.map(r => destCard(r.c, r.score, r.why)).join('');
  bindDest('#dashRecs');
  Photos.paint($('#dashRecs'));
  $$('[data-nt]').forEach(b => b.onclick = () => { go('planner'); setTimeout(() => openTrip(+b.dataset.nt), 250); });
  $$('[data-gop]').forEach(b => b.onclick = () => go('planner'));
}

/* ================= DEST CARD ================= */
// title a role=img: na kartě bez popisku nováček nepoznal, že tečky jsou ceny na místě (1 levné – 5 drahé)
function costDots(n) { return `<span class="dots warm" role="img" title="Ceny na místě: ${n} z 5 (1 = levné, 5 = drahé)" aria-label="Ceny na místě: ${n} z 5">${[1, 2, 3, 4, 5].map(i => `<i class="${i <= n ? 'f' : ''}"></i>`).join('')}</span>`; }
/* ================= 📷 FOTKY NA KARTÁCH =================
   Prvek s data-photo="Řím" dostane fotku města jako pozadí (--ph, třída ph), až je skoro vidět. Adresy z api/photos
   (Pexels nebo Unsplash s klíčem, jinak Wikimedia; jeden dotaz na viditelné karty), v prohlížeči 30 dní – fotky
   z Wikimedie 6 hodin, ať se po přidání klíče brzy vymění (server je má v mezipaměti, dotaz je levný). Fotka se na kartu dá až načtená a jen tak velká, jak ji karta
   na displeji potřebuje (~40–150 kB, pak v mezipaměti prohlížeče). U fotky z Pexels a Unsplash drobně autor s odkazem
   na jeho profil a na zdroj (podmínky Unsplash API), u fotky z Wikimedia Commons autor a licence (CC BY a CC BY-SA to
   vyžadují) s odkazem na stránku souboru – odkaz otevře nové okno, karta pod ním se neotevře. */
const Photos = (() => {
  // atlas_ph10: Unsplash už nepoužíváme (jejich API naše použití nedovoluje) – jeho fotky uložené v prohlížeči zahodit hned, ne až za 30 dní
  const KEY = 'atlas_ph10', TTL = { pexels: 30 * 864e5, unsplash: 30 * 864e5, wiki: 6 * 36e5 };
  // zdroj fotky podle serveru, odkud se načítá: název a odkaz zpět (Unsplash s utm)
  const SRC = { 'images.pexels.com': ['Pexels', 'https://www.pexels.com/'], 'images.unsplash.com': ['Unsplash', 'https://unsplash.com/?utm_source=letsi&utm_medium=referral'] };
  const srcOf = u => SRC[(/^https:\/\/([^/]+)\//.exec(u) || [])[1]] || null;
  try { ['atlas_ph', 'atlas_ph2', 'atlas_ph3', 'atlas_ph4', 'atlas_ph5', 'atlas_ph6', 'atlas_ph7', 'atlas_ph8', 'atlas_ph9'].forEach(k => localStorage.removeItem(k)); } catch (e) { /* nevadí */ }
  let mem = null, timer = null, io = null;
  const queue = new Set();
  // rozběhnutý dotaz podle názvu: karty překreslené, než odpověď přijde (radar, hlídané ceny po kontrole), se neptají
  // znovu – počkají na něj; pause = do kdy se po odmítnutí (limit fotek 429, přetížený server) na nové fotky neptat
  const asking = new Map();
  let pause = 0;
  const store = () => { if (!mem) { try { mem = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { mem = {}; } } return mem; };
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(Object.fromEntries(Object.entries(store()).sort((a, b) => b[1].t - a[1].t).slice(0, 400)))); } catch (e) { /* plné úložiště */ } };
  const fresh = (e, now) => e && now - e.t < (TTL[e.p] || TTL.wiki);
  // Pexels a Unsplash: výřez přesně na tvar karty (šířka po stupních, ať se fotka v prohlížeči znovu použije), displej
  // nejvýš 2× (víc na fotce pod textem vidět není), kvalita 60; Wikimedia: fotka na šířku vyplní kartu → šířka 330/500/960
  const dprOf = () => Math.min(window.devicePixelRatio || 1, 2);
  function sized(u, el) {
    const cw = el.clientWidth * dprOf(), ch = el.clientHeight * dprOf();
    if (srcOf(u)) {
      const w = [400, 600, 800, 1200, 1600].find(x => x >= cw) || 1600, h = Math.min(2000, Math.round((w * ch) / Math.max(1, cw) / 50) * 50) || w;
      return u.replace(/w=960&h=1200/, `w=${w}&h=${h}`).replace('&q=75', '&q=60');
    }
    const need = Math.max(cw, ch * 1.5);
    return need <= 330 ? u.replace('/960px-', '/330px-') : need <= 560 ? u.replace('/960px-', '/500px-') : u;
  }
  // náhled ~1 kB (Pexels, Unsplash): karta má hned rozmazanou fotku, ostrá se dosadí, až se načte
  const tinyOf = (u, el) => u.replace(/w=960&h=1200/, `w=24&h=${Math.max(8, Math.round((24 * el.clientHeight) / Math.max(1, el.clientWidth)))}`).replace('&q=75', '&q=30');
  function show(el) {
    const e = store()[el.dataset.photo];
    if (!e || !/^https:\/\//.test(e.u) || !el.isConnected || el.dataset.phu === e.u) return;
    el.dataset.phu = e.u;
    const src = sized(e.u, el), img = new Image();
    const set = s => { el.style.setProperty('--ph', `url("${s.replace(/["\\]/g, encodeURIComponent)}")`); el.classList.add('ph'); credit(el, e); };
    let sharp = false;
    if (srcOf(e.u)) {
      const lo = new Image(), tiny = tinyOf(e.u, el);
      lo.onload = () => { if (!sharp && el.isConnected) set(tiny); };
      lo.src = tiny;
    }
    img.onload = () => {
      sharp = true;
      if (el.isConnected) set(src);
    };
    img.src = src;
  }
  /**
   * Autor fotky (podmínky Unsplash, licence Commons): jen drobné ⓘ v rohu fotky – klepnutí (na počítači i najetí myší)
   * ukáže „Foto: Jméno / Unsplash“ s odkazy na profil a zdroj, u Commons „Foto: Jméno, CC BY-SA 4.0“ s odkazy na stránku
   * souboru a licenci; na malé ikonce (srovnání, hlídání) jen v title.
   */
  function credit(el, e) {
    const src = srcOf(e.u), wiki = !src && /^https:\/\/upload\.wikimedia\.org\//.test(e.u) && e.lic;
    if ((!src && !wiki) || !e.by) return;
    el.title = wiki ? `Foto: ${e.by}, ${e.lic} / Wikimedia Commons` : `Foto: ${e.by} / ${src[0]}`;
    if (el.clientWidth < 140 || el.querySelector(':scope > .ph-cr')) return;
    el.insertAdjacentHTML('beforeend', creditHtml(e, src));
  }
  /**
   * Popisek ⓘ „Foto: autor, licence“ (Commons; src = null) nebo „Foto: autor / Unsplash“ (src = [název, odkaz]) jako
   * HTML – i pro fotky památek v Objevuj (places.js). e = { by, bu: profil autora / stránka souboru, lic, lu }.
   */
  function creditHtml(e, src = null) {
    if (!e || !e.by || (!src && !e.lic)) return '';
    // profil autora uložený v atlas_ph9 před přejmenováním (až 30 dní) má utm_source=atlas_letenky – Unsplash chce název
    // aplikace (letsi), proto se přepíše tady místo mazání mezipaměti
    const eb = String(e.bu || '').replace('utm_source=atlas_letenky', 'utm_source=letsi');
    const bu = /^https:\/\/(www\.)?(unsplash|pexels)\.com\/[^\s"'<>]*$/.test(eb) || /^https:\/\/commons\.wikimedia\.org\/wiki\/File:[^\s"'<>]+$/.test(eb) ? eb : '';
    const lk = (href, txt, cls = '') => `<span class="ph-a${cls}" role="link" tabindex="0" data-href="${esc(href)}">${esc(txt)}</span>`;
    const by = bu ? lk(bu, e.by, ' ph-by') : `<span class="ph-by">${esc(e.by)}</span>`;
    const lu = /^https:\/\/creativecommons\.org\/[^\s"'<>]*$/.test(e.lu || '') ? e.lu : '';
    // dlouhé jméno autora se zkrátí (…), zdroj („/ Unsplash“) i licence zůstanou celé
    return `<span class="ph-cr"><span class="ph-i" role="button" tabindex="0" aria-label="Kdo fotil" aria-expanded="false">i</span><span class="ph-pop"><span>Foto:</span>${by}${!src
      ? `<span class="ph-c">,</span>${lu ? lk(lu, e.lic) : `<span>${esc(e.lic)}</span>`}`
      : `<span>/</span>${lk(src[1], src[0])}`}</span></span>`;
  }
  // ⓘ otevře popisek (karta pod ním se neotevře); odkaz v popisku: nové okno; klepnutí jinam popisek zavře
  // (karty bývají tlačítka – <a> v nich nejde). ⓘ je role="button": z klávesnice i mezerníkem, stav pro čtečku v aria-expanded
  const credOpen = (c, on) => { c.classList.toggle('open', on); const b = $('.ph-i', c); if (b) b.setAttribute('aria-expanded', String(on)); };
  const openCredit = ev => {
    const t = ev.target && ev.target.closest ? ev.target : null;
    const i = t && t.closest('.ph-cr .ph-i'), a = t && t.closest('.ph-cr [data-href]');
    if (ev.type === 'keydown' && ev.key !== 'Enter' && !(ev.key === ' ' && i)) return;
    $$('.ph-cr.open').forEach(c => { if (!i || c !== i.parentNode) credOpen(c, false); });
    if (!i && !a) return;
    ev.preventDefault();
    ev.stopPropagation();
    if (i) credOpen(i.parentNode, !i.parentNode.classList.contains('open'));
    else window.open(a.dataset.href, '_blank', 'noopener');
  };
  document.addEventListener('click', openCredit, true);
  document.addEventListener('keydown', openCredit, true);
  async function flush() {
    const els = [...queue].filter(el => el.isConnected);
    queue.clear();
    const st = store(), now = Date.now();
    // fotky uložené v prohlížeči hned (i starší – obnoví se na pozadí); na server (po uspání se i minutu probouzí)
    // čekají jen karty, které fotku ještě nemají
    els.forEach(el => { if (st[el.dataset.photo] && st[el.dataset.photo].u) show(el); });
    const need = [...new Set(els.map(el => el.dataset.photo).filter(t => t && !fresh(st[t], now)))];
    const wait = new Set(need.filter(t => asking.has(t)).map(t => asking.get(t)));
    const ask = now < pause ? [] : need.filter(t => !asking.has(t)).slice(0, 30);
    if (ask.length) {
      const job = (async () => {
        try {
          // v=4 (a nový klíč atlas_ph9): fotky z Wikimedie uložené v prohlížeči bez autora a licence se znovu nepoužijí
          const r = await fetch('api/photos?v=4&t=' + enc(ask.join('|')));
          // odmítnuto (429 – Retry-After, přetížený server): karty zatím bez fotek, další se chvíli nežádají
          if (!r.ok) { pause = Date.now() + ((window.Pwa && Pwa.retryAfterS && Pwa.retryAfterS(r.headers.get('retry-after'))) || 120) * 1000; return; }
          const j = await r.json(), p = Object.hasOwn(TTL, j.prov) ? j.prov : 'wiki';
          // náhradní výběr (zdroj neodpověděl) nejvýš na den – pak hezčí fotka; Wikimedia má i tak jen 6 h (bez min()
          // by se náhradní výběr držel déle než úplná odpověď)
          for (const [t, u] of Object.entries(j.photos || {})) st[t] = { u: String(u || ''), t: j.partial ? Math.min(now, now - TTL[p] + 864e5) : now, p, by: String((j.by || {})[t] || ''), bu: String((j.bu || {})[t] || ''), lic: String((j.lic || {})[t] || ''), lu: String((j.lu || {})[t] || '') };
          save();
        } catch (e) { /* bez sítě: karty bez fotek, příště znovu */ }
      })();
      ask.forEach(t => asking.set(t, job));
      job.then(() => ask.forEach(t => { if (asking.get(t) === job) asking.delete(t); }));
      wait.add(job);
    }
    await Promise.all(wait);
    els.forEach(show);
  }
  function want(el) { queue.add(el); clearTimeout(timer); timer = setTimeout(flush, 60); }
  /** Fotky pro karty s data-photo v root – až jsou karty skoro vidět (i v pruhu do strany). */
  function paint(root = document) {
    const els = $$('[data-photo]', root).filter(el => !el.classList.contains('ph') && !el.dataset.phw);
    if (!els.length) return;
    els.forEach(el => { el.dataset.phw = '1'; });
    if (!('IntersectionObserver' in window)) { els.forEach(want); return; }
    io = io || new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { io.unobserve(e.target); want(e.target); } }), { rootMargin: '600px 1200px' }); // pruhy do strany a kus dolů dopředu
    els.forEach(el => io.observe(el));
  }
  return { paint, creditHtml };
})();
window.Photos = Photos;
// úvod Přehledu: velká fotka krásného místa (každý den jiná) pod „Kam poletíme?“ a hledáním na skle
const HERO_PLACES = ['Santorini', 'Benátky', 'Dubrovník', 'Lisabon', 'Amalfi', 'Kjóto', 'Bali', 'Paříž', 'Barcelona', 'Porto', 'Hallstatt', 'Kapské Město', 'Rio de Janeiro', 'Madeira'];
function paintHero() {
  const h = $('#heroBox');
  if (!h || h.dataset.photo) return;
  h.dataset.photo = HERO_PLACES[Math.floor(Date.now() / 864e5) % HERO_PLACES.length];
  Photos.paint(h.parentNode);
}
// barva karty bez fotky: tlumený přechod podle země (stejná země = stejná barva), jen chladné tóny
const ccHue = cc => 175 + [...String(cc || '')].reduce((a, ch) => (a * 31 + ch.charCodeAt(0)) % 110, 7);
window.ccHue = ccHue;
// místo dne s posunem (Lety mají jiné než Přehled)
window.heroPlace = (off = 0) => HERO_PLACES[(Math.floor(Date.now() / 864e5) + off) % HERO_PLACES.length];

// Bezpečnost země (countries.json safety 1–5) slovy jako doporučení MZV ČR: 1 varuje před cestami, 2 cesty jen
// v nezbytných případech, 3 zvýšená opatrnost nebo nezbytné cesty jen do části země, 4 výhrady jen k oblastem, 5 bez výhrad.
// Dřív „velmi rizikové / zvýšená opatrnost / střední“ – u SAE (MZV: jen nezbytné cesty) znělo „zvýšená opatrnost“ mírněji.
const SAFE_TXT = ['', 'MZV ČR varuje', 'jen nezbytné cesty', 'zvýšená opatrnost', 'bezpečné', 'velmi bezpečné'];
// why = proč (Doporučení – recs.js), na kartě první věta; země, kam MZV ČR nedoporučuje cestovat, se štítkem ⚠️
function destCard(c, score, why) {
  const months = c.months ? monthRanges(c.months) : '';
  return `<div class="card dest ${visited.has(c.iso2) ? 'visited' : ''}" data-iso="${c.iso2}" data-photo="${esc(c.capCs || c.cap || c.cs)}" style="--h:${ccHue(c.iso2)}">
    ${score ? `<div class="score-pill">${score}</div>` : `<div class="vmark"><svg viewBox="0 0 24 24" width="13" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6L9 17l-5-5"/></svg><span class="sr-only">navštíveno</span></div>`}
    <div class="flag">${flag(c.iso2)}</div>
    <div class="dest-panel"><div class="cname">${c.cs}</div><div class="ccont">${c.cont}${c.cap ? ' · ' + (c.capCs || c.cap) : ''}</div>
    <div class="cblurb">${c.blurb || 'Objev tuto zemi – počasí, ceny i odkazy najdeš uvnitř.'}</div>${why ? recWhy(why, 1) : ''}
    ${c.safety <= 2 ? `<span class="ec ec-hard" title="Doporučení MZV ČR – podrobnosti v detailu země">⚠️ ${c.safety === 1 ? 'MZV varuje' : 'jen nezbytné cesty'}</span>` : ''}${entryChip(c.iso2)}<div class="meta">${c.cost ? costDots(c.cost) : '<span></span>'}${months ? `<span title="Nejlepší měsíce na cestu">☀️ ${months}</span>` : ''}</div></div>
  </div>`;
}
// Vstupní podmínky (entry.js): čip na kartě; data se načítají po startu, pak se čipy doplní (paintEntryChips).
const entryChip = iso => (window.Entry && Entry.ready() ? Entry.cardChip(iso) : '');
function paintEntryChips() { $$('.dest[data-iso]').forEach(el => { const m = $('.meta', el); if (m && !$('.ec', el)) m.insertAdjacentHTML('beforebegin', entryChip(el.dataset.iso)); }); }
function bindDest(sel) { $$(sel + ' .dest[data-iso]').forEach(el => { el.onclick = () => openCountry(el.dataset.iso); kbCard(el, '.cname'); }); }
/**
 * Karta nebo odkaz z <div>/<span> s klikem (karta země, dlaždice Rychlého hledání, cesta v Plánovači, „Obnovit →“) i pro
 * klávesnici: Tab na ně skočí a Enter / mezerník je otevře jako klik – na počítači se k nim bez myši nedalo dostat
 * (Země, Doporučení i Plánovač jen myší). Jako postranní lišta (.nav-item). Klávesa na tlačítku uvnitř karty (ⓘ autor
 * fotky) kartu neotevře.
 */
function kbClick(el) {
  if (!el) return;
  el.tabIndex = 0; el.setAttribute('role', 'button');
  el.onkeydown = e => { if (e.target === el && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); el.click(); } };
}
/**
 * Karta s tlačítkem nebo odkazem uvnitř (Najít lety v Doporučení; Wikipedie, chci vidět, Vyřadit z plánu v Objevuj)
 * nesmí být sama tlačítkem: potomci role=button jsou pro čtečku prezentační, vnitřní tlačítko by nenabídla a dvojí klepnutí
 * by otevřelo kartu. Tlačítkem je pak jen název karty (selektor name) – Enter na něm je klik, který bublá na kartu. Název
 * zůstává tím, čím byl (ne nový element button), ať se vzhled ani zalomení řádku nezmění. Karta bez nich celá jako dřív.
 * Karta s fotkou (data-photo) taky jen názvem: ⓘ autora a odkazy na něj (Photos.credit) přibudou až po načtení fotky.
 */
function kbCard(el, name) {
  if (!el) return;
  kbClick((($('a[href],button', el) || (el.dataset && el.dataset.photo)) && $(name, el)) || el);
}

/* ================= DOPORUČENÍ (pořadí a proč počítá recs.js) ================= */
// Měsíc ve všech zemích (api/climate?month=): počasí u moře a u hlavního letiště, vzdálenost z Prahy. Data se nemění –
// jednou na měsíc a běh stránky; bez nich (offline, chyba) Doporučení počítá jen s nejlepšími měsíci zemí.
// SEASON[m] = { data } | { p (načítá se), cb: { klíč: fn } } | { fail: čas } (po minutě zkusit znovu)
const SEASON = {};
function seasonOf(m, key, then) {
  let s = SEASON[m];
  if (s && s.data) return s.data;
  if (!s || (s.fail && Date.now() - s.fail > 6e4)) {
    s = SEASON[m] = { cb: {} };
    s.p = fetch('api/climate?month=' + m).then(r => (r.ok ? r.json() : null)).catch(() => null).then(j => {
      SEASON[m] = j && j.countries ? { data: j.countries } : { fail: Date.now() };
      Object.values(s.cb).forEach(fn => fn()); // i po chybě – Doporučení řekne, že počítá jen se sezónou
    });
  }
  if (s.cb && key) s.cb[key] = then; // jedno překreslení na místo, i když se mezitím kreslilo víckrát
  return null;
}
/** Doporučení pro měsíc m s tím, co víme o uživateli (hledání, děti, ⭐ / 🙈, prohlížené cíle, radar) – recs.js rank. */
function recsFor(m, o = {}) {
  const prof = Recs.profile({ recent: S.recent, form: S.form, fav: S.fav, mute: S.mute, viewed: S.viewed });
  const radar = Recs.radarBest(S.radar, Date.now(), fmtYMD(new Date()), S.mute);
  return { prof, ...Recs.rank(COUNTRIES, m, { vibes: VIBES, prof, radar, been: beenIn(), ...o }) };
}
/** Kde už uživatel byl: mapa navštívených a země proběhlých cest v Mých cestách (i když je na mapu ještě nepřidal). */
const beenIn = () => new Set([...visited, ...(S.trips || []).filter(t => t && (t.end || t.start) && (t.end || t.start) < todayLocal()).flatMap(t => [t.iso, ...(t.isos || [])]).filter(Boolean)]);
/** Proč (věty z recs.js) pod názvem na kartě – nejvýš n (tipy na Přehledu jen první); vysvětlení v title. */
const recWhy = (why, n = 2) => (why && why.length ? `<div class="rec-why">${why.slice(0, n).map(w => `<span title="${esc(w.title)}">${w.ic} ${esc(w.t)}</span>`).join('')}</div>` : '');
/** ✈️ Najít lety z karty doporučení: do země (nebo oblasti u moře) s odletem v měsíci tipu. */
function recFly(r, m) {
  const id = r.fly.id, region = id.startsWith('rg:'), range = Recs.monthRange(m, fmtYMD(new Date()));
  // z měsíce zbývají poslední 1–2 dny: hledá se výchozí termín (za rok by bylo moc daleko) – říct to, tlačítko slibuje „odlet v říjnu“
  if (!range) { const mn = MNS_FULL[m - 1]; toast(`${mn[0].toUpperCase()}${mn.slice(1)} už končí – hledám nejbližší termíny`); }
  if (window.Flights) Flights.searchTo([{ id, label: r.fly.label, flag: flag(r.c.iso2), type: region ? 'region' : 'country' }], range || {});
}
function renderRecs() {
  const m = +$('#rMonth').value, vibe = $('#rVibe').value, budget = +$('#rBudget').value, safe = +$('#rSafe').value;
  $('#recTitle').textContent = 'Kam vyrazit · ' + MNS_FULL[m - 1];
  // vysvětlivka podle zvoleného měsíce (u července „teď“ neplatí – skóre je pro červenec)
  const rs = $('#recSub'); if (rs) rs.textContent = `číslo = jak se hodí ${MNS_LOC[m - 1]} · ● ceny · ☀️ sezóna`;
  const season = seasonOf(m, 'rec', () => { if (activeView === 'recommend' && +$('#rMonth').value === m) renderRecs(); });
  const { list, hidden, prof } = recsFor(m, { vibe, budget, safe, season });
  const pl = Recs.profileLine(prof, hidden, vibe);
  $('#recProf').hidden = !pl;
  $('#recProf').textContent = pl ? 'Podle tebe: ' + pl : ''; // hledání, ⭐ / 🙈, kde už jsi byl
  $('#recGrid').innerHTML = list.length ? list.map((r, i) => {
    const c = r.c;
    // zvolený styl, který země splňuje, napřed („✓ hory“) – jinak by Litva mezi horami vypadala jako horská
    return `<div class="card dest" data-iso="${c.iso2}" data-photo="${esc(c.capCs || c.cap || c.cs)}" style="--h:${ccHue(c.iso2)}"><div class="score-pill" title="Jak dobře se země hodí na ${MNS_FULL[m - 1]} (0–99): sezóna, vzdálenost, ceny, bezpečnost a styl">${r.score}</div>
      <div class="flag">${flag(c.iso2)}</div><div class="dest-panel"><div class="cname">${c.cs}</div><div class="ccont">${c.cont}</div>
      <div class="cblurb">${c.blurb}</div>
      ${recWhy(r.why)}
      <div class="tags">${r.tags.map(x => `<span class="tag">✓ ${x}</span>`).join('')}</div>
      ${entryChip(c.iso2)}<div class="meta">${costDots(c.cost)}<span title="Nejlepší měsíce na cestu">☀️ ${monthRanges(c.months)}</span></div>
      <button type="button" class="btn sm rec-fly" data-fly="${i}" title="Nejlevnější lety: ${esc(r.fly.label)}, odlet ${MNS_LOC[m - 1]}">${ikona('let')} Najít lety</button></div></div>`;
  }).join('') : `<div class="empty" style="grid-column:1/-1">Zvoleným filtrům nic neodpovídá – uvolni rozpočet nebo bezpečnost${hidden.mute.length ? ', nebo uprav 🙈 Nezajímá mě (vynechané země jsou pod tímhle)' : ''}.</div>`;
  // vynechané (ať je vidět proč tu nějaká země není)
  const foot = [hidden.unsafe ? `Doporučení vynechává ${hidden.unsafe} ${hidden.unsafe === 1 ? 'zemi' : hidden.unsafe <= 4 ? 'země' : 'zemí'}, před kterými MZV ČR varuje nebo kam doporučuje jen nezbytné cesty.` : '',
    hidden.mute.length ? `🙈 Vynechané kvůli Nezajímá mě: ${hidden.mute.join(', ')} – seznam upravíš přes ⋯ u cíle ve výsledcích hledání.` : '',
    season ? 'Teploty jsou dlouhodobý průměr denních maxim u letiště (ne předpověď); teplotu moře neznám.' : '',
    SEASON[m] && SEASON[m].fail ? (navigator.onLine === false ? 'Bez připojení – pořadí jen podle sezóny, teploty doplním po připojení.' : 'Teploty se teď nenačetly – pořadí jen podle sezóny.') : ''].filter(Boolean);
  // po připojení teploty znovu (jinak by méně přesné pořadí zůstalo až do další změny filtru)
  if (SEASON[m] && SEASON[m].fail && window.Pwa && Pwa.whenOnline) Pwa.whenOnline('recs', () => { SEASON[m] = null; if (activeView === 'recommend') renderRecs(); });
  $('#recFoot').innerHTML = foot.map(x => `<div>${esc(x)}</div>`).join('');
  $$('#recGrid [data-fly]').forEach(b => { b.onclick = e => { e.stopPropagation(); recFly(list[+b.dataset.fly], m); }; });
  bindDest('#recGrid');
  Photos.paint($('#recGrid'));
}

/* ================= COUNTRIES GRID ================= */
// Země po stránkách (telefon 24, jinak 60) – 197 karet by byla obrazovka přes 26 000 px; jiný filtr = zase od začátku,
// překreslení se stejnými filtry (✓ Navštíveno v detailu) nechá, kolik už bylo vidět
let cLimit = 0, cKey = '';
const cPage = () => (typeof matchMedia === 'function' && matchMedia('(max-width:760px)').matches ? 24 : 60);
// štítek země odpovídá hledání jen od začátku slova: „Itál“ uprostřed „digitál“ (Estonsko) ne, „plá“ v „pláže“ ano
const tagHit = (tag, q, w = q.replace(/[^a-z0-9]+/g, ' ').trim()) => Boolean(w) && ` ${norm(tag).replace(/[^a-z0-9]+/g, ' ')}`.includes(` ${w}`);
// země odpovídá hledání: název česky či anglicky, štítek, nebo hovorový název z COUNTRY_ALIAS („usa“, „anglie“,
// „holandsko“) – v datech jsou „Spojené státy americké“ a „Nizozemsko“, mapa světa (countryHits) je přitom znala
const cHit = (c, q) => norm(c.cs).includes(q) || norm(c.en).includes(q) || (c.tags || []).some(t => tagHit(t, q))
  || Object.entries(COUNTRY_ALIAS).some(([k, iso]) => iso === c.iso2 && k.startsWith(q));
function renderCountries() {
  const q = norm($('#cSearch').value), cont = $('#cCont').value, cost = $('#cCost').value, sort = $('#cSort').value, vis = $('#cVisited .on').dataset.v, ent = $('#cEntry').value;
  const key = [q, cont, cost, sort, vis, ent].join('|');
  if (key !== cKey || !cLimit) { cKey = key; cLimit = cPage(); }
  let list = COUNTRIES.slice();
  if (q) list = list.filter(c => cHit(c, q));
  if (cont) list = list.filter(c => c.cont === cont);
  // skupiny jako popisky v detailu: 1–2 levné, 3 střední, 4–5 dražší/drahé
  if (cost) list = list.filter(c => c.cost && (cost === '1' ? c.cost <= 2 : cost === '2' ? c.cost === 3 : c.cost >= 4));
  if (vis === 'yes') list = list.filter(c => visited.has(c.iso2)); else if (vis === 'no') list = list.filter(c => !visited.has(c.iso2));
  if (ent && window.Entry) list = list.filter(c => c.iso2 !== 'CZ' && Entry.matches(c.iso2, ent));
  if (sort === 'cost') list.sort((a, b) => (a.cost || 9) - (b.cost || 9)); else if (sort === 'safety') list.sort((a, b) => (b.safety || 0) - (a.safety || 0)); else list.sort((a, b) => a.cs.localeCompare(b.cs, 'cs'));
  const rest = list.length - cLimit;
  $('#countryGrid').innerHTML = list.length ? list.slice(0, cLimit).map(c => destCard(c)).join('')
    + (rest > 0 ? `<button type="button" class="btn c-more" id="cMore">Zobrazit další země (${rest})</button>` : '')
    : `<div class="empty" style="grid-column:1/-1"><div class="ei">${ico('M12 2a10 10 0 100 20 10 10 0 000-20zM2 12h20')}</div><div>Hledání a filtrům neodpovídá žádná země – zkus jiný název nebo filtry uvolni.</div><button type="button" class="btn sm" id="cReset" style="margin-top:12px">Zrušit filtry</button></div>`;
  const more = $('#cMore'); if (more) more.onclick = () => { cLimit += cPage() * 2; renderCountries(); };
  // prázdný výsledek: hledání i filtry pryč jedním klepnutím (řazení zůstane)
  const reset = $('#cReset'); if (reset) reset.onclick = () => {
    ['#cSearch', '#cCont', '#cCost', '#cEntry'].forEach(s => { $(s).value = ''; });
    $$('#cVisited button').forEach(b => b.classList.toggle('on', b.dataset.v === 'all'));
    // přes obsluhu výběru (cFilt + renderCountries): jinak by na telefonu zůstal na ⚙️ Filtry starý počet filtrů
    $('#cCont').onchange();
  };
  bindDest('#countryGrid');
  Photos.paint($('#countryGrid'));
}

/* ================= COUNTRY MODAL ================= */
// hláška z předchozí akce („📌 Odloženo…“) by zakryla spodek panelu s tlačítky – s otevřením okna zmizí; překreslení už
// otevřeného okna (📌 Odložené po ⚡ Ověřit) ji nechá – vysvětluje, co se právě stalo
// o.hist === false: okno si krok historie řídí samo (náhled cíle – flights.js dpOpen)
function modalOpen(html, o = {}) {
  const was = $('#modalBg').classList.contains('show');
  // tlačítko, které okno otevřelo – po zavření na něj vrátit fokus; okno z okna přes modalClose() a hned modalOpen()
  // (Info o zemi z okna cesty) má fokus ještě na tlačítku zavřeného okna, které zmizí – vrátit na původní tlačítko
  if (!was && !$('#modal').contains(document.activeElement)) { modalKb.ret = document.activeElement; modalKb.sel = kbSel(modalKb.ret); modalKb.box = kbSel(modalKb.ret && modalKb.ret.parentElement && modalKb.ret.parentElement.closest('[id]')); }
  // nové okno hned po zavření jiného (Další → ✨ Novinky, 💾 Záloha…): MutationObserver uvidí obě změny třídy najednou
  // („pořád otevřené“) a fokus by nepřesunul – čtečka by nové okno neohlásila
  if (!was) modalKb.fresh = true;
  // o.x: křížek ✕ pro okna bez záhlaví s fotkou (O aplikaci, Přenést, Plus, Další) – na počítači jsou uprostřed obrazovky
  // a bez něj šly zavřít jen Escapem nebo klepnutím vedle; zavře ho společná obsluha [data-close]
  $('#modal').innerHTML = (o.x ? `<button type="button" class="modal-close mc-plain" data-close aria-label="Zavřít">${ico('M18 6L6 18M6 6l12 12')}</button>` : '') + html; modalShow(true);
  modalName();
  // okno nahrazené oknem bez zavření (okno země → Uložit do Sešitu · Plus): tlačítko zmizelo se starým obsahem a fokus
  // spadl na <body> – observer níž to nepozná (třída show se nemění), čtečka by okno neohlásila a Tab začínal mimo něj
  if (was && !$('#modal').contains(document.activeElement)) { $('#modal').tabIndex = -1; $('#modal').focus({ preventScroll: true }); }
  if (!was) { $('#toast').classList.remove('show'); $('#modal').scrollTop = 0; } // nové okno nahoře, ne s posunem z minulého
  // krok historie jen pro nově otevřené okno – okno otevřené z okna (Info o zemi z náhledu…) ho jen nahradí
  if (!was && o.hist !== false && !hist.modal) {
    hist.modal = true;
    const push = () => { if (hist.mq === push) hist.mq = null; history.pushState({ atlasM: 1 }, ''); };
    hist.mq = hist.backs ? push : null; // krok čeká na rozběhnutý návrat – okno zavřené dřív ho jen zruší
    histDo(push);
  }
}
function modalClose() {
  modalShow(false);
  if (!hist.modal) return;
  // krok okna zpět (Zpět by jinak napoprvé „nic neudělal“); ještě nezapsaný krok jen zrušit – návrat navíc by vedl mimo
  hist.modal = false;
  if (hist.mq) { hist.queue = hist.queue.filter(f => f !== hist.mq); hist.mq = null; } else histBack();
}
$('#modalBg').onclick = e => { if (e.target === $('#modalBg')) modalClose(); };
/**
 * Okno otevřené / zavřené. Stránka pod otevřeným oknem je inert: čtečka obrazovky (TalkBack, VoiceOver) se na ni
 * gestem nedostane a Tab ani klepnutí ji neovládnou – okno je v HTML až za stránkou a bez toho čtečka po jeho konci
 * pokračovala schovanou stránkou. Hned (ne až v MutationObserveru níž): fokus, který akce okna po zavření dá na stránku
 * (Najít lety sem → pole formuláře), by na inertní stránce nezabral.
 */
function modalShow(on) {
  $('#modalBg').classList.toggle('show', on);
  const v = !on && $('#modal video');
  if (v) v.pause(); // video z videoOpen: zavřené okno nehraje dál
  for (const el of [$('.app'), $('#mobileNav')]) if (el) el.inert = on;
}
/** Jméno okna pro čtečku obrazovky: první nadpis v okně (země, Další, Sdílet cestu, Cestující…), jinak obecné „Okno“. */
function modalName() {
  const m = $('#modal'), h = $('h1,h2,h3', m);
  if (h) { if (!h.id) h.id = 'modalH'; m.setAttribute('aria-labelledby', h.id); m.removeAttribute('aria-label'); }
  else { m.removeAttribute('aria-labelledby'); m.setAttribute('aria-label', 'Okno'); }
}
/* Okno a klávesnice / čtečka obrazovky: fokus zůstával na tlačítku pod oknem a Tab chodil po stránce schované za ním
   (okno je v HTML až na konci) – z klávesnice se v okně nedalo nic vybrat a TalkBack po otevření okna mlčel. Otevřené
   okno teď fokus dostane (čtečka přečte jeho jméno, šipky a PageDown posouvají okno), Tab v něm koluje dokola a po
   zavření (✕, Escape, Zpět, klik vedle) se fokus vrátí na tlačítko, které okno otevřelo. Na počítači i na telefonu
   (dřív jen počítač s myší). Okno, které fokus dá samo dovnitř (náhled cíle → ✕), si ho nechá. */
const modalKb = { ret: null, sel: '', fresh: false, touch: window.matchMedia ? matchMedia('(pointer:coarse)') : null };
/**
 * Jak tlačítko, které okno otevřelo, najít i po překreslení stránky (karta cesty v Plánovači po úpravě v okně, karta
 * země): podle id, jinak podle prvního data-* atributu ('' = nejde).
 */
function kbSel(el) {
  if (!el || !el.tagName || el === document.body) return '';
  if (el.id) return `#${CSS.escape(el.id)}`;
  const d = [...el.attributes].find(x => x.name.startsWith('data-'));
  return d ? `${el.tagName.toLowerCase()}[${d.name}="${CSS.escape(d.value)}"]` : '';
}
new MutationObserver(() => {
  const m = $('#modal'), on = $('#modalBg').classList.contains('show');
  if (on === modalKb.on && !(on && modalKb.fresh)) return;
  modalKb.on = on; modalKb.fresh = false;
  const a = document.activeElement;
  if (on) { if (!m.contains(a)) { m.tabIndex = -1; m.focus({ preventScroll: true }); } return; }
  const r0 = modalKb.ret, sel = modalKb.sel, box = modalKb.box; modalKb.ret = null; modalKb.sel = modalKb.box = '';
  const r = (r0 && r0.isConnected ? r0 : sel ? $$(sel).find(x => !m.contains(x) && x.getClientRects().length) : null) || kbNear(box);
  // telefon: do textového pole fokus nevracet – vyskočila by klávesnice, kterou nikdo nechtěl
  if (r && modalKb.touch && modalKb.touch.matches && /^(INPUT|TEXTAREA|SELECT)$/.test(r.tagName)) return;
  // fokus někam přesunula sama akce okna (náhled cíle vrací na 🔎) → nechat; ↩ Vrátit v hlášce nad oknem (Esc z něj)
  // patří k oknu – jinak by fokus zůstal na hlášce a po jejím zmizení spadl na začátek stránky
  if ((!a || a === document.body || $('#modalBg').contains(a) || $('#toast').contains(a)) && r && r.getClientRects().length) r.focus({ preventScroll: true });
}).observe($('#modalBg'), { attributes: true, attributeFilter: ['class'] });
/**
 * Tlačítko okna po zavření zmizelo (odebraná navštívená země, karta mimo filtr Navštívené): fokus by spadl na začátek
 * stránky – místo toho první viditelný prvek v jeho kontejneru (box = selektor), jinak kontejner sám.
 */
function kbNear(box) {
  const b = box && $(box);
  if (!b || !b.getClientRects().length) return null;
  const f = $$('a[href],button:not([disabled]),input:not([disabled]):not([type=hidden]),select,textarea,[tabindex]:not([tabindex="-1"])', b).find(x => x.getClientRects().length && (x.tagName === 'SUMMARY' || !x.closest('details:not([open])')));
  if (f) return f;
  b.tabIndex = -1;
  return b;
}
document.addEventListener('keydown', e => {
  if (e.key !== 'Tab' || e.defaultPrevented || !$('#modalBg').classList.contains('show')) return;
  const m = $('#modal'), a = document.activeElement;
  const fs = $$('a[href],button:not([disabled]),input:not([disabled]):not([type=hidden]),select:not([disabled]),textarea:not([disabled]),summary,[tabindex]:not([tabindex="-1"])', m)
    // prvky zavřeného <details> (Přenos: Mám odkaz z jiného zařízení) nejsou vidět, i když mají rozměry – summary ano
    .filter(x => x.getClientRects().length && getComputedStyle(x).visibility !== 'hidden' && (x.tagName === 'SUMMARY' || !x.closest('details:not([open])')));
  // ↩ Vrátit v hlášce nad oknem (#toast je mimo #modal) – jinak by na něj klávesnice ani čtečka nedosáhla
  const ta = $('#toast.show .toast-act'); if (ta) fs.push(ta);
  const i = fs.indexOf(a), n = fs.length;
  // na krajích (poslední prvek okna ↔ hláška ↔ první prvek) ručně dokola, uvnitř okna pořadí prohlížeče
  const to = !n ? m : (!m.contains(a) && a !== ta) || (e.shiftKey && a === m) ? fs[e.shiftKey ? n - 1 : 0]
    : a === ta || (e.shiftKey ? i === 0 : i >= n - (ta ? 2 : 1)) ? fs[(i + (e.shiftKey ? -1 : 1) + n) % n] : null;
  if (!to) return;
  e.preventDefault();
  if (to === m) m.tabIndex = -1;
  to.focus();
});
// ✕ (data-close) ve všech oknech jednou obsluhou: obsluhy v atributech HTML (onclick) CSP stránky nepustí (server/lib/security.js)
$('#modal').addEventListener('click', e => { if (e.target.closest && e.target.closest('[data-close]')) modalClose(); });
// telefon: panel zespodu jde zavřít stažením za horní okraj (úchyt) dolů – jen když je obsah odscrollovaný nahoru.
// Širší okno je panelem jen u listu instalace webu na telefonu (mobile-web.css, maketa 09b – tablet)
(() => {
  const m = $('#modal');
  let y0 = null, dy = 0;
  const reset = () => { m.style.transform = ''; m.style.transition = ''; };
  m.addEventListener('touchstart', e => {
    y0 = null;
    if ((innerWidth > 560 && !m.querySelector(':scope>.ins')) || m.scrollTop > 0 || e.touches.length > 1) return;
    if (e.touches[0].clientY - m.getBoundingClientRect().top > 64 || e.target.closest('input,textarea,select,.maplibregl-map')) return;
    y0 = e.touches[0].clientY; dy = 0; m.style.transition = 'none';
  }, { passive: true });
  m.addEventListener('touchmove', e => {
    if (y0 == null) return;
    dy = Math.max(0, e.touches[0].clientY - y0);
    m.style.transform = dy ? `translateY(${dy}px)` : '';
  }, { passive: true });
  const end = () => {
    if (y0 == null) return;
    y0 = null;
    m.style.transition = 'transform .2s ease';
    if (dy > 90) { m.style.transform = 'translateY(100%)'; setTimeout(() => { modalClose(); reset(); }, 190); }
    else { m.style.transform = ''; setTimeout(reset, 210); }
  };
  m.addEventListener('touchend', end);
  m.addEventListener('touchcancel', end);
})();
function monthsStrip(best) { const now = new Date().getMonth() + 1; return `<div class="months">${MNS.map((m, i) => `<div class="m ${best && best.includes(i + 1) ? 'best' : ''} ${i + 1 === now ? 'now' : ''}">${m}</div>`).join('')}</div>`; }
// Průměrná denní maxima po měsících (/api/climate: meteostanice u hlavního letiště, jinak NASA POWER); bez dat jen zástupné buňky stejné výšky.
const tempBg = t => `hsl(${Math.max(0, Math.min(220, 220 - (t + 5) * 6.3))} 85% 55% / .28)`;
function climStrip(c) {
  const now = new Date().getMonth() + 1;
  const r = (a, i) => Math.round(+a[i]);
  return `<div class="months clim">${MNS.map((m, i) => c
    ? `<div class="m ${i + 1 === now ? 'now' : ''}" style="background:${tempBg(r(c.hi, i))}" title="${MNS_FULL[i]}: přes den ~${r(c.hi, i)} °C, v noci ~${r(c.lo, i)} °C, srážky ~${r(c.p, i)} mm">${m}<b>${r(c.hi, i)}°</b></div>`
    : `<div class="m ${i + 1 === now ? 'now' : ''}">${m}<b>·</b></div>`).join('')}</div>`;
}
const CLIM = {};
async function loadClimate(iso) {
  try {
    if (!CLIM[iso]) {
      const r = await fetch('api/climate?cc=' + enc(iso));
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      CLIM[iso] = await r.json();
    }
    const c = CLIM[iso], box = $('#climBox');
    if (curIso !== iso || !box) return;
    if (!Array.isArray(c.hi)) return box.remove(); // země bez údajů ({ none: true }) – zapamatovaná, bez dalšího dotazu
    $('.months', box).outerHTML = climStrip(c);
    $('#climWhere').textContent = c.city ? `· ${c.city} (${c.iata})` : '';
    if (c.source) box.title = `Dlouhodobý průměr: ${c.source}. Není to předpověď.`;
  } catch (e) {
    // bez údajů o podnebí se řádek prostě nezobrazí
    const box = $('#climBox'); if (box && curIso === iso) box.remove();
  }
}

/** Nejbližší nadcházející (i právě probíhající) cesta do země iso v Mých cestách: { t, i }, jinak null. */
function tripTo(iso) {
  const today = todayLocal();
  return (S.trips || []).map((t, i) => ({ t, i }))
    .filter(({ t }) => t && (t.iso === iso || (t.isos || []).includes(iso)) && (t.end || t.start || '') >= today)
    .sort((a, b) => String(a.t.start).localeCompare(String(b.t.start)))[0] || null;
}
function openCountry(iso) {
  const c = byIso[iso]; if (!c) return; curIso = iso;
  const isV = visited.has(iso);
  const mzv = 'https://www.mzv.gov.cz/jnp/cz/cestujeme/index.html';
  const geoNote = c.geo ? `<div class="note ${c.safety <= 2 ? 'bad' : 'warn'}" style="margin-bottom:14px">${ico('M12 9v4M12 17h.01M10.3 3.9L1.8 18a2 2 0 001.7 3h17a2 2 0 001.7-3L13.7 3.9a2 2 0 00-3.4 0z')}<div>${c.geo}</div></div>` : '';
  const safeTxt = c.safety ? SAFE_TXT[c.safety] : '—';
  const costTxt = c.cost ? ['', 'velmi levné', 'levné', 'střední', 'dražší', 'drahé'][c.cost] : '—';
  // vracející se uživatel: cesta do téhle země v Mých cestách – otevřít ji, ne hledat a zakládat znovu
  const mine = tripTo(iso);
  modalOpen(`
   <div class="modal-hero mh-photo" data-photo="${esc(c.capCs || c.cap || c.cs)}"><div class="mh-bg ${c.cost >= 4 ? 'warm' : ''}"></div>
     <button class="modal-close" data-close aria-label="Zavřít">${ico('M18 6L6 18M6 6l12 12')}</button>
     <div class="modal-hero-inner">
       <div class="mh-flag">${flag(iso)}</div>
       <h2 class="mh-name">${c.cs}</h2>
       <div class="mh-sub">${c.cont}${c.cap ? ' · ' + (c.capCs || c.cap) : ''} · ${c.en}</div>
       ${c.blurb ? `<div class="mh-blurb">${c.blurb}</div>` : ''}
     </div>
   </div>
   <div class="modal-body">
     ${geoNote}
     ${mine ? `<div class="note info cm-trip">🧳 <div>Tvoje cesta: <button type="button" class="linkbtn" id="cmTrip">${esc(tripTitle(mine.t))}${mine.t.start ? ' · ' + dateSpan(mine.t.start, mine.t.end) : ''} ›</button></div></div>` : ''}
     <div class="row wrap cm-acts">
       ${iso === 'CZ' ? '' : `<button class="btn primary" data-cm="search">${ico('M22 2L11 13M22 2l-7 20-4-9-9-4 20-7z')} Najít lety sem</button>`}
       ${window.Lazy || (window.Places && Places.openCountryView) ? `<button class="btn${iso === 'CZ' ? ' primary' : ''}" data-cm="explore">${ikona('kompas')} Objevuj celou zemi</button>` : ''}
       <button class="btn" data-cm="stay">${ico('M3 9l9-7 9 7v11a2 2 0 01-2 2H5a2 2 0 01-2-2z')} Ubytování</button>
       <button class="btn" data-cm="plan">${ico('M12 5v14M5 12h14')} Nová cesta</button>
       <button class="btn ${isV ? 'warm' : 'ghost'}" id="visBtn" data-cm="vis">${isV ? '✓ Navštíveno' : 'Byl/a jsem tu'}</button>
     </div>
     <div id="wxBox" class="weather-now"><div class="wico">⏳</div><div><div class="muted" style="font-size:12px">Načítám počasí…</div><div class="temp">--°</div></div></div>
     <div id="fcBox" class="forecast"></div>
     <div class="divider"></div>
     <div class="kv">
       <div><div class="k">Cenová hladina</div><div class="v">${c.cost ? costDots(c.cost) : '—'}</div><div class="faint" style="font-size:12px">${costTxt}</div></div>
       <div><div class="k">Bezpečnost</div><div class="v ${c.safety >= 4 ? 'safe-ok' : c.safety >= 3 ? 'safe-mid' : 'safe-bad'}">${safeTxt}</div></div>
       <div><div class="k">Měna</div><div class="v" style="font-size:15px">${c.cur || '—'}</div><div class="faint" id="fxLine" style="font-size:12px"></div></div>
     </div>
     ${iso !== 'CZ' && window.Entry ? `<div id="entryBox">${Entry.ready() ? Entry.detailHtml(iso) : `<div class="faint" style="font-size:12.5px;margin-top:12px">🛂 Načítám vstupní podmínky… (jinak je najdeš na <a href="${mzv}" target="_blank" rel="noopener">webu MZV ČR</a>)</div>`}</div>` : ''}
     <div style="margin-top:14px"><div class="k" style="font-size:11px;color:var(--muted);text-transform:uppercase;font-weight:700;letter-spacing:.04em">Nejlepší období${c.months ? '' : ' — orientačně'}</div>${monthsStrip(c.months)}</div>
     <div id="climBox" style="margin-top:12px" title="Dlouhodobý průměr – není to předpověď"><div class="k clim-k">Průměrná denní maxima <span id="climWhere" class="faint"></span></div>${climStrip(null)}</div>
     ${c.tags ? `<div class="tags" style="margin-top:16px">${c.tags.map(t => `<span class="chip accent">${t}</span>`).join('')}</div>` : ''}
     ${window.Plus ? `<p class="cm-sesit"><button type="button" class="linkbtn" id="cmSesit">${ikona('stahnout')} Uložit do Sešitu · Plus brzy</button></p>` : ''}
     <div class="note info" style="margin-top:16px">${ico('M12 16v-4M12 8h.01M12 2a10 10 0 100 20 10 10 0 000-20z')}<div>Bezpečnostní a geopolitická situace se mění. Před cestou si vždy ověř aktuální doporučení na <a href="${mzv}" target="_blank" rel="noopener" style="color:inherit;text-decoration:underline">MZV ČR</a>.</div></div>
   </div>`);
  // tlačítka okna (data-cm) – obsluha tady, ne atributem onclick v HTML (CSP)
  const cmActs = { search: () => { modalClose(); fromCountrySearch(iso); }, explore: () => { modalClose(); withMod('places', () => Places.openCountryView(iso)); }, stay: () => stayLinks(iso), plan: () => addToPlan(iso), vis: () => toggleVis(iso) };
  $$('#modal [data-cm]').forEach(b => { b.onclick = () => cmActs[b.dataset.cm](); });
  // cesta z průvodce do průvodce (Shrnutí), vlastní cesta do svého okna – jako klepnutí na kartu v Mých cestách
  const ct = $('#cmTrip');
  if (ct) ct.onclick = () => { const t = S.trips[mine.i]; modalClose(); if (!t) return; if (t.wizard) withMod('trip', () => Trip.openSaved(t.wizard, t.tripId)); else openTrip(mine.i); };
  // ⭐ Plus jako falešné dveře (plus.js): průvodce zemí do Sešitu offline – zatím jen měří zájem a ukáže Zdarma × Plus
  const cs = $('#cmSesit');
  if (cs) { Plus.countryShown(iso, cs); cs.onclick = () => Plus.fromCountry(iso); }
  Photos.paint($('#modal')); // fotka hlavního města v hlavičce
  loadWeather(c);
  loadFx(c);
  loadClimate(iso);
  // data ještě nedorazila (nebo se načtení nepovedlo – zkusit znovu)
  if (window.Entry && !Entry.ready()) { Entry.whenReady(() => { const b = $('#entryBox'); if (b && curIso === iso) b.innerHTML = Entry.detailHtml(iso); }); Entry.load().catch(() => { }); }
}
window.modalClose = modalClose;
window.toggleVis = iso => { const on = !visited.has(iso); setVisited(iso, on); const b = $('#visBtn'); if (b) { b.textContent = on ? '✓ Navštíveno' : 'Byl/a jsem tu'; b.className = 'btn ' + (on ? 'warm' : 'ghost'); } toast(on ? 'Přidáno: ' + byIso[iso].cs : 'Odebráno: ' + byIso[iso].cs); renderCountries(); if (activeView === 'dashboard') renderDashStats(); };
window.fromCountrySearch = iso => { if (window.Flights) Flights.searchTo([{ id: 'cc:' + iso, label: byIso[iso].cs, flag: flag(iso) }]); };
// Ubytování z karty země: hlavní město i se zemí (samotné „San José“ nebo „Victoria“ najde Booking i jinde)
window.stayLinks = iso => {
  const c = byIso[iso];
  if (c) openStay(c.cap ? `${c.cap}, ${c.en}` : c.cs, '', '', 2, { label: c.capCs || c.cap || c.cs, hw: hwCityPage(c, c.cap) });
};
window.addToPlan = iso => { newTrip(byIso[iso]); };

/* weather + fx (počasí MET Norway přes server – api/weather, kurzy ER-API přímo z prohlížeče) */
// Počasí a kurz v okně země: bez odpovědi do 8 s chyba (jinak „Načítám počasí…“ visí, když zdroj neodpovídá)
const wxSignal = () => (typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(8000) : undefined);
// Poloha hlavního města z dat zemí (scripts/build-capitals.mjs, mají ji všechny země); S.geo jen ze starších verzí
// aplikace, které ji geokódovaly podle názvu.
const capitalOf = c => (Array.isArray(c.capLL) && c.capLL.length === 2 ? { lat: c.capLL[0], lon: c.capLL[1] } : S.geo[c.iso2] || null);
async function loadWeather(c) {
  const cache = S.weather[c.iso2];
  // uložené počasí ve starém tvaru (Open-Meteo: current/daily) se nekreslí – stáhne se nové
  if (cache && cache.data && cache.data.now && Date.now() - cache.ts < 3600000) { return paintWeather(cache.data); }
  // odpověď kreslit jen do okna téže země – mezitím mohla být otevřená jiná (nebo okno zavřené)
  const box = () => (curIso === c.iso2 ? $('#wxBox') : null);
  const g = capitalOf(c); if (!g) { if (box()) box().innerHTML = '<div class="wico">🌐</div><div class="muted" style="font-size:13px">Počasí se teď nepodařilo načíst.</div>'; return; }
  try {
    const r = await fetch(`api/weather?pts=${(+g.lat).toFixed(2)},${(+g.lon).toFixed(2)}`, { signal: wxSignal() });
    const j = r.ok ? ((await r.json()).places || [])[0] : null; if (!j || !j.now || !Array.isArray(j.days) || !j.days.length) throw new Error('bez počasí');
    S.weather[c.iso2] = { ts: Date.now(), data: j }; save(); if (box()) paintWeather(j);
  } catch (e) {
    // Aktualizovat neradit – tlačítko je pod ztmavením okna. Offline se počasí načte samo po připojení (jako mapa, jen
    // když je okno té země pořád otevřené), jinak nový pokus tlačítkem přímo v okně
    const b = box(), off = !!(e && e.offline) || navigator.onLine === false; if (!b) return;
    // tlačítko s okrajem nahoře a dole (cíl pro prst aspoň 24 px); po klepnutí hned „Načítám“ – zdroj může mlčet až 8 s
    b.innerHTML = `<div class="wico">🌐</div><div class="muted" style="font-size:13px">${wxFailTxt(off)}${off ? '' : '<br><button type="button" class="linkbtn" id="wxRetry" style="padding:6px 0">↻ Zkusit znovu</button>'}</div>`;
    if (!off) $('#wxRetry').onclick = () => { b.innerHTML = '<div class="wico">⏳</div><div class="muted" style="font-size:12px">Načítám počasí…</div>'; loadWeather(c); };
    else if (window.Pwa && Pwa.whenOnline) Pwa.whenOnline('wx', () => { if (box()) loadWeather(c); });
  }
}
const wxFailTxt = off => (off ? 'Jsi offline – počasí se načte po připojení k internetu.' : 'Počasí se teď nepodařilo načíst.');
// Dnešní datum v hlavním městě (zóna z odpovědi), bez zóny podle telefonu – „Dnes“ jen u dnešního dne: pozdě večer
// předpověď dnešek už nemá a začíná zítřkem.
const todayIn = tz => { try { if (tz) return new Intl.DateTimeFormat('en-CA', { timeZone: tz }).format(new Date()); } catch (e) { } return fmtYMD(new Date()); };
function paintWeather(j) {
  if (!$('#wxBox') || !j || !j.now) return;
  const cur = j.now, [ci, ct] = wIco(cur.code);
  $('#wxBox').innerHTML = `<div class="wico">${ci}</div><div style="flex:1"><div class="muted" style="font-size:12px">Teď v hlavním městě · ${ct}</div><div class="temp">${Math.round(cur.t)}°</div><div class="faint" style="font-size:12px">💨 ${cur.wind ?? '–'} km/h · 💧 ${cur.rh ?? '–'} %</div></div>`;
  const days = ['Ne', 'Po', 'Út', 'St', 'Čt', 'Pá', 'So'], today = todayIn(j.tz);
  // den v týdnu z data samotného: new Date('2026-10-25') je půlnoc UTC – v telefonu s časem New Yorku ještě sobota
  $('#fcBox').innerHTML = (j.days || []).slice(0, 7).map(w => { const dt = new Date(w.date + 'T12:00:00Z'); const [ic] = wIco(w.code); return `<div class="fc"><div class="d">${w.date === today ? 'Dnes' : days[dt.getUTCDay()]}</div><div class="i">${ic}</div><div class="t">${Math.round(w.hi)}°<small> ${Math.round(w.lo)}°</small></div></div>`; }).join('');
  // licence CC BY 4.0 chce uvést zdroj i tady, ne jen v Objevuj; pod mřížku dnů (ne do ní) a jen jednou
  if (typeof Weather !== 'undefined' && Weather.src && !$('#wxSrc')) $('#fcBox').insertAdjacentHTML('afterend', `<div id="wxSrc" class="faint" style="font-size:11px;margin-top:6px">${Weather.src}</div>`);
}
async function loadFx(c) {
  if (!c.cur || c.cur === 'CZK') { const el = $('#fxLine'); if (el) el.textContent = c.cur === 'CZK' ? 'domácí měna' : ''; return; }
  // kurzy přes server ATLASu (/api/fx, základ CZK) – IP uživatele se ke zdroji kurzů nedostane; chyba nebo limit tiše
  if (!S.fx || Date.now() - S.fx.ts > 86400000) { try { const r = await fetch('api/fx', { signal: wxSignal() }); const j = r.ok ? await r.json() : null; if (j && j.rates) { S.fx = { ts: Date.now(), rates: j.rates, src: j.source }; save(); } } catch (e) { } }
  const el = $('#fxLine'); if (!el || curIso !== c.iso2) return; // mezitím otevřená jiná země
  if (S.fx && S.fx.rates[c.cur]) {
    const v = 1 / S.fx.rates[c.cur], dp = v < 1 ? 3 : 2;
    el.textContent = `1 ${c.cur} ≈ ${v.toLocaleString('cs-CZ', { minimumFractionDigits: dp, maximumFractionDigits: dp })} Kč`;
    // bezplatné kurzy ExchangeRate-API chtějí u zobrazení viditelný odkaz (starší S.fx bez src je od nich taky)
    if (!S.fx.src || S.fx.src === 'open.er-api.com') el.insertAdjacentHTML('beforeend', ' · <a href="https://www.exchangerate-api.com" target="_blank" rel="noopener">Rates By Exchange Rate API</a>');
  }
}
function provLink(name, sub, url, color, lab) { return `<a class="result-link" href="${url}" target="_blank" rel="noopener"><div class="lg" style="background:${color}">${lab}</div><div><div class="rl-t">${name}</div><div class="rl-s">${sub}</div></div><div class="go">${ico('M5 12h14M13 6l6 6-6 6')}</div></a>`; }

/* ================= MAP (D3) ================= */
let mapInited = false, mapSel = null, mapZoom = null, WORLD = null;
// d3 + topojson (~100 kB) až pro mapu světa a mapu výsledků – ne při každém otevření aplikace
let d3Load = null;
function loadD3() {
  if (typeof d3 !== 'undefined' && typeof topojson !== 'undefined') return Promise.resolve();
  const add = src => new Promise((ok, bad) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => bad(new Error('nenačteno: ' + src)); document.head.append(s); });
  // adresa s otiskem obsahu od serveru (lazy.js Lazy.url) – Cloudflare a prohlížeč knihovnu drží bez ptaní serveru
  const at = u => (window.Lazy && Lazy.url ? Lazy.url(u) : u);
  return d3Load || (d3Load = add(at('vendor/d3.min.js')).then(() => add(at('vendor/topojson-client.min.js'))).catch(e => { d3Load = null; throw e; }));
}
window.loadD3 = loadD3;
async function loadWorld() {
  if (WORLD) return WORLD;
  WORLD = await (await fetch('vendor/countries-110m.json')).json();
  return WORLD;
}
function isoOf(d) { return (byM49[String(d.id).padStart(3, '0')] || byEn[norm(d.properties && d.properties.name)] || {}).iso2 || null; }
function paintMap() { if (mapSel) mapSel.classed('visited', function () { return this.dataset.iso && visited.has(this.dataset.iso); }); }
async function initMap() {
  refreshStats(); mapAddWire();
  if (mapInited) return; mapInited = true;
  try { await loadD3(); } catch (e) { return mapFailed('Mapové knihovny se nenačetly.'); }
  try {
    const world = await loadWorld();
    mapRestore();
    const feats = topojson.feature(world, world.objects.countries).features;
    const svg = d3.select('#worldmap'), W = 960, H = 500;
    const proj = d3.geoNaturalEarth1().fitSize([W, H], { type: 'FeatureCollection', features: feats });
    const path = d3.geoPath(proj), g = svg.append('g');
    mapSel = g.selectAll('path').data(feats).join('path').attr('d', path).attr('class', 'map-path')
      .each(function (d) { const iso = isoOf(d); if (iso) this.dataset.iso = iso; })
      .on('mousemove', (e, d) => { const iso = isoOf(d), nm = iso && byIso[iso] ? byIso[iso].cs : (d.properties.name || ''); const tip = $('#mapTip'); tip.textContent = (iso ? flag(iso) + ' ' : '') + nm; tip.style.left = e.clientX + 'px'; tip.style.top = e.clientY + 'px'; tip.style.opacity = 1; })
      .on('mouseleave', () => $('#mapTip').style.opacity = 0)
      .on('click', (e, d) => { const iso = isoOf(d); if (!iso) return toast('Tato oblast není v seznamu'); mapPopover(e, iso); });
    mapZoom = d3.zoom().scaleExtent([1, 8]).on('zoom', ev => g.attr('transform', ev.transform));
    svg.call(mapZoom);
    $('#zoomIn').onclick = () => svg.transition().call(mapZoom.scaleBy, 1.6);
    $('#zoomOut').onclick = () => svg.transition().call(mapZoom.scaleBy, .6);
    $('#zoomReset').onclick = () => svg.transition().call(mapZoom.transform, d3.zoomIdentity);
    paintMap();
  } catch (e) { mapFailed('Mapu se teď nepodařilo načíst.'); }
}
// mapa se nenačetla (offline, pomalá síť): seznam zemí místo ní a nový pokus po návratu připojení nebo při dalším
// otevření Mapy – jeden pokus na každou z těch událostí, nic dokola
function mapFailed(msg) {
  mapInited = false;
  if (window.Pwa && Pwa.whenOnline) Pwa.whenOnline('map', () => { if ($('#view-map.active')) initMap(); });
  mapFallback(msg + ' Zkusím mapu načíst znovu, až budeš online nebo ji otevřeš znovu.');
}
/** Země pro „Přidat zemi…“ pod mapou: začátek názvu i dalšího slova („státy“, „Kong“), česky i anglicky – nejdřív
 *  ty, jejichž český název tak začíná; nejvýš 6. */
function countryHits(q) {
  const t = norm(q);
  if (!t) return [];
  const starts = s => norm(s).startsWith(t), word = s => { const n = norm(s); return n.startsWith(t) || n.includes(' ' + t) || n.includes('-' + t); };
  const al = new Set(Object.entries(COUNTRY_ALIAS).filter(([k]) => k.startsWith(t)).map(([, iso]) => iso));
  const rank = c => (al.has(c.iso2) || starts(c.cs) ? 1 : 0);
  return COUNTRIES.filter(c => al.has(c.iso2) || word(c.cs) || word(c.en)).sort((a, b) => rank(b) - rank(a)).slice(0, 6);
}
// hovorové názvy, pod kterými země v datech nejsou (tam „Spojené státy americké“, „Spojené království“, „Nizozemsko“)
const COUNTRY_ALIAS = { usa: 'US', amerika: 'US', 'velka britanie': 'GB', britanie: 'GB', anglie: 'GB', skotsko: 'GB', wales: 'GB', uk: 'GB', holandsko: 'NL', emiraty: 'AE', 'cesko': 'CZ', 'ceska republika': 'CZ' };
// „Přidat zemi…“ pod mapou: malou zemi (Itálie ~23 px na telefonu) je v mapě těžké trefit – soused se označí místo
// ní; napsat začátek a klepnout (Enter = první nenavštívená)
function mapAddWire() {
  const inp = $('#mapAdd'), hits = $('#mapAddHits');
  if (!inp || !hits || inp.dataset.on) return;
  inp.dataset.on = '1';
  const paint = () => {
    const list = countryHits(inp.value);
    hits.innerHTML = list.map(c => (visited.has(c.iso2)
      ? `<span class="pill on">✓ ${flag(c.iso2)} ${esc(c.cs)}</span>`
      : `<button type="button" class="pill" data-addiso="${c.iso2}">${flag(c.iso2)} ${esc(c.cs)} ＋</button>`)).join('')
      || (inp.value.trim() ? '<span class="faint">Takovou zemi neznám – zkus začátek jejího názvu.</span>' : '');
    $$('[data-addiso]', hits).forEach(b => b.onclick = () => add(b.dataset.addiso));
  };
  const add = iso => { setVisited(iso, true); toast('Přidáno: ' + byIso[iso].cs); inp.value = ''; paint(); };
  inp.oninput = paint;
  inp.onkeydown = e => { if (e.key !== 'Enter') return; e.preventDefault(); const c = countryHits(inp.value).find(x => !visited.has(x.iso2)); if (c) add(c.iso2); };
}
function mapPopover(e, iso) {
  const c = byIso[iso], isV = visited.has(iso), p = $('#mapPop');
  p.innerHTML = `<div class="row" style="gap:10px"><div style="font-size:30px">${flag(iso)}</div><div><div style="font-weight:800">${c.cs}</div><div class="faint" style="font-size:12px">${c.cont}</div></div></div><div class="row" style="margin-top:12px;gap:8px"><button class="btn sm ${isV ? 'warm' : 'primary'}" style="flex:1" id="popVis">${isV ? '✓ Navštíveno' : 'Byl/a jsem tu'}</button><button class="btn sm ghost" id="popDet">Detail</button></div>`;
  // bublina (230 px) na střed kliknutí – nevyjet z obrazovky ani vlevo (USA, Mexiko na telefonu)
  p.style.left = Math.max(125, Math.min(e.clientX, innerWidth - 130)) + 'px'; p.style.top = Math.min(e.clientY, innerHeight - 120) + 'px'; p.classList.add('show');
  $('#popVis').onclick = () => { setVisited(iso, !visited.has(iso)); p.classList.remove('show'); toast(visited.has(iso) ? 'Přidáno: ' + c.cs : 'Odebráno: ' + c.cs); };
  $('#popDet').onclick = () => { p.classList.remove('show'); openCountry(iso); };
}
document.addEventListener('click', e => { const p = $('#mapPop'); if (p.classList.contains('show') && !p.contains(e.target) && !e.target.closest('.map-path')) p.classList.remove('show'); });
// původní obsah #mapWrap (mapa, chip, tlačítka s obsluhami): seznam ho jen odloží, další pokus o mapu ho vrátí
let mapKept = null;
function mapRestore() {
  if (!mapKept) return;
  const wrap = $('#mapWrap'); wrap.removeAttribute('style'); wrap.replaceChildren(...mapKept); mapKept = null;
  applyMapStyle(); refreshStats(); // přepínač a chip se mezitím nepřekreslovaly (nebyly v dokumentu)
}
function mapFallback(msg) {
  // na telefonu má mapa pevnou výšku (340 px) a skrývá přesah – seznam se v ní musí dát posouvat; podklad karty, ne
  // „moře“ mapy, na kterém je v tmavém režimu světlý text nečitelný
  const wrap = $('#mapWrap'); wrap.style.cssText = 'min-height:auto;overflow-y:auto;background:var(--card)';
  if (!mapKept) mapKept = [...wrap.childNodes];
  wrap.innerHTML = `<div style="padding:18px"><div class="note info" style="margin-bottom:14px">${ico('M12 16v-4M12 8h.01M12 2a10 10 0 100 20 10 10 0 000-20z')}<div>${msg} Země můžeš odškrtávat i tady v seznamu.</div></div><div id="fbList"></div></div>`;
  $('#fbList').innerHTML = CONTS.map(ct => `<div style="margin-bottom:16px"><div style="font-weight:800;margin:6px 0 8px">${ct} <span class="faint" style="font-weight:600">(${CONT_TOT[ct]})</span></div><div class="row wrap" style="gap:6px">${COUNTRIES.filter(c => c.cont === ct).map(c => `<span class="pill ${visited.has(c.iso2) ? 'on' : ''}" data-fbiso="${c.iso2}" aria-pressed="${visited.has(c.iso2)}">${flag(c.iso2)} ${c.cs}</span>`).join('')}</div></div>`).join('');
  // i z klávesnice a se stavem pro čtečku (navštíveno jinak jen barvou)
  $$('[data-fbiso]').forEach(p => { kbClick(p); p.onclick = () => { const iso = p.dataset.fbiso; setVisited(iso, !visited.has(iso)); p.classList.toggle('on'); p.setAttribute('aria-pressed', String(visited.has(iso))); }; });
}

/* ================= PLANNER ================= */
function dateRange(a, b) { if (!a) return []; const out = []; let d = new Date(a), end = b ? new Date(b) : new Date(a); let n = 0; while (d <= end && n < 367) { out.push(d.toISOString().slice(0, 10)); d.setUTCDate(d.getUTCDate() + 1); n++; } return out; }
// hlavní město („Lisabon“, „Řím“) z místních dat – pro cestu založenou bez sítě, kdy našeptávač míst neodpověděl;
// jen přesná shoda (žádný začátek názvu)
function capitalCountry(text) { const t = norm(text); return (t && COUNTRIES.find(c => norm(c.capCs) === t || norm(c.cap) === t)) || null; }
function resolveCountry(text) { const t = norm(text); if (!t) return null; let c = COUNTRIES.find(c => norm(c.cs) === t || norm(c.en) === t); if (!c) c = COUNTRIES.find(c => norm(c.cs).startsWith(t) && t.length > 2); return c || null; }
// Doprava uložená z průvodce cestou: let (✈️), nebo vlak/bus (text začíná 🚆).
const planIco = f => /^🚆/u.test(String(f || '')) ? '🚆' : '✈️';
const planTransport = f => /^🚆/u.test(String(f || '')) ? String(f) : '✈️ ' + f;
// Lety v detailu plánu: cesta přes víc měst („1. PRG→FCO 11.11. 16:35 (…), 2. …“) po řádcích, ať se dá přečíst
const planFlightHtml = f => String(f || '').replace(/^🚆\s*/u, '').split(/, (?=\d+\. )| · (?=samostatné letenky$)/u).map(esc).join('<br>');
// 💾 Přenos a záloha (backup.js) nad plánovačem
/** Cesty se změnily (nová, úprava v okně, smazání, záloha, jiný panel): překreslit seznam, který je vidět – Moje cesty
 *  v záložce Cesty (Trip.render), nebo dlaždice Přehledu. */
function tripsChanged() {
  if (activeView === 'trip' && window.Trip && Trip.render) Trip.render();
  else if (activeView === 'dashboard') renderDashStats();
}
const bkTools = () => (window.Backup ? Backup.plannerTools() : '');
const bkWire = (host = document) => { const b = $('#bkOpen', host); if (b) b.onclick = () => Backup.open(); }; // Moje cesty v záložce Cesty
// kdy cesta je: „za 12 dní“, „právě probíhá“, „proběhla“ (bez data nic)
function tripWhen(t) {
  if (!t.start) return '';
  const now = todayLocal(), d = daysTo(now, t.start);
  if ((t.end || t.start) < now) return 'proběhla';
  return d <= 0 ? 'právě probíhá' : inDays(d);
}
// název z průvodce je „Barcelona 10.11.“ – datum je hned pod ním, na kartě stačí „Barcelona“
const tripTitle = t => (t.start && t.name && t.name.endsWith(' ' + fmtDate(t.start)) && t.name.length > fmtDate(t.start).length + 1 ? t.name.slice(0, -fmtDate(t.start).length - 1) : t.name);
// pod názvem „Řím“ ne zase „🇮🇹 Řím“ (cesta z průvodce se jmenuje podle cíle) – země; jiný název („Léto s Janou“) dál cíl
// (cesta přes víc zemí „Řím → Barcelona“ dál s místy – jedna země by lhala)
const metaDest = (t, c) => (c && c.cs && !(Array.isArray(t.isos) && t.isos.length > 1) && !/[→,]/.test(String(t.dest || ''))
  && String(tripTitle(t) || '').trim().toLowerCase() === String(t.dest || '').trim().toLowerCase() ? c.cs : t.dest);
/**
 * Částka na kartě cesty: ruční cesta jen svůj rozpočet (jediné číslo); cesta z průvodce (totalCzk = cena celkem při
 * uložení) s jiným „Můj rozpočet“ cenu a rozpočet s popiskem – samotných „30 000 Kč“ člověk četl jako cenu cesty.
 */
function tripMoney(t) {
  const b = +t.budget || 0, tot = +t.totalCzk || 0;
  if (t.tripId && t.totalCzk != null && b && b !== tot) return `${tot ? czk(tot) + ' · ' : ''}rozpočet ${czk(b)}`;
  return b ? `${b.toLocaleString('cs')} Kč` : '';
}
// attr: atribut s indexem cesty (Moje cesty v záložce Cesta: data-mt); extra: HTML na konec karty (odkaz na detail
// cesty z průvodce)
function tripCard(t, i, attr = 'data-ti', extra = '') {
  const c = t.iso ? byIso[t.iso] : null, warm = c && c.cost >= 4, na = t.days ? Object.values(t.days).flat().length : 0;
  const photo = t.place?.label || (t.dest && t.dest !== '—' ? String(t.dest).split(',')[0] : '') || c?.cs || '', when = tripWhen(t);
  return `<div class="card trip" ${attr}="${i}"><div class="trip-top ${warm ? 'warm' : ''}"${photo ? ` data-photo="${esc(photo)}" style="--h:${ccHue(t.iso || photo)}"` : ''}>${when ? `<span class="tt-when">${when}</span>` : ''}<div class="tt-name">${esc(tripTitle(t))}</div><div class="tt-meta">${c ? flag(t.iso) + ' ' : '📍 '}${esc(metaDest(t, c))}${t.start ? ' · ' + dateSpan(t.start, t.end) : ''}</div></div><div class="trip-body"><div class="bar"><span>👤 ${t.pax || 1} os. · ${na} ${na === 1 ? 'aktivita' : na >= 2 && na <= 4 ? 'aktivity' : 'aktivit'} · ${(t.checklist || []).filter(x => x.done).length}/${(t.checklist || []).length} sbaleno</span>${tripMoney(t) ? `<span>${tripMoney(t)}</span>` : ''}</div>${t.flight ? `<div class="faint tb-fl" style="font-size:12px">${esc(planTransport(t.flight))}</div>` : ''}${extra}</div></div>`;
}
/**
 * 🧳 Moje cesty v záložce Cesty: uložené cesty (dřív jen v Plánovači, který nováček nerozlišil od Cesty) a rozpracovaná
 * cesta z průvodce, pod nimi nová cesta. o = { active: rozpracovaná cesta (S.trip) nebo null, info: { name, cc, start,
 * end, step } pro její kartu, resume(): zpět do ní, ask: HTML „Kam chceš jet?“ (zapojí ho trip.js) }. Cesta z průvodce
 * se klepnutím otevře v průvodci (detail jako v Plánovači odkazem na kartě), ostatní cesty detail.
 */
function myTrips(host, o = {}) {
  const a = o.active || null, now = todayLocal(), all = S.trips.map((t, i) => ({ t, i })).filter(x => x.t);
  const end = x => x.t.end || x.t.start;
  // cesta naposledy otevřená v průvodci, která už proběhla, patří mezi Proběhlé – ne nahoru s „✅ Sestavená v průvodci“
  const cur0 = a ? all.find(x => x.t.tripId && x.t.tripId === a.created) : null, curPast = Boolean(cur0 && end(cur0) && end(cur0) < now);
  const cur = curPast ? null : cur0;
  const past = all.filter(x => x !== cur && end(x) && end(x) < now).sort((p, q) => (q.t.start || '').localeCompare(p.t.start || ''));
  const coming = all.filter(x => x !== cur && !past.includes(x)).sort((p, q) => (p.t.start || '9999').localeCompare(q.t.start || '9999'));
  let pick = window.Flights && Flights.lastPick ? Flights.lastPick() : null;
  // z téhle nabídky už cesta je – nebo z toho hledání vznikla cesta v průvodci (jiná nabídka než nejlevnější, jiný termín):
  // nováček by jinak hned pod svou cestou do Říma dostal „Z posledního hledání: Řím“ jako další cestu
  if (pick && S.trips.some(t => t.dest === pick.dest && (t.start === pick.start || (t.wizard && (t.end || t.start || '') >= todayLocal())))) pick = null;
  // ⭐ „Naplánuj podobnou · Plus“ (plus.js, falešné dveře) – jen u vlastní cesty mimo průvodce, ne během cesty
  const sim = x => (window.Plus && x !== cur && Plus.similarOk(x.t, now) ? Plus.soonBtn('similar', Plus.tripKey(x.t)) : '');
  const card = x => tripCard(x.t, x.i, 'data-mt', (x.t.wizard ? `<button type="button" class="linkbtn mt-det" data-mdet="${x.i}">Program, balení a poznámky ›</button>` : '') + sim(x));
  // rozpracovaná cesta: uložená = její karta nahoře s „v průvodci“, neuložená = karta z údajů průvodce
  const inf = o.info || {};
  // ve Shrnutí je cesta sestavená – „rozpracovaná“ by mátla; jinak krok, na kterém uživatel skončil. Neuložená cesta
  // kamaráda z odkazu (#trip=) není „tvoje rozpracovaná“ – jako na Přehledu „🔗 Sdílená cesta … zatím neuložená“
  const curTxt = inf.done ? '✅ Sestavená v průvodci – otevřít shrnutí ›' : `🧳 Rozpracovaná v průvodci${inf.step ? ` (krok ${esc(inf.step)})` : ''} – pokračovat ›`;
  const curCard = cur ? card(cur).replace('<div class="trip-body">', `<div class="trip-body"><div class="mt-cur">${curTxt}</div>`)
    : a && !curPast ? `<div class="card trip" data-mcur="1"><div class="trip-top"${inf.name ? ` data-photo="${esc(inf.name)}" style="--h:${ccHue(inf.cc || inf.name)}"` : ''}><span class="tt-when">${inf.shared ? 'sdílená' : inf.done ? 'sestavená' : 'rozpracovaná'}</span><div class="tt-name">${esc(inf.name || 'Cesta')}</div><div class="tt-meta">${inf.cc ? flag(inf.cc) + ' ' : ''}${inf.start ? dateSpan(inf.start, inf.end) : ''}</div></div>
      <div class="trip-body"><div class="mt-cur">${inf.shared ? '🔗 Sdílená cesta z odkazu, zatím neuložená – otevřít a 💾 uložit si ji ›' : curTxt}</div></div></div>` : '';
  host.innerHTML = `<div class="trip-mine">
    <div class="section-head"><h2>Moje cesty</h2></div>
    ${curCard || coming.length ? `<div class="trip-grid">${curCard}${coming.map(card).join('')}</div>` : ''}
    ${past.length ? `<details class="mt-past"><summary>Proběhlé cesty (${past.length})</summary><div class="trip-grid past">${past.map(card).join('')}</div></details>` : ''}
    ${o.ask || ''}
    <div class="mt-more"><button type="button" class="btn sm ghost" id="mtNew">${ikona('plus')} Vlastní cesta bez letu</button>${pick ? `<button type="button" class="btn sm ghost" id="mtLast">${ikona('let')} Z posledního hledání: ${esc(pick.dest)} · ${fmtDate(pick.start)}${pick.end ? '–' + fmtDate(pick.end) : ''}</button>` : ''}</div>
    ${bkTools()}</div>`;
  const open = i => {
    const t = S.trips[i];
    if (!t) return;
    if (t.wizard && a && t.tripId === a.created && o.resume) return o.resume();
    if (t.wizard && window.Trip && Trip.openSaved) return Trip.openSaved(t.wizard, t.tripId);
    openTrip(i);
  };
  $$('[data-mt]', host).forEach(el => {
    el.onclick = e => { if (!e.target.closest('[data-mdet]')) open(+el.dataset.mt); };
    // karta s tlačítkem „Program, balení a poznámky“ nesmí být sama tlačítkem (role=button skryje vnitřní tlačítko před
    // čtečkou) – z klávesnice ji otevře název cesty jako tlačítko, klik bublá na kartu
    // data-tt (ne data-mt – to vybírá karty): kbSel podle něj po úpravě v okně najde v překresleném seznamu tutéž cestu
    const nm = $('[data-mdet],[data-plus-soon]', el) && $('.tt-name', el);
    if (nm) nm.innerHTML = `<button type="button" class="tt-open" data-tt="${el.dataset.mt}">${nm.innerHTML}</button>`; else kbClick(el);
  });
  $$('[data-mdet]', host).forEach(b => b.onclick = e => { e.stopPropagation(); openTrip(+b.dataset.mdet); });
  const c0 = $('[data-mcur]', host); if (c0) { c0.onclick = () => o.resume && o.resume(); kbClick(c0); }
  $('#mtNew', host).onclick = () => newTrip();
  if (pick) $('#mtLast', host).onclick = () => newTrip(null, { dest: pick.dest, iso: pick.iso, start: pick.start, end: pick.end, pax: pick.pax, budget: pick.budget, budgetNote: pick.budgetNote, flight: pick.flight });
  bkWire(host);
  if (window.Plus) Plus.watchSoon(host);
  Photos.paint(host);
}
function newTrip(c, pre = {}) {
  const dest = pre.dest || (c ? c.cs : '');
  modalOpen(`<div class="modal-hero"><div class="mh-bg"></div><button class="modal-close" data-close aria-label="Zavřít">${ico('M18 6L6 18M6 6l12 12')}</button><div class="modal-hero-inner"><h2 style="font-size:24px">Nová cesta</h2><div style="font-size:13px">Vyplň základ, detaily doladíš potom</div></div></div>
  <div class="modal-body">
    <div class="field"><label for="ntName">Název cesty</label><input class="input" id="ntName" placeholder="Např. Léto v Portugalsku" value="${esc(pre.name || (dest ? 'Cesta: ' + dest : ''))}"></div>
    <div class="field" style="margin-top:12px"><label for="ntDest">Destinace</label><input class="input" id="ntDest" placeholder="Země nebo město" value="${esc(dest)}"></div>
    <div class="grid" style="grid-template-columns:repeat(2,minmax(0,1fr));margin-top:12px"><div class="field"><label for="ntStart">Odjezd</label><input class="input" type="date" id="ntStart" value="${pre.start || ''}"></div><div class="field"><label for="ntEnd">Návrat</label><input class="input" type="date" id="ntEnd" value="${pre.end || ''}" min="${pre.start || ''}"></div></div>
    <div class="grid" style="grid-template-columns:repeat(2,minmax(0,1fr));margin-top:12px"><div class="field"><label for="ntPax">Cestující</label><select id="ntPax">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => `<option ${n === (pre.pax || 2) ? 'selected' : ''}>${n}</option>`).join('')}</select></div><div class="field"><label for="ntBudget">Rozpočet (Kč)</label><input class="input" type="number" id="ntBudget" placeholder="nepovinné" value="${pre.budget || ''}">${pre.budget && pre.budgetNote ? `<small class="faint" style="display:block;font-size:11.5px;margin-top:4px">${esc(pre.budgetNote)}</small>` : ''}</div></div>
    <button class="btn primary block" style="margin-top:18px" id="ntSave">Vytvořit cestu</button>
  </div>`);
  $('#ntStart').onchange = e => { $('#ntEnd').min = e.target.value; };
  $('#ntSave').onclick = () => saveTrip(c ? c.iso2 : (pre.iso || null), pre.flight || null);
}
async function saveTrip(iso, flightTxt) {
  // vše z formuláře hned – během dohledávání místa může uživatel okno zavřít nebo otevřít jiné
  const b = $('#ntSave');
  const f = { name: $('#ntName').value.trim() || $('#ntDest').value.trim() || 'Moje cesta', dest: $('#ntDest').value.trim(), start: $('#ntStart').value, end: $('#ntEnd').value, pax: $('#ntPax').value, budget: $('#ntBudget').value };
  if (f.start && f.end && f.end < f.start) { toast('Návrat je před odjezdem', 'err'); return; } // termín pak nejde upravit
  // země jen při přesném názvu („Itálie“); začátek názvu („Kos“ → Kosovo) až když místo toho jména neexistuje
  let fiso = iso, place = null; if (!fiso && f.dest) { const t = norm(f.dest), c = COUNTRIES.find(c => norm(c.cs) === t || norm(c.en) === t); if (c) fiso = c.iso2; }
  // město („Lisabon“): země a cíl pro „Hledat lety“ z našeptávače míst – jen přesná shoda názvu. Metropole (Londýn,
  // Barcelona) vyhrává nad stejnojmennými letišti jinde; jinak velká letiště, a jen když všechna leží v jedné zemi
  // (Birmingham je v Anglii i v USA → nic nehádat); nejvýš 4 s čekání
  if (!fiso && f.dest) {
    if (b) { b.disabled = true; b.textContent = 'Hledám místo…'; }
    const ctl = new AbortController(), tm = setTimeout(() => ctl.abort(), 4000);
    try {
      const j = await (await fetch(`api/places?q=${enc(f.dest)}`, { signal: ctl.signal })).json();
      const x = SearchHelp.placeGuess(j.items, f.dest);
      if (x) {
        fiso = byIso[x.cc] ? x.cc : null;
        if (/^(ap|metro):/.test(x.id)) place = { id: x.id, label: x.label, flag: x.flag || '' };
      } else {
        // „USA“, „Anglie“, „Holandsko“: našeptávač dá zemi na první místo (u „Kos“ je první ostrov, ne Kosovo)
        const top = (j.items || [])[0];
        if (top && !top.fuzzy && /^cc:[A-Z]{2}$/.test(top.id) && byIso[top.cc]) fiso = top.cc; // ne oprava překlepu
      }
    } catch (e) { /* bez sítě nebo pomalý server: země jen z místních dat (název, hlavní město) */ } finally { clearTimeout(tm); }
    if (!fiso && !place) { const c = capitalCountry(f.dest) || resolveCountry(f.dest); if (c) fiso = c.iso2; }
  }
  const trip = { name: f.name, dest: f.dest || '—', iso: fiso || null, ...(place ? { place } : {}), start: f.start, end: f.end, pax: f.pax, budget: f.budget, flight: flightTxt, days: {}, checklist: PACK.map(t => ({ t, done: false })), notes: '' };
  const add = () => {
    S.trips.push(trip);
    save();
    // okno mezitím zavřené nebo nahrazené jiným (i listem „Místo pro jednu cestu…“ z plus.js): uložit potichu, nic
    // nezavírat ani neotevírat
    // (otevřený list Plus píše „Cesta se uložila“ sám a toast by zakryl jeho otázku na cenu – toast jen bez okna)
    if (b && !(b.isConnected && $('#modalBg').classList.contains('show'))) { if (!$('#modalBg').classList.contains('show')) toast('Cesta vytvořena'); tripsChanged(); return; }
    // právě uložená cesta (jiné uložení z dřívějšího okna mohlo mezitím přidat další)
    // z Moje cest (záložka Cesta) zůstat v nich – nová cesta je v seznamu
    modalClose(); if (activeView === 'trip') tripsChanged(); else go('planner'); toast('Cesta vytvořena'); setTimeout(() => { const i = S.trips.indexOf(trip); if (i >= 0) openTrip(i); }, 250);
  };
  // druhá cesta zdarma: list s nabídkou Plus – nic neblokuje, cesta se uloží po volbě i po zavření listu
  if (window.Plus) Plus.gateNewTrip('form', add, trip); else add();
}
/** „Hledat lety“ u cesty v plánovači: do jejího města (nebo země) v termínu cesty, je-li ještě před ní. */
window.planSearch = i => tripFlights(S.trips[i]);
/**
 * Lety do cíle cesty t ({ wizard, place, iso, start, end } – uložená cesta, i stav průvodce: „↩ Jiný let“, „Změnit let“
 * v ✏️ Upravit) s předvyplněným cílem a termínem. o.drill = odbočka z průvodce (↩ Jiný let): Zpět vrátí do Cesty.
 */
window.tripFlights = (t, o = {}) => {
  // napřed krok historie odbočky – další go('flights') (Flights.searchTo) už jen v Letech zůstane
  if (o.drill) go('flights', { drill: true });
  if (!t || !window.Flights) return go('flights');
  // cesta přes víc měst letadlem (z průvodce): stejná trasa znovu, ne zpáteční let do prvního města
  const wf = t.wizard && t.wizard.flight;
  if (wf && wf.out && Array.isArray(wf.mid) && wf.mid.length && Flights.searchLegs) {
    return Flights.searchLegs([wf.out, ...wf.mid, ...(wf.back ? [wf.back] : [])], ((t.wizard.route && t.wizard.route.bases) || []).map(b => b.name));
  }
  const wd = t.wizard && t.wizard.dest, p = t.place || (wd && { id: wd.id, label: wd.label, flag: wd.cc ? flag(wd.cc) : '' });
  // cesta z průvodce s cílem městem („Lisabon“ z Letenku už mám): letiště, kam let vede – ne celá země
  const ap = p && /^(ap|metro):[A-Z]{3}$/.test(p.id || '') ? p.id : wf && wf.out && /^[A-Z]{3}$/.test(wf.out.to) ? 'ap:' + wf.out.to : '';
  const to = ap ? [{ id: ap, label: String((p && p.label) || (wf && wf.out.to) || ''), flag: (p && p.flag) || (t.iso ? flag(t.iso) : '') }]
    : t.iso && byIso[t.iso] ? [{ id: 'cc:' + t.iso, label: byIso[t.iso].cs, flag: flag(t.iso) }] : null;
  if (!to) return go('flights');
  Flights.searchTo(to, { xOut: t.start, xBack: t.end });
};
/** Po cestě: země, které ještě nejsou na mapě navštívených – jedním klikem je přidat. */
/** Země z proběhlých cest v Mých cestách, které na mapě navštívených chybí (pod mapou – refreshStats). */
const pastMissing = () => [...new Set((S.trips || []).filter(Boolean).flatMap(tripNotVisited))];
function tripNotVisited(t) {
  const end = t.end || t.start;
  if (!end || end >= todayLocal()) return [];
  return [...new Set([...(t.isos || []), t.iso].filter(cc => cc && byIso[cc] && !visited.has(cc)))];
}
function visitedPrompt(t) {
  const ccs = tripNotVisited(t);
  return ccs.length ? `<div class="note info" style="margin-top:10px">🗺️ <div>Cesta proběhla – <button type="button" class="linkbtn" id="tripVisited">přidat ${ccs.map(cc => esc(byIso[cc].cs)).join(', ')} na mapu navštívených</button></div></div>` : '';
}
// Cesta v okně (objekt): jiný panel může cesty mezitím posunout nebo smazat – index z vykreslení pak neplatí.
let tripShown = null;
const tripIdx = i => (tripShown && S.trips[i] !== tripShown ? S.trips.indexOf(tripShown) : i);
// „19. 10.“ u jednodenního výletu, jinak „19. 10.–21. 10.“ (sep mezi daty)
const dateSpan = (a, b, sep = '–') => (a ? fmtDate(a) + (b && b !== a ? sep + fmtDate(b) : '') : '');
/** Probíhající cesta (jako karta „Dnes na cestě“ – tripNow, i po půlnoci v cíli, ne po návratu domů) → { today, day, days } | null. */
function tripLive(t, now = Date.now()) {
  try { const x = tripNow([t], now); return x && x.on && !x.home ? { today: x.today, day: x.day, days: x.days } : null; } catch (e) { return null; }
}
/** Pořadí částí okna cesty: během cesty nahoře dnešní den (vlak, program) a 🔖 rezervace – na cestě je potřeba hlavně tohle –,
 *  pod nimi doprava, hledání, „Před cestou“ a celý itinerář; před cestou a po ní jako dřív. */
const tripOrder = live => (live ? ['live', 'flight', 'acts', 'entry', 'share', 'days', 'pack'] : ['flight', 'acts', 'entry', 'share', 'days', 'refs', 'pack']);
/**
 * Vlaky a busy cesty pro plánovač: přejezdy vlakem / busem z průvodce (Trip.rideLegs), vlak / bus z plánovače (t.ground)
 * a zapsané bez úseku v plánu (sdílený plán) → [{ key, date, from, to, kind, min, tz, dep, plat, seat, kod }] podle dne.
 * dep = zapsaný čas odjezdu, jinak ten z plánu (vlak místo letu z průvodce ho má).
 */
function tripRides(t) {
  const rs = ridesOf(t), K = window.PlanShare ? PlanShare.rideKey : () => '', out = [];
  const add = (l, def = '') => {
    const key = K(l), r = rs.find(x => K(x) === key) || {};
    if (!out.some(y => y.key === key)) out.push({ key, date: l.date, from: String(l.from), to: String(l.to), kind: l.kind === 'bus' ? 'bus' : 'vlak', min: l.min || null, tz: l.tz || null, dep: r.dep || def, plat: r.plat || '', seat: r.seat || '', kod: r.kod || '' });
  };
  const w = tripWiz(t);
  if (w && Trip.rideLegs) try { Trip.rideLegs(w).forEach(l => add(l)); } catch (e) { /* poškozená cesta z průvodce – aspoň vlak z plánovače */ }
  (Array.isArray(t.ground) ? t.ground : []).forEach(g => {
    const k = String((g && g.kind) || '');
    if (g && okYmd(g.date) && g.from && g.to) add({ ...g, kind: /bus/.test(k) && !/vlak/.test(k) ? 'bus' : 'vlak', tz: g.fromTz }, String(g.dep || '').slice(11, 16));
  });
  rs.forEach(r => add(r));
  return out.sort((a, b) => a.date.localeCompare(b.date));
}
/** 🚆 Vlak / bus dne v itineráři: čas odjezdu z jízdenky, nástupiště, vůz / místo a kód – uloží se při změně pole (setRide). */
function rideEd(r) {
  const f = (k, label, more = '') => `<label><span>${label}</span><input class="input" data-rf="${k}" value="${esc(r[k])}"${more} autocomplete="off" enterkeyhint="done"></label>`;
  return `<div class="ride-ed" data-ride="${esc(r.key)}"><div class="ride-h">${ikona(r.kind === 'bus' ? 'autobus' : 'vlak')} <b>${esc(r.from)} → ${esc(r.to)}</b>${r.min ? ` <span class="faint">· ~${hmTxt(r.min)}</span>` : ''}</div>`
    + `<div class="ride-in">${f('dep', 'Odjezd', ' type="time"')}${f('plat', 'Nástupiště', ' maxlength="12"')}${f('seat', 'Vůz / místo', ' maxlength="30"')}${f('kod', 'Kód jízdenky', ' maxlength="40" autocapitalize="characters" spellcheck="false"')}</div></div>`;
}
/**
 * Nový termín cesty: aktivity dnů se posunou s odjezdem (den 1 zůstane dnem 1); dny za novým návratem se přidají
 * k poslednímu dni a dny před odjezdem k prvnímu – nic se neztratí. Bez původního odjezdu (data dřív smazaná) se
 * posunou od prvního dne s programem – jinak by se celý program slil do jednoho dne. Bez návratu se neslučuje nic
 * (aktivity za odjezdem počkají, až návrat zase bude).
 */
function shiftDays(days, oldStart, start, end) {
  const keys = Object.keys(days || {}).filter(okYmd).sort(), base = okYmd(oldStart) ? oldStart : keys[0];
  const off = base && okYmd(start) ? Math.round((Date.parse(start) - Date.parse(base)) / 864e5) : 0;
  const out = {}, clamp = okYmd(start) && okYmd(end);
  for (const d of keys) {
    const items = Array.isArray(days[d]) ? days[d] : [];
    if (!items.length) continue;
    let k = new Date(Date.parse(d + 'T00:00:00Z') + off * 864e5).toISOString().slice(0, 10);
    if (clamp && k > end) k = end;
    if (clamp && k < start) k = start;
    out[k] = [...(out[k] || []), ...items];
  }
  return out;
}
// Nový odjezd v ✏️ Upravit: návrat se posune o stejný počet dní (délka cesty zůstane). Dřív se návrat před novým
// odjezdem přepsal na odjezd – 10.–15. 12. → odjezd 20. 12. = jednodenní cesta a shiftDays slil celý program do 20. 12.
function shiftEnd(oldStart, end, start) {
  if (okYmd(oldStart) && okYmd(end) && okYmd(start)) return new Date(Date.parse(end) + Date.parse(start) - Date.parse(oldStart)).toISOString().slice(0, 10);
  return end && okYmd(start) && end < start ? start : end;
}
/** Cesta z průvodce s vlastním letem (Letenku už mám): termín i cestující jde změnit – žádná nabídka je neurčuje. */
const ownWiz = t => Boolean(t && t.wizard && t.wizard.flight && t.wizard.flight.own && t.wizard.flight.out);
/** Popisek odkazu do editTrip: cestě s letem vybraným z výsledků jde změnit jen název – termín a cestující jsou podle letu. */
const tripEditLbl = t => (t && t.wizard && !ownWiz(t) ? 'Upravit název' : 'Upravit název a termín');
/**
 * ✏️ Upravit v detailu cesty: název, termín a počet cestujících (dřív jen při vytvoření – překlep nebo posunutá cesta
 * znamenaly smazat a založit znovu). Cesta s letem z výsledků má termín a cestující podle letu – jen ke čtení a „Změnit
 * let“ (Lety s cílem a daty cesty); vlastní název jí průvodce nechá. Cesta z průvodce s vlastním letem se přepočítá
 * v průvodci (Trip.retimeSaved – let, program, název s datem).
 */
function editTrip(i) {
  const t = S.trips[i]; if (!t) return;
  const own = ownWiz(t), fixed = Boolean(t.wizard) && !own;
  modalOpen(`<div class="modal-hero"><div class="mh-bg"></div><button class="modal-close" data-close aria-label="Zavřít">${ico('M18 6L6 18M6 6l12 12')}</button><div class="modal-hero-inner"><h2 style="font-size:24px">Upravit cestu</h2><div style="font-size:13px">${esc(t.dest)}</div></div></div>
  <div class="modal-body">
    <div class="field"><label for="etName">Název cesty</label><input class="input" id="etName" value="${esc(t.name || '')}" maxlength="120"></div>
    ${fixed ? `<div class="note info" style="margin-top:12px">${ikona('kalendar')} <div>${t.start ? `<b>${esc(dateSpan(t.start, t.end, ' – '))}</b> · ${esc(t.pax)} os.<br>` : ''}Termín a počet cestujících jsou podle vybraného letu.</div></div>
    <button type="button" class="btn block" id="etFlight" style="margin-top:8px">${ikona('let')} Změnit let</button>
    <div class="faint" style="font-size:12px;margin-top:6px">Otevřu Lety s cílem a termínem cesty – nový let pak vybereš do průvodce.</div>`
    : `<div class="grid" style="grid-template-columns:repeat(2,minmax(0,1fr));margin-top:12px"><div class="field"><label for="etStart">Odjezd</label><input class="input" type="date" id="etStart" value="${okYmd(t.start) ? t.start : ''}"></div><div class="field"><label for="etEnd">Návrat</label><input class="input" type="date" id="etEnd" value="${okYmd(t.end) ? t.end : ''}" min="${okYmd(t.start) ? t.start : ''}"></div></div>
    <div class="faint" style="font-size:12px;margin-top:6px">Návrat i program dnů se posunou s odjezdem; co by vypadlo za návrat, přidám k poslednímu dni.${own ? ' Datum letu se změní taky.' : ''}</div>
    <div class="field" style="margin-top:12px"><label for="etPax">Cestující</label><select id="etPax">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => `<option ${n === (+t.pax || 2) ? 'selected' : ''}>${n}</option>`).join('')}</select></div>`}
    <div class="row" style="gap:8px;margin-top:18px"><button class="btn primary" style="flex:1" id="etSave">Uložit</button><button class="btn ghost" id="etBack">Zpět</button></div>
  </div>`);
  const st = $('#etStart'); let prev = st && st.value;
  if (st) st.onchange = e => { const v = e.target.value, en = $('#etEnd'); en.value = shiftEnd(prev, en.value, v); en.min = v; if (okYmd(v)) prev = v; };
  $('#etBack').onclick = () => openTrip(i);
  // let vybraný v Letech vymění let u této cesty (trip.js start) – ne nová cesta; jen v paměti, obnovení stránky ji zapomene
  const ef = $('#etFlight'); if (ef) ef.onclick = () => { modalClose(); window.reflight = t.tripId; tripFlights(t); };
  $('#etSave').onclick = () => {
    const x = S.trips[i]; if (x !== t) return modalClose(); // mezitím smazaná nebo jiná cesta (jiný panel, záloha)
    const name = $('#etName').value.trim();
    if (own) {
      const start = $('#etStart').value, end = $('#etEnd').value, pax = $('#etPax').value;
      if (!okYmd(start)) { toast('Zadej datum odjezdu – let bez něj nejde', 'err'); return; }
      if (end && end < start) { toast('Návrat je před odjezdem', 'err'); return; }
      if (name) t.name = name;
      if (start === t.start && end === (t.end || '') && pax === String(t.pax)) { save(); tripsChanged(); openTrip(i); toast('Cesta upravená'); return; }
      // přepočet je v průvodci (trip.js se stahuje až po startu) – záznam cesty nahradí nový se stejným místem v seznamu
      withMod('trip', () => {
        if (S.trips[i] !== t) return modalClose();
        const msg = Trip.retimeSaved(t, { start, end, adults: pax });
        if (msg == null) { toast('Termín se nepodařilo změnit', 'err'); return; }
        tripsChanged(); openTrip(i); toast(msg ? `Termín změněn – ${msg}` : 'Cesta upravená');
      });
      return;
    }
    if (!fixed) {
      const start = $('#etStart').value, end = $('#etEnd').value;
      if (start && end && end < start) { toast('Návrat je před odjezdem', 'err'); return; }
      // smazané datum s programem: aktivity mimo termín by nebyly vidět a záloha, přenos i odkaz by je zahodily – kontrola
      // až po posunu programu (odjezd 1. → 10. 12. bez návratu: aktivity 10., 12., 14. 12. – za odjezdem)
      if (start !== (t.start || '') || end !== (t.end || '')) {
        const nd = start ? shiftDays(t.days, t.start, start, end) : t.days || {};
        const acts = Object.keys(nd).filter(d => okYmd(d) && Array.isArray(nd[d]) && nd[d].length).sort();
        if (acts.length && (!start || acts[acts.length - 1] > (end || start))) {
          toast(!start ? 'Cesta má program – termín nejde smazat, jen posunout' : `Program pokračuje do ${fmtDate(acts[acts.length - 1])} – návrat nech vyplněný`, 'err');
          return;
        }
        t.days = nd; t.start = start; t.end = end;
      }
      t.pax = $('#etPax').value;
    }
    if (name) t.name = name;
    save(); tripsChanged(); openTrip(i); toast('Cesta upravená');
  };
}
function openTrip(i) {
  flushRide(); // rozepsané pole vlaku (rideSoon) napřed uložit – překreslené okno ho ukáže
  const t = S.trips[i]; if (!t) return; tripShown = t; const c = t.iso ? byIso[t.iso] : null; const city = c && c.cap ? c.cap : t.dest;
  const local = localTrip(t) && !t.flight && !t.wizard, home = t.iso === 'CZ' && !t.flight && !t.wizard;
  // neupravený seznam uložený dřív: výlet z Objevuj s cestovním seznamem → seznam na den venku, jiná cesta se starým
  // obecným (adaptér, hotovost v místní měně – odporovaly radám podle země) → dnešní PACK; průvodce si seznam skládá sám
  const fresh = !t.wizard && packFresh(t, local);
  if (fresh) { t.checklist = fresh; save(); }
  const days = dateRange(t.start, t.end), live = tripLive(t), rides = tripRides(t);
  // den bez aktivit a spojů jen řádkem „Den 3 · 15. 3. · zatím nic“ a „+ přidat“ (pole až po klepnutí) – osm prázdných
  // polí „Přidej aktivitu…“ pod sebou dělalo z okna přes dvě obrazovky formulářů
  const dayHtml = (d, di) => { const acts = t.days[d] || [], now = live && live.today === d, dr = rides.filter(r => r.date === d), bare = !acts.length && !dr.length; return `<div class="day-block${now ? ' today' : ''}${bare ? ' bare' : ''}" data-day="${d}"><h4>Den ${di + 1} <span class="faint" style="font-weight:600">· ${fmtDate(d)}${bare ? ' · zatím nic' : ''}</span>${now ? '<span class="day-now">dnes</span>' : ''}${bare ? `<button type="button" class="linkbtn day-add" data-addopen aria-label="Přidat aktivitu – den ${di + 1}">+ přidat</button>` : ''}</h4>${dr.map(rideEd).join('')}${acts.map((a, ai) => `<div class="act"><span>${esc(a)}</span><button data-delact="${ai}" aria-label="Smazat aktivitu">${ico('M18 6L6 18M6 6l12 12')}</button></div>`).join('')}<div class="row day-new" style="gap:8px;margin-top:8px"${bare ? ' hidden' : ''}><input class="input" id="act-${i}-${d}" data-addact placeholder="Přidej aktivitu…" aria-label="Nová aktivita – den ${di + 1}"><button class="btn sm" data-addact>Přidat</button></div></div>`; };
  const part = {
    // na cestě: dnešek a kódy rezervací nahoře (dnešní den v itineráři jen odkazem sem)
    live: live ? `<div class="trip-live"><div class="live-h">${ikona('misto')} Dnes na cestě · den ${live.day} z ${live.days}</div>${days.includes(live.today) ? dayHtml(live.today, days.indexOf(live.today)) : ''}${refsHtml(t, i)}</div><div class="divider"></div>` : '',
    flight: t.flight ? `<div class="note info" style="margin-bottom:14px">${planIco(t.flight)} <div>${planFlightHtml(t.flight)}</div></div>` : '',
    // cesta z průvodce už má let vybraný: hlavní je „Otevřít v průvodci“ (napřed), hledání letů vedlejší; cesta po Česku
    // (Krkonoše) bez letů a bez Info o zemi (vstup, měna, počasí v Praze) – hlavní je ubytování
    acts: `<div class="row wrap">${t.wizard && (window.Trip || window.Lazy) ? '<button class="btn primary" id="tripWizard">' + ikona('program') + ' Otevřít v průvodci</button>' : ''}${local ? '' : `${home ? '' : `<button class="btn${t.wizard ? '' : ' primary'}" id="tripSearch">${ico('M22 2L11 13M22 2l-7 20-4-9-9-4 20-7z')} Hledat lety</button>`}<button class="btn${home ? ' primary' : ''}" id="tripStay">${ico('M3 9l9-7 9 7v11a2 2 0 01-2 2H5a2 2 0 01-2-2z')} Ubytování</button>`}${c && !home ? '<button class="btn ghost" id="tripCountry">Info o zemi</button>' : ''}</div>`,
    // po cestě jen „přidat na mapu“ – pas, víza a očkování nad „Cesta proběhla“ nikdo nepotřebuje
    entry: `${(t.end || t.start || '9999') < todayLocal() ? '' : tripEntryHtml(t)}${visitedPrompt(t)}`,
    share: `<div class="row wrap" style="gap:8px;margin-top:10px">${days.length ? '<button class="btn sm" id="tripIcs">' + ikona('kalendar') + ' Do kalendáře (.ics)</button>' : ''}<button class="btn sm" id="tripShare">${ikona('sdilet')} Sdílet plán</button>${t.wizard && okYmd(t.start) && t.start >= todayLocal() ? '<button class="btn sm" id="tripJed">' + ikona('cestujici') + ' Jede někdo se mnou?</button>' : ''}${days.length ? `<a class="btn sm ghost" id="tripGcal" href="${esc(safeUrl(Ics.gcalUrl(planEvents(t)[0])))}" target="_blank" rel="noopener">Přidat do Google Kalendáře ↗</a>` : ''}</div>`,
    days: `<div class="divider"></div>
    <div class="row" style="justify-content:space-between"><h3 style="font-size:16px">Itinerář</h3><span class="faint" style="font-size:12px">${days.length ? days.length + (days.length === 1 ? ' den' : days.length < 5 ? ' dny' : ' dní') : 'doplň termíny'}</span></div>
    <div style="margin-top:10px">${days.length ? days.map((d, di) => (live && live.today === d ? `<div class="day-ptr"><b>Den ${di + 1}</b> · ${fmtDate(d)} · dnes – je nahoře ↑</div>` : dayHtml(d, di))).join('') : `<div class="note info">${ico('M12 16v-4M12 8h.01M12 2a10 10 0 100 20 10 10 0 000-20z')}<div>Doplň termíny cesty a objeví se itinerář den po dni.</div></div>`}</div>`,
    refs: refsHtml(t, i),
    pack: `<div class="divider"></div>
    <div class="grid trip-two">
      <div><h3 style="font-size:16px;margin-bottom:10px">Sbaleno</h3><div id="checkList">${(t.checklist || []).map((x, xi) => `<label class="check"><input type="checkbox" ${x.done ? 'checked' : ''} data-check="${xi}"><span style="${x.done ? 'opacity:.5;text-decoration:line-through' : ''}">${esc(x.t)}</span></label>`).join('')}</div><div class="row" style="gap:8px;margin-top:10px"><input class="input" id="newCheck-${i}" data-addcheck placeholder="Přidej položku…" aria-label="Nová položka do seznamu Sbaleno"><button class="btn sm" data-addcheck aria-label="Přidat položku">+</button></div></div>
      <div><h3 style="font-size:16px;margin-bottom:10px">Rozpočet</h3><div class="field"><label for="bud-${i}">Celkový rozpočet (Kč)</label><input class="input" type="number" id="bud-${i}" value="${esc(t.budget || '')}"></div><div id="tripPerPax">${perPaxHtml(t)}</div><div class="field" style="margin-top:14px"><label for="notes-${i}">Poznámky</label><textarea id="notes-${i}" rows="3" placeholder="Cokoliv k cestě…">${esc(t.notes || '')}</textarea></div></div>
    </div>`,
  };
  modalOpen(`<div class="modal-hero"><div class="mh-bg ${c && c.cost >= 4 ? 'warm' : ''}"></div><button class="modal-close" data-close aria-label="Zavřít">${ico('M18 6L6 18M6 6l12 12')}</button><div class="modal-hero-inner"><div style="font-size:40px;line-height:1">${c ? flag(t.iso) : '🧳'}</div><h2 style="font-size:25px;margin-top:4px;overflow-wrap:anywhere">${esc(t.name)}</h2><div style="font-size:13px">${esc(t.dest)}${t.start ? ' · ' + dateSpan(t.start, t.end, ' – ') : ''} · ${t.pax} os.</div><button type="button" class="trip-edit" id="tripEdit">${ikona('upravit')} ${tripEditLbl(t)}</button></div></div>
  <div class="modal-body">
    ${tripOrder(live).map(k => part[k]).join('\n    ')}
    <div class="divider"></div>
    <button class="btn ghost block trip-del" id="tripDel">Smazat cestu</button>
  </div>`);
  // ubytování v cíli cesty (Barcelona, ne hlavní město země) pro počet cestujících z cesty
  // ubytování v zadaném městě; země („Itálie“) nebo víc míst („Lisabon, Porto“) → hlavní město
  const oneCity = t.dest && t.dest !== '—' && !/[,;+&/→]|\s(a|–|-)\s/.test(t.dest) && !resolveCountry(t.dest);
  // ovládání okna – obsluhy tady, ne atributy onclick / onkeydown v HTML (CSP stránky je nepustí)
  const m = $('#modal'), enter = fn => e => { if (e.key === 'Enter' && !e.isComposing) fn(); };
  const tsr = $('#tripSearch'); if (tsr) tsr.onclick = () => { modalClose(); planSearch(i); };
  const tco = $('#tripCountry'); if (tco) tco.onclick = () => { modalClose(); openCountry(t.iso); };
  $$('.day-block[data-day]', m).forEach(b => {
    const d = b.dataset.day;
    $$('[data-delact]', b).forEach(x => { x.onclick = () => delAct(i, d, +x.dataset.delact); });
    $$('input[data-addact]', b).forEach(x => { x.onkeydown = enter(() => addAct(i, d)); });
    $$('button[data-addact]', b).forEach(x => { x.onclick = () => addAct(i, d); });
    const ao = $('[data-addopen]', b); if (ao) ao.onclick = () => { const r = $('.day-new', b); r.hidden = false; ao.remove(); $('input', r).focus(); };
  });
  $$('[data-ride]', m).forEach(b => $$('[data-rf]', b).forEach(x => {
    x.onchange = () => setRide(i, b.dataset.ride, x.dataset.rf, x.value);
    x.oninput = () => setRideSoon(i, b.dataset.ride, x.dataset.rf, x.value);
  }));
  // vlaky a busy mezi místy trasy zná průvodce (trip.js se stahuje až po startu) – po jeho načtení okno znovu
  if (t.wizard && !window.Trip && window.Lazy) Lazy.need('trip').then(() => { if (tripShown === t && $('#modalBg').classList.contains('show') && S.trips.includes(t)) openTrip(S.trips.indexOf(t)); }, () => { });
  $$('[data-check]', m).forEach(x => { x.onchange = () => toggleCheck(i, +x.dataset.check); });
  $$('input[data-addcheck]', m).forEach(x => { x.onkeydown = enter(() => addCheck(i)); });
  $$('button[data-addcheck]', m).forEach(x => { x.onclick = () => addCheck(i); });
  $('#bud-' + i).onchange = e => setBudget(i, e.target.value);
  const notes = $('#notes-' + i);
  notes.addEventListener('input', () => setNotesSoon(i, notes.value));
  notes.addEventListener('change', () => setNotes(i, notes.value));
  $$('[data-refk]', m).forEach(x => { x.onkeydown = e => refKey(e, i, +x.dataset.refk); });
  $$('[data-delref]', m).forEach(x => { x.onclick = () => delRef(i, +x.dataset.delref); });
  $$('[data-addref]', m).forEach(x => { x.onclick = () => addRef(i); });
  $('#tripDel').onclick = () => delTrip(i);
  $('#tripEdit').onclick = () => editTrip(i);
  // termíny míst trasy počítá průvodce (routeStays – Trip.baseDates): klepnutí před jeho dostažením na něj počká
  // hotel vybraný v průvodci (cesta uložená z průvodce) první, obecné odkazy jen pod ním
  const ts = $('#tripStay'); if (ts) ts.onclick = () => withMod('trip', () => { const g = tripGuests(t); routeStays(t) || openStay(oneCity ? t.dest : city, t.start || '', t.end || '', g.adults, { chosen: stayChoice((tripWiz(t) || {}).stay), children: g.children, infants: g.infants }); });
  const tw = $('#tripWizard'); if (tw) tw.onclick = () => { modalClose(); withMod('trip', () => Trip.openSaved(t.wizard, t.tripId)); };
  const tv = $('#tripVisited');
  if (tv) tv.onclick = () => { const ccs = tripNotVisited(t); ccs.forEach(cc => setVisited(cc, true)); toast(`Na mapě navštívených: ${ccs.map(cc => byIso[cc].cs).join(', ')}`); openTrip(i); };
  const ics = $('#tripIcs'); if (ics) ics.onclick = () => exportPlan(i);
  // Poznámky a rozpočet se ukládají bez překreslení – odkaz do Google Kalendáře je musí mít aktuální.
  const gcal = $('#tripGcal'); if (gcal) for (const f of ['#notes-', '#bud-']) $(f + i).addEventListener('change', () => { gcal.href = safeUrl(Ics.gcalUrl(planEvents(t)[0])); });
  $('#tripShare').onclick = () => sharePlan(i);
  // krátký odkaz se začne ukládat už při dotyku – sdílení pak nečeká (Safari ho chce ještě v obsluze klepnutí)
  $('#tripShare').onpointerdown = () => ShareLink.short('plan', planJson(t));
  // karta „Jede někdo se mnou?“ na sítě z cesty uložené z průvodce (data cesty umí Trip.cardData)
  const tj = $('#tripJed'); if (tj) tj.onclick = () => withMod('trip', () => window.ShareCard && ShareCard.open(Trip.cardData(t.wizard), { send: () => sharePlan(i), prime: () => ShareLink.short('plan', planJson(t)) }));
  ShareLink.prepare('plan', planJson(t)); // kliknutí pak jen zkopíruje hotový odkaz (Safari)
}

/** 🔖 Rezervace v okně cesty: kódy letenek, potvrzení ubytování… (nejvýš 6) – jen v tomto zařízení a v záloze (backup.js
 *  je i čistí), do odkazů ani kalendáře nejdou; na kartě „📍 Dnes na cestě“ s tlačítkem Kopírovat. */
function refsHtml(t, i) {
  if (!window.Backup) return '';
  // Enter (na telefonu „Další“ / „Hotovo“): z „Co“ a z prázdného „Kódu“ na další pole, uloží až kód nebo poslední pole
  const refs = Backup.cleanRefs(t.refs), L = Backup.REF_LEN, enter = k => `enterkeyhint="${k ? 'done' : 'next'}" data-refk="${k}"`;
  return `<div class="divider"></div>
    <div class="row wrap" style="justify-content:space-between;gap:4px 10px"><h3 style="font-size:16px">Rezervace</h3><span class="faint" style="font-size:12px">kódy zůstanou jen v tomto zařízení a v záloze, do odkazů nejdou</span></div>
    <div style="margin-top:10px">${refs.map((r, k) => `<div class="act ref-row"><span>${r.co ? `<b>${esc(r.co)}</b> ` : ''}${r.kod ? `<code class="ref-kod">${esc(r.kod)}</code>` : ''}${r.pozn ? ` <span class="faint">${esc(r.pozn)}</span>` : ''}</span><button type="button" data-delref="${k}" title="Smazat" aria-label="Smazat rezervaci ${esc(r.kod || r.co)}">${ico('M18 6L6 18M6 6l12 12')}</button></div>`).join('')}
    ${refs.length < Backup.REFS_MAX ? `<div class="ref-add"><input class="input" id="refCo-${i}" maxlength="${L.co}" placeholder="Co (let, hotel…)" aria-label="Co je to za rezervaci (let tam, hotel…)" ${enter(0)}><input class="input ref-kod-in" id="refKod-${i}" maxlength="${L.kod}" placeholder="Kód (PNR)" aria-label="Kód rezervace" autocomplete="off" autocapitalize="characters" spellcheck="false" ${enter(1)}><input class="input" id="refNote-${i}" maxlength="${L.pozn}" placeholder="Poznámka (nepovinná)" aria-label="Poznámka k rezervaci" ${enter(2)}><button type="button" class="btn sm" data-addref>Přidat</button></div>` : ''}</div>`;
}

/* vstupní podmínky cesty z plánovače: země z kódu (iso, u cesty přes víc zemí isos; via = přestupy s registrací) – nic dalšího se neukládá */
const tripIsos = t => (Array.isArray(t.isos) && t.isos.length ? t.isos : t.iso ? [t.iso] : []);
const tripVia = t => (Array.isArray(t.via) ? t.via : []);
/* Cestující cesty: pax = sedadla (dospělí + děti, dělí se jím rozpočet na osobu). Dospělé, děti a miminka zvlášť zná jen
   cesta uložená z průvodce (wizard, trip.js paxN) – ručně založená má jen pax a bere se jako dospělí. */
const tripGuests = t => {
  const w = t.wizard && typeof t.wizard === 'object' ? t.wizard : {}, n = (x, lo) => Math.min(9, Math.max(lo, Math.round(+x) || 0));
  return +w.adults >= 1 ? { adults: n(w.adults, 1), children: n(w.children, 0), infants: n(w.infants, 0) } : { adults: n(t.pax || 2, 1), children: 0, infants: 0 };
};
// povolení (ESTA, ETA…) potřebuje každý, i miminko – jako Shrnutí průvodce (trip.js), jinak by karta ukázala méně
const tripEntryHtml = t => (window.Entry && Entry.ready() ? `<div style="margin-top:14px">${Entry.checklistHtml(tripIsos(t), { ret: t.end || t.start || null, pax: (+t.pax || 1) + tripGuests(t).infants, via: tripVia(t) })}</div>` : '');

/* kalendář (.ics) a sdílení plánu odkazem #plan=… */
function planEvents(t) {
  const days = dateRange(t.start, t.end); if (!days.length) return [];
  const dest = t.dest && t.dest !== '—' ? t.dest : '';
  const info = [dest && 'Cíl: ' + dest, `Cestující: ${t.pax || 1}`, +t.budget ? 'Rozpočet: ' + czk(+t.budget) : '', t.flight ? planTransport(t.flight) : '', t.notes || ''].filter(Boolean).join('\n');
  const ev = [{ title: '🧳 ' + t.name, start: t.start, end: t.end || t.start, description: info, location: dest }];
  // Let (nebo vlak/bus) uložený z průvodce cestou má přesné časy a zóny; jinak jen text v den odjezdu.
  // u letu Ryanairu / Wizz Air i připomínka online check-inu (jako v kalendáři z průvodce) – na letišti se za odbavení platí
  // vlak / bus s časem odjezdu, nástupištěm a místem zapsanými v plánovači (přejezd mezi místy i vlak místo letu); kód
  // jízdenky do kalendáře nejde (jako 🔖 rezervace – zůstává jen v zařízení)
  const gs = tripGround(t), gNote = g => [g.plat ? `Nástupiště ${g.plat}` : '', g.seat || '', t.name].filter(Boolean).join('\n');
  if (t.legs && t.legs.length) {
    t.legs.forEach(l => { ev.push(Ics.flightEvent(l, { note: t.name })); const c = Ics.checkinEvent(l); if (c) ev.push(c); });
    gs.filter(g => g.noted && g.dep).forEach(g => ev.push(Ics.groundEvent(g, { note: gNote(g) })));
  } else if (gs.length) gs.forEach(g => ev.push(Ics.groundEvent(g, { note: gNote(g) })));
  else if (t.flight) ev.push({ title: `${planIco(t.flight)} ${/^🚆/u.test(t.flight) ? 'Cesta' : 'Let'} – ${dest || t.name}`, start: t.start, description: t.flight, location: dest });
  // trasa přes víc míst z průvodce: den pod místy toho dne (aktivity „Porto: Ribeira“, den přejezdu „Lisabon → Porto“),
  // den jen s vlastními aktivitami pod místem předchozího dne – ne celá cesta pod prvním cílem
  const wr = t.wizard && t.wizard.route, bases = wr && wr.mode === 'multi' && Array.isArray(wr.bases) ? wr.bases.map(b => b && typeof b.name === 'string' ? b.name : '').filter(Boolean) : [];
  let at = bases[0] || dest;
  days.forEach((d, di) => {
    const acts = (t.days || {})[d] || [], here = bases.filter(n => acts.some(a => String(a).startsWith(n + ': ')));
    if (here.length) at = here.at(-1);
    if (acts.length) ev.push({ title: `Den ${di + 1} – ${(here.length ? here.join(' → ') : at) || t.name}`, start: d, description: acts.map(a => '• ' + a).join('\n'), location: at });
  });
  // připomínka „🛂 Vyřídit ESTA (USA)“ před odletem, když země cesty chce registraci nebo vízum
  if (window.Entry) ev.push(...Entry.reminders(tripIsos(t), t.start, fmtYMD(new Date()), tripVia(t)));
  return ev;
}
function exportPlan(i) {
  const t = S.trips[i], ev = planEvents(t);
  if (!ev.length) return toast('Nejdřív doplň termíny cesty', 'err');
  icsDownload('letsi-' + t.name, ev, { name: t.name });
}
/** Stáhne .ics (i z průvodce cestou); do kalendáře se události dostanou až otevřením souboru. */
function icsDownload(filename, events, opts) {
  const n = Ics.download(filename, events, opts).split('\r\nBEGIN:VEVENT\r\n').length - 1;
  toast(`Soubor .ics stažen (${n} ${n === 1 ? 'událost' : n >= 2 && n <= 4 ? 'události' : 'událostí'}) – otevři ho v kalendáři`);
}
/** JSON plánu do odkazu se stálým označením cesty (sid) – kamarádova novější verze ji pak aktualizuje, ne zkopíruje
 *  (previewPlan). sid čeká v paměti (pendSid) – uloží se až odeslaným odkazem (sharedOut): samo otevření detailu
 *  (předpřipravený odkaz) ho cestě nedá, jinak by u plánů sdílených dřív (bez sid) měl každý jiné. */
const pendSid = new WeakMap();
const planJson = t => {
  if (!t || !window.PlanShare) return PlanShare.json(t);
  if (!t.sid && !pendSid.has(t)) pendSid.set(t, PlanShare.newSid());
  return PlanShare.json({ ...t, sid: t.sid || pendSid.get(t) });
};
/**
 * Odkaz opravdu odešel (sdílení, schránka, ruční zkopírování – ne zavřená nabídka): cesta si uloží sid a co odešlo
 * pod otiskem verze (sentSnaps, posledních 5) – kamarádova další verze nese otisk té, kterou viděl (base), a podle ní
 * merge pozná, co smazal. sharedSnap (záloha, když otisk chybí – starší odkaz) jen když ještě není: přepsat ho
 * odeslanou verzí by moje pozdější aktivity braly jako „kamarád smazal“, i když odkaz neotevřel.
 */
function sharedOut(t, json) {
  if (!t) return;
  const j = JSON.parse(json), snap = PlanShare.snapOf(j);
  if (!t.sid) t.sid = j.sid;
  if (!t.sharedSnap) t.sharedSnap = snap;
  // u odeslané verze i otisk kamarádovy, kterou jsem tehdy měl (base) – merge pozná, jestli jeho verzi, kterou mám, už obsahovala
  if (j.ver) { const prev = Object.entries(t.sentSnaps && typeof t.sentSnaps === 'object' ? t.sentSnaps : {}).filter(([k]) => k !== j.ver).slice(-4); t.sentSnaps = Object.fromEntries([...prev, [j.ver, j.base ? { ...snap, base: j.base } : snap]]); }
  save();
}
/** Odkaz na plán (zkomprimovaný – sharelink.js; připravený už při otevření plánu): na telefonu rovnou nabídka sdílení
 *  (WhatsApp, e-mail…), s myší do schránky (ShareLink.send), jinak k ručnímu zkopírování. */
function sharePlan(i) {
  const t = S.trips[i], j = planJson(t);
  // onShared: sdílení až z hlášky „Odkaz je připravený“ (Safari) – odešel taky
  return ShareLink.send('plan', j, { title: `🧳 ${t.name || 'Plán cesty'}`, text: `🧳 ${t.name || 'Plán cesty'} – plán cesty v Letsi:`, onShared: () => sharedOut(t, j) })
    .then(r => {
      if (!r.aborted && (r.shared || r.copied || r.url)) sharedOut(t, j);
      return r.shared || r.aborted ? null : r.copied ? toast('Odkaz na plán zkopírován – pošli ho komukoliv') : prompt('Zkopíruj odkaz na plán:', r.url);
    });
}
/**
 * 📅 Připomínka hlídání v kalendáři otevřela #watch=<id>: Přehled, posun na kartu (Flights.showWatch). Adresa se přepíše
 * na #dashboard, ať obnovení stránky kartu neotevírá znovu. Neznámé id → hláška a běžný Přehled. → true, když šlo o #watch=.
 */
function openWatchFromHash() {
  const id = window.Alerts && Alerts.watchFromHash(location.hash);
  if (!id && !/^#watch=/.test(location.hash)) return false;
  go('dashboard');
  if (!id || !window.Flights || !Flights.showWatch(id)) toast('Hlídání nenalezeno', 'err');
  return true;
}
/** Sdílený plán z #plan=… (při startu a při změně adresy): náhled a import do plánovače → Promise<boolean>. */
async function importPlanFromHash() {
  const hash = location.hash;
  if (!/^#plan=/.test(hash)) return false;
  history.replaceState(null, '', '#planner');
  let p = null;
  try { p = await PlanShare.fromHash(hash); } catch (e) { toast('Odkaz na plán je poškozený', 'err'); }
  if (p) previewPlan(p);
  return true;
}
/**
 * Sdílená nabídka letu z #offer=… (při startu a při změně adresy): Lety a karta nabídky (Flights.openOffer). Adresa se
 * přepíše na #flights, ať obnovení stránky kartu neotevírá znovu → Promise<boolean> (true, když šlo o #offer=).
 */
async function openOfferFromHash() {
  const hash = location.hash;
  if (!/^#offer=/.test(hash)) return false;
  history.replaceState(null, '', '#flights');
  go('flights', { noHash: true });
  let o = null;
  try { o = await OfferShare.fromHash(hash); } catch (e) { toast('Odkaz na nabídku je poškozený', 'err'); }
  if (o && window.Flights) Flights.openOffer(o);
  return true;
}
/**
 * Odkaz /#hledat=… z veřejných stránek zemí a měsíců (při startu a při změně adresy): Lety s předvyplněným formulářem
 * (Flights.prefill), hledání nikdy samo – odkaz otevře i robot Googlu, který spouští JS, a /api/search je drahé. Adresa
 * se přepíše na #flights jako u #offer= → boolean (true, když šlo o #hledat=; poškozený odkaz jen otevře Lety).
 */
function openHledatFromHash() {
  const hash = location.hash;
  if (!/^#hledat=/.test(hash)) return false;
  history.replaceState(null, '', '#flights');
  go('flights', { noHash: true });
  const h = window.SearchHelp && SearchHelp.hledatFromHash(hash, todayLocal());
  if (h && window.Flights) Flights.prefill(h);
  return true;
}
/**
 * Krátký odkaz /c/<id> přesměruje sem na #s=<id> (server/lib/shortlinks.js): cesta nebo plán se stáhne ze serveru
 * a adresa se přepíše na dlouhý tvar #trip= / #plan= – dál se otevře jako dřív. Vypršelý odkaz → hláška a Přehled.
 * → Promise<boolean> (true, když šlo o #s=).
 */
async function shortFromHash() {
  const m = location.hash.match(/^#s=([A-Za-z0-9]{8})$/);
  if (!m) return false;
  let gone = false;
  try {
    const r = await fetch('api/share/' + m[1]), j = r.ok ? await r.json() : null;
    gone = r.status === 404 || r.ok;
    if (!j || !['trip', 'plan'].includes(j.k) || typeof j.j !== 'string') throw new Error('odkaz vypršel');
    history.replaceState(null, '', `#${j.k}=${await ShareLink.pack(j.j)}`);
  } catch (e) {
    history.replaceState(null, '', '#dashboard');
    // „vypršel“ jen když to server řekne (404, nesmyslná odpověď); bez signálu, přetížený server (429) nebo jeho výpadek
    // odkaz neruší – zkusit znovu (adresa #s= znovu → hashchange), ne poslat kamaráda pro nový odkaz
    if (gone) toast('Odkaz na cestu neexistuje nebo vypršel', 'err');
    else toast('Cestu z odkazu se teď nepodařilo načíst – zkontroluj připojení', 'err', 6000, { label: 'Zkusit znovu', run: () => { location.hash = `#s=${m[1]}`; } });
  }
  return true;
}
/**
 * „Jede někdo se mnou?“ z odkazu #jed=… (při startu a při změně adresy): Přehled a nad ním okno s termínem a hledáním
 * letů z vlastního letiště (sharecard.js). Adresa se přepíše na #dashboard, ať obnovení stránky okno neotevírá znovu.
 */
async function openJedFromHash() {
  const hash = location.hash;
  if (!/^#jed=/.test(hash)) return false;
  history.replaceState(null, '', '#dashboard');
  go('dashboard', { noHash: true });
  if (window.Lazy) await Lazy.need('sharecard').catch(() => { });
  let d = null;
  try { d = window.ShareCard && await ShareCard.fromHash(hash); } catch (e) { toast('Odkaz je poškozený', 'err'); }
  if (d) ShareCard.landing(d);
  return true;
}
/**
 * Tatáž sdílená cesta už v Mých cestách → { i, byName } (i = -1: žádná): stejné sid; u odkazu nebo uložené cesty bez
 * sid (starší verze) stejný název, cíl a termín do 45 dní od sebe (výchozí „Cesta: Řím“ mají i úplně jiné cesty – dubnová
 * by se jinak přepsala prosincovou). Cesta z průvodce ne – termín a let jí drží průvodce (aktualizace by se při dalším
 * uložení přepsala).
 */
const nearStart = (a, b) => !okYmd(a) || !okYmd(b) || Math.abs(Date.parse(a) - Date.parse(b)) <= 45 * 864e5;
const sharedMatch = (trips, p) => {
  const i = p.sid ? trips.findIndex(t => t && !t.wizard && t.sid === p.sid) : -1;
  if (i >= 0) return { i, byName: false };
  const j = trips.findIndex(t => t && !t.wizard && (!p.sid || !t.sid) && norm(t.name || '') === norm(p.name || '') && (t.dest || '') === (p.dest || '') && nearStart(t.start, p.start));
  return { i: j, byName: j >= 0 };
};
/** Náhled plánu z odkazu (#plan=): co v něm je, z kdy jsou ceny (sharedOn) a 💾 Uložit si ji – pak je to vlastní plán.
 *  Novější verze cesty, kterou už mám (kamarád plán upravil a poslal znovu): 🔄 Aktualizovat moji cestu místo kopie. */
function previewPlan(shared) {
  const { sharedOn, ...p } = shared; // den sdílení jen pro poznámku, do plánovače ne
  // stejný plán bez ohledu na sid (jen sid jinak = nic nového)
  // (otisky verzí – ver / base / prev – nese jen odkaz, cesta ne)
  const key = x => { const { checklist, sid, ver, base, prev, ...rest } = PlanShare.sanitize(x); return JSON.stringify(rest); };
  let same = S.trips.findIndex(t => t && key(t) === key(p)), m = same >= 0 ? { i: -1, byName: false } : sharedMatch(S.trips, p);
  // výsledek aktualizace: z něj shrnutí změn (dřív počty z kamarádovy verze – po sloučení jich bylo jinak)
  let upd = m.i >= 0 ? PlanShare.merge(S.trips[m.i], p) : null;
  // stejná verze znovu (jen u mě přibyly vlastní aktivity nebo odškrtnutí): aktualizace by nic nezměnila – „už máš“
  if (upd && key(upd) === key(S.trips[m.i]) && JSON.stringify(upd.checklist) === JSON.stringify(S.trips[m.i].checklist)) { same = m.i; m = { i: -1, byName: false }; upd = null; }
  const mine = m.i >= 0 ? S.trips[m.i] : null, sameT = same >= 0 ? S.trips[same] : null;
  const nActs = t => Object.values(t.days || {}).reduce((n, x) => n + (Array.isArray(x) ? x.length : 0), 0);
  // co aktualizace změní (termín, program, let)
  const diff = mine ? [
    (mine.start || '') !== (upd.start || '') || (mine.end || '') !== (upd.end || '') ? `termín ${dateSpan(mine.start, mine.end, ' – ') || 'bez data'} → <b>${dateSpan(upd.start, upd.end, ' – ') || 'bez data'}</b>` : '',
    JSON.stringify(mine.days || {}) !== JSON.stringify(upd.days) ? `program ${nActs(mine)} → <b>${nActs(upd)}</b> ${nActs(upd) === 1 ? 'aktivita' : nActs(upd) >= 2 && nActs(upd) <= 4 ? 'aktivity' : 'aktivit'}` : '',
    (mine.flight || '') !== (upd.flight || '') ? 'jiný let' : '',
  ].filter(Boolean) : [];
  const c = p.iso ? byIso[p.iso] : null, days = Object.keys(p.days).sort(), acts = days.reduce((n, d) => n + p.days[d].length, 0);
  modalOpen(`<div class="modal-hero"><div class="mh-bg ${c && c.cost >= 4 ? 'warm' : ''}"></div><button class="modal-close" data-close aria-label="Zavřít">${ico('M18 6L6 18M6 6l12 12')}</button><div class="modal-hero-inner"><div style="font-size:40px;line-height:1">${c ? flag(p.iso) : '🧳'}</div><h2 style="font-size:24px;margin-top:4px;overflow-wrap:anywhere">${esc(p.name)}</h2><div style="font-size:13px">Sdílený plán · ${esc(p.dest)}${p.start ? ' · ' + fmtDate(p.start) + (p.end && p.end !== p.start ? ' – ' + fmtDate(p.end) : '') : ''} · ${esc(p.pax)} os.</div></div></div>
  <div class="modal-body">
    <p class="muted" style="font-size:14px;margin-bottom:12px">${mine ? 'Někdo ti poslal novější verzi plánu, který už máš.' : 'Někdo ti poslal plán cesty. Zkontroluj ho a ulož si ho do Mých cest – uloží se jen u tebe.'}</p>
    ${mine ? `<div class="note info" style="margin-bottom:12px">🔄 <div>${m.byName ? 'Vypadá to na novější verzi tvé cesty' : 'Tuhle cestu už máš jako'} <b>„${esc(mine.name || '')}“</b>${diff.length ? ` – ${diff.join(' · ')}` : ''}. Aktualizací převezmeš termín, let a program; tvůj název, odškrtnuté „Sbaleno“, kódy rezervací a vlastní aktivity zůstanou.</div></div>` : ''}
    <div class="note info" style="margin-bottom:12px">🔗 <div><b>Sdílená cesta</b> – ${sharedOn ? `ceny jsou z doby sdílení (${+sharedOn.slice(8, 10)}.\u00a0${+sharedOn.slice(5, 7)}.)` : 'ceny se mohly změnit'}. Před nákupem je ověř.</div></div>
    ${p.flight ? `<div class="note info" style="margin-bottom:12px">${planIco(p.flight)} <div>${planFlightHtml(p.flight)}</div></div>` : ''}
    ${days.slice(0, 6).map(d => `<div class="act"><span style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap"><b>${fmtDate(d)}</b> ${esc(p.days[d].join(' · '))}</span></div>`).join('')}
    <div class="faint" style="font-size:12.5px;margin-top:8px">${acts} ${acts === 1 ? 'aktivita' : acts >= 2 && acts <= 4 ? 'aktivity' : 'aktivit'}${days.length > 6 ? ` · ${days.length} dní s programem` : ''}${+p.budget ? ' · rozpočet ' + czk(+p.budget) : ''}${p.notes ? ' · s poznámkami' : ''}</div>
    <div class="row wrap" style="gap:8px;margin-top:16px">${mine ? (m.byName
      // shoda jen podle názvu (starší odkaz): jistější je nová cesta – aktualizace přepíše termín, let i rozpočet
      ? '<button class="btn primary" id="planImport">Uložit jako novou</button><button class="btn" id="planUpdate">Aktualizovat moji cestu</button>'
      : '<button class="btn primary" id="planUpdate">Aktualizovat moji cestu</button><button class="btn" id="planImport">Uložit jako novou</button>') : '<button class="btn primary" id="planImport">Uložit si ji</button>'}<button class="btn ghost" id="planSkip">Nepřidávat</button></div>
  </div>`);
  $('#planSkip').onclick = modalClose;
  // záznam vyměněné verze (sharedSnap) – při další aktualizaci se podle něj pozná, které aktivity a poznámky jsou tvoje
  const snap = PlanShare.snapOf(p);
  $('#planImport').onclick = () => {
    // cesta jako objekt, ne index z otevření: jiný panel mohl cesty mezitím posunout (sid by dostala cizí cesta)
    let i = sameT ? S.trips.indexOf(sameT) : -1;
    if (i < 0) i = S.trips.findIndex(t => t && key(t) === key(p));
    // „Uložit jako novou“: kopie bez sid – další verze od kamaráda se nabídne k té původní
    // ver / base z odkazu nepatří do cesty – jen otisk přijaté verze (gotVer), ať další odkaz řekne, co jsem viděl
    if (i < 0) { const { sid, ver, base, prev, ...q } = p; S.trips.push({ ...q, ...(mine ? {} : { ...(sid ? { sid } : {}), sharedSnap: snap, ...(ver ? { gotVer: ver } : {}) }), checklist: p.checklist.length ? p.checklist : PACK.map(t => ({ t, done: false })) }); i = S.trips.length - 1; save(); toast('Plán přidán do Mých cest'); }
    else {
      // tentýž plán s označením (sid), které moje kopie nemá: převzít, ať se kamarádova další verze spáruje (ne jen podle názvu)
      const t = S.trips[i];
      // (jen když sid nemá jiná cesta – kopie „Uložit jako novou“ ho mít nesmí)
      const adopt = p.sid && !t.sid && !S.trips.some(x => x && x !== t && x.sid === p.sid);
      if (adopt) t.sid = p.sid;
      // novější kamarádova verze, kterou už mám (vrátil mi plán beze změny): beru ji jako přijatou – můj další odkaz
      // řekne, že jsem ji viděl (base); jinak by jeho další úpravy merge porovnával se starší verzí. Ne starší odkaz
      // (moje přijatá verze není mezi jeho dřív odeslanými – p.prev: záznam by se vrátil do minulosti) ani můj vlastní
      // (sentSnaps: záznam by bral moje aktivity, které kamarád nikdy neviděl, jako jím smazané)
      const own = p.ver && t.sentSnaps && typeof t.sentSnaps === 'object' && Object.prototype.hasOwnProperty.call(t.sentSnaps, p.ver);
      const fwd = Boolean(p.ver) && !own && t.gotVer !== p.ver && (!t.gotVer || (Array.isArray(p.prev) && p.prev.includes(t.gotVer)));
      const got = p.sid && t.sid === p.sid && (fwd || (adopt && !t.sharedSnap));
      if (got) { t.sharedSnap = snap; if (p.ver) t.gotVer = p.ver; else delete t.gotVer; }
      if (adopt || got) save();
      toast('Tenhle plán už v Mých cestách máš');
    }
    modalClose(); go('planner'); setTimeout(() => openTrip(i), 250);
  };
  const up = $('#planUpdate');
  if (up) up.onclick = () => {
    const i = S.trips.indexOf(mine);
    if (i < 0) return toast('Cesta mezitím zmizela – ulož si plán jako novou cestu', 'err');
    S.trips[i] = upd; save(); tripsChanged();
    toast('Cesta aktualizovaná – tvoje odškrtnutí a rezervace zůstaly');
    modalClose(); go('planner'); setTimeout(() => openTrip(i), 250);
  };
}
// úprava v okně cesty: uložit a překreslit okno i kartu v plánovači pod ním (rozpočet, aktivity, sbaleno)
const reTrip = i => { save(); openTrip(i); tripsChanged(); };
// po Enteru zpět do (překresleného) pole – další položka jde psát hned, na telefonu nespadne klávesnice (jako addRef)
const refocus = id => { const el = document.getElementById(id); if (el) el.focus(); };
window.addAct = (i, d) => { const inp = $('#act-' + i + '-' + d); const v = inp.value.trim(); if (!v) return; S.trips[i].days[d] = S.trips[i].days[d] || []; S.trips[i].days[d].push(v); reTrip(i); refocus('act-' + i + '-' + d); };
// smaže hned – „↩ Vrátit“ v hlášce ji vrátí na stejné místo (jako smazanou cestu); patří k cestě, ne k pořadí
window.delAct = (i, d, ai) => {
  const t = S.trips[i], [a] = t.days[d].splice(ai, 1); reTrip(i);
  toast('Aktivita smazána', '', 6000, { label: '↩ Vrátit', run: () => {
    const k = S.trips.indexOf(t); if (k < 0) return;
    const acts = t.days[d] = Array.isArray(t.days[d]) ? t.days[d] : [];
    acts.splice(Math.min(ai, acts.length), 0, a);
    if (tripShown === t && $('#modalBg').classList.contains('show')) reTrip(k); else { save(); tripsChanged(); }
  } });
};
window.toggleCheck = (i, xi) => {
  const t = S.trips[i], x = t.checklist[xi];
  x.done = !x.done;
  // položka z „Co zařídit a co sbalit“ průvodce (id): odškrtnutí i tam – je to tatáž věc (PreTrip.fromPlanner)
  if (x.id && t.wizard) { const f = () => PreTrip.fromPlanner(t, x); if (window.PreTrip) f(); else if (window.Lazy) Lazy.need('pretrip').then(f, () => { }); }
  reTrip(i);
};
window.addCheck = i => { const inp = $('#newCheck-' + i); const v = inp.value.trim(); if (!v) return; S.trips[i].checklist.push({ t: v, done: false }); reTrip(i); refocus('newCheck-' + i); };
window.addRef = i => {
  const t = S.trips[i], v = k => ($(`#${k}-${i}`) || { value: '' }).value;
  if (!t || !window.Backup) return;
  const r = Backup.cleanRefs([{ co: v('refCo'), kod: v('refKod'), pozn: v('refNote') }])[0];
  if (!r) return toast('Napiš kód rezervace (nebo aspoň, co to je)', 'err');
  t.refs = Backup.cleanRefs([...Backup.cleanRefs(t.refs), r]); reTrip(i);
  const co = $(`#refCo-${i}`); if (co) co.focus(); // další rezervace (okno je překreslené)
};
/** Enter v poli rezervace (k: 0 Co, 1 Kód, 2 Poznámka): s kódem nebo v poznámce uložit, jinak na další pole. */
function refKey(e, i, k) {
  if (e.key !== 'Enter' || e.isComposing) return;
  e.preventDefault();
  const kod = $(`#refKod-${i}`), next = k < 2 && $(`#${k ? 'refNote' : 'refKod'}-${i}`);
  if (k === 2 || (kod && kod.value.trim()) || !next) addRef(i); else next.focus();
}
window.delRef = (i, k) => {
  const t = S.trips[i], refs = t && window.Backup ? Backup.cleanRefs(t.refs) : [], r = refs[k];
  if (!r || !confirm(`Smazat rezervaci ${r.kod || r.co}?`)) return;
  refs.splice(k, 1);
  if (refs.length) t.refs = refs; else delete t.refs;
  reTrip(i);
};
/** Zapsané vlaky a busy cesty po změně pole k (dep, plat, seat, kod) u úseku key → nové t.rides (prázdný záznam – vše
 *  smazané – zmizí), neznámý úsek nebo pole → null. */
function rideSet(t, key, k, v) {
  const c = tripRides(t).find(r => r.key === key);
  if (!c || !['dep', 'plat', 'seat', 'kod'].includes(k)) return null;
  const rest = ridesOf(t).filter(x => PlanShare.rideKey(x) !== key);
  return PlanShare.rides([...rest, { ...c, [k]: String(v || '').trim() }], { kod: true, raw: true });
}
/**
 * 🚆 Pole vlaku / busu v itineráři – uloží se bez překreslení okna (psaní v dalším poli zůstane). Karta „Dnes na cestě“
 * i připravený odkaz na plán hned s novým časem.
 */
function putRide(t, key, k, v) {
  const next = t && rideSet(t, key, k, v);
  if (!next) return;
  if (next.length) t.rides = next; else delete t.rides;
  save();
  ShareLink.prepare('plan', planJson(t)); // jen předpřipravený odkaz (sid se uloží až sdílením)
  if (activeView === 'dashboard') renderNow();
}
// Pole vlaku už při psaní (jako poznámky): „change“ přijde až po opuštění pole – kód jízdenky vložený z e-mailu by
// aplikace zavřená (nebo uspaná a systémem ukončená) dřív, než pole opustil, ztratila. Čekající hodnota patří k cestě
// (ne k pořadí v plánovači – mezitím smazaná cesta nic nepřepíše).
let rideP = null;
/** Čekající hodnotu pole vlaku uložit hned (další pole, skrytí nebo zavření aplikace). */
function flushRide() {
  if (!rideP) return;
  const { t, key, k, v, tm } = rideP;
  clearTimeout(tm); rideP = null;
  if (S.trips.includes(t)) putRide(t, key, k, v);
}
/** Psaní v poli k vlaku key cesty t: uloží se za 400 ms od posledního znaku (jiné pole napřed uloží to předchozí). */
function rideSoon(t, key, k, v) {
  if (rideP && (rideP.t !== t || rideP.key !== key || rideP.k !== k)) flushRide();
  if (rideP) clearTimeout(rideP.tm);
  rideP = { t, key, k, v, tm: setTimeout(flushRide, 400) };
}
window.setRide = (i, key, k, v) => {
  i = tripIdx(i); const t = S.trips[i];
  if (rideP && rideP.t === t && rideP.key === key && rideP.k === k) { clearTimeout(rideP.tm); rideP = null; } // „change“ = totéž hned
  putRide(t, key, k, v);
};
window.setRideSoon = (i, key, k, v) => { const t = S.trips[tripIdx(i)]; if (t) rideSoon(t, key, k, v); };
window.addEventListener('pagehide', flushRide);
document.addEventListener('visibilitychange', () => { if (document.hidden) flushRide(); });
// „change“ přijde i při překreslení okna po změně z jiného panelu – patří k cestě v okně (smazaná: nic)
// Rozpočet bez překreslení okna (jako poznámky): „change“ přijde při odchodu z pole – překreslení by spolklo klepnutí
// na ✕ nebo do Poznámek, které ho vyvolalo. Přepíše se jen řádek „Na osobu“.
window.setBudget = (i, v) => {
  i = tripIdx(i); if (i < 0) return;
  const t = S.trips[i]; t.budget = v; save(); tripsChanged();
  const pp = tripShown === t && $('#tripPerPax'); if (pp) pp.innerHTML = perPaxHtml(t);
};
const perPaxHtml = t => (t.budget ? `<div class="muted" style="font-size:13px;margin-top:10px">Na osobu: <b style="color:var(--text)">${Math.round(t.budget / (t.pax || 1)).toLocaleString('cs')} Kč</b></div>` : '');
window.setNotes = (i, v) => { i = tripIdx(i); if (i < 0) return; S.trips[i].notes = v; save(); };
// Poznámky už při psaní („change“ přijde až po opuštění pole – obnovení stránky nebo zavřená aplikace by text ztratily).
// Čekající text patří k cestě (ne k pořadí – mezitím smazaná cesta nic nepřepíše).
let notesP = null;
function flushNotes() { if (!notesP) return; const { t, v } = notesP; notesP = null; if (S.trips.includes(t) && t.notes !== v) { t.notes = v; save(); } }
window.setNotesSoon = (i, v) => { clearTimeout(notesP && notesP.tm); notesP = { t: S.trips[i], v, tm: setTimeout(flushNotes, 300) }; };
window.addEventListener('pagehide', flushNotes);
document.addEventListener('visibilitychange', () => { if (document.hidden) flushNotes(); });
// čipy vstupu u letů (📝 TDAC předem, 🛂 vízum, ✈︎ ETA při přestupu) jsou klepnutelné i na telefonu: otevřou zemi u
// podmínek vstupu (termín, oficiální web). Zachytí se dřív, než by klepnutí rozbalilo řádek nabídky, ve kterém čip je.
document.addEventListener('click', e => {
  const c = e.target.closest && e.target.closest('[data-ec]'); if (!c || !byIso[c.dataset.ec]) return;
  e.preventDefault(); e.stopPropagation();
  openCountry(c.dataset.ec);
  setTimeout(() => { const b = $('#entryBox'); if (b) b.scrollIntoView({ block: 'start', behavior: 'smooth' }); }, 250);
}, true);
// smaže hned – „↩ Vrátit“ v hlášce ji vrátí na stejné místo (jako smazané hlídání; na telefonu bez systémového dotazu)
window.delTrip = i => {
  const t = S.trips[i]; if (!t) return;
  // cesta otevřená v průvodci zmizí i z něj – jinak by se do Mých cest zase sama uložila (↩ Vrátit vrátí obojí)
  const act = S.trip && t.tripId && S.trip.created === t.tripId ? S.trip : null;
  const redraw = () => { save(); tripsChanged(); };
  S.trips.splice(i, 1); if (act) S.trip = null; modalClose(); redraw();
  toast(`Cesta ${t.name ? `„${t.name}“ ` : ''}smazána`, '', 6000, { label: '↩ Vrátit', run: () => { S.trips.splice(Math.min(i, S.trips.length), 0, t); if (act && !S.trip) S.trip = act; redraw(); toast('Cesta je zpět'); } });
};
/** Cesty z jiného panelu: nezměněné zůstanou tytéž objekty (okno cesty, rozepsaná poznámka), cesta upravená na svém
 *  místě (stejný počet cest) se přepíše na místě; ostatní se převezmou. */
function adoptTrips(nw) {
  const old = Array.isArray(S.trips) ? S.trips : [], js = old.map(t => JSON.stringify(t));
  const out = nw.map(t => { const k = js.indexOf(JSON.stringify(t)); if (k < 0) return null; js[k] = null; return old[k]; });
  return out.map((o, n) => {
    const t = nw[n], p = old[n];
    if (o || old.length !== nw.length || js[n] === null || !p || typeof p !== 'object' || !t || typeof t !== 'object') return o || t;
    js[n] = null; Object.keys(p).forEach(k => delete p[k]); return Object.assign(p, t);
  });
}
/** Okno cesty po převzetí cest z jiného panelu: cesta smazaná → zavřít; posunutá nebo upravená → překreslit (handlery
 *  okna mají pořadí z vykreslení), rozepsané pole zůstane i s textem. */
function tripModalSync(mi, mt, mj) {
  const ni = S.trips.indexOf(mt);
  if (ni === mi && JSON.stringify(mt) === mj) return;
  const a = document.activeElement, inM = a && $('#modal').contains(a);
  const f = inM && a.id ? { id: a.id.replace(/^(\w+)-\d+/, `$1-${ni}`), v: a.value, s: a.selectionStart, e: a.selectionEnd } : null;
  if (inM) a.blur(); // „change“ rozpočtu nebo poznámky ještě k cestě v okně (tripIdx)
  if (ni < 0) { modalClose(); return toast('Cesta byla smazána v jiném okně'); }
  const refs = ['refCo', 'refKod', 'refNote'].map(k => { const e = document.getElementById(`${k}-${mi}`); return e ? e.value : ''; }); // rozepsaná 🔖 rezervace
  flushNotes(); openTrip(ni);
  ['refCo', 'refKod', 'refNote'].forEach((k, n) => { const e = document.getElementById(`${k}-${ni}`); if (e && refs[n]) e.value = refs[n]; });
  const el = f && document.getElementById(f.id); if (!el) return;
  if (/^(act|newCheck)-/.test(f.id)) el.value = f.v; // rozepsaná aktivita nebo položka
  el.focus(); if (f.s != null) try { el.setSelectionRange(f.s, f.e); } catch (x) { }
}
/**
 * Ubytování u cesty přes víc míst (z průvodce): každé místo trasy se svým termínem – klepnutí = odkazy na Booking,
 * Airbnb… pro to místo. Jiná cesta → false (odkazy pro cíl cesty).
 */
function routeStays(t) {
  const w = t.wizard, bs = w && w.route && w.route.mode === 'multi' && Array.isArray(w.route.bases) ? w.route.bases : [];
  if (bs.length < 2 || !window.Trip) return false;
  let ds = [], sw = null;
  try { sw = Trip.sanitizeTrip(JSON.parse(JSON.stringify(w)), { quotes: true }); ds = Trip.baseDates(sw); } catch (e) { ds = []; } // výstup escapuje
  const g = tripGuests(t);
  // hotel vybraný v průvodci pro místo trasy (z pročištěné cesty) – v okně místa první
  const chosen = i => stayChoice(sw && sw.route && Array.isArray(sw.route.bases) && sw.route.bases[i] ? sw.route.bases[i].stay : null);
  modalOpen(`<div class="modal-hero"><div class="mh-bg"></div><button class="modal-close" data-close aria-label="Zavřít">${ico('M18 6L6 18M6 6l12 12')}</button><div class="modal-hero-inner"><h2 style="font-size:23px">Ubytování na trase</h2><div style="font-size:13px">${bs.length} ${bs.length <= 4 ? 'místa' : 'míst'} · vyber místo</div></div></div>
    <div class="modal-body"><div class="grid" style="gap:10px">${bs.map((b, i) => `<button type="button" class="result-link" data-rs="${i}" style="text-align:left;width:100%"><div class="lg" style="background:#003580">${i + 1}</div><div class="rl-b"><div class="rl-t">${esc(b.name)}</div><div class="rl-s">${ds[i] ? `${fmtDate(ds[i].checkin)} – ${fmtDate(ds[i].checkout)}` : ''}${b.stay && b.stay.name ? ` · vybráno: ${esc(b.stay.name)}` : ''}</div></div><div class="go">→</div></button>`).join('')}</div></div>`);
  $$('[data-rs]').forEach(x => x.onclick = () => { const i = +x.dataset.rs, d = ds[i] || {}; openStay(bs[i].name, d.checkin || '', d.checkout || '', g.adults, { chosen: chosen(i), children: g.children, infants: g.infants }); });
  return true;
}
/**
 * Ubytování vybrané v průvodci (hotel z nabídky nebo zadané ručně) → { name, url, sub, aff } | null. Okno Ubytování
 * v plánovači ho ukáže první, obecné hledání (Booking, Airbnb, Hostelworld) jen pod ním – dřív tam bylo jen hledání
 * a vybraný hotel uživatel nenašel. „Jen odkazy“ a „neřeším“ nic nevybraly → null. aff = partnerský odkaz (štítek „partnerský odkaz“).
 */
function stayChoice(s) {
  const name = s && typeof s === 'object' && ['pick', 'manual'].includes(s.mode) ? String(s.name || '').trim() : '';
  if (!name) return null;
  const url = /^https:\/\//.test(String(s.url || '')) ? String(s.url) : '', aff = /^https:\/\/tp\.media\//.test(url);
  // web, na který odkaz vede (u partnerského odkazu cílová adresa v u=)
  let site = '';
  try { const u = new URL(url); site = (aff ? new URL(u.searchParams.get('u') || '') : u).hostname.replace(/^www\./, ''); } catch (e) { site = ''; }
  const price = +s.totalCzk > 0 ? `${s.est ? '~' : ''}${czk(+s.totalCzk)} celkem` : '';
  return { name, url, aff, sub: [s.mode === 'manual' ? 'zadané ručně' : 'vybráno v průvodci', price, site].filter(Boolean).join(' · ') };
}
/** Vybrané ubytování nahoře v okně Ubytování: odkaz na hotel (na termín cesty), ručně zadané bez odkazu jen jako řádek. */
function stayChosenHtml(c) {
  const body = `<div class="lg" style="background:#16a34a">✓</div><div class="rl-b"><div class="rl-t">${esc(c.name)}</div><div class="rl-s">${esc(c.sub)}${c.aff ? ' <span class="ad-tag">partnerský odkaz</span>' : ''}</div></div>`;
  return `<div class="faint stay-h">${ikona('ubytovani')} Tvoje ubytování</div>${c.url
    ? `<a class="result-link stay-own" href="${esc(safeUrl(c.url))}" target="_blank" rel="${c.aff ? 'sponsored nofollow noopener' : 'noopener'}">${body}<div class="go">${ico('M5 12h14M13 6l6 6-6 6')}</div></a>`
    : `<div class="result-link stay-own">${body}</div>`}<div class="faint stay-h">Nebo hledej jinde</div>`;
}
// Hostelworld: hledání z adresy (/s?q=) vede na 404 – stránka města /hostels/<kontinent>/<země>/<město>/ (jako
// server/lib/links.js; termín z adresy nebere), když známe zemi a anglický název města; jinak úvodní stránka webu
const HW_CONT = { Evropa: 'europe', Afrika: 'africa', Asie: 'asia', 'Severní Amerika': 'north-america', 'Jižní Amerika': 'south-america', 'Oceánie': 'oceania' };
const hwSlug = x => String(x || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const hwCityPage = (c, cityEn) => (c && HW_CONT[c.cont] && c.en && hwSlug(cityEn) ? `https://www.hostelworld.com/hostels/${HW_CONT[c.cont]}/${hwSlug(c.en)}/${hwSlug(cityEn)}/` : null);
// opts: label = název do nadpisu (jinak city), hw = stránka města na Hostelworldu, chosen = ubytování vybrané v průvodci
// (stayChoice) – první, obecné hledání pod ním, children / infants = děti 2–11 let a miminka (tripGuests)
window.openStay = (city, start, end, adults = 2, opts = {}) => {
  const cnt = x => Math.min(9, Math.max(0, Math.round(+x) || 0));
  const n = Math.min(9, Math.max(1, Math.round(+adults) || 2)), c = cnt(opts.children), k = c + cnt(opts.infants);
  // pokoje po dvou dospělých (nejvýš 5) jako průvodce (trip.js bookingSearch) – 4 dospělí v jednom pokoji by na Bookingu
  // našli jen apartmány
  const b = `https://www.booking.com/searchresults.cs.html?ss=${enc(city)}${start ? `&checkin=${start}&checkout=${end || ''}` : ''}&group_adults=${n}&no_rooms=${Math.min(5, Math.ceil(n / 2))}${k ? `&group_children=${k}` : ''}&selected_currency=CZK`;
  // Airbnb jako průvodce (server links.js bedsOf): děti 2–11 k dospělým, miminko spí v postýlce a místo nezabírá
  const a = `https://www.airbnb.cz/s/${enc(city)}/homes?${start ? `checkin=${start}&checkout=${end || ''}&` : ''}adults=${n + c}`;
  const h = opts.hw || 'https://www.hostelworld.com/';
  modalOpen(`<div class="modal-hero"><div class="mh-bg"></div><button class="modal-close" data-close aria-label="Zavřít">${ico('M18 6L6 18M6 6l12 12')}</button><div class="modal-hero-inner"><h2 style="font-size:23px">Ubytování · ${esc(opts.label || city)}</h2><div style="font-size:13px">${start ? fmtDate(start) + (end ? ' – ' + fmtDate(end) : '') : 'vyber si termín na webu'}</div></div></div><div class="modal-body"><div class="grid" style="gap:12px">${opts.chosen ? stayChosenHtml(opts.chosen) : ''}${provLink('Booking.com', 'Hotely, apartmány, penziony', b, '#003580', 'B.')}${provLink('Airbnb', 'Bydlení u místních', a, '#db304f', 'A')}${provLink('Hostelworld', opts.hw ? 'Hostely a levná lůžka – stránka města, termín zadej na webu' : 'Hostely a levná lůžka – město a termín zadej na webu', h, '#cc4800', 'H')}</div><div class="note info" style="margin-top:16px">${ico('M12 16v-4M12 8h.01M12 2a10 10 0 100 20 10 10 0 000-20z')}<div>Booking a Airbnb otevřou hledání s předvyplněnou destinací (a termínem, pokud je v cestě zadaný).</div></div></div>`);
};

/* ================= INIT / EVENTS ================= */
function fillSelects() {
  // „Kontinent: vše“ jako „Cena: vše“ a „Vstup: vše“ vedle – „Všechny kontinenty“ se na telefonu (360 px, dva výběry
  // vedle sebe) nevešlo a končilo „Všechny kontine“
  $('#cCont').innerHTML = '<option value="">Kontinent: vše</option>' + CONTS.map(c => `<option>${c}</option>`).join('');
  const m = Recs.defaultMonth(); // od 20. dne už příští měsíc (23. 10. → listopad)
  $('#rMonth').innerHTML = MNS_FULL.map((n, i) => `<option value="${i + 1}" ${i + 1 === m ? 'selected' : ''}>${n.charAt(0).toUpperCase() + n.slice(1)}</option>`).join('');
}
function wireEvents() {
  $$('#cVisited button').forEach(b => b.onclick = () => { $$('#cVisited button').forEach(x => x.classList.remove('on')); b.classList.add('on'); renderCountries(); });
  // Hledání země jen při psaní: „change“ po opuštění pole by mřížku překreslil uprostřed kliknutí na kartu (karta pod
  // myší zmizí a první klik by detail neotevřel).
  $('#cSearch').oninput = renderCountries;
  // telefon: kontinent, cena, vstup a řazení pod tlačítkem Filtry (s počtem zapnutých)
  const cFilt = () => { const n = ['#cCont', '#cCost', '#cEntry'].filter(s => $(s).value).length + ($('#cSort').value !== 'cs' ? 1 : 0); $('#cFiltN').textContent = n ? ` · ${n}` : ''; };
  ['#cCont', '#cCost', '#cSort', '#cEntry'].forEach(s => { const el = $(s); el.oninput = () => { cFilt(); renderCountries(); }; el.onchange = el.oninput; });
  $('#cFiltBtn').onclick = () => { const tb = $('#cFiltBtn').closest('.toolbar'), on = !tb.classList.contains('f-open'); tb.classList.toggle('f-open', on); $('#cFiltBtn').setAttribute('aria-expanded', String(on)); };
  ['#rMonth', '#rVibe', '#rBudget', '#rSafe'].forEach(s => $(s).onchange = renderRecs);
  // ⟳: počasí a kurz znovu; radar se obnoví s dosavadními kartami (ne šedé dlaždice) a se značkami změn od minula
  // ⟳ obnoví počasí a kurzy; hned se překreslí jen Přehled, Země, Doporučení a detail země – jinde hláška řekne, že se
  // načtou při dalším otevření (dřív „Aktualizuji…“ a nic), na Letech, že ceny obnoví jen nové hledání
  const refreshMsg = v => (v === 'flights' ? 'Počasí a kurzy načtu znovu – ceny letů obnoví nové hledání'
    : ['dashboard', 'countries', 'recommend'].includes(v) ? 'Aktualizuji…' : 'Počasí a kurzy načtu znovu při dalším otevření');
  $('#refreshBtn').onclick = () => {
    S.weather = {}; S.fx = null; save(); toast(refreshMsg(activeView));
    if ($('#modalBg').classList.contains('show') && curIso) openCountry(curIso);
    if (activeView === 'dashboard') { renderDash(); Flights.renderRadar(true); } else if (activeView === 'countries') renderCountries(); else if (activeView === 'recommend') renderRecs();
  };
  // Přeskočit na obsah: fokus na <main> (další Tab je první prvek aktivní sekce, ostatní jsou skryté) – bez #main
  // v adrese, jinak by vznikl krok historie, který žádná sekce není (viewStep, hashView)
  $('.skip').onclick = e => { e.preventDefault(); $('#main').focus(); };
  document.addEventListener('keydown', e => { if (e.key === 'Escape') modalClose(); });
  // „/“ (na počítači, jako na webech zvykem): kurzor do hlavního hledání obrazovky – Přehled a Lety pole Kam, Objevuj
  // místo, Země hledání; sbalený formulář Letů se rozbalí. Ne při psaní v poli a s otevřeným oknem.
  const SLASH = { dashboard: '#heroTo input', flights: '#toInput input', explore: '#exQ', countries: '#cSearch' };
  document.addEventListener('keydown', e => {
    if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented || !SLASH[activeView]) return;
    const t = e.target;
    if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) || $('#modalBg').classList.contains('show')) return;
    let el = $(SLASH[activeView]);
    if (el && !el.offsetParent && activeView === 'flights') { const ed = $('#searchSum:not([hidden]) #ssEdit'); if (ed) { ed.click(); el = $(SLASH[activeView]); } }
    if (!el || !el.offsetParent) return;
    e.preventDefault();
    el.focus();
    el.scrollIntoView({ block: 'center', behavior: 'smooth' });
  });
  // 📍 Dnes na cestě: odpočet, místní čas a půlnoc (nový den) i v otevřené aplikaci a po návratu do ní. Po půlnoci
  // celý Přehled – dlaždice („Nejbližší cesta · za 3 dny“) a Od minula jinak tvrdily jiný počet dní než karta nad nimi
  dashTick.day = todayLocal();
  setInterval(dashTick, 60000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) dashTick(); });
  // Odkaz na cestu, plán nebo sekci vložený do už otevřené stránky (mění se jen #, stránka se nenačte znovu).
  window.addEventListener('hashchange', async () => {
    await shortFromHash(); // krátký odkaz → #trip= / #plan= (bez události hashchange)
    if (window.Lazy && /^#trip=/.test(location.hash)) await Lazy.need('trip').catch(() => { }); // průvodce ještě nedostažený (lazy.js)
    if (window.Trip && await Trip.importFromHash()) return go('trip', { noHash: true });
    if (await importPlanFromHash()) return go('planner', { noHash: true });
    if (window.Transfer && Transfer.fromHash()) return go('dashboard', { noHash: true }); // 📲 přenos (#sync=)
    if (await openOfferFromHash()) return;
    if (await openJedFromHash()) return;
    if (openHledatFromHash()) return;
    if (openWatchFromHash()) return;
    hashView();
  });
  // Jiný panel s ATLAS (karta, aplikace na ploše) uložil stav: převzít ho, jinak by další uložení tady smazalo, co tam přibylo.
  // Jen změněné klíče (průvodce poznává svoji cestu podle S.trip === t, okno cesty a poznámka svoji cestu podle objektu
  // – adoptTrips); hlídané ceny slučuje flights.js.
  window.addEventListener('storage', e => {
    if (e.key !== LS || !e.newValue) return;
    let d; try { d = JSON.parse(e.newValue); } catch (x) { return; }
    if (!d || typeof d !== 'object') return;
    // otevřené okno cesty: jeho cesta, pořadí z vykreslení (v handlerech okna) a obsah
    const mEl = $('#modalBg').classList.contains('show') && $('#modal [id^="notes-"]');
    const mt = mEl ? tripShown : null, mi = mt ? +mEl.id.slice(6) : -1, mj = mt && JSON.stringify(mt);
    const ch = new Set(), def = defState();
    for (const k of new Set([...Object.keys(S), ...Object.keys(d)])) {
      const v = k in d ? d[k] : def[k]; // chybějící klíč jako při načtení (load)
      if (k === 'watch' || JSON.stringify(S[k]) === JSON.stringify(v)) continue;
      if (v === undefined) delete S[k]; else S[k] = k === 'trips' && Array.isArray(v) ? adoptTrips(v) : v;
      ch.add(k);
    }
    if (ch.has('theme') || ch.has('mapStyle')) { applyTheme(); applyMapStyle(); if (window.Flights) Flights.repaintMap(); if (window.Places) Places.retheme(); }
    if (ch.has('visited')) {
      visited.clear(); (S.visited || []).forEach(c => visited.add(c));
      refreshStats(); paintMap(); if (window.Flights && Flights.refreshVisited) Flights.refreshVisited();
      if (activeView === 'countries') renderCountries();
    }
    if (ch.has('trips') && activeView !== 'dashboard') tripsChanged();
    if (activeView === 'dashboard' && (ch.has('trips') || ch.has('visited'))) renderDashStats();
    if (mt && ch.has('trips')) tripModalSync(mi, mt, mj);
    if (ch.has('trip') && activeView === 'trip' && window.Trip) Trip.render(); // handlery průvodce na převzatou S.trip
    // ⭐ / 🙈 z jiného okna: radar, pruh ⭐ Moje cíle, rychlé hledání a výpis hned podle nich (jen překreslit, bez ukládání)
    if ((ch.has('fav') || ch.has('mute')) && window.Flights && Flights.refreshPrefs) Flights.refreshPrefs();
    // domov radaru, Kdykoliv / Víkendy / Svátky nebo vybraný svátek z jiného okna: čip, Odkud na Přehledu i radar
    if ((ch.has('home') || ch.has('radarMode') || ch.has('radarHoliday')) && window.Flights && Flights.homeChanged) Flights.homeChanged();
    // 📌 odložené nabídky z jiného okna: radar, Přehled, výpis i otevřené Porovnat
    if (ch.has('pins') && window.Flights && Flights.refreshPins) Flights.refreshPins();
  });
}
function renderTips() { $('#flightTips').innerHTML = TIPS.map(t => `<div class="tip"><div class="tn"><span>${ikona(t[0])}</span>${t[1]}</div><p>${t[2]}</p></div>`).join(''); }

/**
 * Kolik ms ještě nechat úvodní obrazovku: vlaštovka ATLASu musí vzlétnout (~0,95 s od prvního vykreslení), oči Letsi
 * dohrát hlavní pohyb (mrknutí, rozhlédnutí, vysunutý nápis ~1,25 s) – jinak by je rychlý start utnul. Oči jen
 * v aplikaci na ploše (jinde úvodní obrazovka není vidět), s omezeným pohybem (statické logo) se nečeká nikdy.
 */
function launchWait({ brand, calm, app, at, now }) {
  if (calm || (brand === 'letsi' && !app)) return 0;
  return Math.max(0, at + (brand === 'letsi' ? 1250 : 950) - now);
}
/* Úvodní obrazovka aplikace na ploše (index.html #launch): zmizí, až je přehled vykreslený a písma načtená (na písma
   nejvýš 0,8 s) – start bez poskakování obsahu. Pojistka: 3,1 s od otevření stránky začne mizet (bez čekání na písma),
   za 3,5 s je pryč; přišla-li stránka pozdě (pomalá síť, uspaný server), drží se aspoň 2 s, než se přehled vykreslí.
   Uspaný server: v aplikaci počká (i pojistka), jestli stav serveru (Flights.warm – stejný dotaz, který start stejně
   posílá) přijde do Pwa.WAKE_MS; nepřijde-li, zůstane s „Probouzím se…“ (launchWake), dokud server neodpoví. */
function launchDone(now) {
  const el = $('#launch'); if (!el || el.dataset.out) return;
  el.dataset.out = '1';
  const out = () => launchOut(el);
  const mq = q => Boolean(window.matchMedia && matchMedia(q).matches);
  const app = mq('(display-mode: standalone), (display-mode: fullscreen), (display-mode: minimal-ui)') || navigator.standalone === true;
  const server = app && window.Flights && window.Pwa ? Promise.race([Promise.resolve(Flights.warm()).catch(() => { }), new Promise(r => setTimeout(r, Pwa.WAKE_MS))]) : null;
  if (now === true) return Promise.resolve(server).then(out);
  const takeoff = new Promise(r => setTimeout(r, launchWait({
    brand: document.documentElement.dataset.brand, calm: mq('(prefers-reduced-motion: reduce)'), app,
    at: window.atlasLaunchAt || 0, now: performance.now(),
  })));
  const fonts = document.fonts && document.fonts.ready ? Promise.race([document.fonts.ready, new Promise(r => setTimeout(r, 800))]) : Promise.resolve();
  Promise.all([fonts, takeoff, server]).then(() => requestAnimationFrame(() => requestAnimationFrame(out)));
}
/* Úvodní obrazovka se rozplyne. S „Probouzím se…“ (.wake) jen s force – server odpověděl, chyba, offline, Pokračovat
   (flights.js wakeBar); oči ve výrazu Chvilku při mizení zůstanou (.wake se neodebírá), nic neposkočí. */
function launchOut(el, force) {
  if (!el || (!force && el.classList.contains('wake'))) return;
  if (el.classList.contains('wake')) launchInert(false);
  el.classList.add('out'); setTimeout(() => el.remove(), 700);
}
/* Stránka pod čekající úvodní obrazovkou (až minutu a déle): Tab ani čtečka se na skryté prvky nedostanou – jako pod
   oknem (modalShow). */
function launchInert(on) { for (const n of [$('.skip'), $('.app'), $('#mobileNav')]) if (n) n.inert = on; }
/* Uspaný server (flights.js wakeBar): úvodní obrazovka aplikace na ploše zůstane s „Probouzím se…“ – jen když je vidět
   (v prohlížeči ji CSS skryje) a ještě nemizí; jinak null a čekání ukáže plovoucí karta. */
function launchWake() {
  const el = $('#launch'), cs = el && getComputedStyle(el);
  if (!el || el.classList.contains('out') || cs.display === 'none' || cs.visibility === 'hidden') return null;
  el.classList.add('wake'); el.removeAttribute('aria-hidden'); // teď nese stav pro čtečku (role="status" v textu)
  launchInert(true);
  return el;
}
setTimeout(() => launchDone(true), Math.max(2000, 3100 - performance.now()));
/* „Najít lety“ klepnuté během načítání (index.html ho zastavil): po startu hledat, pokud jsme zůstali na Přehledu
   (ne pod sdílenou cestou z odkazu); bez obsluhy (flights.js se nenačetl) by se zase jen zastavilo. */
function earlySearch() {
  const hs = $('#heroSearch');
  if (window.atlasEarlySubmit && hs && hs.onsubmit && activeView === 'dashboard') hs.dispatchEvent(new Event('submit', { cancelable: true }));
  window.atlasEarlySubmit = false;
}
async function boot() {
  try { await start(); } finally {
    document.documentElement.classList.add('booted'); // Přehled je vykreslený – ukázat i sekce pod úvodem (atlas.css)
    launchDone();
    if (window.Lazy) Lazy.soon(); // průvodce, Objevuj a Před cestou, až prohlížeč nemá co dělat (lazy.js)
    earlySearch(); // „Najít lety“ klepnuté během načítání
    setTimeout(whatsNewPop, 1200); // ✨ novinky od minula – až po úvodní animaci
    // kolik otevření je ve vzhledu Letsi (jen se souhlasem); otevření samo počítá server z /api/health (Flights.warm)
    if (window.Count && document.documentElement.dataset.brand === 'letsi') Count.hit('look_letsi');
  }
}
async function start() {
  // obnovená stránka na kroku okna nebo průvodce (okno po obnovení zavřené, cesta kroků zapomenutá): krok přeskočit –
  // Zpět by jinak napoprvé „nic neudělal“
  if (history.state && (history.state.atlasM || history.state.atlasDp || history.state.atlasT)) histBack();
  // ✨ uvítání nováčka si zapamatovat dřív, než sdílená cesta nebo plán z odkazu naplní stav (wnAtStart)
  try { const wn = wnAtStart(localStorage.getItem('atlas_wn'), location.hash); if (wn) localStorage.setItem('atlas_wn', wn); } catch (e) { /* soukromé okno */ }
  sinceStart(); // 🕘 Od minula: dřív, než aplikace uklidí propadlé odložené nabídky
  if (window.Flights) Flights.warm(); // stav serveru souběžně s daty zemí – rychlejší start
  applyTheme(); applyMapStyle(); buildNav(); webFootMonths(); fillSelects(); wireEvents(); renderTips();
  // ✨ Co je nového v postranním panelu (počítač a tablet nemají menu ☰) – pod přepínačem motivu jako O aplikaci
  const tt = $('#themeToggle');
  if (tt && !$('#sideWn')) { tt.insertAdjacentHTML('afterend', '<button type="button" class="theme-toggle side-about" id="sideWn">' + ikona('novinky') + ' Co je nového</button>'); $('#sideWn').onclick = whatsNewOpen; }
  if (window.Entry) {
    // vstupní podmínky (~20 kB gzip) souběžně se startem; po načtení doplnit čipy a otevřený seznam zemí
    Entry.whenReady(() => { paintEntryChips(); if (activeView === 'countries' && $('#cEntry').value) renderCountries(); });
    Entry.load().catch(() => { });
  }
  try {
    initCountries(await (await fetch('data/countries.json')).json());
  } catch (e) {
    toast('Nepodařilo se načíst data zemí', 'err');
  }
  if (window.Flights) await Flights.init();
  refreshStats();
  // průvodce cestou (trip.js) se stahuje až po startu (lazy.js); hned ho potřebuje sdílená cesta z odkazu a Přehled
  // s rozpracovanou nebo právě probíhající cestou – na něj se počká (karty se pak nepřekreslují pod rukama)
  await shortFromHash(); // krátký odkaz (/c/… → #s=) na cestu nebo plán → #trip= / #plan=
  if (window.Lazy && (/^#trip=/.test(location.hash) || tripSoon())) await Lazy.need('trip').catch(() => { });
  const shared = window.Trip && await Trip.importFromHash();
  const plan = !shared && await importPlanFromHash();
  // 📲 přenos z jiného zařízení (#sync=, transfer.js): Přehled hned, náhled přenosu nad ním, až se odkaz přečte
  if (!shared && !plan && window.Transfer && Transfer.fromHash()) return go('dashboard', { noHash: true });
  if (!shared && !plan && (await openOfferFromHash() || await openJedFromHash() || openHledatFromHash() || openWatchFromHash())) return;
  const v = shared ? 'trip' : plan ? 'planner' : location.hash.slice(1);
  if (v === 'now') return showNow(); // zkratka aplikace „Na cestě“
  // obnovená stránka na #trip: jako záložka Cesty (2+ cesty = Moje cesty); sdílená cesta z odkazu rovnou v průvodci
  (shared ? go : tabGo)(isView(v) ? v : 'dashboard', { noHash: true });
}
document.addEventListener('DOMContentLoaded', boot);
