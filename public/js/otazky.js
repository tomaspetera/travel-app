/* Letsi – testovací verze a krátké otázky testerům. Aplikace je zatím zdarma a testovací: značka „Testovací verze“
   s odkazem „Napiš, co ti vadí“ (e-mail na FEEDBACK_EMAIL z /api/health) je stálé místo pro zpětnou vazbu – v okně
   Další (app.js openMore) a na počítači v postranním panelu. Bez adresy na serveru jen značka, výzva se schová.
   Krátké otázky: karta na Přehledu (#askCard, app.js renderDash) – Přehled je místo mezi úkoly, takže otázka nikdy
   nepřijde uprostřed hledání nebo psaní. Nejvýš jedna otázka denně, zodpovězená se nevrátí, „Teď ne“ ji pro dnešek
   zavře a každá se ukáže nejvýš ve 2 dnech. Odpověď (pevný název mq_*) jde stejnou cestou jako průzkum ceny Plus:
   Count.hit → souhrnný denní počet bez vazby na člověka (počítá se i bez souhlasu s podrobným měřením, jako ostatní
   krátké otázky; do záznamu návštěvy nejde – count.js skipStep). Volný text („Jiné – napiš“) server neukládá:
   nabídne se e-mail s předvyplněnou otázkou a odpovědí, a jen když je FEEDBACK_EMAIL nastavený.
   Otázky jen pro testery: když by poprvé přišla otázka, ukáže se na jejím místě (stejná pravidla) karta „Chceš být
   tester Letsi?“. Ano → hned otázka. Ne → nic, znovu se zeptá nejdřív za 7 dní, po 3. Ne už nikdy; kdo řekl Ne,
   nedostane ani krátké otázky Count.ask (count.js). Přepínač „Být tester“ v Další a v O aplikaci a soukromí (about.js –
   aplikace širší než 860 px Další nemá) mění volbu kdykoli (vypnutí = definitivní Ne). Odpovědi na kartě jsou
   mq_tester_* (Count.hit jako ostatní).
   V zařízení se ukládá jen localStorage.atlas_ask, a to až po volbě (Ano, Ne, přepínač): volba testera, počet Ne
   a den posledního, den a id ukázané karty a v kolika dnech se ukázala; testerovi i počet dní s návštěvou a které
   otázky jsou zodpovězené – samotné odpovědi ne. Kdo se nerozhodl, tomu se nezapíše nic (návštěvy jen v paměti
   stránky) – kartu souhlasu pak dostane jen v den, kdy opravdu hledal nebo plánoval cestu (podle časů v S.recent
   a v cestách), a nejvýš jednou za načtení stránky (zásady 3.6, § 89 odst. 3 ZEK).
   Logika je v čistých funkcích (test/zpetna-vazba.test.js). */
