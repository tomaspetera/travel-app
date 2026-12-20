/* ATLAS – 💾 Přenos a záloha: cesty z plánovače, hlídané ceny, 📌 odložené nabídky, domov radaru, navštívené země,
   ⭐ moje cíle a 🙈 skrytá města, odškrtnutí „Před cestou“, můj rozpočet cesty a 🏠 vlastní ceny na letiště jsou jen v localStorage jednoho
   prohlížeče. Záloha je jeden soubor JSON (v telefonu se posílá jako .txt – Chrome sdílí jen některé typy souborů),
   obnova ho sloučí s tím, co v zařízení už je. Nic se neukládá na server. Totéž nese odkaz 📲 Přenést do jiného
   zařízení (transfer.js) – jeho náhled (incoming) nabídne vedle Sloučit i Nahradit (replace, s potvrzením a Vrátit).
   Soubor je cizí vstup (mohl ho poslat kdokoli): parse() z něj postaví nové objekty jen se známými poli – plány přes
   PlanShare.sanitize, cesty z průvodce přes Trip.sanitizeTrip, odložené nabídky přes Pins.clean, zbytek podle pravidel tady. */
(function () {
  const V = 1;
  const MAX_FILE = 5e6;
  const WATCH_CAP = 12; // jako ♡ Hlídat (flights.js)
  const DEST_MAX = 30; // ⭐ Moje cíle a 🙈 Nezajímá mě – v každém seznamu (SearchHelp.DEST_MAX)
  const PINS_MAX = 12; // 📌 odložené nabídky (Pins.MAX)
  const obj = v => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
  const fin = v => typeof v === 'number' && Number.isFinite(v);
  const numOr = (v, lo, hi) => (fin(v) && v >= lo && v <= hi ? v : null);
  const intIn = (v, lo, hi, def) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : def; };
  // převod tam a zpět: Date.parse propustí i 2026-02-31 (= 3. 3.)
  const isYmd = s => { if (typeof s !== 'string' || !/^(19|20|21)\d\d-\d{2}-\d{2}$/.test(s)) return false; const d = new Date(s + 'T00:00:00Z'); return !isNaN(d) && d.toISOString().slice(0, 10) === s; };
  const BAD_KEY = k => k === '__proto__' || k === 'constructor' || k === 'prototype';
  const defTxt = (v, max, multi = false, raw = false) => (typeof v === 'string' || typeof v === 'number'
    ? (raw ? String(v).replace(/[\u202a-\u202e\u2066-\u2069]/g, '') : String(v).replace(/'/g, '’').replace(/[<>"`\u202a-\u202e\u2066-\u2069]/g, '')).replace(/\r\n?/g, '\n').replace(multi ? /[\x00-\x09\x0b-\x1f\x7f]/g : /[\x00-\x1f\x7f]/g, ' ').trim().slice(0, max)
    : '');
  const DEPS = () => ({
    sanitizePlan: window.PlanShare && PlanShare.sanitize,
    sanitizeWizard: window.Trip && Trip.sanitizeTrip,
    txt: (window.PlanShare && PlanShare.txt) || defTxt,
    pins: window.Pins || null,
    coarseGeo: window.coarseGeo, // 📍 Moje poloha na ~1 km jako app.js load (záloha ze starší verze má ~11 m)
  });

  /** Záloha → text JSON. pretrip = odškrtnutí „Před cestou“ (PreTrip.exportDone()), own = 🏠 vlastní ceny na letiště. */
  function pack(S, pretrip = {}, now = Date.now()) {
    return JSON.stringify({
      app: 'atlas', v: V, at: new Date(now).toISOString(),
      data: { trips: S.trips || [], watch: S.watch || [], home: S.home || null, visited: S.visited || [], fav: S.fav || [], mute: S.mute || [], pretrip: pretrip || {}, own: cleanOwn(S.accessOwn), pins: S.pins || [], budget: cleanBudget(S.budget, now, S.trips) },
    });
  }
  /*
   * Štíhlá cesta pro 📲 přenos (odkaz a QR kód nejvýš 2 953 bajtů – celá se nevešla už jedna cesta z průvodce). Vynechá,
   * co druhé zařízení doplní samo, stejně jako odkaz na cestu (#trip=, linkJson v trip.js): program bez popisů, fotek
   * a „dalších míst“ (průvodce je vezme z načtených míst v okolí), trasa bez kandidátů, túra bez geometrie (zůstanou
   * odkazy do map). Co vygeneroval průvodce (gen*) a v plánovači se nezměnilo, jde jen jako 1 – cleanTrip ho doplní
   * z plánu, takže pořád pozná, co uživatel upravil. Soubor zálohy (pack přes text()) zůstává celý.
   */
  const r5 = v => (fin(v) ? Math.round(v * 1e5) / 1e5 : v); // ~1 m, jako linkJson
  const ITEM = ['id', 'name', 'category', 'tripKind', 'visitMin', 'fromPrevKm', 'fromPrevMin', 'transit', 'boat', 'at', 'hoursNote', 'note', 'cc', 'includes', 'reach', 'why'];
  const slimItem = x => (obj(x) ? { ...Object.fromEntries(ITEM.filter(k => x[k] != null && x[k] !== false && x[k] !== '').map(k => [k, x[k]])), lat: r5(x.lat), lon: r5(x.lon) } : x);
  const slimPlan = p => (obj(p) && Array.isArray(p.days) ? { ...p, spare: undefined, days: p.days.map(d => (obj(d) ? { ...d, items: Array.isArray(d.items) ? d.items.map(slimItem) : d.items, ...(obj(d.hike) ? { hike: { ...d.hike, geometry: undefined } } : {}) } : d)) } : p);
  function slimWiz(w) {
    if (!obj(w)) return w;
    const o = { ...w };
    if ('plan' in w) o.plan = slimPlan(w.plan);
    if (obj(w.route)) o.route = { ...w.route, candidates: undefined, bases: Array.isArray(w.route.bases) ? w.route.bases.map(b => (obj(b) ? { ...b, plan: slimPlan(b.plan) } : b)) : w.route.bases };
    return o;
  }
  function slimTrip(t) {
    if (!obj(t)) return t;
    const o = { ...t };
    if (obj(t.wizard)) o.wizard = slimWiz(t.wizard);
    for (const [k, g] of [['name', 'genName'], ['notes', 'genNotes'], ['budget', 'genBudget']]) if (t[g] != null && t[g] === t[k]) o[g] = 1;
    if (obj(t.genDays) && stable(t.genDays) === stable(t.days || {})) o.genDays = 1;
    if (Array.isArray(t.genChecklist) && Array.isArray(t.checklist) && stable(t.genChecklist) === stable(t.checklist.map(x => (obj(x) ? x.t : x)))) o.genChecklist = 1;
    return o;
  }
  /** Přenos (📲 odkaz, QR kód) → text JSON jako pack, jen cesty štíhle (slimTrip). */
  const packSlim = (S, pretrip = {}, now = Date.now()) => pack({ ...S, trips: (S.trips || []).map(slimTrip) }, pretrip, now);
  // 🏠 Moje cena na letiště: { IATA: celé Kč 0–5 000 na osobu jedním směrem }, nejvýš 12 letišť (stejně jako
  // SearchHelp.ownClean a server – access.js normalizeOwn); neplatné položky pryč.
  const OWN_MAX = 12, OWN_MAX_CZK = 5000;
  function cleanOwn(v) {
    const o = {};
    if (!obj(v)) return o;
    for (const [k, c] of Object.entries(v).slice(0, 60)) {
      if (Object.keys(o).length >= OWN_MAX) break;
      if (/^[A-Z]{3}$/.test(k) && Number.isInteger(c) && c >= 0 && c <= OWN_MAX_CZK) o[k] = c;
    }
    return o;
  }
  // Můj rozpočet cesty ze Shrnutí průvodce (Trip.budgets – localStorage atlas_budget, { klíč cíl a den: { czk, at } }):
  // bez něj by ho po obnově Shrnutí neukázalo a uložení cesty by rozpočet v Mých cestách přepsalo cenou cesty.
  // Jen celé Kč 1 – 100 mil., klíč do 80 znaků, nejvýš BUDGET_MAX nejnovějších (jako BUDGET_KEEP v trip.js) a k nim
  // rozpočty cest z trips (Trip.budgetKept jako setBudget) – jinak by je záloha i sloučení smazaly a uložení cesty
  // by v Mých cestách přepsalo rozpočet cenou cesty.
  const BUDGET_MAX = 20, BUDGET_MAX_CZK = 1e8;
  const keptOf = trips => (window.Trip && window.Trip.budgetKept ? window.Trip.budgetKept(trips) : () => false);
  function cleanBudget(v, now = Date.now(), trips = []) {
    if (!obj(v)) return {};
    const kept = keptOf(trips);
    let n = 0;
    const e = Object.entries(v).slice(0, 100)
      .filter(([k, x]) => !BAD_KEY(k) && /^[^\x00-\x1f\x7f]{1,80}$/.test(k) && obj(x) && Number.isInteger(x.czk) && x.czk > 0 && x.czk <= BUDGET_MAX_CZK)
      .map(([k, x]) => [k, { czk: x.czk, at: fin(x.at) && x.at > 0 ? Math.min(x.at, now) : 0 }]);
    return Object.fromEntries(e.sort((a, b) => b[1].at - a[1].at).filter(([k]) => kept(k) || n++ < BUDGET_MAX));
  }
  // Rozpočty ze zálohy k těm v zařízení: Sloučit částku, která tu už je, nepřepíše, Nahradit (replace) ano; nové
  // přibudou a zůstane BUDGET_MAX nejnovějších jako u setBudget v trip.js (plné zařízení by jinak novější ze zálohy
  // tiše zahodilo), rozpočty cest z trips (cesty po sloučení) navíc. Rozpočty zařízení se nečistí: #myBudget nemá
  // horní mez a částku nad limit zálohy by obnova smazala.
  function budgetMerge(mine, inc, { replace = false, trips = [] } = {}) {
    const o = obj(mine) ? { ...mine } : {};
    const at = k => (obj(o[k]) && fin(o[k].at) ? o[k].at : 0);
    const kept = keptOf(trips);
    let n = 0;
    // Nahradit přepíše částku, ale ne stáří: starší čas ze zálohy by přepsaný rozpočet u plného zařízení vyřadil úplně
    for (const [k, x] of Object.entries(cleanBudget(inc, Date.now(), trips))) if (!Object.hasOwn(o, k)) o[k] = x; else if (replace) o[k] = { ...x, at: Math.max(at(k), x.at) };
    return Object.fromEntries(Object.keys(o).sort((a, b) => at(b) - at(a)).filter(k => kept(k) || n++ < BUDGET_MAX).map(k => [k, o[k]]));
  }
  // kolik rozpočtů ze zálohy po sloučení opravdu přibude (u plného zařízení jen ty novější a rozpočty cest z trips)
  const budgetNew = (mine, inc, trips) => { const m = obj(mine) ? mine : {}; return Object.keys(budgetMerge(m, inc, { trips })).filter(k => !Object.hasOwn(m, k)).length; };

  /* ---------- pročištění cizího vstupu ---------- */
  const PLACE_ID = /^(ap|metro|geo|cc|ct|rg):[^<>"'`\n]{1,110}$/;
  function place(p, txt) {
    if (!obj(p) || typeof p.id !== 'string' || !PLACE_ID.test(p.id)) return null;
    const o = { id: p.id, label: txt(p.label, 80) || p.id.slice(p.id.indexOf(':') + 1, 60), flag: txt(p.flag, 8) };
    if (p.type) o.type = txt(p.type, 20);
    if (typeof p.iata === 'string' && /^[A-Z0-9]{3}$/.test(p.iata)) o.iata = p.iata;
    if (typeof p.cc === 'string' && /^[A-Z]{2}$/.test(p.cc)) o.cc = p.cc;
    if (p.en) o.en = txt(p.en, 80);
    if (p.sub) o.sub = txt(p.sub, 160);
    if (numOr(p.lat, -90, 90) != null && numOr(p.lon, -180, 180) != null) { o.lat = p.lat; o.lon = p.lon; }
    return o;
  }
  const places = (v, max, txt) => (Array.isArray(v) ? v.slice(0, max).map(p => place(p, txt)).filter(Boolean) : []);
  // ⭐ / 🙈 město jako skupina výsledků (metro:LON, ap:OPO) – klíč z id, každé jen jednou (ani v druhém seznamu: skip)
  function dests(v, txt, skip = new Set()) {
    const out = [], seen = new Set(skip);
    for (const d of Array.isArray(v) ? v.slice(0, 100) : []) {
      const m = obj(d) && typeof d.id === 'string' ? /^(?:metro|ap):([A-Z0-9]{3})$/.exec(d.id) : null;
      if (!m || seen.has(m[1])) continue;
      seen.add(m[1]);
      out.push({ id: d.id, key: m[1], label: txt(d.label, 80) || m[1], cc: typeof d.cc === 'string' && /^[A-Z]{2}$/.test(d.cc) ? d.cc : '' });
      if (out.length >= DEST_MAX) break;
    }
    return out;
  }

  // Volby formuláře jen ze známých hodnot – neznámá by formulář rozbila (žádné tlačítko .on), nechá se výchozí.
  const ENUM = { trip: ['return', 'oneway', 'multi'], dateMode: ['flex', 'exact'], len: ['weekend', 'long', 'week', '2weeks', 'custom', 'holiday'], groundMode: ['transit', 'car'], carFuel: ['diesel', 'petrol', 'ev'], bags: ['none', 'cabin', 'checked'] };
  // děti 2–11 let a miminka do 2 let (sedadel nejvýš 9, miminko na dospělého – dohlídá SearchHelp.paxOf při načtení)
  const NUM = { radius: [0, 500], nMin: [0, 60], nMax: [0, 60], adults: [1, 9], children: [0, 8], infants: [0, 9], xFlex: [0, 3], minTemp: [0, 40], kmRate: [0, 5] };
  const DATE = ['dFrom', 'dTo', 'xOut', 'xBack'];
  const FUELS = ['diesel', 'petrol', 'ev'];
  // 📅 klouzavý termín hlídání (Alerts.rollForm): celá čísla off 0–60 a span 7–180, nebo lw jen 'next' (eve: false = bez
  // „v předvečer od 16:00“) – jinak pryč (pevný termín)
  const cleanRoll = v => (!obj(v) ? null : v.lw === 'next' ? { lw: 'next', ...(v.eve === false ? { eve: false } : {}) }
    : v.lw == null && Number.isInteger(v.off) && v.off >= 0 && v.off <= 60 && Number.isInteger(v.span) && v.span >= 7 && v.span <= 180 ? { off: v.off, span: v.span } : null);
  /** Formulář hledání u hlídané ceny: místa, lety, dny, časy, volby a čísla ověřené, ostatní klíče jen jako jednoduché hodnoty. */
  function cleanForm(f, txt) {
    if (!obj(f)) return null;
    const o = {};
    for (const [k, v] of Object.entries(f).slice(0, 80)) {
      if (BAD_KEY(k) || !/^[a-zA-Z][a-zA-Z0-9]{0,24}$/.test(k)) continue;
      if (Object.hasOwn(ENUM, k)) { if (ENUM[k].includes(v)) o[k] = v; }
      else if (Object.hasOwn(NUM, k)) { if (fin(v)) o[k] = Math.min(NUM[k][1], Math.max(NUM[k][0], v)); }
      else if (DATE.includes(k)) { if (isYmd(v)) o[k] = v; }
      else if (k === 'carCons' || k === 'carPrice') { if (obj(v)) o[k] = Object.fromEntries(FUELS.map(x => [x, fin(v[x]) && v[x] > 0 && v[x] < 1000 ? v[x] : null])); }
      else if (k === 'from' || k === 'to') o[k] = places(v, 10, txt);
      else if (k === 'legs') o.legs = Array.isArray(v) ? v.slice(0, 4).map(l => (obj(l) && isYmd(l.date) ? { from: places(l.from, 5, txt), to: places(l.to, 5, txt), date: l.date, flex: intIn(l.flex, 0, 3, 0) } : null)).filter(Boolean) : [];
      else if (k === 'outDays' || k === 'backDays') o[k] = Array.isArray(v) ? [...new Set(v.filter(d => Number.isInteger(d) && d >= 0 && d <= 6))] : [];
      else if (k === 'exclude') o.exclude = Array.isArray(v) ? v.filter(x => typeof x === 'string' && /^[A-Z0-9]{3}$/.test(x)).slice(0, 40) : [];
      else if (k === 'depAfter') o.depAfter = obj(v) && isYmd(v.date) && typeof v.time === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v.time) ? { date: v.date, time: v.time } : null;
      else if (k === 'roll') { const r = cleanRoll(v); if (r) o.roll = r; }
      else if (typeof v === 'string') o[k] = txt(v, 40);
      else if (fin(v) || typeof v === 'boolean' || v === null) o[k] = v;
    }
    return o.from && o.from.length ? o : null;
  }
  function cleanWatch(w, txt) {
    if (!obj(w) || typeof w.id !== 'string' || !/^[\w-]{1,40}$/.test(w.id)) return null;
    const form = cleanForm(w.form, txt);
    if (!form) return null;
    let best = null;
    if (obj(w.best) && fin(w.best.czk) && w.best.czk > 0) {
      best = { czk: w.best.czk, desc: txt(w.best.desc, 300) };
      for (const [k, v] of Object.entries(w.best).slice(0, 30)) {
        if (k in best || BAD_KEY(k) || !/^[a-zA-Z][a-zA-Z0-9]{0,24}$/.test(k)) continue;
        if (typeof v === 'string') best[k] = txt(v, 300); else if (fin(v) || typeof v === 'boolean' || v === null) best[k] = v;
      }
    }
    const o = {
      id: w.id, label: txt(w.label, 200), sub: txt(w.sub, 200), form, best,
      // own: 1 = od tohoto bodu cena s jinou 🏠 vlastní cenou na letiště (Alerts.epoch)
      history: Array.isArray(w.history) ? w.history.slice(-60).filter(h => obj(h) && fin(h.at) && fin(h.czk) && h.czk > 0).map(h => ({ at: h.at, czk: h.czk, ...(h.own === 1 ? { own: 1 } : {}) })) : [],
    };
    for (const k of ['checked', 'tried', 'base', 'low', 'seen', 'target', 'notified']) o[k] = fin(w[k]) ? w[k] : null;
    // otisk 🏠 vlastních cen v ceně hlídání („BRQ:0,VIE:350“, SearchHelp.ownPrint; Alerts.rebaseWhy)
    if (typeof w.own === 'string' && /^([A-Z]{3}:\d{1,4}(,[A-Z]{3}:\d{1,4}){0,39})?$/.test(w.own)) o.own = w.own;
    if (fin(w.rebAt)) o.rebAt = w.rebAt;
    if (['own', 'unmute', 'mute', 'price', 'term'].includes(w.rebWhy)) o.rebWhy = w.rebWhy;
    if (w.rebNext === 'term') o.rebNext = 'term';
    // pv 2 = cena jen za letenku (Alerts.PV); bez něj se hlídání při příští kontrole přepočítá jako ze starší verze
    if (w.pv === 2) o.pv = 2;
    return o;
  }
  // druh výsledku z Objevuj (city, bike, hike, train, day-car, loop-transit…) → řádky dnů, které tam uložil
  const EX_KEY = /^[a-z]{2,10}(-[a-z]{2,10})?$/;
  function cleanExplore(e, plan, d) {
    if (!obj(e)) return null;
    const o = {};
    for (const [k, v] of Object.entries(e).slice(0, 12)) {
      if (!EX_KEY.test(k)) continue;
      o[k] = d.sanitizePlan({ start: plan.start, end: plan.end, days: v }, LIM).days;
    }
    return Object.keys(o).length ? o : null;
  }
  // Vlastní záloha nese plán celý – delší limity než sdílený odkaz (poznámky, aktivity, „Sbaleno“).
  // raw: texty beze změn (uvozovky, < >) – plánovač vše vypisuje přes esc(); days: všechny dny, které plánovač
  // zobrazí (dateRange v app.js, nejvýš 367)
  const LIM = { act: 1000, acts: 100, ck: 300, ckLen: 300, notes: 20000, days: 367, raw: true };
  const VER_RE = /^[a-z0-9]{1,13}$/; // otisk verze sdíleného plánu (PlanShare.verOf)
  const PID = /^[a-z0-9]{6,24}$/;
  // 🔖 Rezervace u cesty (okno cesty v app.js): kódy letenek, potvrzení hotelu… – jen v zařízení a v záloze, do odkazů
  // nikdy (PlanShare.json zná jen pole plánu). Nejvýš REFS_MAX řádků { co, kod, pozn }, texty jednořádkové a zkrácené.
  const REFS_MAX = 6, REF_LEN = { co: 40, kod: 40, pozn: 120 };
  function cleanRefs(v, txt = defTxt) {
    return (Array.isArray(v) ? v.slice(0, 30) : []).filter(obj)
      .map(r => ({ co: txt(r.co, REF_LEN.co, false, true), kod: txt(r.kod, REF_LEN.kod, false, true), pozn: txt(r.pozn, REF_LEN.pozn, false, true) }))
      .filter(r => r.co || r.kod).slice(0, REFS_MAX);
  }
  // Sloučení rezervací: k těm v zařízení přibudou chybějící ze zálohy (stejné co + kód = tatáž), nic se nesmaže.
  const refKey = r => `${r.co}\n${r.kod}`.toLowerCase();
  const addRefs = (mine, inc) => { const a = mine || [], have = new Set(a.map(refKey)); return [...a, ...(inc || []).filter(r => !have.has(refKey(r)))].slice(0, REFS_MAX); };
  /** Cesta z průvodce: pročištěná Trip.sanitizeTrip + odškrtnuté rezervace (jen klíče ve známém tvaru, hodnota true). */
  function cleanWiz(w, d) {
    if (!obj(w) || !obj(w.flight) || !obj(w.flight.out) || !d.sanitizeWizard) return null;
    try {
      const t = d.sanitizeWizard(JSON.parse(JSON.stringify(w)));
      if (!t) return null;
      const booked = {};
      if (obj(w.booked)) for (const [k, v] of Object.entries(w.booked).slice(0, 300)) if (v === true && /^[\w:.,-]{1,140}$/.test(k) && !BAD_KEY(k)) booked[k] = true;
      return { ...t, booked };
    } catch (e) { return null; } // cesta zůstane v plánovači, jen bez „Otevřít v průvodci“
  }
  function cleanTrip(raw, d) {
    let plan;
    try { plan = d.sanitizePlan(raw, LIM); } catch (e) { return null; }
    const t = { ...plan };
    if (fin(raw.tripId) && raw.tripId > 0 && raw.tripId < 1e13) t.tripId = raw.tripId;
    if (typeof raw.pid === 'string' && PID.test(raw.pid)) t.pid = raw.pid;
    // cena cesty z průvodce při uložení (trip.js saveToPlanner) – karta v Mých cestách ji ukáže vedle „Můj rozpočet“
    // (app.js tripMoney); bez ní by po obnově či přenosu zbyl jen rozpočet, který vypadá jako cena
    const tot = numOr(raw.totalCzk, 0, 1e8);
    if (tot != null) t.totalCzk = Math.round(tot);
    const w = cleanWiz(raw.wizard, d);
    if (w) t.wizard = w;
    // co vygeneroval průvodce: stejně jako plán (beze změn textu), ať se pozná, co uživatel v plánovači upravil
    // 1 = beze změny proti plánu (štíhlý přenos, slimTrip) – doplní se z už pročištěného plánu
    if (raw.genName === 1) t.genName = plan.name; else if (raw.genName != null) t.genName = d.txt(raw.genName, 120, false, true);
    if (raw.genBudget === 1) t.genBudget = plan.budget; else if (raw.genBudget != null) t.genBudget = d.txt(raw.genBudget, 20);
    if (raw.genNotes === 1) t.genNotes = plan.notes; else if (raw.genNotes != null) t.genNotes = d.txt(raw.genNotes, LIM.notes, true, true);
    if (raw.genDays === 1) t.genDays = JSON.parse(JSON.stringify(plan.days));
    else if (obj(raw.genDays)) t.genDays = d.sanitizePlan({ start: plan.start, end: plan.end, days: raw.genDays }, LIM).days;
    if (raw.genChecklist === 1) t.genChecklist = plan.checklist.map(x => x.t);
    else if (Array.isArray(raw.genChecklist)) t.genChecklist = raw.genChecklist.slice(0, LIM.ck).map(x => d.txt(x, LIM.ckLen, false, true)).filter(Boolean);
    const ex = cleanExplore(raw.explore, plan, d);
    if (ex) t.explore = ex;
    // druh výsledku, ze kterého cesta vznikla, a jeho poznámky (odkazy na trasu) – bez nich by „Jiná trasa“ po obnově
    // nechala v poznámkách i odkazy na starou trasu a název by se už neměnil s trasou (places.js mergeInto)
    if (typeof raw.src === 'string' && EX_KEY.test(raw.src)) t.src = raw.src;
    if (obj(raw.exploreNotes)) {
      const en = Object.entries(raw.exploreNotes).slice(0, 12).filter(([k, v]) => EX_KEY.test(k) && typeof v === 'string');
      if (en.length) t.exploreNotes = Object.fromEntries(en.map(([k, v]) => [k, d.txt(v, LIM.notes, true, true)]));
    }
    const refs = cleanRefs(raw.refs, d.txt);
    if (refs.length) t.refs = refs;
    // záznam naposledy vyměněné verze sdíleného plánu (PlanShare.snapOf): bez něj by další aktualizace od kamaráda
    // po obnově ze zálohy nepoznala, co kamarád smazal (dřívější tvar s days se převede)
    // (aktivity i opakované – „Pláž“ dva dny jsou dvě; dřív se slily do jedné a smazaná se po obnově vrátila)
    const snapClean = sn => {
      const list = Array.isArray(sn.acts) ? sn.acts : obj(sn.days) ? Object.values(sn.days).filter(Array.isArray).flat() : [];
      return { acts: list.slice(0, 600).map(x => d.txt(x, LIM.act, false, true)).filter(Boolean), notes: d.txt(sn.notes, LIM.notes, true, true) };
    };
    if (obj(raw.sharedSnap)) t.sharedSnap = snapClean(raw.sharedSnap);
    // odeslané verze pod otiskem (nejvýš 5) a otisk naposledy přijaté – párování verzí při střídavých úpravách
    if (obj(raw.sentSnaps)) {
      const e = Object.entries(raw.sentSnaps).filter(([k, v]) => VER_RE.test(k) && obj(v)).slice(-5);
      // (base = otisk kamarádovy verze, kterou jsem při odeslání měl – PlanShare.merge podle něj pozná, jestli ji obsahovala)
      if (e.length) t.sentSnaps = Object.fromEntries(e.map(([k, v]) => [k, { ...snapClean(v), ...(typeof v.base === 'string' && VER_RE.test(v.base) ? { base: v.base } : {}) }]));
    }
    if (typeof raw.gotVer === 'string' && VER_RE.test(raw.gotVer)) t.gotVer = raw.gotVer;
    return t;
  }
  function cleanHome(h, txt) {
    if (!obj(h)) return null;
    const from = places(h.from, 5, txt);
    return from.length ? { from, radius: intIn(h.radius, 0, 500, 200), adults: intIn(h.adults, 1, 9, 2) } : null;
  }
  function cleanPretrip(p) {
    const o = {};
    if (!obj(p)) return o;
    for (const [k, v] of Object.entries(p).slice(0, 30)) {
      if (BAD_KEY(k) || !/^[\w:.-]{1,80}$/.test(k) || !obj(v) || !obj(v.d)) continue;
      const ids = {};
      for (const id of Object.keys(v.d).slice(0, 200)) if (!BAD_KEY(id) && /^[\w:.-]{1,40}$/.test(id)) ids[id] = 1;
      o[k] = { d: ids, at: fin(v.at) ? v.at : 0 };
    }
    return o;
  }

  /** Text souboru → pročištěná data zálohy; jinak chyba s českou hláškou. */
  function parse(text, deps = DEPS()) {
    const d = { txt: defTxt, ...deps };
    let raw;
    try { raw = JSON.parse(text); } catch (e) { throw new Error('Tohle není záloha Letsi (soubor není čitelný)'); }
    if (!obj(raw) || raw.app !== 'atlas' || !obj(raw.data)) throw new Error('Tohle není záloha Letsi');
    if (raw.v !== V) throw new Error(fin(raw.v) && raw.v > V ? 'Záloha je z novější verze Letsi – aktualizuj aplikaci' : 'Tohle není záloha Letsi');
    const x = raw.data;
    const at = typeof raw.at === 'string' && !isNaN(Date.parse(raw.at)) ? Date.parse(raw.at) : null;
    const fav = dests(x.fav, d.txt); // město v obou seznamech zůstane ⭐
    const geo = o => (o ? { ...o, from: o.from.map(d.coarseGeo || (p => p)) } : o); // domov a hlídání vždy mají from
    const trips = Array.isArray(x.trips) ? x.trips.slice(0, 300).filter(obj).map(t => cleanTrip(t, d)).filter(Boolean) : [];
    return {
      at,
      trips,
      watch: Array.isArray(x.watch) ? x.watch.slice(0, 30).map(w => cleanWatch(w, d.txt)).filter(Boolean).map(w => ({ ...w, form: geo(w.form) })) : [],
      home: geo(cleanHome(x.home, d.txt)),
      visited: Array.isArray(x.visited) ? [...new Set(x.visited.filter(c => typeof c === 'string' && /^[A-Z]{2}$/.test(c)))].slice(0, 260) : [],
      fav, mute: dests(x.mute, d.txt, new Set(fav.map(f => f.key))),
      pretrip: cleanPretrip(x.pretrip),
      own: cleanOwn(x.own),
      // 📌 odložené nabídky: s odletem v minulosti ne (starší záloha pole nemá)
      pins: d.pins ? d.pins.clean(x.pins, { today: d.today || ymd(), now: Date.now() }) : [],
      budget: cleanBudget(x.budget, Date.now(), trips), // starší záloha pole nemá
    };
  }
  // Vlastní ceny ze zálohy: přibudou letiště, která v zařízení nemají cenu (do 12); cena v zařízení se nepřepíše.
  const ownAdd = (mine, inc) => { const o = { ...(mine || {}) }; for (const [k, c] of Object.entries(inc || {})) if (!Object.hasOwn(o, k) && Object.keys(o).length < OWN_MAX) o[k] = c; return o; };

  /* ---------- sloučení ---------- */
  // JSON s klíči objektů v abecedním pořadí – porovnání nezávisí na pořadí polí
  const stable = v => (Array.isArray(v) ? `[${v.map(stable).join(',')}]` : obj(v) ? `{${Object.keys(v).sort().filter(k => v[k] !== undefined).map(k => JSON.stringify(k) + ':' + stable(v[k])).join(',')}}` : JSON.stringify(v === undefined ? null : v));
  const planOf = (t, d) => { try { return d.sanitizePlan(t, LIM); } catch (e) { return null; } };
  // Stejný plán (bez „Sbaleno“) – jako import sdíleného plánu; cesty bez tripId i pid se poznají jen takhle.
  // bez sid: cesta, kterou mezitím sdílela (dostala sid), je pořád tatáž
  const planKey = (t, d) => { const p = planOf(t, d); if (!p) return '?'; const { checklist, sid, ...rest } = p; return stable(rest); };
  // Podpis pro „změněná“: plán i se „Sbaleno“ a cesta z průvodce – obojí po stejném pročištění na obou stranách.
  // Bez id položek „Sbaleno“ (spojení s průvodcem doplní id i starší cestě) – jinak by starší záloha hlásila cestu jako změněnou.
  const tripSig = (t, d) => {
    const p = planOf(t, d);
    if (p && Array.isArray(p.checklist)) p.checklist = p.checklist.map(({ id, ...x }) => x);
    if (p) delete p.sid; // sdílením se cesta nezmění (sid dostane až při sdílení – starší záloha ho nemá)
    // průvodce štíhle (slimWiz): cesta ze 📲 přenosu bez popisů programu je pořád tatáž jako ta celá v zařízení
    return stable([p, t.wizard ? slimWiz(cleanWiz(t.wizard, d)) : null]);
  };

  /**
   * Která cesta ze zálohy je která v zařízení: stejné tripId (z průvodce), stejné pid (planner id ze zálohy), jinak stejný
   * plán – každá cesta v zařízení se takhle spáruje nejvýš jednou. Stejná cesta v záloze podruhé = 'dup' (přeskočí se).
   * → [{ t, st: 'add' | 'same' | 'changed' | 'dup', i (index v zařízení u same/changed) }]
   */
  function match(cur, inc, d) {
    const ids = new Map(), pids = new Map(), byPlan = new Map(), used = new Set();
    const n = (cur.trips || []).length;
    const reg = (t, i) => {
      if (t.tripId) ids.set(t.tripId, i);
      if (t.pid) pids.set(t.pid, i);
      const k = planKey(t, d);
      byPlan.set(k, [...(byPlan.get(k) || []), i]);
    };
    (cur.trips || []).forEach(reg);
    let next = n;
    return inc.trips.map(t => {
      let i = t.tripId && ids.has(t.tripId) ? ids.get(t.tripId) : t.pid && pids.has(t.pid) ? pids.get(t.pid) : null;
      if (i == null) { i = (byPlan.get(planKey(t, d)) || []).find(j => !used.has(j)); if (i != null) used.add(i); }
      if (i == null) { reg(t, next++); return { t, st: 'add' }; }
      if (i >= n) return { t, st: 'dup' };
      return { t, st: tripSig(cur.trips[i], d) === tripSig(t, d) ? 'same' : 'changed', i };
    });
  }

  /**
   * ⭐ / 🙈 ze zálohy: přibudou města, která tu nejsou v žádném seznamu (volba v zařízení má přednost), nejvýš DEST_MAX
   * v každém → { fav, mute, add: { fav, mute }, over (nevešlo se) }.
   */
  function mergeDests(cur, inc) {
    const fav = (cur.fav || []).filter(obj), mute = (cur.mute || []).filter(obj), have = new Set([...fav, ...mute].map(x => x.key));
    const add = { fav: 0, mute: 0 };
    let over = 0;
    for (const [k, list] of [['fav', fav], ['mute', mute]]) {
      for (const x of inc[k] || []) {
        if (have.has(x.key)) continue;
        if (list.length >= DEST_MAX) { over++; continue; }
        have.add(x.key); list.push(x); add[k]++;
      }
    }
    return { fav, mute, add, over };
  }

  /** sid / záznamy sdíleného plánu, které záloha má a cesta v zařízení ne → co doplnit, jinak null. */
  const shareFill = (old, t) => {
    const o = {};
    for (const k of ['sid', 'sharedSnap', 'sentSnaps', 'gotVer']) if (!old[k] && t[k]) o[k] = t[k];
    // otisk přijaté verze jen s jejím záznamem – k záznamu ze zařízení (třeba vlastní odeslané verze) by nepatřil
    if (o.gotVer && t.sharedSnap) o.sharedSnap = t.sharedSnap;
    return Object.keys(o).length ? o : null;
  };
  /** Co by obnova přidala: nové / změněné / stejné cesty, nové hlídání, nové země, domov, ⭐ / 🙈 města, nová odškrtnutí. */
  function diff(cur, inc, { watchKey = w => w.id, deps = DEPS() } = {}) {
    const d = { txt: defTxt, ...deps };
    const trips = { add: 0, same: 0, changed: 0 };
    let refs = 0, share = 0; // cesty, kterým přibudou 🔖 kódy rezervací / propojení se sdíleným plánem
    for (const m of match(cur, inc, d)) {
      trips[m.st === 'dup' ? 'same' : m.st]++;
      if (m.i != null && addRefs(cur.trips[m.i].refs, m.t.refs).length > (cur.trips[m.i].refs || []).length) refs++;
      if (m.i != null && m.st !== 'dup' && shareFill(cur.trips[m.i], m.t)) share++;
    }
    const wk = new Set((cur.watch || []).map(watchKey)), wid = new Set((cur.watch || []).map(w => w.id));
    const fresh = [];
    for (const w of inc.watch) { const k = watchKey(w); if (wk.has(k) || wid.has(w.id)) continue; wk.add(k); wid.add(w.id); fresh.push(w); }
    const room = Math.max(0, WATCH_CAP - (cur.watch || []).length);
    const vis = new Set(cur.visited || []);
    const homeSame = !inc.home || JSON.stringify(cur.home && cur.home.from && cur.home.from.map(p => p.id)) === JSON.stringify(inc.home.from.map(p => p.id)) && cur.home.radius === inc.home.radius;
    // „Před cestou“: jen cesty, kde by přibylo aspoň jedno odškrtnutí
    const pt = cur.pretrip || {};
    const pretrip = Object.entries(inc.pretrip || {}).filter(([k, v]) => Object.keys(v.d).some(id => !(obj(pt[k]) && obj(pt[k].d) && pt[k].d[id]))).length;
    const mineOwn = cleanOwn(cur.own), withOwn = ownAdd(mineOwn, inc.own);
    const ds = mergeDests(cur, inc), pm = pinsMerge(cur, inc, d);
    return {
      trips,
      budget: budgetNew(cur.budget, inc.budget, [...(cur.trips || []), ...inc.trips]), // nové rozpočty cest
      watch: { add: Math.min(fresh.length, room), same: inc.watch.length - fresh.length, over: Math.max(0, fresh.length - room) },
      visited: { add: inc.visited.filter(c => !vis.has(c)).length },
      home: { take: Boolean(inc.home) && !cur.home, differs: Boolean(inc.home && cur.home) && !homeSame },
      dests: { ...ds.add, over: ds.over },
      // 📌 nové, s novější cenou (nahradí tu v zařízení), už máš, nevešly se (nejvýš 12)
      pins: { add: pm.add, newer: pm.newer, same: pm.same, over: pm.over },
      pretrip, refs, share,
      // 🏠 vlastní ceny: nová letiště, ta, kde má zařízení jinou cenu (zůstane ta ze zařízení), stejná a nová, která se
      // nevešla (nejvýš 12 letišť)
      own: (() => {
        const ks = Object.keys(inc.own || {}), add = Object.keys(withOwn).length - Object.keys(mineOwn).length, have = ks.filter(k => Object.hasOwn(mineOwn, k));
        return { add, differs: have.filter(k => mineOwn[k] !== inc.own[k]).length, same: have.filter(k => mineOwn[k] === inc.own[k]).length, over: ks.length - have.length - add };
      })(),
    };
  }

  // Přepsaná cesta: odškrtnutí „Sbaleno“ z obou zařízení zůstanou a vlastní položky ze zařízení se neztratí.
  // Id položky (spojení s „Co zařídit a co sbalit“ průvodce) zůstane i ze zařízení, když ho příchozí položka nemá.
  function keepChecks(inc, old) {
    const was = new Map((old.checklist || []).map(x => [x.t, x]));
    const have = new Set((inc.checklist || []).map(x => x.t));
    return [...(inc.checklist || []).map(x => {
      const o = was.get(x.t);
      return { ...x, done: x.done || (o && o.done === true) || false, ...(!x.id && o && o.id ? { id: o.id } : {}) };
    }), ...(old.checklist || []).filter(x => !have.has(x.t))];
  }

  /** Nové seznamy po sloučení (vstupní pole nemění). Změněné cesty nahradí jen s overwrite, domov jen s takeHome. */
  function merge(cur, inc, { watchKey = w => w.id, overwrite = false, takeHome = false, deps = DEPS() } = {}) {
    const d = { txt: defTxt, ...deps };
    const trips = (cur.trips || []).slice();
    for (const m of match(cur, inc, d)) {
      if (m.st === 'add') trips.push(m.t);
      else if (m.st === 'dup') continue;
      else {
        const old = trips[m.i];
        // 🔖 kódy rezervací z obou stran (i u stejné cesty – na rezervacích plán nezávisí)
        const refs = m.st === 'changed' && overwrite ? addRefs(m.t.refs, old.refs) : addRefs(old.refs, m.t.refs);
        // sid a záznam sdíleného plánu ze zařízení, když je záloha nemá (jinak by se kamarádova další verze nespárovala)
        if (m.st === 'changed' && overwrite) trips[m.i] = { ...m.t, ...(old.tripId ? { tripId: old.tripId } : {}), ...(old.pid ? { pid: old.pid } : {}), checklist: keepChecks(m.t, old), ...(refs.length ? { refs } : {}),
          ...shareFill(m.t, old) };
        else {
          // stejná cesta poznaná podle plánu: převzít pid ze zálohy, ať se příště pozná i po úpravě
          if (!old.pid && !old.tripId && m.t.pid) trips[m.i] = { ...old, pid: m.t.pid };
          if (refs.length > (old.refs || []).length) trips[m.i] = { ...trips[m.i], refs };
          // sdílená cesta: sid a záznam vyměněné verze ze zálohy, když je zařízení nemá (jinak se kamarádova další verze
          // spáruje jen podle názvu a smazané aktivity se vrátí)
          const sh = shareFill(trips[m.i], m.t);
          if (sh) trips[m.i] = { ...trips[m.i], ...sh };
        }
      }
    }
    const watch = (cur.watch || []).slice();
    const wk = new Set(watch.map(watchKey)), wid = new Set(watch.map(w => w.id));
    for (const w of inc.watch) {
      if (watch.length >= WATCH_CAP) break;
      const k = watchKey(w);
      if (wk.has(k) || wid.has(w.id)) continue;
      wk.add(k); wid.add(w.id); watch.push(w);
    }
    const visited = [...new Set([...(cur.visited || []), ...inc.visited])];
    const home = cur.home ? (takeHome && inc.home ? inc.home : cur.home) : inc.home || null;
    const { fav, mute } = mergeDests(cur, inc);
    return { trips, watch, home, visited, fav, mute, own: ownAdd(cleanOwn(cur.own), inc.own), pins: pinsMerge(cur, inc, d).list };
  }
  // 📌 odložené nabídky ze zálohy (Pins.merge) – bez Pins zůstanou ty v zařízení
  const pinsMerge = (cur, inc, d) => (d.pins ? d.pins.merge(cur.pins, inc.pins, { today: d.today || ymd() }) : { list: cur.pins || [], add: 0, newer: 0, same: 0, over: 0 });

  /** Cestám bez tripId (nová cesta, víc měst, Objevuj, sdílený plán) dá stálé pid – po úpravě se v záloze pozná. */
  function ensurePids(trips, seed = Date.now()) {
    let n = 0;
    for (const t of trips || []) if (obj(t) && !t.tripId && !(typeof t.pid === 'string' && PID.test(t.pid))) { t.pid = (seed + n).toString(36) + Math.random().toString(36).slice(2, 7).padEnd(5, '0'); n++; }
    return n;
  }

  /* ---------- 📲 přenos odkazem (transfer.js): počty, nahrazení ---------- */
  /** Kolik čeho data nesou – pročištěná záloha i stav zařízení (current) mají stejné klíče. */
  function counts(x) {
    const n = v => (Array.isArray(v) ? v.length : 0);
    return { trips: n(x.trips), watch: n(x.watch), pins: n(x.pins), fav: n(x.fav), mute: n(x.mute), visited: n(x.visited), home: Boolean(x.home && Array.isArray(x.home.from) && x.home.from.length), own: obj(x.own) ? Object.keys(x.own).length : 0 };
  }
  const isEmpty = c => !c.trips && !c.watch && !c.pins && !c.fav && !c.mute && !c.visited && !c.home && !c.own;
  /** „3 cesty · 5 hlídaných cen · 📌 2 odložené nabídky · …“; nic → ''. */
  function countsTxt(c) {
    return [c.trips ? pl(c.trips, 'cesta', 'cesty', 'cest') : '', c.watch ? pl(c.watch, 'hlídaná cena', 'hlídané ceny', 'hlídaných cen') : '',
      c.pins ? `📌 ${pl(c.pins, 'odložená nabídka', 'odložené nabídky', 'odložených nabídek')}` : '', c.fav ? `⭐ ${pl(c.fav, 'můj cíl', 'moje cíle', 'mých cílů')}` : '',
      c.mute ? `🙈 ${pl(c.mute, 'skryté město', 'skrytá města', 'skrytých měst')}` : '', c.visited ? `${pl(c.visited, 'země', 'země', 'zemí')} na mapě` : '',
      c.home ? 'domov (odkud létáš)' : '', c.own ? `🏠 vlastní cena na ${pl(c.own, 'letiště', 'letiště', 'letišť')}` : ''].filter(Boolean).join(' · ');
  }
  /**
   * 📲 Nahradit: v zařízení zůstane jen to, co nese přenos – jako sloučení do prázdného zařízení (stejná cesta či
   * hledání v přenosu dvakrát jen jednou, limity stejné). Domov radaru zůstane, když ho přenos nenese (není čím ho
   * nahradit). Vstupní pole nemění → { trips, watch, home, visited, fav, mute, own, pins }.
   */
  function replace(cur, inc, { watchKey = w => w.id, deps = DEPS() } = {}) {
    const none = { trips: [], watch: [], home: null, visited: [], fav: [], mute: [], own: {}, pins: [] };
    return { ...merge(none, inc, { watchKey, deps }), home: inc.home || (cur && cur.home) || null };
  }
  /**
   * Co by 📲 Nahradit v zařízení smazalo nebo přepsalo: cesty, které přenos nemá (lost.trips) nebo má v jiné verzi
   * (changed), hledání, odložené nabídky, ⭐ / 🙈 města a navštívené země, které přenos nemá, a cesty, kterým by
   * zmizely kódy rezervací (refs).
   */
  function lost(cur, inc, { watchKey = w => w.id, deps = DEPS() } = {}) {
    const d = { txt: defTxt, ...deps };
    const ms = match(cur, inc, d), kept = new Set(ms.filter(x => x.i != null).map(x => x.i));
    const wk = new Set(inc.watch.map(watchKey)), wid = new Set(inc.watch.map(w => w.id));
    const pk = new Set((inc.pins || []).map(p => p.k)), dk = new Set([...inc.fav, ...inc.mute].map(x => x.key)), vis = new Set(inc.visited);
    // 🔖 kódy rezervací nejsou v podpisu cesty: stejná cesta bez kódů ze zařízení by je nahrazením potichu ztratila
    const refsGone = new Set(ms.filter(x => x.i != null && x.st !== 'dup' && (cur.trips[x.i].refs || []).some(r => !(x.t.refs || []).some(q => refKey(q) === refKey(r)))).map(x => x.i));
    return {
      trips: (cur.trips || []).filter((t, i) => !kept.has(i)).length,
      changed: ms.filter(x => x.st === 'changed').length,
      refs: refsGone.size,
      watch: (cur.watch || []).filter(w => obj(w) && !wk.has(watchKey(w)) && !wid.has(w.id)).length,
      pins: (cur.pins || []).filter(p => obj(p) && !pk.has(p.k)).length,
      dests: [...(cur.fav || []), ...(cur.mute || [])].filter(x => obj(x) && !dk.has(x.key)).length,
      visited: (cur.visited || []).filter(c => !vis.has(c)).length,
    };
  }

  /* ---------- okno ---------- */
  const ymd = (ms = Date.now()) => { const d = new Date(ms); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const fileName = (ext = 'json') => `letsi-zaloha-${ymd()}.${ext}`;
  const dateTxt = ms => new Date(ms).toLocaleDateString('cs-CZ');
  // kalendářní dny (od místní půlnoci), ne po 24 h – večerní záloha je ráno „včera“ (dřív „18. 12. (dnes)“ 19. 12.)
  const daysAgo = ms => { const d = new Date(ms), n = new Date(Date.now()); return Math.round((new Date(n.getFullYear(), n.getMonth(), n.getDate()) - new Date(d.getFullYear(), d.getMonth(), d.getDate())) / 864e5); };
  const agoTxt = ms => { const n = daysAgo(ms); return n <= 0 ? 'dnes' : n === 1 ? 'včera' : `před ${n} dny`; };
  const pl = (n, a, b, c) => `${n} ${n === 1 ? a : n >= 2 && n <= 4 ? b : c}`;
  const homeTxt = h => (h && h.from && h.from.length ? `${h.from.map(p => p.label).join(', ')} +${h.radius} km` : '');
  const doneNow = () => (window.PreTrip && PreTrip.exportDone ? PreTrip.exportDone() : {});
  // Můj rozpočet cesty je v localStorage průvodce (Trip.budgets) – ne v S
  const budgetNow = () => (window.Trip && Trip.budgets ? Trip.budgets() : {});
  const budgetPut = s => (window.Trip && Trip.putBudgets ? Trip.putBudgets(s) : false);
  const current = () => ({ trips: S.trips || [], watch: S.watch || [], home: S.home || null, visited: S.visited || [], fav: S.fav || [], mute: S.mute || [], pretrip: doneNow(), own: S.accessOwn || {}, pins: S.pins || [], budget: budgetNow() });
  const watchKey = w => (window.Flights && Flights.watchKey ? Flights.watchKey(w) : w.id);
  // před zabalením dostanou cesty bez tripId stálé pid (uloží se i tady, ať se příští záloha s touhle spáruje)
  const text = () => { if (ensurePids(S.trips)) save(); return pack({ ...S, budget: budgetNow() }, doneNow()); };
  const statusTxt = () => { const has = (S.trips || []).length || (S.watch || []).length || (S.visited || []).length || (S.fav || []).length || (S.mute || []).length || (S.pins || []).length; return S.backupAt ? `Poslední záloha: ${dateTxt(S.backupAt)} (${agoTxt(S.backupAt)})` : has ? 'Zatím žádná záloha.' : 'Zatím tu nic uloženého není – obnovou ze zálohy si sem data přeneseš.'; };
  const stamp = () => {
    S.backupAt = Date.now(); save();
    const st = $('#bkStatus'); if (st) st.textContent = statusTxt();
    const row = $('.plan-tools'); if (row) { row.outerHTML = plannerTools(); const b = $('#bkOpen'); if (b) b.onclick = () => open(); }
  };

  function download() {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text()], { type: 'application/json' }));
    a.download = fileName();
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    stamp();
  }
  // Chrome sdílí soubory jen některých typů (text/plain ano, JSON ne) – do jiného zařízení jako .txt
  async function share() {
    const file = new File([text()], fileName('txt'), { type: 'text/plain' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file], title: 'Letsi – záloha' }); stamp(); toast('Záloha odeslána'); }
      catch (e) { if (e && e.name !== 'AbortError') { download(); toast('Záloha stažena – pošli si soubor do druhého zařízení (e-mail, Disk, Nearby Share)'); } }
      return;
    }
    download();
    toast('Záloha stažena – pošli si soubor do druhého zařízení (e-mail, Disk, Nearby Share)');
  }

  function summaryHtml(inc, df) {
    const parts = [];
    if (inc.trips.length) parts.push(`${pl(inc.trips.length, 'cesta', 'cesty', 'cest')} (${[df.trips.add ? `${df.trips.add} ${df.trips.add === 1 ? 'nová' : df.trips.add <= 4 ? 'nové' : 'nových'}` : '', df.trips.changed ? `${df.trips.changed} ${df.trips.changed === 1 ? 'změněná' : df.trips.changed <= 4 ? 'změněné' : 'změněných'}` : '', df.trips.same ? `${df.trips.same} už máš` : ''].filter(Boolean).join(', ')})`);
    if (inc.watch.length) {
      const w = df.watch, one = inc.watch.length === 1;
      const bits = [w.add ? `${w.add} ${w.add === 1 ? 'nová' : w.add <= 4 ? 'nové' : 'nových'}` : '', w.same ? (one ? 'už ji máš' : `${w.same} už máš`) : '', w.over ? (one ? 'nevešla se' : `${w.over} se nevešl${w.over === 1 ? 'a' : w.over <= 4 ? 'y' : 'o'}`) : ''].filter(Boolean);
      parts.push(`${pl(inc.watch.length, 'hlídaná cena', 'hlídané ceny', 'hlídaných cen')}${bits.length ? ` (${bits.join(', ')})` : ''}`);
    }
    if (inc.visited.length) parts.push(`${pl(inc.visited.length, 'země', 'země', 'zemí')} na mapě${df.visited.add ? ` (${df.visited.add} ${df.visited.add === 1 ? 'nová' : df.visited.add <= 4 ? 'nové' : 'nových'})` : ''}`);
    // stejný domov jako v zařízení „(už máš)“ – jinak by vedle „Všechno ze zálohy už v tomhle zařízení je“ vypadal jako novinka
    if (inc.home) parts.push(`odkud létáš: ${homeTxt(inc.home)}${df.home.take || df.home.differs ? '' : ' (už máš)'}`);
    const nov = (n, a, b, c) => (n ? ` (${n} ${n === 1 ? a : n <= 4 ? b : c})` : '');
    if (inc.fav.length) parts.push(`⭐ ${pl(inc.fav.length, 'můj cíl', 'moje cíle', 'mých cílů')}${nov(df.dests.fav, 'nový', 'nové', 'nových')}`);
    if (inc.mute.length) parts.push(`🙈 ${pl(inc.mute.length, 'skryté město', 'skrytá města', 'skrytých měst')}${nov(df.dests.mute, 'nové', 'nová', 'nových')}`);
    if (df.pretrip) parts.push(`odškrtnutí „Před cestou“ u ${pl(df.pretrip, 'cesty', 'cest', 'cest')}`);
    if (df.budget) parts.push(`můj rozpočet u ${pl(df.budget, 'cesty', 'cest', 'cest')}`);
    if (df.refs) parts.push(`🔖 kódy rezervací u ${pl(df.refs, 'cesty', 'cest', 'cest')}`);
    if (df.share) parts.push(`🔄 propojení se sdíleným plánem u ${pl(df.share, 'cesty', 'cest', 'cest')}`);
    const np = (inc.pins || []).length, ps = df.pins;
    if (np) {
      const bits = [ps.add ? `${ps.add} ${ps.add === 1 ? 'nová' : ps.add <= 4 ? 'nové' : 'nových'}` : '', ps.newer ? `${ps.newer} s novější cenou` : '', ps.same ? (np === 1 ? 'už ji máš' : `${ps.same} už máš`) : '', ps.over ? (np === 1 ? 'nevešla se' : `${ps.over} se nevešl${ps.over === 1 ? 'a' : ps.over <= 4 ? 'y' : 'o'}`) : ''].filter(Boolean);
      parts.push(`📌 ${pl(np, 'odložená nabídka', 'odložené nabídky', 'odložených nabídek')}${bits.length ? ` (${bits.join(', ')})` : ''}`);
    }
    const no = Object.keys(inc.own || {}).length, o = df.own;
    if (no) {
      // „(už máš)“ jen když jsou v zařízení všechna se stejnou cenou
      const bits = [o.add ? `${o.add} ${o.add === 1 ? 'nové' : o.add <= 4 ? 'nová' : 'nových'}` : '', o.same ? (o.same === no ? 'už máš' : `${o.same} už máš`) : '', o.over ? `${o.over} se nevešl${o.over === 1 ? 'o' : o.over <= 4 ? 'a' : 'o'}` : ''].filter(Boolean);
      parts.push(`🏠 vlastní cena na ${pl(no, 'letiště', 'letiště', 'letišť')}${bits.length ? ` (${bits.join(', ')})` : ''}${o.differs ? ` – u ${pl(o.differs, 'letiště', 'letišť', 'letišť')} máš jinou cenu, ta zůstane` : ''}`);
    }
    return parts.length ? esc(parts.join(' · ')) : 'Záloha je prázdná.';
  }

  /**
   * Náhled obnovy: co by přibylo, volby a Sloučit. link = přenos odkazem (📲 transfer.js): k Sloučit i Nahradit…
   * (jen když v zařízení něco je – do prázdného je to totéž, pak jedno tlačítko Přenést sem).
   */
  function preview(inc, { link = false } = {}) {
    const cur = current(), df = diff(cur, inc, { watchKey });
    const body = $('#bkBody');
    if (!body) return;
    const nothing = !df.trips.add && !df.trips.changed && !df.watch.add && !df.visited.add && !df.home.take && !df.home.differs && !df.pretrip && !df.budget && !df.refs && !df.share && !df.own.add && !df.dests.fav && !df.dests.mute && !df.pins.add && !df.pins.newer;
    const empty = !inc.trips.length && !inc.watch.length && !inc.visited.length && !inc.home && !inc.fav.length && !inc.mute.length && !Object.keys(inc.pretrip).length && !Object.keys(inc.budget || {}).length && !Object.keys(inc.own || {}).length && !(inc.pins || []).length;
    const fresh = isEmpty(counts(cur)), canReplace = link && !fresh && !empty;
    const from = link ? 'Odkaz' : 'Záloha', src = link ? 'z odkazu' : 'ze zálohy';
    const acts = link
      ? `${nothing ? '' : `<button type="button" class="btn primary" id="bkApply">${fresh ? 'Přenést sem' : 'Sloučit'}</button>`}${canReplace ? '<button type="button" class="btn" id="bkReplace">Nahradit…</button>' : ''}<button type="button" class="btn ghost" id="bkCancel">${nothing ? 'Zavřít' : 'Zrušit'}</button>`
      : `${nothing ? '' : '<button type="button" class="btn primary" id="bkApply">Sloučit do tohoto zařízení</button>'}<button type="button" class="btn ghost" id="bkCancel">${nothing ? 'Zavřít' : 'Zrušit'}</button>`;
    body.innerHTML = `<p style="font-size:14px;margin-bottom:10px"><b>${from}${inc.at ? ' z ' + esc(new Date(inc.at).toLocaleString('cs-CZ', { day: 'numeric', month: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' })) : ''}:</b> ${empty && link ? 'Odkaz je prázdný.' : summaryHtml(inc, df)}</p>
      ${df.trips.changed ? `<label class="bk-opt"><input type="checkbox" id="bkOver"> Přepsat změněné cesty verzí ${src} (${df.trips.changed})</label>` : ''}
      ${df.home.differs ? `<label class="bk-opt"><input type="checkbox" id="bkHome"> Převzít domov (odkud létáš) ${src} (${esc(homeTxt(inc.home))})</label>` : ''}
      ${df.watch.over ? `<div class="note warn" style="margin:8px 0">⚠️ <div>Hlídat jde nejvýš ${WATCH_CAP} hledání – ${pl(df.watch.over, 'se nevešlo', 'se nevešla', 'se nevešlo')}.</div></div>` : ''}
      ${df.dests.over ? `<div class="note warn" style="margin:8px 0">⚠️ <div>⭐ Moje cíle i 🙈 Nezajímá mě pojmou nejvýš ${DEST_MAX} měst – ${pl(df.dests.over, 'město se nevešlo', 'města se nevešla', 'měst se nevešlo')}.</div></div>` : ''}
      ${df.own.over ? `<div class="note warn" style="margin:8px 0">⚠️ <div>🏠 Vlastní cenu jde mít nejvýš u ${OWN_MAX} letišť – ${pl(df.own.over, 'letiště se nevešlo', 'letiště se nevešla', 'letišť se nevešlo')}.</div></div>` : ''}
      ${df.pins.over ? `<div class="note warn" style="margin:8px 0">⚠️ <div>📌 Odložit jde nejvýš ${PINS_MAX} nabídek – ${pl(df.pins.over, 'se nevešla', 'se nevešly', 'se nevešlo')}.</div></div>` : ''}
      ${nothing && !empty && !df.watch.over && !df.dests.over && !df.own.over && !df.pins.over ? `<div class="note info" style="margin:8px 0">ℹ️ <div>Všechno ${src} už v tomhle zařízení je.</div></div>` : ''}
      ${link && !fresh && !empty ? '<p class="faint" style="font-size:12.5px;margin-top:8px"><b>Sloučit</b> přidá, co tu chybí, a nic nesmaže. <b>Nahradit</b> dá místo dat v tomhle zařízení ta z odkazu – nejdřív ukáže, co by zmizelo.</p>' : ''}
      <div class="bk-actions" style="margin-top:14px">${acts}</div>`;
    $('#bkCancel').onclick = () => modalClose();
    const ap = $('#bkApply');
    if (ap) ap.onclick = () => apply(inc, { overwrite: Boolean($('#bkOver') && $('#bkOver').checked), takeHome: Boolean($('#bkHome') && $('#bkHome').checked) }, df, link && fresh ? 'Přeneseno' : 'Sloučeno');
    const rp = $('#bkReplace');
    if (rp) rp.onclick = () => confirmReplace(inc);
  }

  /** 📲 Odkaz z jiného zařízení (transfer.js): okno s náhledem – Sloučit, nebo Nahradit (s potvrzením). */
  function incoming(inc) {
    modalOpen(`<div class="modal-body bk-modal">
      <h3 style="margin-bottom:8px">Přenos z jiného zařízení</h3>
      <div id="bkBody"></div>
      <p class="faint" style="font-size:12px;margin-top:12px">Data byla jen v odkazu – server je neviděl. Odkaz od někoho jiného nesluč: jeho cesty a hlídání by se přidaly k tvým.</p></div>`, { x: true });
    preview(inc, { link: true });
  }

  /** Potvrzení 📲 Nahradit: co zůstane, co zmizí nebo se přepíše; nejdřív jde stáhnout zálohu tohoto zařízení. */
  function confirmReplace(inc) {
    const body = $('#bkBody');
    if (!body) return;
    const ls = lost(current(), inc, { watchKey }), r = replace(current(), inc, { watchKey });
    const gone = [ls.trips ? pl(ls.trips, 'cesta', 'cesty', 'cest') : '', ls.watch ? pl(ls.watch, 'hlídaná cena', 'hlídané ceny', 'hlídaných cen') : '',
      ls.pins ? pl(ls.pins, 'odložená nabídka', 'odložené nabídky', 'odložených nabídek') : '', ls.dests ? `${pl(ls.dests, 'město', 'města', 'měst')} z ⭐ / 🙈` : '',
      ls.visited ? `${pl(ls.visited, 'země', 'země', 'zemí')} z mapy` : '', ls.refs ? `🔖 kódy rezervací u ${pl(ls.refs, 'cesty', 'cest', 'cest')}` : ''].filter(Boolean);
    body.innerHTML = `<p style="font-size:14px;margin-bottom:10px"><b>Nahradit data v tomhle zařízení?</b> Zůstane jen to z odkazu: ${esc(countsTxt(counts(r)) || 'nic')}.</p>
      ${gone.length ? `<div class="note warn" style="margin:8px 0">⚠️ <div>Z tohoto zařízení zmizí ${esc(gone.join(', '))}.</div></div>` : '<div class="note info" style="margin:8px 0">ℹ️ <div>Nic se neztratí – všechno z tohoto zařízení odkaz má.</div></div>'}
      ${ls.changed ? `<div class="note warn" style="margin:8px 0">✏️ <div>${pl(ls.changed, 'cesta se přepíše', 'cesty se přepíšou', 'cest se přepíše')} verzí z odkazu.</div></div>` : ''}
      <p class="faint" style="font-size:12.5px;margin-top:8px">Motiv a nastavení zařízení zůstanou${r.home && !inc.home ? ', domov (odkud létáš) taky (odkaz žádný nemá)' : ''}. Hned po nahrazení to jde vrátit tlačítkem <b>Vrátit</b> v hlášce.</p>
      <div class="bk-actions" style="margin-top:14px"><button type="button" class="btn warm" id="bkReplaceGo">Nahradit</button><button type="button" class="btn" id="bkSaveFirst"><span class="ico i-stahnout" aria-hidden="true"></span> Nejdřív stáhnout zálohu</button><button type="button" class="btn ghost" id="bkBack">Zpět</button></div>`;
    $('#bkReplaceGo').onclick = () => replaceNow(inc);
    $('#bkSaveFirst').onclick = () => { download(); toast('Záloha tohoto zařízení stažena'); };
    $('#bkBack').onclick = () => preview(inc, { link: true });
  }

  // stav, který sloučení a nahrazení mění – pro návrat při plném úložišti a pro Vrátit
  const keep = () => ({ trips: S.trips, watch: S.watch, home: S.home, visited: S.visited, fav: S.fav, mute: S.mute, trip: S.trip, accessOwn: S.accessOwn, pins: S.pins });
  // jen země, které aplikace zná (jinak by šly z mapy odškrtnout jen těžko a zkreslily počty)
  const knownCc = () => (typeof byIso === 'object' && byIso && Object.keys(byIso).length ? cc => Boolean(byIso[cc]) || (S.visited || []).includes(cc) : () => true);
  // přidaná cesta bez seznamu „Sbaleno“ dostane výchozí (jako import sdíleného plánu)
  const packFor = (trips, added) => { for (const t of trips) if (added.has(t) && !(t.checklist || []).length && typeof PACK !== 'undefined') t.checklist = PACK.map(x => ({ t: x, done: false })); };

  /** 📲 Nahradit: data z odkazu místo dat zařízení; plné úložiště = nic se nezmění; hláška s Vrátit. */
  function replaceNow(inc) {
    const before = keep(), cur = current(), r = replace(cur, inc, { watchKey });
    packFor(r.trips, new Set(inc.trips));
    const known = knownCc();
    Object.assign(S, { trips: r.trips, watch: r.watch, home: r.home, visited: r.visited.filter(known), fav: r.fav, mute: r.mute, accessOwn: r.own, pins: r.pins });
    // cesta z plánovače otevřená v průvodci: průvodce by ji uložil zpátky ve staré verzi
    if (S.trip && S.trip.created && cur.trips.some(t => t && t.tripId === S.trip.created)) S.trip = null;
    if (save() === false) {
      Object.assign(S, before);
      toast('V prohlížeči není pro data místo – nic se nenahradilo. Uvolni místo a zkus to znovu.', 'err');
      return;
    }
    if (window.PreTrip && PreTrip.mergeDone) PreTrip.mergeDone(inc.pretrip); // odškrtnutí patří k cestám – sloučit
    // rozpočty: částka z odkazu přepíše tu v zařízení, ostatní zůstanou (klíč cíl a den nepatří jen jedné cestě)
    const budBefore = budgetNow(), budNew = Object.keys(inc.budget || {}).length > 0;
    if (budNew) budgetPut(budgetMerge(budBefore, inc.budget, { replace: true, trips: S.trips }));
    modalClose();
    const all = { homeChanged: true, own: true, dests: true, pins: true };
    repaint(all);
    // krátce (celý výčet by na telefonu zakryl půl obrazovky) – podrobnosti ukázalo potvrzení
    const c = counts(r), short = [c.trips ? pl(c.trips, 'cesta', 'cesty', 'cest') : '', c.watch ? pl(c.watch, 'hlídaná cena', 'hlídané ceny', 'hlídaných cen') : ''].filter(Boolean).join(', ');
    toast(`Nahrazeno daty z odkazu${short ? ` (${short})` : ''}`, '', 9000, {
      label: 'Vrátit',
      run: () => { Object.assign(S, before); save(); if (budNew) budgetPut(budBefore); repaint(all); toast('Vráceno – data jsou jako před nahrazením'); },
    });
  }

  /** Po sloučení / nahrazení: mapa, počty, plánovač, Přehled a co ukazuje Flights (hlídání, domov, ⭐ / 🙈, 📌…). */
  function repaint({ homeChanged = false, own = false, dests = false, pins = false } = {}) {
    visited.clear(); (S.visited || []).forEach(cc => visited.add(cc));
    if (typeof refreshStats === 'function') refreshStats();
    if (typeof paintMap === 'function') paintMap();
    if (typeof tripsChanged === 'function') tripsChanged();
    if (activeView === 'dashboard' && typeof renderDash === 'function') renderDash();
    if (activeView === 'countries' && typeof renderCountries === 'function') renderCountries(); // filtr „Navštívené“
    if (window.Flights) {
      Flights.renderWatch();
      if (Flights.updateHomeChip) Flights.updateHomeChip();
      if (homeChanged && Flights.homeChanged) Flights.homeChanged(); // i Odkud v hledání na Přehledu
      else if (own && activeView === 'dashboard') Flights.renderRadar();
      if (own && Flights.refreshOrigins) Flights.refreshOrigins(); // 🏠 vlastní ceny ve formuláři
      if (Flights.refreshVisited) Flights.refreshVisited();
      if (dests && Flights.refreshPrefs) Flights.refreshPrefs(); // radar, pruh ⭐ Moje cíle, Kamkoliv
      if (pins && Flights.refreshPins) Flights.refreshPins(); // 📌 Přehled, radar, výpis
    }
  }

  function apply(inc, opts, df, verb = 'Sloučeno') {
    const before = keep();
    // přepsaná cesta, která je zrovna v průvodci: průvodce by ji otevřel v původní verzi (a uložením zálohu přepsal)
    const cur = current(), overIds = opts.overwrite ? match(cur, inc, { txt: defTxt, ...DEPS() }).filter(x => x.st === 'changed' && cur.trips[x.i].tripId).map(x => cur.trips[x.i].tripId) : [];
    const m = merge(cur, inc, { watchKey, ...opts });
    packFor(m.trips, new Set(inc.trips));
    const homeChanged = JSON.stringify(m.home) !== JSON.stringify(S.home || null);
    Object.assign(S, { trips: m.trips, watch: m.watch, home: m.home, visited: m.visited.filter(knownCc()), fav: m.fav, mute: m.mute, accessOwn: m.own, pins: m.pins });
    if (S.trip && overIds.includes(S.trip.created)) S.trip = null; // „Otevřít v průvodci“ pak vezme verzi ze zálohy
    // plné úložiště: nic nesloučit (jinak by aplikace ukazovala data, která po obnovení stránky zmizí)
    if (save() === false) {
      Object.assign(S, before);
      toast('V prohlížeči není pro zálohu místo – nic se nesloučilo. Uvolni místo (třeba smaž staré cesty) a zkus to znovu.', 'err');
      return;
    }
    if (window.PreTrip && PreTrip.mergeDone) PreTrip.mergeDone(inc.pretrip);
    if (df.budget) budgetPut(budgetMerge(budgetNow(), inc.budget, { trips: S.trips }));
    modalClose();
    repaint({ homeChanged, own: Boolean(df.own.add), dests: Boolean(df.dests.fav || df.dests.mute), pins: Boolean(df.pins.add || df.pins.newer) });
    const over = opts.overwrite ? df.trips.changed : 0;
    const bits = [df.trips.add ? `+${pl(df.trips.add, 'cesta', 'cesty', 'cest')}` : '', over ? pl(over, 'cesta přepsána', 'cesty přepsány', 'cest přepsáno') : '', df.watch.add ? `+${pl(df.watch.add, 'hlídaná cena', 'hlídané ceny', 'hlídaných cen')}` : '', df.visited.add ? `+${pl(df.visited.add, 'země', 'země', 'zemí')}` : '', df.dests.fav ? `+${pl(df.dests.fav, 'můj cíl', 'moje cíle', 'mých cílů')}` : '', df.dests.mute ? `+${pl(df.dests.mute, 'skryté město', 'skrytá města', 'skrytých měst')}` : '', df.pins.add ? `+${pl(df.pins.add, 'odložená nabídka', 'odložené nabídky', 'odložených nabídek')}` : '', df.pins.newer ? `📌 novější cena u ${pl(df.pins.newer, 'odložené nabídky', 'odložených nabídek', 'odložených nabídek')}` : '', homeChanged ? 'domov (odkud létáš) převzat' : '', df.pretrip ? `odškrtnutí „Před cestou“ u ${pl(df.pretrip, 'cesty', 'cest', 'cest')}` : '', df.budget ? `můj rozpočet u ${pl(df.budget, 'cesty', 'cest', 'cest')}` : '', df.refs ? `🔖 kódy rezervací u ${pl(df.refs, 'cesty', 'cest', 'cest')}` : '', df.own.add ? `🏠 vlastní cena na +${pl(df.own.add, 'letiště', 'letiště', 'letišť')}` : ''].filter(Boolean);
    toast(bits.length ? `${verb}: ${bits.join(', ')}` : 'Nic nového se nesloučilo');
  }

  function restore(file) {
    if (!file) return;
    if (file.size > MAX_FILE) { toast('Soubor je moc velký – tohle není záloha Letsi', 'err'); return; }
    const r = new FileReader();
    r.onload = () => { try { preview(parse(String(r.result))); } catch (e) { toast(e.message || 'Zálohu se nepodařilo načíst', 'err'); } };
    r.onerror = () => toast('Soubor se nepodařilo přečíst', 'err');
    r.readAsText(file);
  }

  async function storageTxt() {
    try {
      if (!navigator.storage || !navigator.storage.persisted) return '';
      let on = await navigator.storage.persisted();
      // jen po kliknutí uživatele (otevření okna) – žádný dotaz při startu aplikace
      if (!on && navigator.storage.persist) on = await navigator.storage.persist();
      return on ? 'Úložiště: trvalé ✓ – prohlížeč ho sám nesmaže.' : 'Úložiště: prohlížeč ho může při nedostatku místa smazat – záloha se hodí.';
    } catch (e) { return ''; }
  }

  function open() {
    // záloha i obnova potřebují průvodce (cesty z průvodce – Trip.sanitizeTrip) a „Před cestou“ (odškrtnutí): bez nich
    // by v záloze tiše chyběly – stahují se až po startu (lazy.js), klepnutí před dostažením na ně počká
    if (window.Lazy && !Lazy.has('trip')) return Lazy.run('trip', open);
    const canShare = typeof navigator.share === 'function' && typeof File === 'function', link = Boolean(window.Transfer);
    modalOpen(`<div class="modal-body bk-modal">
      <h3 style="margin-bottom:8px">Záloha do souboru</h3>
      <p class="muted" style="font-size:14px;margin-bottom:12px">🧳 Moje cesty, hlídané ceny, 📌 odložené nabídky, domov (odkud létáš), navštívené země, ⭐ moje cíle a 🙈 skrytá města, odškrtnuté položky „Před cestou“ a 🏠 vlastní ceny na letiště jsou jen v tomhle prohlížeči. Přenes je do telefonu nebo počítače ${link ? 'odkazem, nebo souborem' : 'souborem'} – nic se neukládá na server.</p>
      <div id="bkBody">
        <div class="bk-actions">
          ${link ? '<button type="button" class="btn primary" id="bkLink">Přenést odkazem</button>' : ''}
          ${canShare ? `<button type="button" class="btn${link ? '' : ' primary'}" id="bkShare"><span class="ico i-sdilet" aria-hidden="true"></span> Poslat soubor zálohy</button>` : ''}
          <button type="button" class="btn${canShare || link ? '' : ' primary'}" id="bkDown"><span class="ico i-stahnout" aria-hidden="true"></span> Stáhnout zálohu</button>
          <button type="button" class="btn ghost" id="bkPick">Obnovit ze zálohy…</button>
          <input type="file" id="bkFile" accept=".json,.txt,application/json,text/plain" hidden>
        </div>
        <div class="faint" style="font-size:12.5px;margin-top:12px"><span id="bkStatus">${statusTxt()}</span><span id="bkStore"></span></div>
        <div class="faint" style="font-size:12px;margin-top:8px">Soubor: na druhém zařízení otevři Letsi → ⋯ Další → 💾 Záloha do souboru → 📂 Obnovit ze zálohy (na počítači v prohlížeči je ⋯ Další vpravo nahoře, v nainstalované aplikaci vlevo dole 📲 Přenést do jiného zařízení → soubor zálohy). Obnova nic nesmaže: přidá, co chybí. Nepřenáší se rozpracovaná cesta v průvodci (v Mých cestách je uložená), uložené výsledky hledání i Kam letět levně, nedávná hledání, paměť cen, Objevuj a motiv.</div>
      </div></div>`, { x: true });
    if (link) $('#bkLink').onclick = () => Transfer.open();
    if (canShare) $('#bkShare').onclick = () => share();
    $('#bkDown').onclick = () => { download(); toast('Záloha stažena'); };
    $('#bkPick').onclick = () => $('#bkFile').click();
    $('#bkFile').onchange = e => restore(e.target.files && e.target.files[0]);
    storageTxt().then(t => { const s = $('#bkStore'); if (s && t) s.textContent = ' · ' + t; });
  }

  /** Řádek nad plánovačem: tlačítko a připomínka, když záloha chybí nebo je stará (30 dní). */
  function plannerTools() {
    const has = (S.trips || []).length || (S.watch || []).length;
    const n = S.backupAt ? daysAgo(S.backupAt) : null;
    const nudge = !has ? '' : n == null ? '<span class="faint">zatím bez zálohy – vše je jen v tomhle prohlížeči</span>' : n >= 30 ? `<span class="faint">poslední záloha před ${n} dny</span>` : '';
    return `<div class="row wrap plan-tools"><button type="button" class="btn sm ghost" id="bkOpen"><span class="ico i-stahnout" aria-hidden="true"></span> Záloha do souboru</button>${nudge}</div>`;
  }

  // 📲 přenos odkazem (transfer.js): stav zařízení k zabalení (cesty bez tripId dostanou pid jako u zálohy – bez razítka
  // „poslední záloha“: odkaz není soubor, který si uživatel schová) a jeho počty; slim = cesty štíhle (packSlim) – jen
  // když díky tomu projde QR kód (transfer.js), jinak celé (popisy a fotky programu by druhé zařízení nemělo)
  const snapshot = ({ slim = false } = {}) => { if (ensurePids(S.trips)) save(); return (slim ? packSlim : pack)({ ...S, budget: budgetNow() }, doneNow()); };
  const countsNow = () => counts(current());

  window.Backup = { V, pack, packSlim, slimTrip, parse, diff, merge, budgetMerge, mergeDests, match, ensurePids, cleanForm, cleanRefs, summaryHtml, open, download, plannerTools, counts, countsTxt, isEmpty, replace, lost, incoming, snapshot, countsNow, WATCH_CAP, REFS_MAX, REF_LEN };
})();
