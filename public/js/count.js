/* ATLAS – souhrnné počítání bez sledování lidí. Otevření aplikace a hledání v Letech si server počítá sám z dotazů,
   které stejně dostává (/api/health při startu, /api/search – server/index.js); z telefonu se k tomu nic neposílá.
   Bez souhlasu z telefonu neodejde žádný počet – jen odpověď, kterou člověk sám odklepne na položenou otázku:
   krátká otázka (mq_*), kolik by stálo Plus (price_*) a anketa po Chci Plus (plus_q_*). Count.hit pošle serveru jen
   název volby (POST api/count, server/lib/counts.js) a ten si přičte 1 k dennímu součtu; odeslání si člověk vyžádal
   klepnutím (§ 89 odst. 3 ZEK). Nic se neukládá do prohlížeče – žádné cookies, úložiště ani identifikátor – a
   s požadavkem nejde nic o tobě ani o zařízení. Offline se nepočítá a nic se neodkládá na později. Chyba počítání
   se nikdy neprojeví v aplikaci.
   Kdo sám zapne „Pomáhat se zlepšováním“ (Count.consent(true) – karta na Přehledu nebo přepínač v Další), od toho
   aplikace posílá i ostatní souhrnné počty (sekce view_*, ověření ceny, průvodce, nabídky Plus…), podrobnější počty
   (Count.deep, opakované klepnutí rage_*) a zaznamená se průchod návštěvou: pořadí obrazovek a hlavních akcí se
   sekundami od začátku a náhodným číslem návštěvy, které je jen v paměti stránky (POST api/trace,
   server/lib/traces.js). V zařízení se ukládá jen volba localStorage.atlas_help ('1' / '0'), a to až po klepnutí.
   Bez souhlasu se nic z toho neposílá a ani se neposlouchá žádné klepnutí. */
