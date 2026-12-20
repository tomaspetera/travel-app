/* ATLAS – sdílení jedné nabídky letu odkazem #offer=… (JSON zkomprimovaný – sharelink.js, jako #trip= a #plan=).
   Odkaz nese trasu, data, cenu, aerolinku a odkaz na koupi – příjemce uvidí kartu nabídky bez hledání (cena je z doby
   sdílení, karta to říká). Data z odkazu jsou cizí vstup: sanitize() z nich postaví nový objekt jen se známými poli.
   Tlačítko 📤 Sdílet a karta nabídky jsou ve flights.js (offerShare, openOffer). */
(function () {
  const MAX_HASH = 20000; // jedna nabídka i s dlouhými odkazy do obchodů má pár set znaků
  const obj = v => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
  const fin = (v, lo, hi) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
  const iata = s => typeof s === 'string' && /^[A-Z0-9]{3}$/.test(s) ? s : null;
  const isYmd = s => {
    if (typeof s !== 'string' || !/^(19|20|21)\d\d-\d{2}-\d{2}$/.test(s)) return false;
    const d = new Date(s + 'T00:00:00Z');
    return !isNaN(d) && d.toISOString().slice(0, 10) === s;
  };
  // místní čas letu „2026-11-14T06:10“ (bez zóny – jak ho ukazují výsledky)
  const localDt = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}T([01]\d|2[0-3]):[0-5]\d/.test(s) && isYmd(s.slice(0, 10)) ? s.slice(0, 16) : null;
  // text bez znaků pro vložení HTML/JS a řídicích znaků (vypisuje se i přes esc() – tohle je druhá pojistka)
  const txt = (v, n) => (typeof v === 'string' ? v.replace(/[<>"'`]/g, '').replace(/[\x00-\x1f\x7f‪-‮⁦-⁩]/g, ' ').trim().slice(0, n) : '');
  // Koupit z cizího odkazu jen přes https k prodejcům, kam vedou tlačítka Koupit ve výsledcích (server/providers, tp.media
  // = partnerský odkaz Aviasales) – jinak by karta „nabídky z ATLASu“ mohla poslat na podvodnou stránku. Prodejce na
  // tlačítku podle adresy, ne podle údaje v odkazu (ten by mohl tvrdit „Ryanair“). Název serveru se čte bez new URL()
  // (testy v node:vm): znak jako @ nebo \ hned za ním adresu odmítne, takže https://www.ryanair.com@zly.web neprojde.
  const SHOPS = [['kiwi.com', 'kiwi'], ['ryanair.com', 'ryanair'], ['wizzair.com', 'wizzair'], ['aviasales.com', 'travelpayouts'], ['tp.media', 'travelpayouts']];
  // Odkazy ve sdílené cestě (#trip=, krátký odkaz /c/, záloha – Trip.sanitizeTrip) smí vést jen tam, kam vedou odkazy
  // aplikace: prodejci letenek, ubytování a aut (server/providers, server/lib/links.js), mapy, jízdenky, Wikipedie.
  // Google jen mapy a hotely – google.com/url?q= by přesměroval kamkoli.
  const LINK_SITES = [...SHOPS.map(([d]) => [d]), ['booking.com'], ['trip.com'], ['hotels.com'], ['expedia.com'],
    ['airbnb.cz'], ['airbnb.com'], ['hostelworld.com'], ['agoda.com'], ['kayak.com'], ['rentalcars.com'], ['discovercars.com'],
    ['google.com', /^\/(maps|travel)([/?#]|$)/], ['mapy.com'], ['mapy.cz'], ['waze.com'], ['regiojet.cz'], ['idos.cz'], ['flixbus.cz'],
    ['wikipedia.org'], ['wikivoyage.org'], ['wikidata.org'], ['openstreetmap.org']];
  // https adresa → [název serveru, zbytek adresy]; jinak null
  const parts = (u, max) => {
    const m = typeof u === 'string' && u.length <= max && /^[^\s<>"'`]+$/.test(u) && u.match(/^https:\/\/([a-z0-9.-]+)(?::\d{1,5})?([/?#].*|)$/i);
    return m ? [m[1].toLowerCase(), m[2]] : null;
  };
  const under = (h, d) => h === d || h.endsWith('.' + d);
  // Prohlížeč z /maps/../url, /maps/%2e%2e/url i /maps\..\url udělá /url – cesta s tečkami nebo \ omezení obejde.
  const dots = rest => /\\|%2e|\/\.\.?(?:\/|$)/i.test(rest.split(/[?#]/)[0]);
  // Partnerský odkaz tp.media přesměruje na adresu v u= (server/lib/links.js affiliate) – i ta musí vést na povolený
  // web, a jen jednou: s dvěma u= nevíme, kterou tp.media vezme.
  const TP_KEYS = new Set(['campaign_id', 'marker', 'p', 'trs', 'sub_id', 'u']);
  function tpTarget(rest) {
    const q = rest.match(/^\/r\?([^#]*)$/), kv = q ? q[1].split('&').map(x => x.split('=')) : [];
    const names = kv.map(([k]) => k), u = kv.find(([k]) => k === 'u');
    if (!u || u.length !== 2 || !names.every(k => TP_KEYS.has(k)) || new Set(names).size !== names.length) return null;
    try { return decodeURIComponent(u[1]); } catch (e) { return null; }
  }
  /** Odkaz z cizích dat → týž odkaz, vede-li přes https na povolený web (LINK_SITES), jinak null. */
  function safeLink(u, tp = true) {
    const p = parts(u, 4000);
    if (!p || !LINK_SITES.some(([d, path]) => under(p[0], d) && (!path || (path.test(p[1]) && !dots(p[1]))))) return null;
    if (!under(p[0], 'tp.media')) return u;
    return tp && safeLink(tpTarget(p[1]), false) ? u : null;
  }
  function shop(u) {
    const p = parts(u, 2000), s = p && safeLink(u) && SHOPS.find(([d]) => under(p[0], d));
    return s ? s[1] : null;
  }
  const BAGS = ['none', 'cabin', 'checked'];

  function leg(l) {
    if (!obj(l) || !iata(l.from) || !iata(l.to) || !isYmd(l.date)) return null;
    const dep = localDt(l.dep), arr = dep && localDt(l.arr);
    return { from: l.from, to: l.to, date: l.date, ...(dep ? { dep } : {}), ...(arr ? { arr } : {}), stops: Number.isInteger(l.stops) && l.stops >= 0 && l.stops <= 5 ? l.stops : null, air: txt(l.air, 60) };
  }

  /** Bezpečná kopie nabídky z odkazu: jen známá pole, ověřené tvary; bez letu tam nebo ceny → výjimka. */
  function sanitize(raw, now = Date.now()) {
    if (!obj(raw) || (raw.v != null && raw.v !== 1)) throw new Error('neznámý formát nabídky');
    const out = leg(raw.out), back = raw.back != null ? leg(raw.back) : null;
    if (!out || !fin(raw.czk, 1, 1e7)) throw new Error('neplatná nabídka');
    const pax = Number.isInteger(raw.pax) && raw.pax >= 1 && raw.pax <= 9 ? raw.pax : 1;
    // pax = sedadla (dospělí + děti), ch = z toho děti 2–11 let, inf = miminka na klíně navíc (nejvýš jedno na dospělého);
    // starší odkazy bez nich = jen dospělí
    const ch = Number.isInteger(raw.ch) && raw.ch > 0 && raw.ch < pax ? raw.ch : 0;
    const inf = Number.isInteger(raw.inf) && raw.inf > 0 && raw.inf <= pax - ch ? raw.inf : 0;
    const d = obj(raw.dest) ? raw.dest : {};
    const o = {
      dest: { id: typeof d.id === 'string' && /^(ap|metro):[A-Z0-9]{3}$/.test(d.id) ? d.id : null, label: txt(d.label, 80) || out.to, cc: typeof d.cc === 'string' && /^[A-Z]{2}$/.test(d.cc) ? d.cc : '' },
      out, back: back && back.date >= out.date ? back : null,
      czk: Math.round(raw.czk), pax, ...(ch ? { ch } : {}), ...(inf ? { inf } : {}),
      // čas ceny ne z budoucnosti (hodiny jiného zařízení)
      at: fin(raw.at, 1.5e12, now + 864e5) ? raw.at : null,
      bags: BAGS.includes(raw.bags) ? raw.bags : 'none',
      buy: (Array.isArray(raw.buy) ? raw.buy : []).filter(b => Array.isArray(b) && shop(b[0]) && ['all', 'out', 'back'].includes(b[2])).slice(0, 2).map(b => [b[0], shop(b[0]), b[2]]),
    };
    if (fin(raw.total, o.czk, 1e8)) o.total = Math.round(raw.total);
    // odhad příplatku za kufr na osobu (v czk už je); starší odkazy ho nemají
    if (o.bags !== 'none' && fin(raw.bag, 0, Math.min(o.czk, 1e6))) o.bag = Math.round(raw.bag);
    // příplatek jen hrubě odhadnutý (dopravce mimo ceník) – text pak nic netvrdí jistě
    if (o.bags !== 'none' && raw.bagEst === true) o.bagEst = true;
    if (o.back && Number.isInteger(raw.nights) && raw.nights >= 0 && raw.nights <= 366) o.nights = raw.nights;
    if (raw.demo === true) o.demo = true;
    return o;
  }

  // let z výsledku hledání → tvar odkazu (časy jen u letů, které je mají; přestupy u Aviasales neznámé)
  const legOf = l => ({ from: l.from, to: l.to, date: l.date, ...(l.hasTime && l.dep ? { dep: l.dep, arr: l.arr } : {}), stops: l.provider === 'travelpayouts' && !l.stops ? null : +l.stops || 0, air: l.carrierName || l.carrier || '' });
  /** Odložená nabídka z řádku výsledků (Pins.fromRow) → nabídka do odkazu; odkaz na koupi jako u tlačítek Koupit. */
  function fromPin(p) {
    const t = p.t, buy = t.bookUrl ? [[t.bookUrl, t.provider, 'all']] : !t.back ? [[t.out.bookUrl, t.out.provider, 'all']] : [[t.out.bookUrl, t.out.provider, 'out'], [t.back.bookUrl, t.back.provider, 'back']];
    return {
      dest: { id: p.dest.id, label: p.dest.label, cc: p.dest.cc }, out: legOf(t.out), back: t.back ? legOf(t.back) : null,
      czk: t.perPersonCzk, pax: p.q.adults + (p.q.children || 0), ...(p.q.children ? { ch: p.q.children } : {}), ...(p.q.infants ? { inf: p.q.infants } : {}), total: t.totalCzk, nights: t.nights, at: p.at, bags: p.q.bags, bag: t.bagCzk, ...(t.bagEst ? { bagEst: true } : {}), buy, ...(p.demo ? { demo: true } : {}),
    };
  }
  /** JSON nabídky do odkazu (pročištěný stejně jako při načtení). */
  const json = p => JSON.stringify({ v: 1, ...sanitize(fromPin(p)) });

  const fromJson = text => sanitize(JSON.parse(text));
  /** Část odkazu za #offer= → Promise s nabídkou; poškozený odkaz → zamítnutí. */
  async function unpack(payload) {
    if (typeof payload !== 'string' || !/^[A-Za-z0-9_-]+$/.test(payload) || payload.length > MAX_HASH) throw new Error('poškozený odkaz');
    return fromJson(await ShareLink.unpack(payload));
  }
  /** Nabídka z adresy (#offer=…) → Promise; null, když adresa žádnou nabídku nenese. */
  async function fromHash(hash) {
    const m = String(hash || '').match(/^#offer=(.*)$/);
    return m ? unpack(m[1]) : null;
  }

  /* ---------- text do zprávy (navigator.share / schránka) ---------- */
  const DOW = ['ne', 'po', 'út', 'st', 'čt', 'pá', 'so'];
  const kc = n => Math.round(n).toLocaleString('cs-CZ') + ' Kč';
  const day = d => `${DOW[new Date(d + 'T12:00:00Z').getUTCDay()]} ${+d.slice(8, 10)}. ${+d.slice(5, 7)}.`;
  // zpět týž den jako ve výsledcích, ne „0 nocí“
  const nightsTxt = n => (n === 0 ? 'týž den' : `${n} ${n === 1 ? 'noc' : n >= 2 && n <= 4 ? 'noci' : 'nocí'}`);
  const legTxt = l => [l.dep ? l.dep.slice(11, 16) : '', `${l.from} → ${l.to}`, l.stops ? `${l.stops}× přestup` : l.stops === 0 ? 'přímý' : ''].filter(Boolean).join(' ');
  /**
   * Řádek „vč. kufru k odbavení: letenka 1 690 Kč + kufr ~1 300 Kč/os. (odhad)“: cena je i s příplatkem za zvolená
   * zavazadla – příjemce by jinak porovnával s nabídkou bez kufru a u prodejce viděl jen letenku (nařízení 1008/2008,
   * čl. 23); letenka zvlášť, ať jde porovnat i s nabídkou spočítanou bez kufru. est = dopravce mimo ceník (bagEst):
   * nulový příplatek je jen hrubý odhad, tak „nejspíš v ceně“ jako na kartě výsledku. Bez zavazadel null.
   * Sdílí ho Pins.shareText.
   */
  const BAG_IN = { cabin: 'kabinového kufru', checked: 'kufru k odbavení' }, BAG_NOM = { cabin: 'kabinový kufr', checked: 'kufr k odbavení' };
  const bagTxt = (bags, czk, est, ticket) => (!BAG_IN[bags] ? null : czk > 0
    ? `vč. ${BAG_IN[bags]}: letenka ${kc(ticket)} + kufr ~${kc(czk)}/os. (${est ? 'hrubý ' : ''}odhad)`
    : est ? `${BAG_NOM[bags]} nejspíš v ceně letenky (hrubý odhad)` : `vč. ${BAG_IN[bags]}`);
  /** Krátký text nabídky: cíl a termín, cena (i s kufrem), lety a aerolinka; odkaz přidá volající. */
  function text(o) {
    const air = [...new Set([o.out, o.back].filter(Boolean).map(l => l.air).filter(Boolean))].join(' + '), bag = bagTxt(o.bags, o.bag, o.bagEst, o.czk - (o.bag || 0));
    return [
      `✈️ ${o.dest.label} · ${o.back ? `${day(o.out.date)} – ${day(o.back.date)}${o.nights != null ? ` · ${nightsTxt(o.nights)}` : ''}` : `${day(o.out.date)} · jen tam`}`,
      `${kc(o.czk)}/os.${(o.pax > 1 || o.inf) && o.total ? ` (celkem ${kc(o.total)} za ${o.pax} os.${o.ch ? ` vč. ${o.ch} ${o.ch === 1 ? 'dítěte' : 'dětí'}` : ''}${o.inf ? ` + ${o.inf === 1 ? 'miminko' : `${o.inf} ${o.inf <= 4 ? 'miminka' : 'miminek'}`} (poplatek aerolinky navíc)` : ''})` : ''}${o.demo ? ' (DEMO – vymyšlená cena)' : ''}`,
      ...(bag ? [bag] : []),
      [`tam ${legTxt(o.out)}`, o.back ? `zpět ${legTxt(o.back)}` : '', air].filter(Boolean).join(' · '),
      '(Letsi – cena se mohla změnit, ověř ji před nákupem)',
    ].join('\n');
  }

  /** Cestující nabídky do formuláře / k ceně (SearchHelp.paxOf): { adults, children, infants }. */
  const paxQ = o => ({ adults: Math.max(1, o.pax - (o.ch || 0)), children: o.ch || 0, infants: o.inf || 0 });

  window.OfferShare = { safeLink, sanitize, fromPin, json, unpack, fromHash, text, bagTxt, paxQ };
})();
