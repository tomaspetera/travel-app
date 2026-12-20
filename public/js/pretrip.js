/* ATLAS – „Před cestou“: co zařídit (cestovní pojištění, EHIC, DROZD, řidičský průkaz, zásuvky, měna, očkování)
   a chytrý seznam věcí na cestu podle podnebí v termínu cesty, délky pobytu, dopravy a zavazadel, dokladů,
   očkování a aktivit. Data: public/data/pretrip.json (ověřeno 10/2026, zdroje v README), vstupní podmínky z Entry
   (data/entry.json), podnebí z api/climate (dlouhodobý průměr: meteostanice u letiště, jinak NASA POWER). Odškrtnuté položky jsou v localStorage
   pro každou cestu zvlášť (atlas_pretrip_v1); zvolené aktivity a vlastní položky jsou v cestě (t.pretrip.acts,
   t.pretrip.custom). Sdílený odkaz #trip= nese i odškrtnutí (t.pretrip.done – po importu se přesunou do localStorage
   nové cesty). Texty vždy přes esc(), odkazy přes safeUrl() (obojí z app.js). */
(function () {
  let DATA = null;
  let loading = null;
  let failed = false; // data se nepodařilo načíst (karta to řekne; znovu až po obnovení stránky)
  let last = null; // naposledy vykreslená cesta – po dorazu dat nebo podnebí se karta překreslí na místě
  let refreshTimer = null;
  const LS = 'atlas_pretrip_v1';
  const KEEP = 30; // odškrtnuté položky si pamatujeme u nejvýš tolika cest
  // Id odškrtnutí ze sdíleného odkazu (cizí vstup) jen ve známém tvaru: úkol (todo:ins) nebo věc ze seznamu
  // (pack:doc-pass, pack:tc-adapter-AB, vlastní pack:my-3); nejvýš DONE_MAX. Vlastních položek nejvýš OWN_MAX po OWN_LEN znacích.
  const DONE_ID = /^(todo:[a-z]{2,8}|pack:[a-z]{2,4}-[A-Za-z0-9-]{1,24})$/;
  const DONE_MAX = 200, OWN_MAX = 30, OWN_LEN = 80;
  // Území USA mají pravidla USA (stejně jako v entry.js)
  const ALIAS = { PR: 'US', VI: 'US', GU: 'US', MP: 'US' };
  const canon = iso => (Object.hasOwn(ALIAS, iso) ? ALIAS[iso] : iso);
  const own = (o, k) => Boolean(o) && typeof o === 'object' && Object.hasOwn(o, k);
  // Aktivity, podle kterých se doplní seznam věcí (výchozí výběr podle programu, země a podnebí)
  const ACTS = [['beach', 'Pláž a moře'], ['hike', 'Turistika a příroda'], ['city', 'Města a památky'], ['snow', 'Sníh a hory v zimě']];
  const ACT_IDS = ACTS.map(a => a[0]);
  // Kategorie míst z programu (places.js), které znamenají prohlídky měst a památek
  const CITY_CATS = ['museum', 'gallery', 'church', 'castle', 'palace', 'monument', 'square', 'oldtown', 'tower', 'bridge', 'market', 'theatre', 'sight', 'ruins'];
  const BEACH_TAGS = /pláž|moře|ostrov|karibik|lagun|atol|surf|potápě|resort|jadran/i;
  const HIKE_TAGS = /hory|treky|alpy|andy|himálaj|sopky|fjordy|pyreneje|patagonie|vodopád|národní park/i;
  // hory (ne vodopády a národní parky): výchozí turistika tam vede do chladnějších výšek – rada balit na vrstvy
  const MOUNTAIN_TAGS = /hory|treky|alpy|andy|himálaj|sopky|fjordy|pyreneje|patagonie/i;
  const SNOW_TAGS = /lyže|alpy|hory|himálaj|andy/i;
  const SACRED_TAGS = /chrám|klášter|mešit/i;
  const MOSQUITO = /malári|antimalari|dengue|komár|žlut\S* zimnic|japonsk\S* encefalitid|zika|chikungunya/i;
  const MALARIA = /malári|antimalari/i;
  // povinné očkování jen při příletu / příjezdu z rizikové země (cesty z ČR se netýká)
  const COND = /při (příletu|příjezdu|tranzitu)|z rizikov|ze země s rizikem/i;

  /* ---------- pomocné ---------- */
  // převod tam a zpět: Date.parse propustí i 2026-02-31 (= 3. 3.)
  const isYmd = s => { if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false; const d = new Date(s + 'T00:00:00Z'); return !isNaN(d) && d.toISOString().slice(0, 10) === s; };
  const addDays = (ymd, n) => new Date(Date.parse(ymd + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
  const nightsBetween = (a, b) => Math.max(0, Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 864e5));
  const dmy = ymd => { const [y, m, d] = ymd.split('-').map(Number); return `${d}. ${m}. ${y}`; };
  // teplota se znaménkem minus (−5), rozsah „12–19“ / „−11 až −5“, stejné hodnoty jednou („~25“)
  const deg = n => (n < 0 ? `−${-n}` : String(n));
  const span = (a, b) => (a === b ? `~${deg(a)}` : a < 0 || b < 0 ? `${deg(a)} až ${deg(b)}` : `${a}–${b}`);
  // „~25 °C“, „12–19 °C“ s pevnou mezerou – v seznamu věcí na úzkém telefonu se „°C“ neodtrhne na další řádek
  const degC = n => `${deg(n)}\u00a0°C`, spanC = (a, b) => `${span(a, b)}\u00a0°C`;
  const country = iso => (typeof byIso !== 'undefined' && byIso[iso]) || null;
  const name = iso => (country(iso) && country(iso).cs) || iso;
  const flagOf = iso => (typeof flag === 'function' ? flag(iso) + ' ' : '');
  const names = list => list.map(name).join(', ');
  // platné kódy bez Česka, území USA jako USA, bez duplicit
  const uniq = list => [...new Set((Array.isArray(list) ? list : []).filter(x => typeof x === 'string' && /^[A-Z]{2}$/.test(x)).map(canon))].filter(x => x !== 'CZ');
  const entry = iso => (window.Entry && Entry.ready() ? Entry.get(iso) : null);
  const link = (u, txt) => (safeUrl(u) === '#' ? '' : `<a href="${esc(safeUrl(u))}" target="_blank" rel="noopener">${esc(txt)}</a>`);
  const src = () => (DATA && DATA.sources) || {};
  // „2026-10“ → „10/2026“
  const checkedTxt = () => { const m = /^(\d{4})-(\d{2})$/.exec((DATA && DATA.checked) || ''); return m ? `${+m[2]}/${m[1]}` : ''; };
  let curNames = null;
  /** „JPY“ → „japonský jen“ (Intl, česky); bez podpory jen kód. */
  function curName(code) {
    try { curNames = curNames || new Intl.DisplayNames(['cs'], { type: 'currency' }); return curNames.of(code) || code; } catch (e) { return code; }
  }

  /* ---------- data ---------- */
  function set(data) {
    DATA = data && data.health && data.plugs && data.driving ? data : null;
    if (DATA) refresh();
  }
  function load() {
    if (DATA) return Promise.resolve(DATA);
    if (!loading) {
      failed = false;
      loading = fetch('data/pretrip.json').then(r => (r.ok ? r.json() : Promise.reject(new Error('HTTP ' + r.status)))).then(d => { set(d); return DATA; })
        .catch(e => { loading = null; failed = true; refresh(); throw e; });
    }
    return loading;
  }
  const ready = () => Boolean(DATA);
  const isEea = iso => Boolean(DATA) && DATA.eea.includes(iso);
  // EU/Schengen režim vstupu (vč. Švýcarska, Norska, Islandu, Lichtenštejnska); bez vstupních dat EHP + Švýcarsko
  const isEuRegime = iso => { const r = entry(iso); return r ? r.visa === 'eu' : isEea(iso) || iso === 'CH'; };

  /* ---------- odškrtnuté položky (localStorage, každá cesta zvlášť) ---------- */
  /** Klíč cesty: vznik cesty v prohlížeči, datum cesty tam a cíl (sdílená cesta po importu dostane vlastní). */
  function tripKey(t) {
    const out = t && t.overland && t.overland.on && t.overland.out ? t.overland.out : t && t.flight && t.flight.out;
    return [t && Number.isFinite(t.created) ? t.created : 0, out && isYmd(out.date) ? out.date : '', (t && t.dest && (t.dest.cc || t.dest.label)) || '']
      .join(':').replace(/[^\w:.-]/g, '').slice(0, 80);
  }
  function store() {
    try { const s = JSON.parse(localStorage.getItem(LS)); return s && typeof s === 'object' && !Array.isArray(s) ? s : {}; } catch (e) { return {}; }
  }
  function doneOf(key) {
    const x = store()[key];
    return x && x.d && typeof x.d === 'object' ? x.d : {};
  }
  /** Změní odškrtnutí u cesty (ids: { 'pack:doc-pass': true|false }) a uloží jen posledních KEEP cest. */
  function writeDone(key, ids) {
    const s = store();
    const x = s[key] && s[key].d && typeof s[key].d === 'object' ? s[key] : { d: {} };
    for (const [id, on] of Object.entries(ids)) { if (on) x.d[id] = 1; else delete x.d[id]; }
    x.at = Date.now();
    s[key] = x;
    // jen posledních KEEP cest
    const keys = Object.keys(s).filter(k => s[k] && typeof s[k] === 'object').sort((a, b) => (s[b].at || 0) - (s[a].at || 0));
    for (const k of keys.slice(KEEP)) delete s[k];
    try { localStorage.setItem(LS, JSON.stringify(s)); } catch (e) { /* plné nebo zakázané úložiště – odškrtnutí jen do obnovení stránky */ }
  }
  const setDone = (key, id, on) => writeDone(key, { [id]: on });
  /** Odškrtnutí cesty pod její nový klíč (jiné datum cesty tam – vlak/bus místo letu a zpět): cíl dostane stejná odškrtnutí. */
  function copyDone(from, to) {
    if (!from || !to || from === to) return;
    const ids = Object.fromEntries(Object.keys(doneOf(to)).map(id => [id, false]));
    for (const id of Object.keys(doneOf(from))) ids[id] = true;
    if (Object.keys(ids).length) writeDone(to, ids);
  }
  /** Odškrtnutí všech cest (💾 záloha – backup.js). */
  const exportDone = () => store();
  /**
   * Odškrtnutí ze zálohy (cizí vstup): u každé cesty sjednocení s tím, co tu už je (jen id ve známém tvaru), novější čas
   * (nejvýš teď). Nad KEEP cest se mažou jen ty nově přidané – odškrtnutí tohoto zařízení obnova nesmaže.
   * Vrací počet cest, kterým něco přibylo.
   */
  function mergeDone(inc, now = Date.now()) {
    if (!inc || typeof inc !== 'object' || Array.isArray(inc)) return 0;
    const s = store();
    const mine = new Set(Object.keys(s));
    let n = 0;
    for (const [key, v] of Object.entries(inc).slice(0, KEEP)) {
      if (['__proto__', 'constructor', 'prototype'].includes(key) || !/^[\w:.-]{1,80}$/.test(key) || !v || typeof v !== 'object' || !v.d || typeof v.d !== 'object') continue;
      const ids = Object.keys(v.d).filter(id => DONE_ID.test(id)).slice(0, DONE_MAX);
      if (!ids.length) continue;
      const x = own(s, key) && s[key] && s[key].d && typeof s[key].d === 'object' ? s[key] : { d: {}, at: 0 };
      const fresh = ids.filter(id => !x.d[id]);
      if (!fresh.length) continue;
      for (const id of fresh) x.d[id] = 1;
      x.at = Math.min(now, Math.max(Number(x.at) || 0, Number.isFinite(v.at) ? v.at : 0));
      s[key] = x;
      n++;
    }
    const extra = Object.keys(s).filter(k => !mine.has(k) && s[k] && typeof s[k] === 'object').sort((a, b) => (s[b].at || 0) - (s[a].at || 0));
    for (const k of extra.slice(Math.max(0, KEEP - mine.size))) delete s[k];
    if (n) try { localStorage.setItem(LS, JSON.stringify(s)); } catch (e) { /* plné nebo zakázané úložiště */ }
    return n;
  }

  /* ---------- sdílený odkaz (#trip=) ---------- */
  /** Id odškrtnutí ve známém tvaru, bez duplicit, nejvýš DONE_MAX (vlastní položky jen ty, které cesta má). */
  function cleanDone(list, custom) {
    const own = new Set(custom.map(x => `pack:${x.id}`));
    return [...new Set((Array.isArray(list) ? list : []).filter(id => typeof id === 'string' && DONE_ID.test(id) && (!id.startsWith('pack:my-') || own.has(id))))].slice(0, DONE_MAX);
  }
  /** { acts?, custom?, done? } jen s neprázdnými částmi (zvolené „žádné aktivity“ = acts: [] zůstane); undefined, když nic. */
  function shared(acts, custom, done) {
    const o = { ...(acts ? { acts } : {}), ...(custom.length ? { custom } : {}), ...(done.length ? { done } : {}) };
    return Object.keys(o).length ? o : undefined;
  }
  /** Stav karty do sdíleného odkazu: zvolené aktivity, vlastní položky a odškrtnutí této cesty z localStorage. */
  function shareState(t) {
    const custom = customOf(t);
    return shared(actsOf(t), custom, cleanDone(Object.keys(doneOf(tripKey(t))), custom));
  }
  /** t.pretrip ze sdíleného odkazu (cizí vstup): jen známé aktivity, pročištěné vlastní položky a odškrtnutí; jinak undefined. */
  function sanitize(p) {
    if (!p || typeof p !== 'object' || Array.isArray(p)) return undefined;
    const custom = customOf({ pretrip: p });
    return shared(actsOf({ pretrip: p }), custom, cleanDone(p.done, custom));
  }
  /**
   * Sdílená cesta po importu (už s vlastním t.created): odškrtnutí z odkazu (t.pretrip.done) uloží k ní do localStorage
   * – jen pod jejím klíčem, odškrtnutí jiných cest zůstanou – a z cesty je odebere. Vrací počet převzatých položek.
   */
  function adopt(t) {
    const p = t && t.pretrip;
    if (!p || typeof p !== 'object' || !('done' in p)) return 0;
    const done = cleanDone(p.done, customOf(t));
    delete p.done;
    if (done.length) writeDone(tripKey(t), Object.fromEntries(done.map(id => [id, true])));
    return done.length;
  }

  /* ---------- podnebí ---------- */
  const climates = new Map(); // klíč místa → { data: { hi, lo, p } | null, done, err?, at? (čas výpadku) }
  const placeKey = p => (Number.isFinite(+p.lat) && Number.isFinite(+p.lon) && p.lat != null && p.lon != null ? `${(+p.lat).toFixed(1)},${(+p.lon).toFixed(1)}` : p.iata ? `iata:${p.iata}` : null);
  const okSeries = a => Array.isArray(a) && a.length === 12 && a.every(x => typeof x === 'number' && Number.isFinite(x));
  /** Místa cesty pro podnebí: místa trasy, cíl (vlakem město příjezdu), jinak letiště příletu. */
  function placesOf(t, multi, ov) {
    if (multi) return t.route.bases.map(b => ({ name: b.name, lat: b.lat, lon: b.lon })).filter(placeKey);
    if (ov && t.overland.to) return [{ name: t.overland.to.label, lat: t.overland.to.lat, lon: t.overland.to.lon }].filter(placeKey);
    const d = t.dest || {}, c = t.cityCenter;
    const p = c && c.lat != null ? { name: d.label || c.label, lat: c.lat, lon: c.lon } : { name: d.label, lat: d.lat, lon: d.lon, iata: t.flight && t.flight.out && /^[A-Z]{3}$/.test(t.flight.out.to || '') ? t.flight.out.to : null };
    return placeKey(p) ? [{ ...p, name: String(p.name || '').replace(/ \(.*\)$/, '') }] : [];
  }
  function fetchClimate(p) {
    const k = placeKey(p);
    // po výpadku (err) znovu až po minutě – hned by překreslení po chybě (scheduleRefresh) zkoušelo dotaz dokola
    // a bez nového pokusu by nainstalovaná aplikace bez obnovení stránky podnebí už nikdy neukázala (jako seasonOf v app.js)
    const old = k && climates.get(k);
    if (!k || (old && !(old.err && Date.now() - old.at > 6e4)) || typeof fetch !== 'function') return;
    const hit = { data: null, done: false };
    climates.set(k, hit);
    const url = k.startsWith('iata:') ? `api/climate?iata=${encodeURIComponent(p.iata)}` : `api/climate?lat=${(+p.lat).toFixed(3)}&lon=${(+p.lon).toFixed(3)}`;
    // 404 = místo bez údajů, 400 = neznámé letiště (napořád stejné); výpadek sítě nebo serveru (err) není „bez podnebí“ –
    // seznam pro plánovač z něj nevznikne (z 400 by nevznikl nikdy a nová cesta by měla napořád jen obecný seznam)
    fetch(url).then(r => { if (r.status >= 500 || r.status === 429) throw new Error(`HTTP ${r.status}`); return r.ok ? r.json() : null; }).then(j => {
      hit.data = j && okSeries(j.hi) && okSeries(j.lo) && okSeries(j.p) ? { hi: j.hi, lo: j.lo, p: j.p } : null;
    }, () => { hit.err = true; hit.at = Date.now(); }).then(() => {
      hit.done = true;
      scheduleRefresh();
    });
  }
  /** Měsíce cesty (0–11) od odjezdu do návratu. */
  function monthsOf(start, end) {
    if (!isYmd(start)) return [];
    const last = isYmd(end) && end >= start ? end : start, out = new Set();
    for (let d = start, i = 0; d <= last && i < 400; d = addDays(d, 1), i++) out.add(+d.slice(5, 7) - 1);
    return [...out];
  }
  /**
   * Souhrn podnebí míst v měsících cesty: { places: [{ name, hi, minHi, lo, p }], hi, minHi, lo, p } | null.
   * hi = nejteplejší průměrné denní maximum, minHi = nejchladnější maximum, lo = nejnižší minimum, p = nejvíc srážek (mm/měsíc).
   */
  function summarize(list, months) {
    const rows = (Array.isArray(list) ? list : []).filter(x => x && okSeries(x.hi) && okSeries(x.lo) && okSeries(x.p));
    if (!rows.length || !months.length) return null;
    const pick = a => months.map(m => a[m]);
    const places = rows.map(x => ({ name: String(x.name || ''), hi: Math.max(...pick(x.hi)), minHi: Math.min(...pick(x.hi)), lo: Math.min(...pick(x.lo)), maxLo: Math.max(...pick(x.lo)), p: Math.max(...pick(x.p)) }));
    return {
      places, hi: Math.max(...places.map(x => x.hi)), minHi: Math.min(...places.map(x => x.minHi)),
      lo: Math.min(...places.map(x => x.lo)), maxLo: Math.max(...places.map(x => x.maxLo)), p: Math.max(...places.map(x => x.p)),
    };
  }

  /* ---------- kontext cesty ---------- */
  /**
   * Co pravidla potřebují vědět o cestě z průvodce: země (isos), přestupy (via), termín, noci, auto na místě, doprava
   * (let / vlak-bus), zavazadla, kategorie programu, štítky zemí, podnebí, aktivity.
   * o = { isos, via, ret, climate } – přebije odvozené hodnoty (shrnutí je zná; testy dodají podnebí rovnou:
   * climate = [{ name, hi: [12], lo: [12], p: [12] }]).
   */
  function contextOf(t, o = {}) {
    const T = window.Trip;
    const ov = Boolean(t.overland && t.overland.on && t.overland.out);
    const out = ov ? t.overland.out : t.flight && t.flight.out;
    const back = ov ? t.overland.back : t.flight && t.flight.back;
    const start = out && isYmd(out.date) ? out.date : null;
    let end = isYmd(o.ret) ? o.ret : back && isYmd(back.date) ? back.date : null;
    if (!end && T && T.stayDates) { try { end = T.stayDates(t).checkout; } catch (e) { /* bez termínu */ } }
    if (!end && start) end = addDays(start, t.nightsOneWay || 3);
    const multi = Boolean(t.route && t.route.mode === 'multi' && Array.isArray(t.route.bases) && t.route.bases.length >= 2);
    let isos = o.isos;
    if (!isos) { try { isos = T && T.tripCountries ? T.tripCountries(t) : null; } catch (e) { isos = null; } }
    isos = uniq(isos || [t.dest && t.dest.cc]);
    const via = uniq(o.via).filter(x => !isos.includes(x));
    // auto na místě: vybrané auto, nebo trasa autem přes víc míst, dokud ho cestovatel výslovně neodmítl
    const carMode = t.car && t.car.mode;
    // (kombinovaná trasa: aspoň jeden úsek autem – route.legModes z průvodce)
    const car = carMode ? carMode !== 'skip' : multi && (t.route.transport === 'car' || (Array.isArray(t.route.legModes) && t.route.legModes.some(m => m && m.m === 'car')));
    const cats = new Set();
    for (const p of multi ? t.route.bases.map(b => b.plan) : [t.plan]) {
      for (const d of (p && Array.isArray(p.days) ? p.days : [])) {
        for (const x of (d && Array.isArray(d.items) ? d.items : [])) if (x && typeof x.category === 'string') cats.add(x.category);
      }
    }
    const tags = isos.flatMap(i => (country(i) && Array.isArray(country(i).tags) ? country(i).tags : [])).join(' ');
    // cíl je hlavní město země (do 25 km od něj): výlet do města – turistiku a sníh podle štítků země (Alpy, hory)
    // nezapínat (Vídeň, Oslo, Bratislava dřív dostaly pevné boty, čelovku a pojištění na hory)
    const d0 = t.dest || {}, cap = !multi && Number.isFinite(+d0.lat) && Number.isFinite(+d0.lon) && isos.some(i => {
      const ll = country(i) && country(i).capLL;
      return Array.isArray(ll) && Math.hypot(+d0.lat - ll[0], (+d0.lon - ll[1]) * Math.cos(ll[0] * Math.PI / 180)) * 111 <= 25;
    });
    const months = monthsOf(start, end);
    let climate = null, pending = false, climateErr = false;
    if (o.climate !== undefined) climate = summarize(o.climate, months);
    else {
      const places = placesOf(t, multi, ov);
      places.forEach(fetchClimate);
      const got = places.map(p => ({ p, hit: climates.get(placeKey(p)) }));
      pending = typeof fetch === 'function' && got.some(x => !x.hit || !x.hit.done);
      climateErr = got.some(x => x.hit && x.hit.err); // podnebí se nenačetlo (síť, server) – jinak než místo bez údajů
      climate = summarize(got.filter(x => x.hit && x.hit.data).map(x => ({ name: x.p.name, ...x.hit.data })), months);
    }
    // děti 2–11 let a miminka do 2 let (cestující z hledání letů – Trip.sanitizeTrip je drží v mezích)
    const kidN = v => Math.min(9, Math.max(0, Math.round(+v || 0)));
    const ctx = {
      isos, via, start, end, nights: start && end ? nightsBetween(start, end) : t.nightsOneWay || 3, car, kids: kidN(t.children), babies: kidN(t.infants),
      mode: ov ? 'ground' : 'flight', bags: ov ? null : ['none', 'cabin', 'checked'].includes(t.bags) ? t.bags : 'none',
      cats, tags, climate, pending, climateErr, custom: customOf(t), capital: Boolean(cap),
      // ubytování: aspoň noc a ne „neřeším“ (u trasy přes víc míst aspoň jedno místo s ubytováním)
      stay: (start && end ? nightsBetween(start, end) : t.nightsOneWay || 3) >= 1 && (multi ? t.route.bases.some(b => !(b && b.stay && b.stay.mode === 'skip')) : !(t.stay && t.stay.mode === 'skip')),
    };
    const chosen = actsOf(t);
    ctx.acts = new Set(chosen || defaultActs(ctx));
    ctx.actsChosen = Boolean(chosen);
    return ctx;
  }
  /** Aktivity zvolené u cesty (t.pretrip.acts – i ze sdíleného odkazu, proto jen známé hodnoty); null = výchozí. */
  function actsOf(t) {
    const a = t && t.pretrip && Array.isArray(t.pretrip.acts) ? t.pretrip.acts : null;
    return a ? ACT_IDS.filter(id => a.includes(id)) : null;
  }
  /**
   * Text vlastní položky: bez znaků pro HTML (<>"`), řídicích znaků a obracení směru textu, apostrof typografický
   * (obyčejný by sdílený odkaz vypustil), mezery sloučené, nejvýš OWN_LEN znaků (i bez rozpůleného emoji).
   */
  const ownText = v => (typeof v === 'string' ? v.replace(/'/g, '’').replace(/[<>"`\u202a-\u202e\u2066-\u2069]/g, '').replace(/[\x00-\x1f\x7f]/g, ' ')
    .replace(/\s+/g, ' ').trim().slice(0, OWN_LEN).replace(/[\uD800-\uDBFF][\uDC00-\uDFFF]|[\uD800-\uDFFF]/g, m => (m.length === 2 ? m : '')).trim() : '');
  /** Vlastní položky seznamu věcí (t.pretrip.custom – i ze sdíleného odkazu, proto znovu pročištěné): [{ id: 'my-3', text }]. */
  function customOf(t) {
    const out = [];
    for (const x of t && t.pretrip && Array.isArray(t.pretrip.custom) ? t.pretrip.custom : []) {
      const id = x && typeof x.id === 'string' && /^my-\d{1,3}$/.test(x.id) ? x.id : '', text = x ? ownText(x.text) : '';
      if (id && text && !out.some(y => y.id === id)) out.push({ id, text });
      if (out.length >= OWN_MAX) break;
    }
    return out;
  }
  /** Výchozí aktivity: podle kategorií v programu, štítků země a podnebí v termínu. */
  function defaultActs(ctx) {
    const c = ctx.climate, cats = ctx.cats, out = [];
    // u moře už od 22 °C přes den: Marsa Alam v prosinci (~23 °C, moře 24 °C) nebo Kanáry v zimě jsou pořád na koupání
    if (cats.has('beach') || (BEACH_TAGS.test(ctx.tags) && c && c.hi >= 22)) out.push('beach');
    // sníh v horské zemi už od 5 °C přes den (Innsbruck v lednu ~4 °C u letiště, ve skiareálu pod nulou) – pak místo turistiky
    const snowy = Boolean(c) && c.minHi <= 5 && SNOW_TAGS.test(ctx.tags) && !ctx.capital;
    // hory a treky podle štítků země jen bez programu (program ve městě = výlet do hor neplánuje) a mimo hlavní město
    if (cats.has('nature') || (!cats.size && !ctx.capital && HIKE_TAGS.test(ctx.tags) && !(c && c.minHi <= 3) && !snowy)) out.push('hike');
    if (!cats.size || CITY_CATS.some(x => cats.has(x))) out.push('city');
    if (snowy) out.push('snow');
    return out;
  }

  /* ---------- pravidla: co zařídit ---------- */
  /** Věta o povinném pojištění z poznámky ke vstupu („nutný pas, pojištění min. 10 000 EUR.“); jinak ''. */
  function insuranceNote(r) {
    if (!r || typeof r.notes !== 'string') return '';
    // věty a části za středníkem („31. 12. 2026“ ani „min. 10 000“ větu nekončí – za tečkou nenásleduje velké písmeno)
    const parts = r.notes.replace(/\.\s+(?=[A-ZÁČĎÉĚÍŇÓŘŠŤÚŮÝŽ])/g, '.\n').split(/;\s*|\n/);
    return parts.filter(s => /pojištění|pojistit/i.test(s)).map(s => s.trim().replace(/\.$/, '')).join('; ');
  }
  /** Řidičský průkaz v zemi: { n: ok|rec|req|transl|local|?, f?: 1949|1968|any, t?, s?, conv? }. */
  function drivingOf(iso) {
    const d = DATA.driving;
    if (own(d, iso)) return d[iso];
    if (isEea(iso)) return { n: 'ok', t: 'V EU a EHP platí český řidičský průkaz, mezinárodní není potřeba.', s: src().idp };
    return { n: '?', conv: own(DATA.conv, iso) ? DATA.conv[iso] : null };
  }
  const CONV_TXT = { both: 'Ženevské (1949) i Vídeňské (1968) úmluvy', 1949: 'Ženevské úmluvy (1949)', 1968: 'Vídeňské úmluvy (1968)' };
  const FORM_TXT = { 1949: 'vzor 1949', 1968: 'vzor 1968' };
  // Doklady k zemi na webu MZV (vstupní podmínky odkazují na „Víza“, řidičský průkaz bývá v „Doklady“)
  const mzvDocs = iso => { const r = entry(iso); return r && /^https:\/\/mzv\.gov\.cz\/.+\/cestovani\/[\w-]+\.html$/.test(r.source || '') ? r.source.replace(/[\w-]+\.html$/, 'documents.html') : src().idp; };
  /**
   * Který vzor mezinárodního řidičského průkazu (MŘP) vyřídit: { forms: ['1949', '1968'], need, rec }.
   * need = země, kde je MŘP nutný (i s překladem / místním povolením), rec = doporučený.
   * „any“ (uznávají oba vzory) splní kterýkoli jiný potřebný vzor; samotné „any“ → 1968 (platí 3 roky).
   */
  function idpPlan(rows) {
    // místní povolení se vydává na základě MŘP (Srí Lanka, Grenada) → MŘP je potřeba i tam
    const need = rows.filter(r => ['req', 'transl'].includes(r.n) || (r.n === 'local' && (r.f || /MŘP/.test(r.t || ''))));
    const rec = rows.filter(r => r.n === 'rec');
    const strict = new Set([...need, ...rec].map(r => r.f).filter(f => f === '1949' || f === '1968'));
    const flex = [...need, ...rec].some(r => r.f === 'any');
    const forms = strict.size ? [...strict].sort() : flex ? ['1968'] : [];
    return { forms, need, rec };
  }
  const formsTxt = forms => (forms.length === 2 ? ' (oba vzory: 1949 i 1968)' : forms.length ? ` (${FORM_TXT[forms[0]]})` : '');
  const VERDICT = {
    ok: ['ok', 'stačí český ŘP'], rec: ['rec', 'MŘP doporučen'], req: ['must', 'nutný MŘP'], transl: ['must', 'jen s úředním překladem nebo MŘP'],
    local: ['must', 'nutné místní povolení'], '?': ['unk', 'neověřeno'],
  };
  /** Zásuvky v zemi: { types: ['A','B'], v: '120', hz: '60', fit: 'ok'|'part'|'no', low } | null. */
  function plugOf(iso) {
    const p = own(DATA.plugs, iso) ? DATA.plugs[iso] : null;
    if (!p) return null;
    const types = String(p.t).split(',').filter(Boolean);
    const fit = types.some(x => x === 'E' || x === 'F') ? 'ok' : types.includes('C') ? 'part' : 'no';
    const low = p.v ? String(p.v).split('/').some(v => +v < 200) : false;
    return { types, ...(p.m ? { main: String(p.m).split(',') } : {}), v: p.v || null, hz: p.hz, fit, low };
  }

  /**
   * Položky „Co zařídit“: [{ id, icon, level: must|rec|info, title, short, lines: [html], links: [[url, text]] }].
   * Pořadí: pojištění, povinný online formulář k příletu (TDAC…), EHIC, DROZD, řidičský průkaz, očkování, zásuvky, měna.
   */
  function todos(ctx) {
    if (!DATA) return [];
    const S = src(), out = [], dest = ctx.isos;
    if (!dest.length) return out;
    const ehicSet = new Set(DATA.health.ehic), contract = DATA.health.contract;
    const ehic = dest.filter(i => ehicSet.has(i)), ctr = dest.filter(i => own(contract, i)), third = dest.filter(i => !ehicSet.has(i) && !own(contract, i));

    // 1) cestovní pojištění – vždy
    const ins = ['Bez pojištění léčebných výloh MZV nedoporučuje vůbec vycestovat. Přečti si, co pojistka kryje a jaké má limity.'];
    if (third.length) ins.push(`<b>${esc(names(third))}</b>: mimo EU, EHP, Švýcarsko a Velkou Británii ošetření platíš sám – česká zdravotní pojišťovna proplatí jen neodkladnou péči, a to nejvýš do výše českých cen. Pojištění kryje léčení, převoz domů i asistenční službu.`);
    if (ctr.length) ins.push(`<b>${esc(names(ctr))}</b>: smluvní stát – ze zdravotního pojištění máš nárok jen na nutnou a neodkladnou péči, Kancelář zdravotního pojištění doporučuje i cestovní pojištění.`);
    if (!third.length && !ctr.length) ins.push('I tam, kde platí EHIC, se vyplatí: EHIC nekryje spoluúčast, převoz do ČR ani asistenční službu.'); // i Británie, Island, Švýcarsko – ne „v EU“
    for (const i of dest) { const n = insuranceNote(entry(i)); if (n) ins.push(`<b>Podmínka vstupu – ${esc(name(i))}:</b> ${esc(n)}.`); }
    const risky = ['hike', 'snow'].filter(a => ctx.acts.has(a));
    if (risky.length) ins.push(`Ověř, že pojistka kryje i ${risky.length === 2 ? 'horskou turistiku a zimní sporty' : risky[0] === 'hike' ? 'turistiku na horách' : 'zimní sporty'} – úrazy při sportu běžná pojistka krýt nemusí.`);
    out.push({ id: 'ins', icon: '🛡️', level: 'must', title: 'Sjednej cestovní pojištění léčebných výloh', short: 'cestovní pojištění', lines: ins, links: [[S.desatero, 'MZV: Desatero na cesty'], [S.kzpInsurance, 'KZP: cestovní pojištění vs. EHIC']] });

    // 1b) povinný online formulář k příletu (TDAC, eTravel, MDAC…) – jen cílové země, přestup bez vstupu ho nepotřebuje
    const forms = window.Entry && Entry.form ? dest.map(i => ({ i, f: Entry.form(i) })).filter(x => x.f) : [];
    if (forms.length) {
      const when = f => `${f.free ? 'zdarma, ' : ''}${Entry.formWhen(f)}`;
      const one = forms.length === 1 && forms[0].f;
      out.push({
        id: 'form', icon: '📝', level: 'must',
        title: one ? `Vyplň ${Entry.formName(one)} – ${when(one)}` : `Vyplň povinné online formuláře: ${forms.map(x => x.f.name).join(', ')}`,
        short: one ? `online formulář ${one.name}` : 'online formuláře k příletu',
        lines: [
          ...forms.map(({ i, f }) => `${flagOf(i)}<b>${esc(name(i))}:</b> ${esc(Entry.formName(f))} – ${esc(when(f))}.${f.afterDays ? '' : ' Potvrzení (QR kód) měj v mobilu.'}`),
          'Vyplň jen na oficiálním webu – stránky, které za formulář chtějí poplatek, jsou zprostředkovatelé.',
        ],
        links: forms.map(({ i, f }) => [f.url, `${f.name}${forms.length > 1 ? ` (${name(i)})` : ''} – ${/^https:\/\/(www\.)?mzv\.gov\.cz\//.test(f.url) ? 'informace MZV' : 'oficiální web'}`]),
      });
    }

    // 2) EHIC a smluvní státy
    if (ehic.length || ctr.length) {
      const lines = [];
      if (ehic.length) {
        lines.push(`Platí v zemích: <b>${esc(names(ehic))}</b> – nárok na lékařsky nezbytnou péči za stejných podmínek jako místní, u lékařů a nemocnic napojených na veřejný systém (se stejnou spoluúčastí). Převoz domů nekryje, cestovní pojištění nenahrazuje.`);
        lines.push('U VZP je EHIC přímo modrý průkaz pojištěnce – zkontroluj jeho platnost; když chybí, pojišťovna vystaví náhradní Potvrzení.');
      }
      for (const i of ctr) lines.push(`<b>${esc(name(i))}:</b> ${esc(contract[i])}`);
      const forms = ctr.filter(i => /CZ\/[A-Z]{2} 111/.test(contract[i]));
      const title = ehic.length || forms.length < ctr.length ? 'Vezmi Evropský průkaz zdravotního pojištění (EHIC)' : `Vyžádej si u pojišťovny formulář pro ${names(forms)}`;
      out.push({ id: 'ehic', icon: '💳', level: 'must', title, short: ehic.length || forms.length < ctr.length ? 'zkontrolovat EHIC' : 'formulář od zdravotní pojišťovny', lines, links: [[S.kzpTourist, 'KZP: na co mám nárok'], [S.vzpEhic, 'VZP: EHIC'], [S.kzpCountries, 'KZP: podmínky v jednotlivých státech']] });
    }

    // 3) DROZD – mimo EU/Schengen nebo do rizikovějších zemí (bezpečnost ≤ 3 z data/countries.json)
    const safety = i => (country(i) && Number.isFinite(country(i).safety) ? country(i).safety : 5);
    const unsafe = dest.filter(i => safety(i) <= 2), drozd = dest.filter(i => !isEuRegime(i) || safety(i) <= 3);
    if (drozd.length) {
      const lines = [];
      if (unsafe.length) lines.push(`⚠️ MZV k zemi <b>${esc(names(unsafe))}</b> vydává varování nebo doporučuje zvýšenou opatrnost – před cestou si přečti aktuální upozornění a zvaž, zda jet.`);
      lines.push('Dobrovolná registrace u ministerstva zahraničí: při mimořádné události (přírodní katastrofa, nepokoje) ti pošle varování e-mailem či SMS a konzulát tě snáz najde. Údaje se smažou 30 dní po návratu; registrovat se dá i v aplikaci Portál občana.');
      lines.push(`Itinerář nech i blízké osobě v ČR. Nouzová linka MZV (nonstop): <b>${esc((DATA.phones && DATA.phones.emergency) || '')}</b>.`);
      out.push({ id: 'drozd', icon: '📝', level: unsafe.length ? 'must' : 'rec', title: 'Zaregistruj cestu v systému DROZD', short: 'registrace v DROZD', lines, links: [[S.drozd, 'Registrace DROZD (MZV)'], [S.drozdInfo, 'MZV: co je DROZD'], ...(unsafe.length ? [[S.warnings, 'MZV: upozornění na cesty']] : [])] });
    }

    // 4) řidičský průkaz – jen s autem na místě
    if (ctx.car) {
      const rows = dest.map(i => ({ iso: i, ...drivingOf(i) }));
      const plan = idpPlan(rows), unknown = rows.filter(r => r.n === '?');
      const lines = rows.map(r => {
        const [cls, label] = VERDICT[r.n] || VERDICT['?'];
        const f = r.f === '1949' || r.f === '1968' ? ` (${FORM_TXT[r.f]})` : r.f === 'any' && r.n !== 'ok' ? ' (kterýkoli vzor)' : '';
        const note = r.n === '?'
          ? `Podmínky si ověř na webu MZV (záložka Doklady). ${r.conv ? `Země je smluvní stranou ${CONV_TXT[r.conv]} o silničním provozu – mezinárodní řidičský průkaz podle ní by měla uznávat.` : 'Země není smluvní stranou úmluv o silničním provozu – mezinárodní průkaz tam platit nemusí, ověř u zastupitelského úřadu.'}`
          : r.t || '';
        return `${flagOf(r.iso)}<b>${esc(name(r.iso))}</b> <span class="pt-v pt-v-${cls}">${esc(label + (cls === 'must' || cls === 'rec' ? f : ''))}</span> ${esc(note)} ${link(r.s || mzvDocs(r.iso), 'zdroj ↗')}`;
      });
      const local = rows.filter(r => r.n === 'local');
      const idp = plan.need.length || plan.rec.length || unknown.length;
      if (idp) lines.push(`MŘP vydá obecní úřad obce s rozšířenou působností na počkání za 200 Kč – vezmi řidičák, doklad totožnosti a fotku 3,5 × 4,5 cm. Vzor 1949 platí 1 rok, vzor 1968 3 roky (nejdéle do konce platnosti řidičáku)${plan.forms.length === 2 ? '; na oba vzory dostaneš dva průkazy (2 fotky)' : ''}.`);
      const title = plan.need.length ? `Vyřiď mezinárodní řidičský průkaz${formsTxt(plan.forms)}`
        : local.length ? `Řízení v zemi ${names(local.map(r => r.iso))}: český ani mezinárodní průkaz nestačí`
          : plan.rec.length ? `Zvaž mezinárodní řidičský průkaz${formsTxt(plan.forms)}`
            : unknown.length ? 'Ověř, jestli ti stačí český řidičský průkaz' : 'Řidičský průkaz: stačí český';
      out.push({ id: 'drive', icon: '🚗', level: plan.need.length || local.length ? 'must' : plan.rec.length || unknown.length ? 'rec' : 'info', title, short: plan.need.length ? `mezinárodní řidičský průkaz${formsTxt(plan.forms)}` : 'řidičský průkaz', lines, links: [[S.idp, 'Portál veřejné správy: vydání MŘP']], forms: plan.forms, need: plan.need.length > 0 });
    }

    // 5) očkování a antimalarika (data vstupních podmínek)
    const vac = dest.map(i => ({ i, r: entry(i) })).filter(x => x.r && (x.r.vaccinesRequired || x.r.vaccinesRecommended));
    if (vac.length) {
      const strict = vac.some(x => x.r.vaccinesRequired && !COND.test(x.r.vaccinesRequired));
      out.push({
        id: 'vacc', icon: '💉', level: strict ? 'must' : 'rec', title: 'Očkování: poraď se s lékařem nebo v očkovacím centru', short: 'očkování (konzultace)',
        lines: vac.map(x => `<b>${esc(name(x.i))}:</b> ${x.r.vaccinesRequired ? `povinné – ${esc(x.r.vaccinesRequired)}${x.r.vaccinesRecommended ? '; ' : ''}` : ''}${x.r.vaccinesRecommended ? `doporučené – ${esc(x.r.vaccinesRecommended)}` : ''}`),
        links: [],
      });
    }

    // 6) zásuvky a napětí
    const plugs = dest.map(i => ({ i, p: plugOf(i) }));
    if (plugs.some(x => x.p)) {
      const bad = plugs.filter(x => x.p && x.p.fit !== 'ok');
      const FIT = { ok: 'české zástrčky pasují', part: 'pasují jen ploché dvoukolíkové zástrčky (europlug), na ostatní adaptér', no: 'potřebuješ adaptér' };
      const lines = plugs.map(({ i, p }) => (p
        ? `${flagOf(i)}<b>${esc(name(i))}</b>: zásuvky typ ${esc(p.types.join(', '))}${p.v ? ` · ${esc(p.v)} V` : ''} / ${esc(p.hz)} Hz – <span class="pt-v pt-v-${p.fit === 'ok' ? 'ok' : p.fit === 'part' ? 'rec' : 'must'}">${esc(FIT[p.fit])}</span>${p.low ? ` · nižší napětí: spotřebiče se štítkem 100–240 V (nabíječky telefonů a notebooků) fungují, fén, kulmu nebo konvici ber jen dvounapěťové` : ''}${p.v ? '' : ' · napětí ověř'}`
        : `${flagOf(i)}<b>${esc(name(i))}</b>: údaje o zásuvkách nemám – ověř před cestou`));
      out.push({ id: 'plug', icon: '🔌', level: bad.length ? 'rec' : 'info', title: bad.length ? 'Kup cestovní adaptér do zásuvky' : 'Zásuvky: české zástrčky pasují', short: 'cestovní adaptér', lines, links: [[S.plugs, 'Přehled zásuvek a napětí']] });
    }

    // 7) měna a peníze
    const curs = [...new Set(dest.map(i => country(i) && country(i).cur).filter(c => typeof c === 'string' && /^[A-Z]{3}$/.test(c) && c !== 'CZK'))];
    if (curs.length) {
      out.push({
        id: 'money', icon: '💶', level: 'info', title: `Měna: ${curs.map(c => `${curName(c)} (${c})`).join(', ')}`, short: 'peníze',
        lines: ['Peníze a karty si rozděl na víc míst a měj záložní kartu zvlášť; trochu hotovosti v místní měně se hodí hned po příjezdu.'], links: [],
      });
    }
    return out;
  }

  /* ---------- pravidla: co sbalit ---------- */
  /** Seznam věcí po skupinách: [{ id, icon, title, items: [{ id, text, note? }] }]. */
  function pack(ctx) {
    const groups = [];
    const group = (id, icon, title) => { const g = { id, icon, title, items: [] }; groups.push(g); return g; };
    const has = (g, id) => g.items.some(x => x.id === id);
    const add = (g, id, text, note) => { if (!has(g, id)) g.items.push(note ? { id, text, note } : { id, text }); };
    const dest = ctx.isos, all = [...dest, ...ctx.via], c = ctx.climate, acts = ctx.acts, flight = ctx.mode === 'flight';
    const rows = dest.map(i => ({ i, r: entry(i) })).filter(x => x.r);
    // komáři a malárie podle doporučených očkování (povinná žlutá zimnice „při příletu z rizikové země“ se cesty z ČR netýká)
    const texts = rows.map(x => x.r.vaccinesRecommended || '').join(' ');

    // doklady a peníze
    const docs = group('docs', '🛂', 'Doklady a peníze');
    if (window.Entry && Entry.ready() && all.some(i => entry(i))) {
      const pass = all.some(i => entry(i) && !entry(i).idCard);
      let until = null;
      try { for (const x of Entry.checklist(dest, { ret: ctx.end })) if (x.until && (!until || x.until > until)) until = x.until; } catch (e) { /* bez lhůty */ }
      if (pass) add(docs, 'doc-pass', 'Cestovní pas', until ? `platný aspoň do ${dmy(until)}` : 'občanský průkaz nestačí');
      else add(docs, 'doc-op', 'Občanský průkaz (nebo pas)', until ? `platný aspoň do ${dmy(until)}` : '');
      for (const i of all) {
        const r = entry(i), k = r && Entry.kind(r);
        if (!k || !k.need || (ctx.via.includes(i) && r.transitEta !== true)) continue;
        if (r.visa === 'voa') add(docs, `doc-voa-${i}`, `Na vízum při příletu (${name(i)}): poplatek a doklady podle podmínek vstupu`);
        else add(docs, `doc-reg-${i}`, `Potvrzení: ${Entry.regName(r)} (${name(i)})`, 'vytištěné i v mobilu');
      }
      // povinný online formulář k příletu (TDAC…) – potvrzení s QR kódem; jen cílové země
      for (const i of dest) { const f = Entry.form && Entry.form(i); if (f && !f.afterDays) add(docs, `doc-arr-${i}`, `Potvrzení: ${f.name} (${name(i)})`, 'QR kód v mobilu'); }
    } else add(docs, 'doc-id', 'Cestovní pas nebo občanský průkaz', 'co platí, ukáže blok 🛂 Před cestou');
    // dítě potřebuje vlastní cestovní doklad (zápis do pasu rodiče od roku 2012 neplatí); kde stačí OP, stačí i dítěti
    const kids = ctx.kids + ctx.babies;
    if (kids) add(docs, 'doc-kid', `Vlastní doklad pro ${kids === 1 ? 'dítě' : 'každé dítě'}`, `${has(docs, 'doc-pass') ? 'cestovní pas' : has(docs, 'doc-op') ? 'občanský průkaz nebo pas' : 'pas, nebo občanský průkaz, kde stačí'} – zápis v pasu rodiče neplatí`);
    add(docs, 'doc-copy', 'Kopie dokladů', 'papírově i v mobilu, odděleně od originálů');
    add(docs, 'doc-ins', 'Doklad o cestovním pojištění', 'a telefon na asistenční službu');
    if (DATA) {
      if (dest.some(i => DATA.health.ehic.includes(i) || ['RS', 'ME', 'MK'].includes(i))) add(docs, 'doc-ehic', 'Evropský průkaz zdravotního pojištění (EHIC)', kids ? 'každý má svůj, i děti' : '');
      for (const i of dest) { const m = own(DATA.health.contract, i) && /CZ\/[A-Z]{2} 111/.exec(DATA.health.contract[i]); if (m) add(docs, `doc-form-${i}`, `Formulář ${m[0]} od zdravotní pojišťovny (${name(i)})`); }
    }
    // očkovací průkaz: žlutá zimnice doporučená (země s rizikem), nebo povinná bez podmínky příletu z rizikové země
    const yf = /žlut\S* zimnic/i;
    if (rows.some(x => yf.test(x.r.vaccinesRecommended || ''))) add(docs, 'doc-vacc', 'Mezinárodní očkovací průkaz', 'když se necháš očkovat proti žluté zimnici');
    else if (rows.some(x => yf.test(x.r.vaccinesRequired || '') && !COND.test(x.r.vaccinesRequired))) add(docs, 'doc-vacc', 'Mezinárodní očkovací průkaz', 'očkování proti žluté zimnici je podmínkou vstupu');
    if (ctx.car) {
      add(docs, 'doc-dl', 'Řidičský průkaz');
      const drive = DATA ? idpPlan(dest.map(i => ({ iso: i, ...drivingOf(i) }))) : null;
      if (drive && (drive.need.length || drive.rec.length)) add(docs, 'doc-idp', `Mezinárodní řidičský průkaz${formsTxt(drive.forms)}`, drive.need.length ? '' : 'doporučený');
      add(docs, 'doc-card-car', 'Platební karta na jméno řidiče', 'kauce v půjčovně – ověř její podmínky');
    }
    add(docs, 'doc-tickets', flight ? 'Letenky a palubní vstupenky' : 'Jízdenky na vlak / autobus', 'v mobilu nebo vytištěné');
    // jen to, co se rezervuje (výlet na den bez ubytování a auta potvrzení nemá)
    if (ctx.stay || ctx.car) add(docs, 'doc-stay', ctx.stay && ctx.car ? 'Potvrzení rezervací (ubytování, auto)' : ctx.stay ? 'Potvrzení rezervace ubytování' : 'Potvrzení rezervace auta');
    add(docs, 'doc-card', 'Platební karta a záložní karta');
    const curs = [...new Set(dest.map(i => country(i) && country(i).cur).filter(x => typeof x === 'string' && /^[A-Z]{3}$/.test(x) && x !== 'CZK'))];
    if (curs.length) add(docs, 'doc-cash', `Trochu hotovosti: ${curs.map(curName).join(', ')}`);

    // zdraví
    const health = group('health', '💊', 'Zdraví a hygiena');
    add(health, 'hl-meds', 'Léky, které užíváš', 'i se zásobou na pár dní navíc');
    add(health, 'hl-kit', 'Lékárnička', 'náplasti, dezinfekce, léky na bolest, horečku a průjem');
    add(health, 'hl-toil', 'Hygienické potřeby', flight && ctx.bags !== 'checked' ? 'tekutiny do příručního zavazadla jen v balení do 100 ml' : '');
    if ((c && c.hi >= 22) || acts.has('beach') || acts.has('snow')) add(health, 'hl-sun', 'Opalovací krém s vysokým faktorem');
    // komáři: jen kde o nich mluví zdravotní doporučení a v termínu není zima
    if (MOSQUITO.test(texts) && (!c || c.hi >= 18)) add(health, 'hl-rep', 'Repelent proti komárům');
    if (MALARIA.test(texts)) add(health, 'hl-mal', 'Antimalarika', 'jen po poradě s lékařem');

    // oblečení podle podnebí
    const clo = group('clothes', '👕', 'Oblečení');
    const days = Math.max(1, ctx.nights + 1);
    add(clo, 'cl-under', `Spodní prádlo a ponožky (${Math.min(days, 7)}×)`, days > 7 ? 'na delší cestu počítej s praním' : '');
    if (ctx.nights >= 1) add(clo, 'cl-sleep', 'Oblečení na spaní'); // výlet tam a zpět v jeden den bez spaní
    if (c) {
      if (c.hi >= 27) add(clo, 'cl-light', 'Lehké vzdušné oblečení (trička, kraťasy)', `přes den až ~${degC(c.hi)}`);
      else if (c.hi >= 20) add(clo, 'cl-tee', 'Trička a lehké kalhoty nebo kraťasy', `přes den ${spanC(c.minHi, c.hi)}`);
      else add(clo, 'cl-long', c.hi <= 8 ? 'Teplé dlouhé kalhoty a vrstvy s dlouhým rukávem' : 'Dlouhé kalhoty a tričko s dlouhým rukávem', `přes den ${spanC(c.minHi, c.hi)}`);
      const cold = c.lo <= 3 || c.minHi <= 8;
      if (cold) add(clo, 'cl-warm', 'Teplá zimní bunda', `ráno kolem ${degC(c.lo)}`);
      else if (c.minHi <= 14 || c.lo <= 8) add(clo, 'cl-jacket', 'Přechodová bunda', `ráno a večer kolem ${degC(c.lo)}`);
      if (c.lo <= 15 && !cold) add(clo, 'cl-layer', 'Mikina nebo svetr', `na večer, kolem ${degC(c.lo)}`);
      if (cold) add(clo, 'cl-sweater', 'Teplý svetr nebo fleece');
      if (c.lo <= 0 || c.minHi <= 5) add(clo, 'cl-hat', 'Čepice, rukavice a šála');
      if (c.minHi <= 0) { add(clo, 'cl-thermo', 'Termoprádlo a teplé ponožky'); add(clo, 'cl-boots', 'Zimní boty s pevnou podrážkou', c.p >= 60 ? 'nepromokavé – srážky padají jako sníh' : ''); }
      if (c.hi >= 24) { add(clo, 'cl-cap', 'Kšiltovka nebo klobouk proti slunci'); add(clo, 'cl-sunglass', 'Sluneční brýle'); }
      // v mrazu prší sníh – deštník nepomůže (stačí nepromokavé boty a bunda výš)
      if (c.hi > 3) {
        if (c.p >= 200) add(clo, 'cl-rainjacket', 'Nepromokavá bunda nebo pončo', `období dešťů – až ~${c.p}\u00a0mm srážek za měsíc`);
        else if (c.p >= 90) add(clo, 'cl-umbrella', 'Skládací deštník nebo pláštěnka', `srážky ~${c.p}\u00a0mm za měsíc`);
      }
    } else add(clo, 'cl-weather', 'Oblečení podle počasí', ctx.pending ? 'podnebí v termínu cesty načítám…' : 'předpověď zkontroluj pár dní před odjezdem');
    if (acts.has('city') || acts.has('hike')) add(clo, 'cl-shoes', 'Pohodlné boty na celodenní chození');
    if (ctx.cats.has('church') || SACRED_TAGS.test(ctx.tags)) add(clo, 'cl-modest', 'Oblečení zakrývající ramena a kolena', 'do kostelů a chrámů tě jinak nemusí pustit');

    // aktivity
    if (acts.size) {
      const gear = group('acts', '🎒', 'Na výlety, pláž a hory');
      if (acts.has('beach')) {
        add(gear, 'ac-swim', 'Plavky');
        add(gear, 'ac-towel', 'Osuška na pláž');
        add(gear, 'ac-sandals', 'Žabky nebo sandály do vody');
        if (!has(clo, 'cl-sunglass')) add(gear, 'ac-sunglass', 'Sluneční brýle');
      }
      if (acts.has('hike')) {
        add(gear, 'ac-boots', 'Pevné boty do terénu');
        add(gear, 'ac-pack', 'Batoh na celodenní výlet');
        add(gear, 'ac-bottle', 'Láhev na vodu');
        if (!has(clo, 'cl-rainjacket')) add(gear, 'ac-shell', 'Nepromokavá bunda do hor');
        add(gear, 'ac-lamp', 'Čelovka');
      }
      if (acts.has('snow')) {
        if (!has(clo, 'cl-thermo')) add(gear, 'ac-thermo', 'Termoprádlo');
        if (!has(clo, 'cl-hat')) add(gear, 'ac-gloves', 'Zimní rukavice a čepice');
        add(gear, 'ac-goggles', 'Sluneční nebo lyžařské brýle');
        add(gear, 'ac-lips', 'Krém na rty s UV filtrem');
      }
      if (acts.has('city')) add(gear, 'ac-daybag', 'Malý batoh nebo taška přes rameno');
      if (!gear.items.length) groups.pop();
    }

    // děti: autosedačka k půjčenému autu (směrnice 2003/20/ES: do 150 cm, státy smějí 135 cm), zabavení na cestu, miminko
    if (kids) {
      const kg = group('kids', '🧸', 'Pro děti');
      if (ctx.car) add(kg, 'kd-seat', 'Dětská autosedačka', `${dest.every(isEea) ? 'v EU povinná pro děti do 135–150 cm podle země' : 'pravidla a výška dítěte se liší podle země'} – objednej ji k autu, nebo vezmi vlastní`);
      if (ctx.kids) add(kg, 'kd-fun', 'Zábava na cestu', 'knížka, hra, sluchátka');
      if (ctx.babies) add(kg, 'kd-baby', 'Plenky, vlhčené ubrousky a jídlo pro miminko', flight ? 'dětskou výživu a mléko smíš vzít na palubu i nad 100 ml' : '');
    }

    // elektronika
    const tech = group('tech', '🔌', 'Elektronika');
    add(tech, 'tc-charger', 'Nabíječka a kabely k telefonu');
    add(tech, 'tc-power', 'Powerbanka', flight ? 'jen v příručním zavazadle, do odbaveného kufru nesmí' : '');
    if (DATA) {
      // adaptér na každou skupinu zásuvek, kam české zástrčky nepasují (USA a Japonsko = jeden adaptér A/B)
      const need = new Map();
      for (const i of dest) {
        const p = plugOf(i);
        if (!p || p.fit === 'ok') continue;
        // hlavní typ zásuvky (m), když přehled uvádí i historické (Velká Británie: G, ne D a M)
        const types = (p.main || p.types.filter(x => x !== 'C')).join('/') || 'C';
        need.set(types, [...(need.get(types) || []), i]);
      }
      for (const [types, list] of need) add(tech, `tc-adapter-${types.replace(/\//g, '')}`, `Adaptér do zásuvky typu ${types}`, names(list));
    }

    // vlastní položky (přidané v kartě nebo ze sdíleného odkazu) – v kartě s tlačítkem smazat
    const mine = group('own', '✏️', 'Vlastní položky');
    for (const x of ctx.custom || []) mine.items.push({ id: x.id, text: x.text, own: true });

    return groups.filter(g => g.items.length);
  }

  /**
   * Má smysl balit na vrstvy? Chladno (přes den do 18 °C nebo ráno do 10 °C), velký rozdíl mezi dnem a nocí (aspoň
   * 9 °C a noci do 16 °C – Dubaj v lednu ~24 / 15 °C), sníh, nebo hory (turistika zvolená u cesty, nebo výchozí
   * v zemi s horami – ne jen kvůli vodopádům a národním parkům). Ve stálém horku (Bangkok: přes den 30–34 °C, v noci 21–27 °C) ne; bez podnebí
   * jen na hory a sníh.
   */
  function layers(ctx) {
    if (ctx.acts.has('snow') || (ctx.acts.has('hike') && (ctx.actsChosen || MOUNTAIN_TAGS.test(ctx.tags)))) return true;
    const c = ctx.climate;
    return Boolean(c) && (c.minHi <= 18 || c.lo <= 10 || c.places.some(p => p.lo <= 16 && p.hi - p.lo >= 9));
  }
  /** Tipy k zavazadlu podle dopravy a zavazadel z hledání letů (bags: none = jen pod sedadlo, cabin, checked). */
  function bagTips(ctx) {
    if (ctx.mode !== 'flight') return [];
    const tips = [];
    if (ctx.bags === 'none') tips.push(`Letíš jen s malým zavazadlem pod sedadlo – rozměry ověř u aerolinky${ctx.nights >= 5 ? `; na ${ctx.nights} nocí ${layers(ctx) ? 'bal na vrstvy a ' : ''}počítej s praním` : ''}.`);
    else if (ctx.bags === 'cabin') tips.push('Kabinový kufr: rozměry a váhu ověř u aerolinky.');
    else tips.push('Kufr k odbavení: powerbanku a náhradní baterie dej do příručního zavazadla.');
    if (ctx.bags !== 'checked') tips.push('Tekutiny v příručním zavazadle: balení do 100 ml v průhledném uzavíratelném sáčku do 1 l (některá letiště s novými skenery povolují víc – ověř u letiště).');
    return tips;
  }

  /* ---------- připomínky do kalendáře ---------- */
  /**
   * Celodenní připomínky před odjezdem (formát Ics): pojištění (14 dní předem), MŘP (21 dní, jen když je nutný),
   * povinný online formulář k příletu (TDAC: 2 dny – vyplňuje se nejdříve 72 h před příletem),
   * DROZD (3 dny, jen když se doporučuje). Připomínka v minulosti → dnes; v den odjezdu a později žádná.
   * o = { isos, via, ret, today, climate } jako u contextOf.
   */
  function reminders(t, o = {}) {
    if (!DATA || !t) return [];
    const ctx = contextOf(t, o), depart = ctx.start, today = isYmd(o.today) ? o.today : null;
    if (!depart || !ctx.isos.length) return [];
    const list = todos(ctx), byId = id => list.find(x => x.id === id);
    const where = names(ctx.isos);
    const ev = [];
    // odškrtnuté „Zařídit: …“ (Před cestou i Moje cesty) se do kalendáře nepřidá – připomínalo i sjednané pojištění
    const done = doneOf(tripKey(t)), tid = id => (id === 'idp' ? 'drive' : id.replace(/-.*$/, ''));
    const push = (id, days, title, url, lines) => {
      if (done[`todo:${tid(id)}`]) return;
      let date = addDays(depart, -days);
      if (today && date < today) { if (today >= depart) return; date = today; }
      ev.push({ title, start: date, uid: `atlas-pretrip-${id}-${depart}`, url: safeUrl(url) === '#' ? undefined : safeUrl(url), description: [...lines, `Odjezd: ${dmy(depart)}. Stav informací ${checkedTxt()} – před cestou ověř.`].join('\n') });
    };
    push('ins', 14, `🛡️ Sjednat cestovní pojištění (${where})`, src().desatero, ['Pojištění léčebných výloh včetně převozu domů a asistenční služby – MZV bez něj nedoporučuje vycestovat.', byId('ehic') ? 'Vezmi i Evropský průkaz zdravotního pojištění (EHIC), případně formulář od zdravotní pojišťovny.' : '']);
    const drive = byId('drive');
    if (drive && drive.need) push('idp', 21, `🚘 Vyřídit mezinárodní řidičský průkaz${formsTxt(drive.forms)}`, src().idp, ['Obecní úřad obce s rozšířenou působností, na počkání, 200 Kč; s sebou řidičák, doklad totožnosti a fotku 3,5 × 4,5 cm.']);
    // povinný online formulář k příletu: až když je okno otevřené („nejdříve 72 h“ → 2 dny před odletem, i u letu s příletem
    // druhý den), registrace po příjezdu v den odjezdu
    if (byId('form')) {
      for (const i of ctx.isos) {
        const f = Entry.form(i);
        if (!f) continue;
        push(`form-${i}`, f.afterDays ? 0 : f.hours ? Math.max(0, Math.floor(f.hours / 24) - 1) : 2, `📝 Vyplnit ${f.name} (${name(i)})`, f.url,
          [`${name(i)}: povinný online formulář ${Entry.formName(f)} – ${f.free ? 'zdarma, ' : ''}${Entry.formWhen(f)}.`, `${/^https:\/\/(www\.)?mzv\.gov\.cz\//.test(f.url) ? 'Podrobnosti (MZV ČR)' : 'Jen na oficiálním webu'}: ${f.url}`]);
      }
    }
    if (byId('drozd')) push('drozd', 3, `📝 Registrace v systému DROZD (${where})`, src().drozd, ['Dobrovolná registrace cesty u MZV – varování e-mailem či SMS a snazší pomoc při mimořádné události.', `Nouzová linka MZV: ${(DATA.phones && DATA.phones.emergency) || ''}`]);
    return ev.map(e => ({ ...e, description: e.description.split('\n').filter(Boolean).join('\n') }));
  }

  /* ---------- plánovač ---------- */
  /**
   * Seznam „Sbaleno“ pro plánovač (a sdílený plán #plan=): úkoly a věci s odškrtnutím z této cesty; max 80 × 120 znaků.
   * id = položka této karty (todo:ins, pack:doc-op) – odškrtnutí v plánovači a v průvodci je pak jedno a totéž (savedKey).
   */
  function plannerChecklist(t, o = {}) {
    if (!DATA || !t) return null;
    const ctx = contextOf(t, o);
    // podnebí se ještě načítá (nebo se nenačetlo): seznam by místo věcí podle počasí měl „načítám…“ a uložená cesta by
    // o ně přišla i s odškrtnutím (saveToPlanner při null nechá uložený seznam, nová dostane obecný – doplní se později)
    return ctx.pending || ctx.climateErr ? null : checklistOf(t, ctx);
  }
  function checklistOf(t, ctx) {
    const done = doneOf(tripKey(t));
    const items = [
      ...todos(ctx).filter(x => x.level !== 'info').map(x => ({ id: `todo:${x.id}`, t: `Zařídit: ${x.short}` })),
      ...pack(ctx).flatMap(g => g.items.map(x => ({ id: `pack:${x.id}`, t: x.note ? `${x.text} (${x.note})` : x.text }))),
    ];
    return items.slice(0, 80).map(x => ({ t: x.t.replace(/["<>`]/g, '').slice(0, 120), done: Boolean(done[x.id]), id: x.id }));
  }
  /*
   * Uložená cesta z průvodce má v plánovači svůj seznam „Sbaleno“ (kopie plannerChecklist z uložení) a Přehled z něj
   * počítá „Před cestou zbývá zařídit a sbalit“. Odškrtnutí tam a v této kartě průvodce je totéž – jinak uživatel
   * odškrtal v průvodci a Přehled dál hlásil, že zbývá všechno (a naopak). Položky se poznají podle id.
   */
  const CK_ID = /^(todo|pack):[\w-]{1,40}$/;
  /** Klíč odškrtnutí cesty p z plánovače – jako tripKey cesty, kterou z ní otevře „Otevřít v průvodci“ (created =
   *  tripId); cesta jen z plánovače → ''. */
  function savedKey(p) {
    return p && p.wizard && typeof p.wizard === 'object' && Number.isFinite(p.tripId) ? tripKey({ ...p.wizard, created: p.tripId }) : '';
  }
  /*
   * Tatáž cesta i s jiným datem cesty tam: v průvodci jde termín změnit bez nového uložení (vlak/bus místo letu jindy) –
   * klíč karty se pak liší od klíče uložené kopie v plánovači a odškrtnutí by se přestala propisovat. Cestu proto pozná
   * vznik (created = tripId, každá uložená cesta má svůj) a cíl; datum ne. Klíč bez vzniku (0) jen přesně.
   */
  const idOf = k => { const m = /^([1-9]\d*):[\d-]*:(.+)$/.exec(k || ''); return m ? `${m[1]}:${m[2]}` : ''; };
  const sameTrip = (a, b) => Boolean(a && b) && (a === b || (idOf(a) !== '' && idOf(a) === idOf(b)));
  const savedOf = (trips, key) => (key && Array.isArray(trips) ? trips.filter(p => p && Array.isArray(p.checklist) && sameTrip(savedKey(p), key)) : []);
  // cesty plánovače (S z app.js; html() má vlastní proměnnou S se zdroji, proto přes tuhle funkci)
  const plannerTrips = () => (typeof S !== 'undefined' && S && Array.isArray(S.trips) ? S.trips : null);
  // klíč cesty, kterou má teď průvodce (může mít jiné datum než její uložená kopie)
  const wizardKey = () => (typeof S !== 'undefined' && S && S.trip && typeof S.trip === 'object' ? tripKey(S.trip) : '');
  /**
   * Položka x „Sbaleno“ cesty p odškrtnutá (nebo odškrtnutí zrušené) v plánovači → stejně i v kartě průvodce: pod klíčem
   * uložené kopie a, má-li průvodce tutéž cestu s jiným datem, i pod jejím – ať sedí, ať se otevře kterákoli z nich.
   */
  function fromPlanner(p, x) {
    const key = savedKey(p);
    if (!key || !x || !CK_ID.test(x.id || '')) return;
    const live = wizardKey();
    for (const k of new Set([key, sameTrip(live, key) ? live : key])) setDone(k, x.id, Boolean(x.done));
  }
  /**
   * Odškrtnutí id v kartě průvodce (cesta s klíčem key) → položka „Sbaleno“ uložené cesty a odškrtnutí pod klíčem její
   * kopie, když má jiné datum (jinak by ho karta po otevření uložené verze vrátila). → počet změněných položek
   */
  function toPlanner(trips, key, id, on) {
    let n = 0;
    for (const p of savedOf(trips, key)) {
      const k = savedKey(p);
      if (k !== key && CK_ID.test(id || '')) setDone(k, id, Boolean(on));
      const x = p.checklist.find(c => c && c.id === id);
      if (x && Boolean(x.done) !== Boolean(on)) { x.done = Boolean(on); n++; }
    }
    return n;
  }
  /**
   * Při vykreslení karty pro uloženou cestu: seznamu „Sbaleno“ uloženému starší verzí (bez id) doplní id podle textu
   * položky (list = plannerChecklist cesty) a co je odškrtnuté jen na jedné straně, odškrtne i na druhé.
   * → počet změn v plánovači (pak uložit)
   */
  function linkSaved(trips, key, list) {
    let n = 0;
    const done = doneOf(key), add = {}, cur = new Map((list || []).map(x => [x.id, x.t]));
    // spojit jen položky, které karta teď má; vlastní (pack:my-N) i se stejným textem – číslo smazané vlastní položky
    // dostane další přidaná a stará kopie v plánovači by jí jinak předala své odškrtnutí
    const same = c => !list || (cur.has(c.id) && (!/^pack:my-/.test(c.id) || cur.get(c.id) === c.t));
    for (const p of savedOf(trips, key)) {
      for (const c of p.checklist) {
        if (!c || typeof c !== 'object') continue;
        if (!c.id) {
          const m = (list || []).find(x => x.t === c.t);
          if (!m || p.checklist.some(y => y && y.id === m.id)) continue;
          c.id = m.id; n++;
        }
        if (!CK_ID.test(c.id) || !same(c)) continue;
        if (c.done && !done[c.id]) add[c.id] = true;
        else if (!c.done && done[c.id]) { c.done = true; n++; }
      }
    }
    // i pod klíčem uložené kopie s jiným datem (tatáž cesta, viz sameTrip)
    if (Object.keys(add).length) for (const k of new Set([key, ...savedOf(trips, key).map(savedKey)])) writeDone(k, add);
    return n;
  }

  /* ---------- vykreslení ---------- */
  const LEVEL = { must: ['důležité', 'must'], rec: ['doporučeno', 'rec'], info: ['', 'info'] };
  function subtitle(ctx) {
    const bits = [names(ctx.isos)];
    // dny na cestě od odjezdu do návratu (balí se i na den cesty tam a zpět)
    const days = ctx.nights + 1;
    // tam i zpět týž den jedno datum; přes Nový rok i rok u začátku (jinak se „28. 12. – 8. 1. 2027“ čte jako prosinec 2027)
    if (ctx.start && ctx.end) bits.push(ctx.start === ctx.end ? dmy(ctx.start) : `${ctx.start.slice(0, 4) === ctx.end.slice(0, 4) ? dmy(ctx.start).replace(/ \d{4}$/, '') : dmy(ctx.start)} – ${dmy(ctx.end)}`, days === 1 ? '1 den' : days <= 4 ? `${days} dny` : `${days} dní`);
    bits.push(ctx.mode === 'ground' ? 'vlakem / busem' : ctx.bags === 'none' ? 'let jen s malým zavazadlem' : ctx.bags === 'cabin' ? 'let s kabinovým kufrem' : 'let s kufrem k odbavení');
    if (ctx.car) bits.push('auto na místě');
    if (ctx.kids + ctx.babies) bits.push(ctx.kids + ctx.babies === 1 ? 's dítětem' : 's dětmi');
    return bits.filter(Boolean).join(' · ');
  }
  function climateHtml(ctx) {
    const c = ctx.climate;
    if (!c) return ctx.pending ? '<div class="pt-clim faint">🌡️ Načítám podnebí v termínu cesty…</div>' : '';
    const rows = c.places.map(p => `<b>${esc(p.name)}</b>: přes den ${spanC(p.minHi, p.hi)}, v noci ${spanC(p.lo, p.maxLo)}, srážky do ~${p.p}\u00a0mm za měsíc`);
    return `<div class="pt-clim">🌡️ ${rows.join('<br>')} <span class="faint">(dlouhodobý průměr pro měsíce cesty z meteostanic, jinde z NASA POWER – ne předpověď)</span></div>`;
  }
  function chk(kind, id, done) {
    return `<input type="checkbox" data-ptk="${esc(`${kind}:${id}`)}" ${done[`${kind}:${id}`] ? 'checked' : ''}>`;
  }
  /**
   * Karta „Co zařídit a co sbalit“ do shrnutí průvodce (pod „Před cestou“). o = { isos, via, ret } (jako u contextOf).
   * Když data ještě nejsou, vrátí zástupnou kartu a po načtení (dat i podnebí) se překreslí sama.
   */
  // Seznam věcí sbalený do řádku „🎒 Seznam věcí: 24 položek · sbaleno 3“ (Shrnutí je jinak dlouhé); rozbalený zůstane
  // rozbalený i po překreslení karty (podnebí, aktivity)
  let packOpen = false;
  const packTxt = (n, k) => `Seznam věcí na míru: ${n} ${n === 1 ? 'položka' : n < 5 ? 'položky' : 'položek'}${k ? ` · sbaleno ${k}` : ''}`;
  const packSum = (groups, done) => packTxt(groups.reduce((s, g) => s + g.items.length, 0), groups.reduce((s, g) => s + g.items.filter(x => done[`pack:${x.id}`]).length, 0));
  function html(t, o = {}) {
    if (!t) return '';
    last = { t, o };
    const key = tripKey(t);
    const head = '<h3>Co zařídit a co sbalit</h3>';
    if (!DATA) {
      // po chybě už znovu nezkoušet (překreslení po chybě by jinak načítalo dokola) – pomůže obnovení stránky
      if (!failed && typeof fetch === 'function') load().catch(() => { });
      return `<div class="card step-card pt-card" id="preTrip" data-ptkey="${esc(key)}">${head}${failed
        ? '<div class="note warn" style="margin-top:8px">⚠️ <div>Seznam se nepodařilo načíst – zkus to znovu za chvíli (obnov stránku).</div></div>'
        : '<div class="loading-row"><span class="spin dark"></span> Připravuji seznam…</div>'}</div>`;
    }
    const ctx = contextOf(t, o);
    if (!ctx.isos.length) return '';
    // cesta uložená v plánovači: odškrtnuté v jeho „Sbaleno“ i tady (a naopak)
    const trips = plannerTrips();
    if (savedOf(trips, key).length && linkSaved(trips, key, checklistOf(t, ctx)) && typeof save === 'function') save();
    const done = doneOf(key), list = todos(ctx), groups = pack(ctx);
    const todoHtml = list.map(x => {
      const [lbl, cls] = LEVEL[x.level] || LEVEL.info;
      const box = x.level === 'info' ? '<span class="pt-dot" aria-hidden="true">ℹ️</span>' : chk('todo', x.id, done);
      const links = x.links.filter(l => l && safeUrl(l[0]) !== '#').map(l => link(l[0], `${l[1]} ↗`)).join(' · ');
      // důležité celé; doporučení a informace jen s nadpisem – popis pod „Podrobnosti“ (shrnutí by bylo na 7 obrazovek)
      const body = `${x.lines.filter(Boolean).map(l => `<p>${l}</p>`).join('')}${links ? `<p class="pt-links">${links}</p>` : ''}`;
      return `<li class="pt-item lv-${cls}${done[`todo:${x.id}`] ? ' done' : ''}"><label class="pt-row">${box}<span class="pt-t">${esc(x.icon)} <b>${esc(x.title)}</b>${lbl ? ` <span class="pt-lv">${lbl}</span>` : ''}</span></label>
        ${x.level === 'must' ? `<div class="pt-body">${body}</div>` : `<details class="pt-bd"><summary>Podrobnosti</summary><div class="pt-body">${body}</div></details>`}</li>`;
    }).join('');
    const chips = ACTS.map(([id, label]) => `<button type="button" class="fchip${ctx.acts.has(id) ? ' on' : ''}" data-pt-act="${id}" aria-pressed="${ctx.acts.has(id)}">${esc(label)}</button>`).join('');
    const tips = bagTips(ctx);
    const packHtml = groups.map(g => `<div class="pt-grp"><h5>${esc(g.title)}</h5>
      <ul class="pt-pack">${g.items.map(x => `<li class="${[x.own && 'pt-own', done[`pack:${x.id}`] && 'done'].filter(Boolean).join(' ')}"><label class="pt-row">${chk('pack', x.id, done)}<span>${esc(x.text)}${x.note ? ` <span class="faint">– ${esc(x.note)}</span>` : ''}</span></label>${x.own ? `<button type="button" class="pt-del" data-pt-del="${esc(x.id)}" title="Smazat položku" aria-label="Smazat položku ${esc(x.text)}">✕</button>` : ''}</li>`).join('')}</ul></div>`).join('');
    const addHtml = `<form class="pt-add" data-pt-add><input class="input" maxlength="${OWN_LEN}" placeholder="Přidat vlastní položku…" aria-label="Přidat vlastní položku do seznamu věcí" autocomplete="off" enterkeyhint="done"><button type="submit" class="btn sm">+ Přidat</button></form>`;
    const total = list.filter(x => x.level !== 'info').length + groups.reduce((s, g) => s + g.items.length, 0);
    const ticked = list.filter(x => x.level !== 'info' && done[`todo:${x.id}`]).length + groups.reduce((s, g) => s + g.items.filter(x => done[`pack:${x.id}`]).length, 0);
    // ⭐ „Uložit jako šablonu · Plus“ (plus.js, falešné dveře) pod seznamem – ne u cesty, kterou někdo poslal
    const soonHtml = window.Plus && !t.shared ? `<p class="pt-soon">${Plus.soonBtn('pack', key)}</p>` : '';
    const S = src();
    return `<div class="card step-card pt-card" id="preTrip" data-ptkey="${esc(key)}">
      <div class="pt-top"><div>${head}<div class="muted pt-sub">${esc(subtitle(ctx))}</div></div>
        <div class="pt-tools"><span class="pt-prog" data-pt-prog title="Hotovo / celkem">✔ ${ticked}/${total}</span><button type="button" class="btn sm" data-pt-print>Vytisknout</button></div></div>
      <div class="pt-grid">
        <section class="pt-sec"><h4>Co zařídit</h4><ul class="pt-todo">${todoHtml}</ul></section>
        <section class="pt-sec"><h4>Co sbalit</h4>
          <div class="pt-acts" role="group" aria-label="Co budeš na cestě dělat"><span class="faint">Co budeš dělat:</span> ${chips}</div>
          ${climateHtml(ctx)}${tips.length ? `<ul class="pt-tips">${tips.map(x => `<li>🧳 ${esc(x)}</li>`).join('')}</ul>` : ''}<div class="pt-groups"><details class="pt-packd" data-pt-packd${packOpen ? ' open' : ''}><summary>${packSum(groups, done)}</summary>${packHtml}</details></div>${addHtml}${soonHtml}</section>
      </div>
      <div class="faint pt-src">Informativní přehled (stav ${esc(checkedTxt() + (window.SearchHelp && DATA ? SearchHelp.dataAge(DATA.checked).txt : ''))}): ${link(S.desatero, 'MZV ČR')}, ${link(S.kzpTourist, 'Kancelář zdravotního pojištění')}, ${link(S.vzpEhic, 'VZP')}, ${link(S.idp, 'Portál veřejné správy')}, ${link(S.untc1949, 'OSN – úmluvy o silničním provozu')}, ${link(S.plugs, 'přehled zásuvek')}. Pravidla se mění – před cestou je vždy ověř. Odškrtnutí se ukládá v tomto prohlížeči a odkaz na cestu ho přenese i s vlastními položkami.</div>
    </div>`;
  }

  /** Překreslí kartu na místě (po načtení dat nebo podnebí, po změně aktivit) – jen když ukazuje tutéž cestu. */
  function refresh() {
    if (typeof document === 'undefined' || !last) return;
    const el = document.getElementById('preTrip');
    if (!el || el.dataset.ptkey !== tripKey(last.t)) return;
    // rozepsaná vlastní položka překreslení přežije (podnebí může dorazit zrovna při psaní)
    const inp = el.querySelector('[data-pt-add] input'), typed = inp ? inp.value : '', focused = Boolean(inp) && document.activeElement === inp;
    el.outerHTML = html(last.t, last.o);
    if (window.Plus) Plus.watchSoon(document.getElementById('preTrip')); // nové tlačítko · Plus – zobrazení až na obrazovce
    const again = typed || focused ? document.querySelector('#preTrip [data-pt-add] input') : null;
    if (again) { again.value = typed; if (focused) again.focus(); }
  }
  function scheduleRefresh() {
    if (refreshTimer) return;
    refreshTimer = setTimeout(() => { refreshTimer = null; refresh(); }, 30);
  }
  /** Uloží změnu stavu karty do cesty (t.pretrip; save() z app.js). */
  function patch(t, o) {
    t.pretrip = { ...(t.pretrip && typeof t.pretrip === 'object' ? t.pretrip : {}), ...o };
    if (typeof save === 'function') save();
    // vlastní položky a věci podle aktivit i do „Sbaleno“ uložené cesty (Moje cesty) – jako každá změna v průvodci
    if (window.Trip && window.Trip.autoSoon) window.Trip.autoSoon();
  }
  function toggleAct(id) {
    if (!last || !ACT_IDS.includes(id)) return;
    const t = last.t, ctx = contextOf(t, last.o), on = new Set(ctx.acts);
    if (on.has(id)) on.delete(id); else on.add(id);
    patch(t, { acts: ACT_IDS.filter(x => on.has(x)) });
    refresh();
    // překreslením karta přijde o fokus – vrátit ho na stejný čip (ovládání klávesnicí)
    const chip = document.querySelector(`#preTrip [data-pt-act="${id}"]`);
    if (chip) chip.focus();
  }
  /** Přidá vlastní položku do seznamu věcí; vrátí '' (přidáno), nebo proč ne. */
  function addCustom(t, text) {
    const list = customOf(t), v = ownText(text);
    if (!v) return 'Napiš, co chceš přidat.';
    if (list.length >= OWN_MAX) return `Vlastních položek může být nejvýš ${OWN_MAX}.`;
    if (list.some(x => x.text.toLowerCase() === v.toLowerCase())) return 'Tahle položka už v seznamu je.';
    let n = 1; // nejmenší volné číslo – smazaná položka si odškrtnutí vzala s sebou
    while (list.some(x => x.id === `my-${n}`)) n++;
    patch(t, { custom: [...list, { id: `my-${n}`, text: v }] });
    return '';
  }
  /** Smaže vlastní položku i s jejím odškrtnutím; false = cesta takovou nemá. */
  function delCustom(t, id) {
    const list = customOf(t), key = tripKey(t);
    if (!list.some(x => x.id === id)) return false;
    if (doneOf(key)[`pack:${id}`]) setDone(key, `pack:${id}`, false);
    // kopie v „Sbaleno“ uložené cesty zůstane (smaže se až novým uložením), ale už bez spojení – jinak by ji převzala
    // další přidaná položka se stejným číslem (i s odškrtnutím)
    for (const p of savedOf(plannerTrips(), key)) for (const c of p.checklist) if (c && c.id === `pack:${id}`) delete c.id;
    patch(t, { custom: list.filter(x => x.id !== id) });
    return true;
  }
  /** „+ Přidat“ v kartě: přidá položku a překreslí kartu; fokus zůstane v poli pro další položku. */
  function addFromForm(form) {
    const inp = form.querySelector('input');
    if (!last || !inp || !inp.value.trim()) return;
    const err = addCustom(last.t, inp.value);
    if (err) { if (typeof toast === 'function') toast(err, 'err'); return; }
    inp.value = '';
    refresh();
    const again = document.querySelector('#preTrip [data-pt-add] input');
    if (again) again.focus();
  }
  /** ✕ u vlastní položky: smaže ji a fokus dá na sousední ✕ (po poslední položce z klávesnice do pole pro přidání). */
  function delFromCard(id, keyboard) {
    if (!last) return;
    const ids = customOf(last.t).map(x => x.id), i = ids.indexOf(id);
    if (!delCustom(last.t, id)) return;
    refresh();
    const rest = ids.filter(x => x !== id), next = rest[Math.min(i, rest.length - 1)];
    const el = next ? document.querySelector(`#preTrip [data-pt-del="${next}"]`) : keyboard ? document.querySelector('#preTrip [data-pt-add] input') : null;
    if (el) el.focus();
  }
  function progress(root) {
    const boxes = [...root.querySelectorAll('input[data-ptk]')];
    const el = root.querySelector('[data-pt-prog]');
    if (el) el.textContent = `✔ ${boxes.filter(b => b.checked).length}/${boxes.length}`;
    // „· sbaleno N“ v řádku seznamu věcí taky – jinak zůstal z posledního překreslení karty
    const sum = root.querySelector('details.pt-packd > summary'), pk = boxes.filter(b => /^pack:/.test(b.dataset.ptk || ''));
    if (sum) sum.textContent = packTxt(pk.length, pk.filter(b => b.checked).length);
  }
  /** Rozbalí sbalené details v root (seznam věcí, Podrobnosti, „Na osobu po položkách“) – na papíře se rozkliknout nedají.
      Vrátí funkci, která po tisku sbalí zase jen ty, které rozbalila. */
  function unfold(root) {
    const shut = root ? [...root.querySelectorAll('details:not([open])')] : [];
    shut.forEach(d => { d.open = true; });
    return () => shut.forEach(d => { d.open = false; });
  }
  /** Tisk jen karty „Před cestou“ (tisková CSS skryje zbytek stránky podle třídy na body; rozbalení řeší beforeprint). */
  function printList() {
    document.body.classList.add('pt-print');
    window.print();
  }
  if (typeof document !== 'undefined' && document.addEventListener) {
    document.addEventListener('change', e => {
      const cb = e.target && e.target.closest ? e.target.closest('#preTrip input[data-ptk]') : null;
      if (!cb) return;
      const root = cb.closest('#preTrip');
      setDone(root.dataset.ptkey, cb.dataset.ptk, cb.checked);
      // i „Sbaleno“ téže cesty v plánovači (Přehled z něj počítá, co zbývá zařídit a sbalit)
      if (toPlanner(plannerTrips(), root.dataset.ptkey, cb.dataset.ptk, cb.checked) && typeof save === 'function') save();
      const li = cb.closest('li');
      if (li) li.classList.toggle('done', cb.checked);
      progress(root);
    });
    document.addEventListener('click', e => {
      const t = e.target && e.target.closest ? e.target : null;
      if (!t) return;
      const a = t.closest('#preTrip [data-pt-act]');
      if (a) { toggleAct(a.dataset.ptAct); return; }
      // klik z klávesnice (Enter, mezerník) má detail 0
      const del = t.closest('#preTrip [data-pt-del]');
      if (del) { delFromCard(del.dataset.ptDel, e.detail === 0); return; }
      if (t.closest('#preTrip [data-pt-print]')) printList();
    });
    document.addEventListener('toggle', e => {
      if (e.target && e.target.matches && e.target.matches('#preTrip details.pt-packd')) packOpen = e.target.open;
    }, true);
    // beforeprint i u Ctrl+P / „Uložit jako PDF“ z prohlížeče, nejen u tlačítka Vytisknout – jinak by se vytisklo „23 položek ▾“;
    // druhé beforeprint před afterprint (prohlížeč ho umí poslat znovu) nesmí přepsat seznam ke sbalení
    let refold = null;
    window.addEventListener('beforeprint', () => { if (!refold) refold = unfold(document.querySelector('#view-trip')); });
    window.addEventListener('afterprint', () => { if (refold) refold(); refold = null; document.body.classList.remove('pt-print'); });
    document.addEventListener('submit', e => {
      const f = e.target && e.target.closest ? e.target.closest('#preTrip [data-pt-add]') : null;
      if (!f) return;
      e.preventDefault();
      addFromForm(f);
    });
  }

  window.PreTrip = {
    set, load, ready, contextOf, defaultActs, summarize, monthsOf, insuranceNote, drivingOf, plugOf, idpPlan, todos, pack, bagTips, layers, reminders,
    plannerChecklist, savedKey, fromPlanner, toPlanner, linkSaved, html, tripKey, doneOf, setDone, copyDone, customOf, addCustom, delCustom, shareState, sanitize, adopt, ACTS,
    exportDone, mergeDone, unfold,
  };
})();