(function () {
  const KEY = 'atlas_ask';
  const MAX_DAYS = 2; // v kolika dnech se jedna otázka nejvýš ukáže, když na ni nikdo neodpoví
  // Pořadí = přednost. Volba končící _other je „Jiné – napiš“: jen s FEEDBACK_EMAIL, otevře e-mail.
  const QS = [
    // po hledání (S.recent – dokončené hledání), při další návštěvě Přehledu
    { id: 'found', q: 'Našel jsi, co jsi hledal?',
      opts: [['mq_found_yes', 'Ano'], ['mq_found_almost', 'Skoro – chyběl termín nebo letiště'], ['mq_found_no', 'Ne'], ['mq_found_price', 'Nerozumím cenám'], ['jine_found_other', 'Jiné – napiš']] },
    // po naplánované cestě (průvodce došel do Shrnutí, nebo cestu z průvodce sám uložil)
    { id: 'miss', q: 'Co ti v průvodci nejvíc chybělo?',
      opts: [['mq_miss_stay', 'Ceny ubytování'], ['mq_miss_prog', 'Víc tipů na program'], ['mq_miss_ground', 'Doprava na místě'], ['mq_miss_none', 'Nic, bylo to dobré'], ['jine_miss_other', 'Jiné – napiš']] },
    // od 3. dne s návštěvou
    { id: 'back', q: 'Co tě sem vrací?',
      opts: [['mq_back_cheap', 'Levné letenky'], ['mq_back_plan', 'Plánuju konkrétní cestu'], ['mq_back_idea', 'Hledám, kam vyrazit'], ['mq_back_try', 'Jen zkouším'], ['jine_back_other', 'Jiné – napiš']] },
  ];
  // karta souhlasu: obě volby stejně výrazné (souhlas, ne past); po Ne se zeptá nejdřív za NO_WAIT dní, po NO_MAX. Ne už nikdy
  const TESTER = [['mq_tester_yes', 'Ano, jsem pro'], ['mq_tester_no', 'Ne, díky']];
  const NO_WAIT = 7, NO_MAX = 3;
  const isOther = e => /_other$/.test(e);
  const h = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  /* ---------- čistá logika (stav st = obsah atlas_ask) ---------- */
  const clean = st => (st && typeof st === 'object' && !Array.isArray(st) ? st : {});
  /** Další den s návštěvou → v (počet dní) + 1; tentýž den beze změny. */
  function visit(st, day) {
    st = clean(st);
    return st.vd === day ? st : { ...st, v: (+st.v || 0) + 1, vd: day };
  }
  const isDone = (st, id) => Array.isArray(st.done) && st.done.includes(id);
  const daysShown = (st, id) => (st.n && +st.n[id]) || 0;
  /**
   * Kterou otázku dnes ukázat (id), nebo null. ctx = { busy (hledá se, píše se, jiná prosba na Přehledu – nic),
   * search (už proběhlo hledání), trip (naplánovaná cesta) }. Dnes už ukázaná otázka se vrací, dokud na ni člověk
   * neodpoví nebo ji nezavře; jiná dnes nepřijde.
   */
  function pick(st, ctx, day) {
    st = clean(st);
    if (!ctx || ctx.busy) return null;
    if (st.day === day) return st.cur && !isDone(st, st.cur) ? st.cur : null;
    const want = { found: ctx.search, miss: ctx.trip, back: (+st.v || 0) >= 3 };
    const q = QS.find(x => want[x.id] && !isDone(st, x.id) && daysShown(st, x.id) < MAX_DAYS);
    return q ? q.id : null;
  }
  /** Otázka id je dnes vidět: první ukázání v daný den se počítá do MAX_DAYS. */
  function shown(st, id, day) {
    st = clean(st);
    if (st.day === day && st.cur === id) return st;
    return { ...st, day, cur: id, n: { ...(st.n || {}), [id]: daysShown(st, id) + 1 } };
  }
  /** Odpověď: otázka se už nikdy nevrátí. */
  const answer = (st, id) => { st = clean(st); return { ...st, cur: null, done: [...new Set([...(Array.isArray(st.done) ? st.done : []), id])] }; };
  /** „Teď ne“: dnes už žádná otázka. */
  const later = (st, day) => ({ ...clean(st), day, cur: null });

  /* Souhlas být tester: st.t true = ano, false = ne, jinak nerozhodnuto; st.tn = kolikrát řekl Ne, st.td = den posledního. */
  /** Řekl Ne (i během čekání na další dotaz) nebo vypnul přepínač: žádná otázka ani Count.ask. */
  const declined = st => clean(st).t === false;
  /** Ukázat místo otázky kartu souhlasu: nerozhodnutý hned, po Ne nejdřív za NO_WAIT dní, po NO_MAX. Ne nikdy. */
  function consentDue(st, day) {
    st = clean(st);
    if (st.t === true) return false;
    if (st.t !== false) return true;
    return (+st.tn || 0) < NO_MAX && (Date.parse(day) - Date.parse(st.td)) / 864e5 >= NO_WAIT;
  }
  /** Klepnutí na kartě souhlasu (na místě otázky id): Ano = tester, Ne se počítá (a den kvůli čekání). Po Ne se den
      karty otázce id do MAX_DAYS nepočítá – jinak by ji pick() po dvou Ne vyřadil a třetí dotaz by nepřišel. */
  function decide(st, yes, day, id) {
    st = clean(st);
    if (yes) return { ...st, t: true };
    const n = daysShown(st, id) ? { n: { ...st.n, [id]: daysShown(st, id) - 1 } } : {};
    return { ...st, ...n, t: false, tn: (+st.tn || 0) + 1, td: day };
  }
  /** Přepínač Být tester v Další: zapnutí = tester, vypnutí = definitivní Ne (jako po NO_MAX. Ne, už se neptá). */
  const setTester = (st, on) => { st = clean(st); return on ? { ...st, t: true } : { ...st, t: false, tn: Math.max(+st.tn || 0, NO_MAX) }; };

  /** Tělo e-mailu k odpovědi: otázka a zvolená možnost, ať je jasné, k čemu se píše. */
  const mailBody = (q, label) => `Otázka: ${q}\nOdpověď: ${label}\n\n`;

  /** Obsah karty (čistá funkce): volby, „Jiné – napiš“ jen s e-mailem, „Teď ne“; role=status už předem (čtečka). */
  function cardHtml(id, email) {
    const q = QS.find(x => x.id === id);
    if (!q) return '';
    const opts = q.opts.filter(([e]) => email || !isOther(e));
    return `<div class="dt-b ask-b"><span class="ask-k">Testovací verze – krátká otázka</span>
      <b class="ask-q" id="askQ">${h(q.q)}</b>
      <div class="row wrap ask-o" role="group" aria-labelledby="askQ">${opts.map(([e, l]) => `<button type="button" class="fchip" data-ask="${h(e)}">${h(l)}</button>`).join('')}</div>
      <button type="button" class="linkbtn ask-no" id="askNo">Teď ne</button><span class="ask-st" role="status"></span></div>`;
  }

  /** Karta „Chceš být tester Letsi?“ (čistá funkce); where = kde se volba mění (v Další / v menu ☰). */
  function consentHtml(where) {
    return `<div class="dt-b ask-b"><span class="ask-k">Testovací verze</span>
      <b class="ask-q" id="askQ">Chceš být tester Letsi?</b>
      <span class="muted">Občas se zeptám na jednu krátkou otázku – nejvýš jednou denně a odpovíš jedním klepnutím. Změnit to jde kdykoli ${h(where)}.</span>
      <div class="row wrap ask-o" role="group" aria-labelledby="askQ">${TESTER.map(([e, l]) => `<button type="button" class="fchip" data-tester="${e}">${l}</button>`).join('')}</div></div>`;
  }

  /* ---------- v prohlížeči ---------- */
  const store = {
    get() { try { return JSON.parse(localStorage.getItem(KEY)); } catch (e) { return null; } },
    set(st) { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) { /* soukromé okno – zeptá se příště znovu */ } },
  };
  // kde se volba mění: web na telefonu má menu ☰ (app.js WEBM_MQ), jinak Další (#moreNav v liště telefonu, #menuBtn
  // webu na počítači); aplikace širší než 860 px Další nemá – přepínač je tam jen v O aplikaci a soukromí (about.js)
  const where = () => {
    if (typeof WEBM_MQ !== 'undefined' && matchMedia(WEBM_MQ).matches) return 'v menu ☰';
    return ['#moreNav', '#menuBtn'].some(s => { const b = document.querySelector(s); return b && b.getClientRects().length; }) ? 'v Další' : 'v O aplikaci a soukromí';
  };
  const today = () => (typeof todayLocal === 'function' ? todayLocal() : new Date().toISOString().slice(0, 10));
  /** Místní den (jako todayLocal) z času v ms; bez platného času null. */
  const dayOf = ms => { const d = new Date(ms); return ms > 0 && !isNaN(d) ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` : null; };
  const version = () => (typeof WN_ID !== 'undefined' ? WN_ID : '');
  /** FEEDBACK_EMAIL z /api/health (stejný dotaz, který app.js stahuje při startu); bez serveru null. */
  const email = () => (window.Flights && Flights.warm ? Promise.resolve(Flights.warm()).then(hl => (hl && hl.feedback && hl.feedback.email) || null, () => null) : Promise.resolve(null));
  const mailto = (to, screen, body) => (window.About && About.mailto ? About.mailto(to, version(), screen, body) : null);

  /** Odkaz „Napiš, co ti vadí“ (el = <a hidden>): ukáže se jen s platnou adresou. */
  function fillLink(a, screen) {
    if (!a) return;
    email().then(to => { const href = to && mailto(to, screen); if (href) { a.href = href; a.hidden = false; } });
  }
  const badge = id => `<span class="test-tag">Testovací verze</span> <a class="test-fb" id="${id}" hidden>Napiš, co ti vadí</a>`;
  /** Značka v okně Další (app.js openMore) hned pod nadpisem. */
  function addToMenu(m) {
    const h3 = m && m.querySelector('h3');
    if (!h3) return;
    h3.insertAdjacentHTML('afterend', `<p class="test-line">${badge('moreFb')}</p>`);
    const t = document.querySelector('#pageTitle');
    fillLink(m.querySelector('#moreFb'), t ? t.textContent.trim() : '');
  }

  let picked = null; // otázka vybraná při posledním vykreslení Přehledu (karta se ukáže až po /api/health)
  let held = false; // karta už zabrala místo pro otázku na téhle stránce (Count.holdAsk)
  let consentSeen = false; // nerozhodnutý už kartu souhlasu na téhle stránce viděl – podruhé ji do obnovení nedostane
  /** Karta s otázkou na Přehledu (el = #askCard); busy = jiná prosba na Přehledu (uvítání, souhlas s měřením). */
  function render(el, busy) {
    if (!el) return;
    const day = today();
    let st = visit(store.get(), day);
    const typing = document.activeElement && document.activeElement.matches && document.activeElement.matches('input, textarea, select, [contenteditable]');
    const searching = Boolean(window.Flights && Flights.busy && Flights.busy());
    // na téhle stránce už padla jiná krátká otázka (Count.ask ve výsledcích nebo ve Shrnutí) – dnes už ne
    const asked = Boolean(!held && window.Count && Count.askedNow && Count.askedNow());
    // nerozhodnutý: karta souhlasu jen v den, kdy opravdu hledal (S.recent[].at) nebo plánoval cestu (created = tripId),
    // jinak by ji po jakémkoli dřívějším hledání dostal každý den (nic mu neukládáme, MAX_DAYS se nepočítá); „Co tě sem
    // vrací?“ podle počtu dní ne (v mohl zůstat ve starším atlas_ask) a nejvýš jednou za načtení stránky
    const fresh = typeof st.t !== 'boolean', on = ms => !fresh || dayOf(ms) === day;
    const trip = (S.trip && S.trip.step === 'summary' && !S.trip.shared && on(S.trip.created)) || (S.trips || []).some(t => t && t.tripId && !t.auto && !t.shared && on(t.tripId));
    const id = fresh && consentSeen ? null : pick(fresh ? { ...st, v: 0 } : st, { busy: busy || typing || searching || asked, search: (S.recent || []).some(e => e && on(e.at)), trip }, day);
    if (st.t === true) store.set(st); // počet dní s návštěvou si zařízení pamatuje jen u testera
    el.hidden = true; el.innerHTML = '';
    const tok = render.tok = (render.tok || 0) + 1;
    // otázka jen testerovi; nerozhodnutý (nebo po Ne za 7 dní) dostane na jejím místě kartu souhlasu, jinak nic
    const consent = Boolean(id) && st.t !== true && consentDue(st, day);
    picked = id && (st.t === true || consent) ? id : null;
    if (!picked) return;
    // karta až s odpovědí /api/health (jinak by „Jiné – napiš“ přibylo pod rukou); většinou už je stažená
    email().then(to => {
      if (tok !== render.tok || !el.isConnected) return; // mezitím se Přehled překreslil
      // z uloženého stavu, ne z paměti – počet návštěv (v, vd) nerozhodnutého ani po Ne se do zařízení nedostane;
      // zápis jen po volbě (tester, nebo Ne s počtem a dnem): kdo ji po Ne jen přejde, nedostane ji navždy (MAX_DAYS)
      st = shown(clean(store.get()), id, day);
      if (typeof st.t === 'boolean') store.set(st);
      if (window.Count && Count.holdAsk) { Count.holdAsk(); held = true; }
      el.hidden = false;
      if (!consent) return showQ(el, id, to, day, st);
      el.innerHTML = consentHtml(where());
      if (fresh) consentSeen = true;
      el.querySelectorAll('[data-tester]').forEach(b => b.onclick = () => {
        const yes = b.dataset.tester === 'mq_tester_yes';
        if (window.Count) Count.hit(b.dataset.tester);
        st = decide(store.get() || st, yes, day, id);
        store.set(st);
        if (yes) { showQ(el, id, to, day, st); const q = el.querySelector('#askQ'); if (q) { q.tabIndex = -1; q.focus({ preventScroll: true }); } return; } // tlačítko s fokusem zmizelo – fokus na otázku
        picked = null; el.hidden = true; el.innerHTML = '';
        // „nebudu se ptát“ až po posledním Ne – po 1. a 2. se karta za 7 dní vrátí
        if (typeof toast === 'function') toast(`Dobře, ${st.tn >= NO_MAX ? 'nebudu se ptát' : 'zatím ne'}. Zapnout to jde kdykoli ${where()}\u00a0– Být tester.`, null, 4500);
      });
    });
  }
  /** Karta s otázkou id (jen tester): volby, Teď ne, po odpovědi díky a nabídka e-mailu. */
  function showQ(el, id, to, day, st) {
    const q = QS.find(x => x.id === id);
    el.innerHTML = cardHtml(id, to);
    el.querySelectorAll('[data-ask]').forEach(b => b.onclick = () => {
      const e = b.dataset.ask, label = b.textContent;
      if (window.Count && !isOther(e)) Count.hit(e); // „Jiné“ se nepočítá – strop událostí (counts.js), text chodí e-mailem
      store.set(answer(store.get() || st, id));
      // díky a nabídka dopsat víc e-mailem (u „Jiné“ hlavní věc); fokus na poděkování, tlačítko s ním zmizelo
      const href = to && mailto(to, 'krátká otázka', mailBody(q.q, isOther(e) ? 'Jiné' : label));
      const stEl = el.querySelector('.ask-st');
      el.querySelectorAll('.ask-o, .ask-no').forEach(x => x.remove());
      stEl.innerHTML = `Díky!${href ? ` <a href="${h(href)}">${isOther(e) ? 'Napiš mi to e-mailem' : 'Chceš něco dodat? Napiš mi'}</a>` : ''}`;
      stEl.tabIndex = -1;
      picked = null;
      stEl.focus({ preventScroll: true });
    });
    el.querySelector('#askNo').onclick = () => { store.set(later(store.get() || st, day)); picked = null; el.hidden = true; el.innerHTML = ''; };
  }

  /** Přepínač „Být tester“: v Další ve skupině Moje data (app.js openMore, i ☰ webu; pos beforeend) a v O aplikaci
      a soukromí nad Pomáhat se zlepšováním (about.js; pos beforebegin). Volba platí hned. */
  function addSwitch(g, pos = 'beforeend') {
    if (!g) return;
    const on = clean(store.get()).t === true;
    const ic = typeof ikona === 'function' ? `${ikona('napoveda')} ` : '';
    g.insertAdjacentHTML(pos, `<button type="button" class="btn ghost" id="moreTester" role="switch" aria-checked="${on}">${ic}Být tester <span class="faint">${on ? 'zapnuto' : 'vypnuto'}</span></button>`);
    const b = document.querySelector('#moreTester'); // okno je vždy jen jedno (Další, nebo O aplikaci)
    b.onclick = () => {
      const v = b.getAttribute('aria-checked') !== 'true'; // podle přepínače – zápis do úložiště může selhat (soukromé okno)
      store.set(setTester(store.get(), v));
      b.setAttribute('aria-checked', String(v));
      b.querySelector('.faint').textContent = v ? 'zapnuto' : 'vypnuto';
      // volba padla tady → karta na Přehledu (souhlas, u vypnutí i otázka) pryč; příští Přehled rozhodne znovu
      render.tok = (render.tok || 0) + 1; picked = null;
      const card = document.querySelector('#askCard');
      if (card) { card.hidden = true; card.innerHTML = ''; }
    };
  }

  // Tablet a nainstalovaná aplikace na počítači: značka v postranním panelu nad řadou tlačítek (na telefonu a na webu
  // v prohlížeči je panel skrytý, značka je tam v ⋯ Další). V node testu DOM není.
  if (typeof document !== 'undefined') {
    const tools = document.querySelector('.side-foot .side-tools');
    if (tools && !document.querySelector('#sideFb')) {
      tools.insertAdjacentHTML('beforebegin', `<p class="test-line side-test">${badge('sideFb')}</p>`);
      fillLink(document.querySelector('#sideFb'), '');
    }
  }

  window.Otazky = { QS, TESTER, visit, pick, shown, answer, later, declined, consentDue, decide, setTester, mailBody, cardHtml, consentHtml, addToMenu, addSwitch, render,
    pending: () => Boolean(picked), optedOut: () => declined(store.get()) };
})();