(function () {
  // sekce (go() v app.js) → událost: Mapa a Země jsou jedna sekce Svět, 🧳 Moje cesty zvlášť od průvodce cestou;
  // sekce bez události (Doporučení) se nepočítají
  const VIEWS = { dashboard: 'view_dashboard', flights: 'view_flights', trip: 'view_trip', explore: 'view_explore', map: 'view_world', countries: 'view_world' };
  const viewEvent = (v, mine) => (v === 'trip' && mine ? 'view_trips' : VIEWS[v] || null);

  // vlastní kopie fetch: pwa.js ji později obalí (hlášky sítě) a nepovedené počítání se uživateli hlásit nemá
  const nativeFetch = typeof window.fetch === 'function' ? window.fetch.bind(window) : null;
  // Bez souhlasu jen odpověď na položenou otázku. Falešné dveře (limit_*, plus_*, sesit_*) ne: „Chci Plus“, „Chci
  // sešit“ a „· Plus brzy“ jsou klepnutí na funkci, ne odpověď, a Statistiky je dělí zobrazením (*_shown – posílá se
  // samo, tedy jen se souhlasem); obojí musí být ze stejného vzorku. Zájem o Plus i bez souhlasu změří otázka na cenu,
  // která po „Chci Plus“ přijde.
  const ANSWER = /^(mq_|price_|plus_q_)/;
  // otevření aplikace a hledání v Letech počítá server sám (SERVER_BASIC v server/lib/counts.js) – z telefonu ani se
  // souhlasem, server by je odmítl. Hledání je dál krokem záznamu návštěvy (flights.js); app_open aplikace nevolá.
  const BY_SERVER = new Set(['app_open', 'search_done', 'search_anywhere']);
  function hit(e) {
    try {
      if (!e || navigator.onLine === false) return;
      e = String(e);
      // sendBeacon doručí i událost těsně před odchodem ze stránky (klepnutí na odkaz k partnerovi)
      if ((helpOn || ANSWER.test(e)) && !BY_SERVER.has(e)) post('api/count', JSON.stringify({ e }));
      step(e); // se souhlasem i krok záznamu návštěvy (jinak step nic nedělá)
    } catch (err) { /* počítání nesmí nic rozbít */ }
  }

  const post = (path, body) => {
    try {
      const url = new URL(path, document.baseURI).href;
      if (navigator.sendBeacon && navigator.sendBeacon(url, body)) return;
      if (nativeFetch) nativeFetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body, keepalive: true, credentials: 'omit' }).catch(() => {});
    } catch (err) { /* nesmí nic rozbít */ }
  };

  /* ---------- Pomáhat se zlepšováním (jen se souhlasem) ---------- */
  let helpOn = false;
  try { helpOn = localStorage.getItem('atlas_help') === '1'; } catch (err) { /* soukromé okno: bez souhlasu */ }
  const helping = () => helpOn;

  // Záznam návštěvy jen v paměti stránky: { id, t0, at (poslední krok), steps: [[sekund, název]], sent (kolik kroků
  // už odešlo) }. Nová návštěva po 30 minutách nečinnosti – PWA žije na telefonu i dny a jinak by z „návštěvy“ byl
  // vícedenní záznam.
  const IDLE = 30 * 60e3, MAX_STEPS = 120;
  // ochota platit (i 📒 Sešit – nabídka Plus) a odpovědi na otázky do záznamu nesmí (zásady 3.7), stejně jako
  // server/lib/traces.js traceExcluded
  const skipStep = (e) => /^(price_|plus_|limit_|sesit_|mq_)/.test(e) || e === 'look_letsi';
  let tr = null;
  // dřívější návštěvy téhle stránky, které už odešly ({ id, t0 }): odvolání souhlasu musí smazat i je, nejen tu
  // poslední (po 30 minutách nečinnosti, třeba přes noc, vznikla nová)
  let past = [];
  const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => '0123456789abcdefghijklmnopqrstuvwxyz'[b % 36]).join('');
  function send() {
    if (!tr || tr.steps.length <= tr.sent) return; // jen když přibyly kroky
    post('api/trace', JSON.stringify({ id: tr.id, s: tr.steps }));
    tr.sent = tr.steps.length;
  }
  function step(e) {
    if (!helpOn || !e || skipStep(e)) return;
    const t = Date.now();
    if (tr && t - tr.at > IDLE) { send(); if (tr.sent) past.push({ id: tr.id, t0: tr.t0 }); tr = null; }
    if (!tr) tr = { id: newId(), t0: t, at: t, steps: [], sent: 0 };
    tr.at = t;
    if (tr.steps.length < MAX_STEPS) tr.steps.push([Math.max(0, Math.round((t - tr.t0) / 1000)), e]);
  }
  const onHide = () => { if (document.visibilityState === 'hidden') send(); };

  // Opakované klepnutí: 3 a víc do 1 s na tentýž prvek = něco nereaguje. Jednou za shluk, nejvýš 5× za načtení.
  // Sekce z posledního view(); text, třída ani id prvku se nikdy neposílají. Pole, stepper (+/− se klepe opakovaně
  // schválně) a mapa se nepočítají. pointercancel (posun stránky) pointerup nespustí.
  const RAGE = { view_dashboard: 'rage_dashboard', view_flights: 'rage_flights', view_trip: 'rage_trip', view_trips: 'rage_trip', view_explore: 'rage_explore', view_world: 'rage_world' };
  const RAGE_SKIP = 'input, select, textarea, label, .pax-step, [data-px], .maplibregl-map, .leaflet-container, canvas, [data-repeat]';
  const rage = { el: null, times: [], fired: false, n: 0 };
  /** Klepnutí na prvek el v čase t (ms) → název rage_* k odeslání, nebo null. Čistá logika kvůli testu. */
  function rageTap(el, t) {
    if (!el || (el.closest && el.closest(RAGE_SKIP))) return null;
    if (el !== rage.el) Object.assign(rage, { el, times: [], fired: false });
    rage.times = rage.times.filter((x) => t - x < 1000).concat(t);
    if (rage.times.length === 1) rage.fired = false; // pauza delší než 1 s = nový shluk
    if (rage.times.length < 3 || rage.fired || rage.n >= 5) return null;
    rage.fired = true;
    rage.n++;
    return RAGE[last] || null;
  }
  function onTap(ev) {
    try {
      const e = rageTap(ev.target, Date.now());
      if (e) deep(e);
    } catch (err) { /* nesmí nic rozbít */ }
  }
  function listen(on) {
    const f = on ? 'addEventListener' : 'removeEventListener';
    document[f]('pointerup', onTap, { passive: true, capture: true });
    document[f]('visibilitychange', onHide);
    window[f]('pagehide', send);
    window[f]('storage', onStorage);
  }
  // Vypnutí v jiné kartě nebo okně (localStorage je společný, helpOn ne): tahle karta by jinak posílala počty a záznam
  // dál až do obnovení stránky – po odvolání souhlasu. Zapnutí jinde se tu neprojeví (souhlas platí od načtení).
  function onStorage(ev) {
    // key null = vyčištěné úložiště (newValue pak null – bez souhlasu)
    if (ev && (ev.key === 'atlas_help' || ev.key === null) && ev.newValue !== '1') apply(false);
  }

  const onceSeen = new Set();
  /**
   * Podrobnější počet jen se souhlasem: bez něj nic (vrací false). S onceKey nejvýš jednou za načtení stránky pro
   * dvojici (name, onceKey) – třeba jednou na hledání. Se souhlasem zároveň krok záznamu návštěvy (přes hit).
   */
  function deep(name, onceKey) {
    if (!helpOn || !name) return false;
    if (onceKey !== undefined) {
      const k = name + '\n' + onceKey;
      if (onceSeen.has(k)) return false;
      onceSeen.add(k);
    }
    hit(name);
    return true;
  }

  /**
   * Volba uživatele (klepnutí na kartě nebo přepínači): true zapne, false vypne. Teprve tady se zapisuje atlas_help.
   * Vypnutí platí hned: přestane se poslouchat a server dostane pokyn smazat záznam téhle návštěvy (del).
   */
  function consent(on) {
    on = Boolean(on);
    try { localStorage.setItem('atlas_help', on ? '1' : '0'); } catch (err) { /* soukromé okno: platí do zavření */ }
    apply(on);
  }
  function apply(on) {
    if (on === helpOn) return;
    helpOn = on;
    listen(on);
    if (on) step(last); // záznam začíná až teď – obrazovkou, na které člověk právě je, nic zpětně
    else {
      // a = sekund od začátku návštěvy: server podle něj smaže záznam ve všech dnech, kdy mohl být zapsaný
      // (server/lib/traces.js add) – aplikace mohla být otevřená přes několik půlnocí
      const t = Date.now();
      for (const x of tr ? past.concat(tr) : past) post('api/trace', JSON.stringify({ id: x.id, del: 1, a: Math.max(0, Math.round((t - x.t0) / 1000)) }));
      tr = null;
      past = [];
    }
  }

  // go() se volá i pro sekci, která už je otevřená (návrat z okna, překreslení) – počítá se jen přepnutí
  let last = null;
  function view(v, mine) {
    const e = viewEvent(v, mine);
    if (e === last) return;
    last = e;
    if (e) hit(e);
  }
  if (helpOn) listen(true);

  /*
   * Krátká otázka na jedno klepnutí: řádek s volbami hned za prvkem el (ne okno ani toast). o = { id, q (otázka),
   * opts: [[název události, popisek], …], rate (podíl případů, kdy se zeptá: 0.25 = 1 ze 4), done(název, řádek),
   * at (místo vůči el pro insertAdjacentElement, jinak hned za ním) }.
   * Nejvýš jedna otázka za načtení stránky – víc by obtěžovalo. Neposílá se nic, dokud člověk sám neklepne na volbu:
   * zobrazení otázky se nepočítá (automaticky posílaný počet čeká na posouzení advokátem). Volný text se neposílá.
   * Nic se neukládá do zařízení, takže po obnovení stránky se může zeptat znovu. Kdo nechce být tester (otazky.js
   * – řekl Ne nebo vypnul Být tester v Další), krátké otázky nedostane; nerozhodnutý a tester ano.
   */
  let asked = null; // otázka ukázaná na téhle stránce: { id, row, open }
  function ask(el, o) {
    try {
      if (!el || !el.insertAdjacentElement || !o || !Array.isArray(o.opts)) return null;
      if (window.Otazky && Otazky.optedOut && Otazky.optedOut()) return null;
      if (asked) {
        // překreslení obsahu řádek zahodí – nezodpovězená otázka se stejným id se vrátí na nové místo (znovu se nelosuje)
        if (asked.open && asked.id === o.id && !asked.row.isConnected) { el.insertAdjacentElement(o.at || 'afterend', asked.row); return asked.row; }
        return null;
      }
      if (!(Math.random() < o.rate)) return null;
      const row = document.createElement('div');
      row.className = 'row wrap mq';
      row.dataset.mq = o.id;
      row.setAttribute('role', 'group');
      row.setAttribute('aria-label', o.q);
      row.style.cssText = `gap:6px;margin:${o.at ? '0 0 12px' : '10px 0 0'}`; // na začátku bloku mezera pod, jinak nad
      const q = document.createElement('b');
      q.textContent = o.q;
      row.append(q);
      const btn = (cls, text) => { const b = document.createElement('button'); b.type = 'button'; b.className = cls; b.textContent = text; row.append(b); return b; };
      const me = asked = { id: o.id, row, open: true };
      // hlášení „Díky!“: oblast role=status musí na stránce být už před odpovědí – přidanou až s textem čtečka nepřečte
      const st = document.createElement('span');
      st.setAttribute('role', 'status');
      for (const [e, label] of o.opts) {
        btn('fchip', label).onclick = () => {
          me.open = false;
          hit(e);
          for (const c of [...row.children]) if (c !== st) c.remove(); // st zůstane na místě (vložený znovu = nová oblast)
          st.textContent = 'Díky!';
          // tlačítko s fokusem zmizelo – fokus na poděkování, ne na začátek stránky
          st.tabIndex = -1;
          if (st.focus) st.focus({ preventScroll: true });
          if (o.done) o.done(e, row);
        };
      }
      const x = btn('linkbtn', '✕');
      x.setAttribute('aria-label', 'Zavřít otázku');
      x.style.padding = '4px 8px'; // ✕ je malé – větší plocha pro prst
      x.onclick = () => { me.open = false; row.remove(); };
      row.append(st);
      el.insertAdjacentElement(o.at || 'afterend', row);
      return row;
    } catch (err) { return null; } // otázka nesmí nic rozbít
  }

  // Karta s otázkou testerům na Přehledu (otazky.js) a Count.ask se dělí o jedno místo za stránku: po „Pomohl ti
  // průvodce…?“ by hned přišlo „Co ti v průvodci chybělo?“ – dvě skoro stejné otázky za sebou.
  const askedNow = () => Boolean(asked);
  const holdAsk = () => { asked = asked || { id: null, row: null, open: false }; };

  window.Count = { hit, view, viewEvent, ask, helping, deep, consent, rageTap, askedNow, holdAsk };
})();
