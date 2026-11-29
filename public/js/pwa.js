/* ATLAS – aplikace na ploše (PWA): service worker pro offline (public/sw.js), „➕ Přidat ATLAS na plochu“, upozornění
   na novou verzi a na výpadek připojení, barva lišty prohlížeče podle motivu a srozumitelná hláška místo „Failed to
   fetch“. Bez service workeru (http mimo localhost, starý prohlížeč) funguje vše jako dřív, jen bez offline režimu. */
(function () {
  const OFFLINE_MSG = 'Jsi offline – připoj se k internetu a zkus to znovu.';
  const DOWN_MSG = 'Server Letsi je teď nedostupný – zkontroluj připojení k internetu a zkus to znovu.';
  // Slabý signál (v zahraničí „čárky“ bez dat): požadavek, na který nepřijde ani hlavička odpovědi, by jinak visel
  // donekonečna – spinner bez konce, a kde aplikace stejný dotaz podruhé nespouští (stav serveru, ubytování), ani nejde
  // zkusit znovu. Limit pokryje probouzení uspaného serveru (Render zdarma ~1 min) i pomalý výpočet (místa v okolí přes
  // minutu); stream hledání po hlavičce hlídá stejně dlouhá pauza bez dat (readOrStall).
  const API_WAIT = 120e3;
  const SLOW_MSG = 'Server Letsi přes 2 minuty neodpovídá – spojení je nejspíš moc slabé. Zkus to znovu.';
  const THEME = { dark: '#080c1a', light: '#eef2fb' }; // --bg motivů z atlas.css = barva lišty a okna aplikace
  const THEME_LETSI = { dark: '#14161F', light: '#F3F4F0' }; // vzhled Letsi (výchozí): Noc a Vápno = --bg z letsi.css

  /** Požadavek na API ATLASu (adresa pod api/ vůči stránce). */
  function isApi(input, base) {
    try {
      const u = new URL(input && typeof input === 'object' && 'url' in input ? input.url : String(input), base);
      const api = new URL('api/', base);
      return u.origin === api.origin && u.pathname.startsWith(api.pathname);
    } catch (e) {
      return false;
    }
  }

  /** Chyba sítě u API (fetch odmítnutý s TypeError) → česká hláška; ostatní chyby (i zrušené hledání AbortError) beze změny. */
  function netError(err, input, { online = true, base } = {}) {
    if (!err || err.name !== 'TypeError' || !isApi(input, base)) return err;
    const e = new Error(online ? DOWN_MSG : OFFLINE_MSG);
    e.name = 'NetworkError';
    e.offline = !online;
    e.cause = err;
    return e;
  }

  /** Chyba „server neodpověděl včas“ (API_WAIT, pauza ve streamu hledání) – česky, jako výpadek sítě (NetworkError). */
  function slowError(cause) {
    const e = new Error(SLOW_MSG);
    e.name = 'NetworkError';
    e.timeout = true;
    if (cause) e.cause = cause;
    return e;
  }

  /**
   * doFetch(input, init) s limitem ms na hlavičku odpovědi: nepřijde-li včas, požadavek se zruší a odmítne slowError.
   * Signál volajícího platí dál (jeho zrušení = AbortError jako dřív); prohlížeč bez AbortSignal.any takový požadavek
   * nechá bez limitu. Tělo odpovědi (stream hledání) limit nemá – časovač končí s hlavičkou.
   */
  function withDeadline(doFetch, input, init, ms = API_WAIT) {
    const own = (init && init.signal) || (input && typeof input === 'object' && input.signal) || null;
    if (own && (typeof AbortSignal === 'undefined' || typeof AbortSignal.any !== 'function')) return doFetch(input, init);
    const ctl = new AbortController();
    let late = false;
    const t = setTimeout(() => { late = true; ctl.abort(); }, ms);
    return doFetch(input, { ...init, signal: own ? AbortSignal.any([own, ctl.signal]) : ctl.signal }).then((r) => {
      clearTimeout(t);
      return r;
    }, (e) => {
      clearTimeout(t);
      throw late && !(own && own.aborted) ? slowError(e) : e;
    });
  }

  /**
   * reader.read() ze streamu odpovědi API (průběh hledání), nebo po ms bez jediného bajtu slowError a zrušený stream.
   * Server posílá průběh po každém zdroji a zdroje mají limity v desítkách sekund – tak dlouhá pauza = zaseklé spojení.
   */
  function readOrStall(reader, ms = API_WAIT) {
    let t;
    const stall = new Promise((resolve, reject) => {
      t = setTimeout(() => {
        reject(slowError()); // dřív než cancel – ten čekající read() ukončí jako „konec streamu“ (bez výsledku)
        reader.cancel().catch(() => { });
      }, ms);
    });
    return Promise.race([reader.read(), stall]).finally(() => clearTimeout(t));
  }

  /* Přetížený server: 503 „ATLAS teď hledá pro hodně lidí najednou“ a 429 (limit z adresy) říkají v Retry-After, za kolik
     sekund to jde znovu; 502–504 bez hlavičky posílá Render, když se server probouzí nebo nestíhá. Do té doby aplikace
     sama nehledá (radar po návratu, kontrola hlídaných cen) a „Zkusit znovu“ odpočítává – každý další pokus by dostal
     totéž odmítnutí a serveru, který nestíhá, jen přidal práci. */
  const BUSY_WAIT_S = 30; // přetížení bez Retry-After
  /** Hlavička Retry-After (sekundy nebo datum HTTP) → za kolik sekund (nejvýš hodina); chybí nebo nedává smysl → null. */
  function retryAfterS(v, now = Date.now()) {
    const s = String(v == null ? '' : v).trim();
    if (!s) return null;
    const n = /^\d+$/.test(s) ? Number(s) : Math.ceil((Date.parse(s) - now) / 1000);
    return Number.isFinite(n) && n > 0 ? Math.min(3600, n) : null;
  }
  /** Česká hláška k chybové odpovědi API bez vlastního textu serveru (HTML z proxy, prázdné tělo) – nikdy „HTTP 503“. */
  function statusMsg(status) {
    if (status === 429) return 'Příliš mnoho požadavků za krátkou dobu – zkus to prosím za pár minut.';
    if (status >= 502 && status <= 504) return 'Server se právě probouzí nebo je přetížený – zkus to prosím za chvíli znovu.';
    if (status >= 500) return 'Na serveru se něco pokazilo – zkus to prosím za chvíli znovu.';
    return 'Server požadavek nepřijal – zkus to prosím znovu.';
  }
  /**
   * Chybová odpověď API → Error s hláškou serveru (pole error), jinak statusMsg. status = kód; busy = přetížení (429,
   * 502–504); until = čas (ms), odkdy to zkusit znovu (Retry-After, u přetížení bez hlavičky za BUSY_WAIT_S).
   */
  async function httpError(r, now = Date.now()) {
    const j = await r.json().catch(() => null);
    const e = new Error(j && typeof j.error === 'string' && j.error ? j.error : statusMsg(r.status));
    e.status = r.status;
    e.busy = r.status === 429 || (r.status >= 502 && r.status <= 504);
    const s = retryAfterS(r.headers && typeof r.headers.get === 'function' ? r.headers.get('retry-after') : null, now) || (e.busy ? BUSY_WAIT_S : null);
    if (s) e.until = now + s * 1000;
    return e;
  }
  /** Odpočet na tlačítku „↻ Zkusit znovu za 45 s“ / „za 3 min“ (zbývá ms). */
  const waitTxt = (ms) => {
    const s = Math.max(1, Math.ceil(ms / 1000));
    return s < 90 ? `za ${s} s` : `za ${Math.round(s / 60)} min`;
  };

  // Obsah, který se načítá sám (radar, místa v Objevuj) a nenačetl se, protože zařízení bylo offline: po návratu
  // připojení se jednou načte znovu (bez klepnutí na „Zkusit znovu“). Pod jedním klíčem čeká jen poslední – opakovaný
  // výpadek nic nehromadí. Hledání letů se samo nespouští (to je na uživateli).
  const onlineQueue = new Map();
  const whenOnline = (key, fn) => { onlineQueue.set(key, fn); };
  function flushOnline() {
    const fns = [...onlineQueue.values()];
    onlineQueue.clear();
    for (const fn of fns) {
      try { fn(); } catch (e) { console.error(e); }
    }
  }

  /** Jak nabídnout instalaci: 'prompt' (Chrome, Edge, Android – dialog prohlížeče), 'ios' (návod Sdílet → Přidat
      na plochu), null = nic (už běží z plochy, nebo to prohlížeč neumí – Firefox na počítači, vestavěný prohlížeč). */
  function installMode({ standalone, prompt, ua = '', platform = '', touch = 0 }) {
    if (standalone) return null;
    if (prompt) return 'prompt';
    const ios = /iPhone|iPad|iPod/.test(ua) || (platform === 'MacIntel' && touch > 1); // iPadOS se hlásí jako Mac
    return ios && !/FBAN|FBAV|Instagram/.test(ua) ? 'ios' : null;
  }

  /** Hlídač „nejvýš jednou za ms“: první volání true, další do uplynutí ms false (počet výpadku serveru, ne každý dotaz). */
  function every(ms) {
    let at = -Infinity;
    return (now = Date.now()) => (now - at >= ms ? ((at = now), true) : false);
  }

  /**
   * Kroky návodu „Letsi na plochu“ pro iPhone a iPad. Aplikace na ploše má na iOS vlastní úložiště (oddělené od Safari)
   * a začne prázdná – nesmí se slibovat „uložené cesty“; kdo už v Safari něco má (data), dostane 4. krok s přenosem
   * (Transfer, pole „Mám odkaz z jiného zařízení“), jinak by si v prázdné aplikaci myslel, že o cesty přišel.
   */
  function iosSteps(share, data) {
    return `<ol class="pwa-steps">
        <li>Klepni na <b>Sdílet</b> ${share} – v Safari dole uprostřed, na iPadu nahoře vedle adresy.</li>
        <li>Sjeď níž a vyber <b>Přidat na plochu</b>.</li>
        <li>Potvrď <b>Přidat</b>. Letsi se pak otevře jako aplikace přes celou obrazovku a cesty, které si v ní uložíš, uvidíš i bez internetu.</li>
        ${data ? `<li>Cesty ze Safari se do aplikace na ploše nepřenesou samy – má vlastní úložiště. Tady klepni na <b>Přenést</b>, odkaz si zkopíruj (nebo pošli) a v aplikaci na ploše ho vlož do <b>⋯ Další → Přenést do jiného zařízení → Mám odkaz z jiného zařízení</b>.
          <div><button type="button" class="btn" id="pwaXfer"><span class="ico i-qr" aria-hidden="true"></span> Přenést</button></div></li>` : ''}
      </ol>`;
  }

  /* Probouzení uspaného serveru (Render zdarma usíná po ~15 min bez návštěvy a startuje 30–60 s): vracející se uživatel
     má kostru aplikace hned ze service workeru, ale dotazy na API visí bez odpovědi. Dotaz, na který do WAKE_MS nepřijde
     ani hlavička, ukáže „Probouzím se…“ s očima Letsi (flights.js wakeBar) – jen když server od začátku dotazu (ani
     AWAKE_MS před ním) neodpověděl: pomalý výpočet u vzhůru serveru (místa v okolí přes minutu) probouzení není. Po
     WAKE_LONG ms čekání (od nejstaršího čekajícího dotazu, po „Zkusit znovu“ od klepnutí) další fáze: 2 = „Ještě
     chvilku“, 3 = tlačítko Zkusit znovu. Bez sítě (navigator.onLine false) to probouzení není – nic se neukáže, platí
     pruh „Jsi offline“. Žádné dotazy navíc – jen hlídá ty, které aplikace stejně posílá. */
  const WAKE_MS = 2500;
  const WAKE_LONG = [20e3, 60e3];
  const AWAKE_MS = 10 * 60e3;
  /** Má dotaz na API odeslaný v since ukázat „Probouzím server“? lastOk = poslední odpověď serveru (ms) | null. */
  function wakeDue(since, lastOk, now) {
    return now - since >= WAKE_MS && !(lastOk != null && lastOk >= since - AWAKE_MS);
  }
  /**
   * Hlídač probouzení: start() u každého dotazu na API → done(ok) při hlavičce odpovědi (ok) nebo chybě. notify('wait',
   * fáze 1–3), když některý čekající dotaz splní wakeDue, a znovu s každou další fází; až žádný nečeká (nebo bez sítě),
   * notify('ok') (server odpověděl) / 'fail'. start(since) = dotaz odeslaný dřív (stav serveru, který se začal stahovat
   * ještě před obalem fetch). retry() = Zkusit znovu: fáze zase od 1, počítá se od teď. check() = přepočítat (přechod
   * do offline).
   */
  function wakeWatch(notify, { now = () => Date.now(), later = setTimeout, online = () => true } = {}) {
    const pending = new Set();
    let lastOk = null, shown = 0, base = -Infinity;
    const paint = (ok) => {
      const t = now(), due = [...pending].filter((x) => wakeDue(x.since, lastOk, t));
      if (due.length && online()) {
        const from = Math.max(base, Math.min(...due.map((x) => x.since)));
        const phase = 1 + WAKE_LONG.filter((ms) => t - from >= ms).length;
        if (phase !== shown) { shown = phase; notify('wait', phase); }
      } else if (shown) { shown = 0; notify(ok ? 'ok' : 'fail'); }
    };
    return {
      start(since = now()) {
        const x = { since };
        pending.add(x);
        [WAKE_MS, ...WAKE_LONG].forEach((ms) => later(() => { if (pending.has(x)) paint(false); }, Math.max(0, since + ms - now())));
        return (ok) => {
          if (!pending.delete(x)) return;
          if (ok) lastOk = now();
          paint(ok);
        };
      },
      retry() { base = now(); WAKE_LONG.forEach((ms) => later(() => paint(false), ms)); paint(false); },
      check() { paint(false); },
      get shown() { return shown; },
    };
  }

  const api = { wakeDue, wakeWatch, WAKE_MS, WAKE_LONG, onWake() {}, wakeRetry() {}, wakeTrack() {}, every, iosSteps, netError, installMode, isApi, slowError, withDeadline, readOrStall, whenOnline, flushOnline, retryAfterS, statusMsg, httpError, waitTxt, OFFLINE_MSG, DOWN_MSG, SLOW_MSG, API_WAIT, THEME, THEME_LETSI, addToMenu() {} };
  window.Pwa = api;
  if (typeof document === 'undefined' || !document.documentElement) return; // testy v node:vm – jen funkce výše

  const $ = (s) => document.querySelector(s);
  const nativeFetch = typeof window.fetch === 'function' ? window.fetch : null;

  /* 1) Srozumitelná chyba místo „Failed to fetch“ ve všech hláškách aplikace (hledání, radar, cesta, ubytování,
        program…): jen u API ATLASu a jen při chybě sítě – odpovědi serveru i zrušená hledání beze změny. API navíc
        s limitem na odpověď (API_WAIT), ať slabý signál nenechá spinner točit donekonečna. */
  const downDue = every(60e3);
  // pruh „Probouzím server“ kreslí flights.js (Pwa.onWake) – až se přihlásí, dostane i stav, který už běží
  let wakeFn = null;
  const wake = wakeWatch((st, phase) => { if (wakeFn) wakeFn(st, phase); }, { online: () => navigator.onLine !== false });
  api.onWake = (fn) => { wakeFn = fn; if (wake.shown) fn('wait', wake.shown); };
  api.wakeRetry = () => wake.retry();
  // dotaz, který odešel dřív, než tenhle (odložený) skript obalil fetch – hlídat od chvíle odeslání; nemá limit
  // API_WAIT z obalu, hlídač ho po něm pustí sám (jinak by uvízlé spojení drželo „Probouzím se…“ navždy)
  api.wakeTrack = (p, since) => {
    const done = wake.start(since);
    p.then(() => done(true), () => done(false));
    setTimeout(() => done(false), Math.max(0, since + API_WAIT - Date.now()));
  };
  if (nativeFetch) {
    window.fetch = function (input, init) {
      const p = isApi(input, document.baseURI)
        ? withDeadline((i, o) => nativeFetch.call(window, i, o), input, init)
        : nativeFetch.apply(window, arguments);
      if (isApi(input, document.baseURI)) {
        const done = wake.start();
        // 502–504 posílá Render, dokud se server probouzí – to ještě není odpověď serveru
        p.then((r) => done(!(r.status >= 502 && r.status <= 504)), () => done(false));
      }
      return p.catch((e) => {
        const err = netError(e, input, { online: navigator.onLine !== false, base: document.baseURI });
        // server neodpovídá (ne offline): podrobný počet jen se zapnutou pomocí, výpadek = desítky dotazů → 1× za minutu
        if (err !== e && !err.offline && window.Count && Count.deep && downDue()) Count.deep('api_fail_down');
        throw err;
      });
    };
  }

  /* 2) Pruh „Jsi offline“ nahoře – aplikace i uložené cesty fungují dál, hledání a ceny počkají na připojení. */
  const offBar = document.createElement('div');
  offBar.className = 'pwa-bar';
  offBar.setAttribute('role', 'status');
  offBar.innerHTML = '<b>Jsi offline.</b> Uložené cesty a plány fungují, hledání letů a ceny počkají na internet.';
  const demo = $('#demoBanner'), main = $('.main');
  if (demo) demo.after(offBar); else if (main) main.prepend(offBar);
  const paintOnline = () => { offBar.hidden = navigator.onLine !== false; };
  window.addEventListener('offline', paintOnline);
  window.addEventListener('offline', wake.check); // spojení spadlo: to není spící server – „Probouzím se…“ pryč
  // wake.check: spojení je zpět a dotazy pořád visí – „Probouzím se…“ hned, ne až s další fází
  window.addEventListener('online', () => { paintOnline(); checkVersion(true); flushOnline(); wake.check(); });
  paintOnline();

  /* 3) Barva lišty prohlížeče a okna aplikace podle motivu ATLASu (přepínač v aplikaci, bez vlastní volby systém –
        app.js themeOf; meta theme-color s media v index.html platí jen do spuštění skriptů a vybraný motiv může být
        jiný než systémový). */
  const metas = [...document.querySelectorAll('meta[name="theme-color"]')];
  const syncTheme = () => {
    const T = document.documentElement.dataset.brand === 'letsi' ? THEME_LETSI : THEME;
    const c = T[document.documentElement.dataset.theme] || T.dark;
    metas.forEach((m) => m.setAttribute('content', c));
  };
  if (window.MutationObserver) new MutationObserver(syncTheme).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  syncTheme();

  /* 4) ➕ Přidat ATLAS na plochu – v postranním panelu (počítač, tablet) a v nabídce „Více“ (mobil). Chrome, Edge
        a Android: dialog prohlížeče (beforeinstallprompt); iPhone a iPad: krátký návod. Z plochy se nenabízí.
        Ikona plus (sada Letsi, ne barevné emoji mezi čárovými ikonami nabídky), ne ikona sdílení – ta patří k Přenést hned vedle. */
  const LABEL = 'Přidat Letsi na plochu';
  const ICON = '<span class="ico i-plus" aria-hidden="true"></span> ';
  let promptEvent = null;
  const standaloneMq = window.matchMedia ? window.matchMedia('(display-mode: standalone)') : null;
  const mode = () => installMode({
    standalone: Boolean(standaloneMq && standaloneMq.matches) || navigator.standalone === true,
    prompt: Boolean(promptEvent), ua: navigator.userAgent, platform: navigator.platform, touch: navigator.maxTouchPoints || 0,
  });
  const side = document.createElement('button');
  side.type = 'button';
  side.id = 'pwaInstall';
  side.className = 'theme-toggle pwa-install';
  side.innerHTML = ICON + LABEL;
  side.onclick = () => install();
  const toggle = $('#themeToggle');
  if (toggle) toggle.before(side);
  // Nainstalovat v liště webu na telefonu (index.html .web-only): ukazuje ho jen mobile-web.css, tady jen stav a klepnutí –
  // hidden nemění (prázdné data-m = instalace tu nejde nebo už je hotová, CSS ho schová)
  const webBtn = $('#webInstall');
  if (webBtn) webBtn.onclick = () => install();
  function paintInstall() {
    const m = mode();
    side.hidden = !m;
    if (webBtn) webBtn.dataset.m = m || '';
    document.querySelectorAll('.pwa-menu-item').forEach((b) => { b.hidden = !m; });
  }
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault(); // bez automatické lišty prohlížeče – nabídka je v aplikaci
    promptEvent = e;
    paintInstall();
  });
  window.addEventListener('appinstalled', () => {
    promptEvent = null;
    paintInstall();
    if (typeof toast === 'function') toast('Hotovo – Letsi najdeš na ploše jako aplikaci');
  });
  if (standaloneMq && standaloneMq.addEventListener) standaloneMq.addEventListener('change', paintInstall);
  paintInstall();

  async function install() {
    if (typeof modalClose === 'function') modalClose();
    if (promptEvent) {
      const ev = promptEvent;
      promptEvent = null; // dialog prohlížeče jde z jedné události ukázat jen jednou
      try { await ev.prompt(); } catch (e) { /* prohlížeč dialog teď ukázat nechce */ }
      paintInstall();
    } else if (mode() === 'ios') iosHint();
  }

  const SHARE_ICO = '<svg class="pwa-share" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" role="img" aria-label="Sdílet"><path d="M4 12v7a2 2 0 002 2h12a2 2 0 002-2v-7M16 6l-4-4-4 4M12 2v13"/></svg>';
  function iosHint() {
    if (typeof modalOpen !== 'function') return;
    const close = typeof ico === 'function' ? ico('M18 6L6 18M6 6l12 12') : '×';
    // bez modulu zálohy nevíme, jestli tu něco je – krok s přenosem raději ukázat; bez modulu přenosu není kam poslat
    const data = Boolean(window.Transfer) && (!window.Backup || !Backup.isEmpty(Backup.countsNow()));
    modalOpen(`<div class="modal-hero"><div class="mh-bg"></div><button class="modal-close" data-close aria-label="Zavřít">${close}</button>
      <div class="modal-hero-inner"><h2 class="pwa-h">${ICON}Letsi na plochu</h2><div class="pwa-sub">iPhone a iPad · pár vteřin</div></div></div>
      <div class="modal-body">${iosSteps(SHARE_ICO, data)}</div>`);
    const x = document.getElementById('pwaXfer');
    if (x) x.onclick = () => { modalClose(); Transfer.open(); };
  }

  /** Položka v nabídce „Více“ na mobilu (app.js ji přidá při otevření nabídky). */
  api.addToMenu = (list) => {
    if (!list) return;
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'btn ghost pwa-menu-item';
    // web na telefonu (WEBM_MQ z app.js): stejné slovo jako tlačítko Nainstalovat v liště; aplikace a počítač beze změny
    const webm = typeof WEBM_MQ === 'string' && window.matchMedia && window.matchMedia(WEBM_MQ).matches;
    b.innerHTML = webm ? `${ICON}Nainstalovat aplikaci <span class="faint">ikona na ploše, i offline</span>` : `${ICON}${LABEL} <span class="faint">i offline</span>`;
    b.onclick = () => install();
    b.hidden = !mode();
    list.append(b);
  };

  /* 5) Service worker (jen https a localhost) a upozornění „Je k dispozici nová verze“: verze stránky = verze na
        serveru v době načtení (soubory jsou vždy ze sítě), u stránky otevřené offline verze uložené kopie (řekne
        service worker). Když server později hlásí jinou verzi (nasazení), nabídne se „Obnovit“ – nic se neobnovuje
        samo, aby se neztratil rozepsaný formulář nebo výsledky hledání. */
  const sw = navigator.serviceWorker;
  const secure = location.protocol === 'https:' || ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
  let reg = null, mine = null, lastCheck = 0, dismissed = null, updBar = null;
  const serverBuild = () => nativeFetch('sw.js', { method: 'HEAD', cache: 'no-store' }).then((r) => (r.ok && r.headers.get('x-atlas-build')) || null);
  // dotaz na service worker, který stránku obsluhuje: 'atlas-build' (verze uložené sady), 'atlas-served' ('cache' =
  // stránka otevřená z uložené kopie, protože síť nebo server nestihly odpovědět) → odpověď, nebo null
  const askSw = (msg) => new Promise((resolve) => {
    if (!sw || !sw.controller || typeof MessageChannel !== 'function') return resolve(null);
    const ch = new MessageChannel();
    const t = setTimeout(() => resolve(null), 2000);
    ch.port1.onmessage = (e) => { clearTimeout(t); resolve(typeof e.data === 'string' ? e.data : null); };
    sw.controller.postMessage(msg, [ch.port2]);
  });
  const cachedBuild = () => askSw('atlas-build');
  // obnovení kvůli nové verzi: service worker má příští stránku počkat ze sítě, ne dát uloženou (sw.js freshUntil) –
  // jinak by na pomalé síti přišla zase stará verze a nabídka „Obnovit“ hned znovu
  const reloadFresh = () => askSw('atlas-fresh').then(() => location.reload());

  // verze stránky dosazená serverem (server/lib/pwa.js serveIndex) – platí i pro stránku z uložené kopie
  const pageBuild = () => {
    const m = document.querySelector('meta[name="atlas-build"]');
    const v = m && m.getAttribute('content');
    return v && v !== 'dev' ? v : null;
  };
  const isApp = () => Boolean(standaloneMq && standaloneMq.matches) || navigator.standalone === true;
  // Obnovit se sama smí aplikace jen „v klidu“: nikde kurzor, žádné otevřené okno ani hledání či výsledky (ty by
  // zmizely) a pohled, jehož stav je uložený (přehled, cesta, mapa, země, plánovač, doporučení).
  const QUIET_VIEWS = ['view-dashboard', 'view-trip', 'view-map', 'view-countries', 'view-recommend'];
  function quietToReload() {
    const a = document.activeElement;
    if (a && /^(?:INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) return false;
    if (document.querySelector('.modal-bg.show, .map-pop.show')) return false;
    const results = document.getElementById('results'), progress = document.getElementById('progress');
    if ((results && results.children.length) || (progress && progress.children.length)) return false;
    // radar nebo kontrola hlídané ceny právě hledá – obnovení by hledání zrušilo a spustilo znovu (další z limitu)
    if (window.Flights && typeof window.Flights.busy === 'function' && window.Flights.busy()) return false;
    const view = document.querySelector('.view.active');
    return Boolean(view && QUIET_VIEWS.includes(view.id));
  }

  /**
   * Je na serveru novější verze? Aplikace na ploše se po návratu (resumed) rovnou obnoví – úvodní animace a nová verze –
   * když server odpoví hned a nic rozdělaného by nezmizelo; jinak (a v prohlížeči vždy) nabídne „Obnovit“.
   */
  async function checkVersion(force, resumed = false) {
    // schovaná karta se neptá (časovač po 30 min by jinak budil uspaný server, i když stránku nikdo nevidí) – po návratu
    // na stránku verzi ověří visibilitychange
    if (!force && document.hidden) return;
    if (!mine || !nativeFetch || navigator.onLine === false || (!force && Date.now() - lastCheck < 15e3)) return;
    lastCheck = Date.now();
    const t0 = Date.now();
    if (reg) reg.update().catch(() => { });
    const b = await serverBuild().catch(() => null);
    if (!b || b === mine || b === dismissed) return;
    if (resumed && Date.now() - t0 < 4000 && isApp() && quietToReload()) {
      reloadFresh();
      return;
    }
    showUpdate(b);
  }
  function showUpdate(b) {
    if (!updBar) {
      updBar = document.createElement('div');
      updBar.className = 'pwa-update';
      updBar.setAttribute('role', 'status');
      updBar.innerHTML = '<span>Je k dispozici nová verze Letsi</span><button type="button" class="btn sm primary">Obnovit</button><button type="button" class="pwa-x" aria-label="Zavřít" title="Později">×</button>';
      updBar.querySelector('.btn').onclick = () => reloadFresh();
      updBar.querySelector('.pwa-x').onclick = () => { updBar.hidden = true; dismissed = updBar.dataset.build; };
      document.body.append(updBar);
    }
    updBar.dataset.build = b;
    updBar.hidden = false;
  }

  window.addEventListener('load', async () => {
    if (sw && secure) {
      // Moduly, které lazy.js stahuje až po vykreslení Přehledu, napřed: instalace service workeru je pak u serveru jen
      // ověří (304), nestahuje je při první návštěvě podruhé souběžně se stránkou. Nejvýš 15 s – pak i bez nich.
      const later = window.Lazy && Lazy.settled ? Promise.race([Lazy.settled, new Promise((r) => setTimeout(r, 15e3))]) : null;
      Promise.resolve(later)
        .then(() => sw.register('sw.js', { updateViaCache: 'none' }))
        .then((r) => { reg = r; })
        .catch((e) => console.warn('Letsi: service worker se nepodařilo zaregistrovat –', e && e.message));
    }
    if (!nativeFetch) return;
    // verze stránky: dosazená serverem do stránky (i u uložené kopie); u starší stránky bez ní ze sítě = verze na
    // serveru, z uložené kopie (offline, pomalá síť, uspaný server) = uložená sada
    mine = pageBuild();
    if (!mine) {
      const fromCache = (await askSw('atlas-served')) === 'cache';
      mine = fromCache ? null : await serverBuild().catch(() => null);
      if (!mine) mine = await cachedBuild();
    }
    lastCheck = 0;
    checkVersion(true); // stránka z uložené kopie: po probuzení serveru hned nabídne novější verzi
    setInterval(() => checkVersion(), 30 * 60e3);
    // návrat do aplikace nebo na panel: ověřit hned (nejvýš jednou za 15 s); po delší nepřítomnosti se aplikace na ploše
    // smí rovnou obnovit (checkVersion)
    let hiddenAt = 0;
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') { hiddenAt = Date.now(); return; }
      checkVersion(false, hiddenAt > 0 && Date.now() - hiddenAt > 30e3);
    });
  });
})();
