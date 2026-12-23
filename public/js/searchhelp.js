/* ATLAS – pomoc s výsledky hledání letů: čistá logika bez DOM, aby šla testovat v node (test/searchhelp.test.js).
   Lety po jednotlivých letech u přesných dat, „nejbližší dny“, výpadek Kiwi.com, aktivní filtry (i čas a přestupy)
   a návrhy, jak hledání jedním kliknutím rozšířit, když je výsledků málo. */
(function () {
  const pad = n => String(n).padStart(2, '0');
  const kc = n => Math.round(n).toLocaleString('cs-CZ') + ' Kč';
  const dm = d => `${+d.slice(8, 10)}. ${+d.slice(5, 7)}.`;
  const ms = d => Date.parse(d + 'T12:00:00Z');
  const addDays = (d, n) => new Date(ms(d) + n * 864e5).toISOString().slice(0, 10);
  const diffDays = (a, b) => Math.round((ms(b) - ms(a)) / 864e5);
  const hhmm = l => String(l.dep || '').slice(11, 16);
  const MONTHS = ['leden', 'únor', 'březen', 'duben', 'květen', 'červen', 'červenec', 'srpen', 'září', 'říjen', 'listopad', 'prosinec'];

  /** Totožný let (trasa, odlet, dopravce, přestupy) – stejný klíč jako na serveru (topWithDays). */
  // týž let z víc zdrojů: Kiwi ho vede pod kódem dceřiné aerolinky (W4 Wizz Air Malta), web aerolinky pod mateřským (W6)
  const FAMILY = { W4: 'W6', W9: 'W6', '5W': 'W6', RK: 'FR', AL: 'FR', RR: 'FR', OE: 'FR', EC: 'U2', DS: 'U2' };
  const fam = c => FAMILY[c] || c;
  const legSig = l => `${l.from}|${l.to}|${l.dep}|${fam(l.carrier)}|${l.stops}`;

  // Návrat nejdřív 2 h po příletu tam – stejné pravidlo jako server (optimizer.js returnFits).
  const localMs = s => Date.parse(String(s).slice(0, 16) + ':00Z');
  function returnFits(o, b) {
    if (!o.arr || !b.hasTime) return true;
    const gap = localMs(b.dep) - localMs(o.arr);
    return !Number.isFinite(gap) || gap >= 120 * 60000;
  }

  /**
   * Cesta ze dvou samostatných letenek: let tam z kombinace ot a let zpět z kombinace bt (přesná data, pohled „Lety“),
   * i když tahle dvojice mezi nejlepšími kombinacemi ze serveru není. Cena stejně jako na serveru: letenky + zavazadla
   * (perPersonCzk), s dopravou na domácí letiště a cestou z letiště do města tripCzk (leg.groundCzk / leg.bagCzk /
   * leg.arrCzk – starší výsledky bez arrCzk = 0). Společná zpáteční letenka, jiné město, návrat na jiné letiště bez open-jaw nebo návrat dřív než 2 h
   * po příletu → null. Autem (park(fromIata, nights) → parkování Kč/os. na celou cestu jako na serveru): návrat jen na
   * letiště, kde auto parkuje.
   */
  // cesta z letiště do města k letu (přesná data, po letech ze serveru); starší výsledky ji nemají
  const legArr = l => (l && Number.isFinite(l.arrCzk) ? l.arrCzk : 0);
  function composeTrip(ot, bt, { adults = 1, openJaw = true, park = null } = {}) {
    const o = ot && ot.out, b = bt && bt.back;
    if (!o || !b || ot.combined || bt.combined) return null;
    if (![o, b].every(l => l.czk > 0 && Number.isFinite(l.groundCzk) && Number.isFinite(l.bagCzk))) return null;
    if (b.from !== o.to && !(openJaw && ot.destKey && ot.destKey === bt.destKey)) return null;
    if (b.to !== o.from && (!openJaw || park)) return null;
    if (b.date < o.date || !returnFits(o, b)) return null;
    const pk = park ? park(o.from, parkNights(o, b)) || 0 : 0;
    const flightCzk = o.czk + b.czk, groundCzk = o.groundCzk + b.groundCzk + pk, bagCzk = o.bagCzk + b.bagCzk, arrCzk = legArr(o) + legArr(b);
    const perPersonCzk = flightCzk + bagCzk, tripCzk = perPersonCzk + groundCzk + arrCzk; // jako server: cena = letenky + zavazadla
    return {
      id: [o.provider, o.from, o.to, o.dep, b.provider, b.from, b.to, b.dep].join('|'),
      out: o, back: b, flightCzk, groundCzk, ...(pk ? { parkCzk: pk } : {}), bagCzk, bagEst: o.bagEst || b.bagEst || undefined, arrCzk,
      perPersonCzk, tripCzk, totalCzk: perPersonCzk * adults, nights: diffDays(o.date, b.date),
      provider: o.provider === b.provider ? o.provider : 'mix', combined: false, bookUrl: null,
      distanceKm: ot.distanceKm, tempHi: ot.tempHi, destKey: ot.destKey,
      deal: { level: 'normal', score: null, drop: null }, composed: true,
    };
  }

  /**
   * Odlišné lety jedním směrem (side = 'out' | 'back') z kombinací: ke každému nejlevnější kombinace s ním (best),
   * počet kombinací a – je-li vybraný let druhým směrem (pair = jeho legSig) – nejlevnější kombinace právě s ním (paired).
   * Když taková kombinace mezi výsledky není, ale oba lety jsou samostatné letenky, složí ji composeTrip
   * (opts: adults, openJaw, keep(trip) = projde filtry výpisu).
   */
  function distinctLegs(trips, side, pair = null, opts = {}) {
    const other = side === 'out' ? 'back' : 'out';
    const map = new Map();
    let sel = null; // nejlevnější kombinace (samostatné letenky) s vybraným letem druhým směrem
    for (const t of trips || []) {
      const l = t[side];
      if (!l) continue;
      const k = legSig(l);
      let x = map.get(k);
      if (!x) map.set(k, x = { sig: k, leg: l, best: t, paired: null, count: 0, sep: null });
      x.count++;
      if (t.perPersonCzk < x.best.perPersonCzk) { x.best = t; x.leg = l; } // týž let z jiného zdroje levněji – řádek podle něj
      if (!t.combined && (!x.sep || t.perPersonCzk < x.sep.perPersonCzk)) x.sep = t;
      if (pair && t[other] && legSig(t[other]) === pair) {
        if (!x.paired || t.perPersonCzk < x.paired.perPersonCzk) x.paired = t;
        if (!t.combined && (!sel || t.perPersonCzk < sel.perPersonCzk)) sel = t;
      }
    }
    const list = [...map.values()];
    if (sel) {
      for (const x of list) {
        if (x.paired || !x.sep) continue;
        const t = side === 'back' ? composeTrip(sel, x.sep, opts) : composeTrip(x.sep, sel, opts);
        if (t && (!opts.keep || opts.keep(t))) x.paired = t;
      }
    }
    return list;
  }

  /** Řazení letů: by = 'time' (odlet) nebo 'price' (cena kombinace; se spárovanými lety napřed). */
  function sortLegs(list, by = 'price', pair = null) {
    const price = x => (pair ? x.paired : x.best)?.perPersonCzk ?? Infinity;
    const dep = x => x.leg.dep || '';
    return list.slice().sort((a, b) => by === 'time'
      ? dep(a).localeCompare(dep(b)) || price(a) - price(b)
      : (pair ? Number(!a.paired) - Number(!b.paired) : 0) || price(a) - price(b) || dep(a).localeCompare(dep(b)));
  }

  /**
   * Sloupec letů seřazený podle ceny: nejlevnější let je s přestupem, ale přímý let stojí jen o málo víc (nejvýš
   * o 300 Kč nebo 15 %) – ten nabídnout hned nahoře. list = sortLegs(…, 'price', pair) → { i (index v list), more } | null
   */
  function directNear(list, pair = null) {
    const price = x => (pair ? x.paired : x.best)?.perPersonCzk;
    const x0 = (list || []).find(x => price(x) != null);
    if (!x0 || !(x0.leg.stops > 0)) return null;
    const i = list.findIndex(x => !(x.leg.stops > 0) && price(x) != null);
    if (i < 0) return null;
    const more = price(list[i]) - price(x0);
    return more <= Math.max(300, price(x0) * 0.15) ? { i, more: Math.max(0, more) } : null;
  }

  /** Přímé lety, které už ve výsledcích jsou s cenou (trasa|den|dopravce|čas) – v „dalších letech“ je neopakovat. */
  function pricedTimes(trips) {
    const s = new Set();
    for (const t of trips || []) {
      for (const l of [t.out, t.back]) if (l && !l.stops && l.hasTime) s.add(`${l.from}|${l.to}|${l.date}|${fam(l.carrier)}|${hhmm(l)}`);
    }
    return s;
  }
  /** Další odlety téhož dne bez ceny (otherDeps), kromě těch, které výsledky ukazují i s cenou. */
  function freeDeps(l, priced) {
    return (l && l.otherDeps || []).filter(x => !(priced && priced.has(`${l.from}|${l.to}|${l.date}|${fam(l.carrier)}|${x}`)));
  }

  /**
   * Pruh „Nejbližší dny“ pro jeden směr (nearby.out / nearby.back): každý den from..to s nejlevnější známou
   * cenou (cost, nebo null), zadaný den (around), nejlevnější den (best) a dny, které vybrat nejde (před minDate).
   * Autem tam i zpět (server, carNear): u Tam parkování na celou cestu (parkCzk Kč/os. na parkDays dní), u Zpět jen
   * jeho změna proti řádku Tam (parkCzk ±, jinak null) a tripAdj = rozdíl, když by auto stálo u jiného letiště
   * (from u Tam, to u Zpět) – Tam + Zpět je pak cena celé cesty.
   */
  function nearStrip(side, { minDate = null } = {}) {
    if (!side || !side.from || !side.to) return [];
    const byDate = new Map((side.days || []).map(d => [d.date, d]));
    const costs = (side.days || []).filter(d => !(minDate && d.date < minDate)).map(d => d.cost); // vypnutý den nejlevnější není
    const min = costs.length ? Math.min(...costs) : null;
    const out = [];
    for (let d = side.from, i = 0; d <= side.to && i < 15; d = addDays(d, 1), i++) {
      const x = byDate.get(d), off = Boolean(minDate && d < minDate);
      out.push({
        date: d, cost: x ? x.cost : null, carrierName: x ? x.carrierName : null, stops: x ? x.stops : null,
        from: x ? x.from : null, to: x ? x.to : null,
        parkCzk: x && x.parkCzk ? x.parkCzk : null, parkDays: x && x.parkDays ? x.parkDays : null, tripAdj: x && x.tripAdj ? x.tripAdj : null,
        around: d === side.around, best: Boolean(x && !off && x.cost === min && costs.length > 1), disabled: off,
      });
    }
    return out;
  }

  /**
   * Zvýrazněná věta k „nejbližším dnům“ při malém počtu výsledků: „V den odletu nemá Ryanair volný let – 13. 11. od 1 290 Kč“,
   * jinak nejlevnější den poblíž, je-li zřetelně levnější než zadaný (nebo zadaný den nemá cenu).
   */
  function nearHeadline(nb) {
    if (!nb) return null;
    // návrat před odletem nejde (pruh ho má vypnutý – nearStrip minDate) – u krátké cesty ho věta nesmí nabídnout
    const ok = (x, d) => !(x === nb.back && nb.out && nb.out.around && d < nb.out.around);
    const daysOf = x => (x.days || []).filter(d => ok(x, d.date));
    const parts = [];
    for (const [what, x] of [['odletu', nb.out], ['návratu', nb.back]]) {
      const lcNear = x ? (x.lowcostNear || []).filter(d => ok(x, d)) : [];
      if (!x || x.lowcostOnDay || !lcNear.length) continue;
      // „nemá volný let“: nelétá, nebo je let vyprodaný (obojí ve zdrojích chybí stejně)
      const names = x.lowcostNames || [];
      const who = names.length > 1 ? `nemají ${names.slice(0, -1).join(', ')} ani ${names[names.length - 1]}` : names.length ? `nemá ${names[0]}` : 'nemají nízkonákladovky';
      const near = lcNear.sort((a, b) => Math.abs(diffDays(x.around, a)) - Math.abs(diffDays(x.around, b)) || a.localeCompare(b)).slice(0, 2).sort();
      const price = d => { const y = daysOf(x).find(z => z.date === d); return y ? ` od ${kc(y.cost)}` : ''; };
      // nejlevnější den poblíž, pokud to není jeden z nejbližších
      const cheap = daysOf(x).filter(d => d.date !== x.around).reduce((m, d) => (!m || d.cost < m.cost ? d : m), null);
      const extra = cheap && !near.includes(cheap.date) ? ` · nejlevněji ${dm(cheap.date)} od ${kc(cheap.cost)}` : '';
      parts.push(`V den ${what} ${who} volný let – ${near.map(d => dm(d) + price(d)).join(', ')}${extra}`);
    }
    if (parts.length) return parts.join(' · ');
    const cheaper = [];
    for (const [what, x] of [['tam', nb.out], ['zpět', nb.back]]) {
      if (!x || !daysOf(x).length) continue;
      const on = daysOf(x).find(d => d.date === x.around);
      const best = daysOf(x).filter(d => d.date !== x.around).reduce((m, d) => (!m || d.cost < m.cost ? d : m), null);
      if (best && (!on || best.cost < on.cost * 0.9)) cheaper.push(`${what} ${dm(best.date)} od ${kc(best.cost)}`);
    }
    return cheaper.length ? `Levněji vedle: ${cheaper.join(' · ')}` : null;
  }

  /**
   * Výpadek Kiwi.com v tomto hledání → { level: 'down' | 'blocked' | 'partial', retryAfter, failed, others } nebo null.
   * others = zdroje, které i tak něco našly (Ryanair, Wizz Air dávají jen nejlevnější let dne).
   */
  function kiwiOutage(providers) {
    const k = (providers || []).find(p => p.id === 'kiwi');
    if (!k || !k.outage) return null;
    const others = providers.filter(p => (p.id === 'ryanair' || p.id === 'wizzair') && p.found > 0).map(p => p.id);
    return { level: k.outage, retryAfter: Math.max(0, Math.round(+k.retryAfter || 0)), failed: +k.failed || 0, others };
  }

  /** Rozsah nocí česky: „1–3 noci“, „2–7 nocí“, „4 noci“ (tvar podle horní meze). */
  function nightsRange(a, b) {
    const w = n => (n === 1 ? 'noc' : n >= 2 && n <= 4 ? 'noci' : 'nocí');
    return +a === +b ? `${a} ${w(+a)}` : `${a}–${b} ${w(+b)}`;
  }

  // Počet nocí ± 2 kolem přesných dat pro flexibilní hledání (celý měsíc, kalendář cen „Všechna data“): tam i zpět
  // v jeden den = 0–2 noci, jinak nejméně 1 noc (jednodenní výlet k vícedenní cestě nepatří)
  function nightsAround(out, back) {
    const n = Math.max(0, diffDays(out, back));
    return { nMin: Math.max(n ? 1 : 0, n - 2), nMax: Math.min(45, n + 2) };
  }

  /**
   * Výpadek Ryanairu, Wizz Air nebo Aviasales v tomto hledání (hlavní zdroje nejlevnějších letů; Aviasales v čistém
   * režimu jediný) → [{ id, name, level, retryAfter }] (level 'down' | 'blocked' | 'partial'); bez výpadku [].
   * Výsledky pak vypadají úplně, ale nejlevnější lety chybí; u 'blocked' tlačítko Zkusit znovu po odpočtu retryAfter.
   */
  function lowcostOutage(providers) {
    const NAME = { ryanair: 'Ryanair', wizzair: 'Wizz Air', travelpayouts: 'Aviasales' };
    return (providers || []).filter(p => p && NAME[p.id] && ['down', 'blocked', 'partial'].includes(p.outage)).map(p => ({ id: p.id, name: NAME[p.id], level: p.outage, retryAfter: p.retryAfter || 0 }));
  }

  /**
   * Úplný výpadek: žádný zdroj neodpověděl (všechny skončily chybou, výpadkem 'down' nebo byly po výpadku vynechány
   * 'blocked') – stejné pravidlo jako serverový searchEvent ('search_error'). Prázdný výsledek pak neznamená „nic není“,
   * jen že se nic neprohledalo; 'partial' (část dotazů prošla) je obyčejný prázdný výsledek.
   */
  const allDown = providers => Array.isArray(providers) && providers.length > 0 && providers.every(s => s && (s.state === 'error' || s.outage === 'down' || s.outage === 'blocked'));

  /* ---------- filtry času a přestupů (ve výpisu, bez nového hledání) ---------- */
  // Části dne podle hodiny odletu (místní čas): [klíč, popisek, od, do).
  const DAYPARTS = [['morning', 'Ráno', 5, 12], ['afternoon', 'Odpoledne', 12, 18], ['evening', 'Večer', 18, 24], ['night', 'Noc', 0, 5]];
  const PART_TXT = { morning: 'ráno', afternoon: 'odpoledne', evening: 'večer', night: 'v noci' };
  const freshTime = () => ({ out: [], back: [], arrBy: null, stops: null, maxDur: null, maxLay: null, reach: null });
  // číslo a jednotka s pevnou mezerou – na úzkém telefonu se „min“ ani „h“ neodtrhne na další řádek („1 h 5 min“ se smí
  // zalomit jen mezi hodinami a minutami)
  const hm = m => m >= 60 ? `${Math.floor(m / 60)}\u00a0h${m % 60 ? ' ' + (m % 60) + '\u00a0min' : ''}` : `${m}\u00a0min`;
  // „4 h 20“ (jako u odhadu cesty vlakem/busem) – celé bez zalomení
  const hhmmTxt = m => { m = Math.round(m); return m >= 60 ? `${Math.floor(m / 60)}\u00a0h${m % 60 ? '\u00a0' + pad(m % 60) : ''}` : `${m}\u00a0min`; };
  const clock = s => { const x = String(s || ''); const h = +x.slice(11, 13), m = +x.slice(14, 16); return x.length >= 16 && Number.isFinite(h) && Number.isFinite(m) ? h * 60 + m : null; };

  /** Část dne odletu letu, nebo null (čas neznámý). */
  function dayPart(l) {
    const m = l && l.hasTime ? clock(l.dep) : null;
    if (m == null) return null;
    const h = Math.floor(m / 60);
    const p = DAYPARTS.find(x => h >= x[2] && h < x[3]);
    return p ? p[0] : null;
  }
  /** Délka letu v minutách (i odhad, když chybí čas příletu), jinak null. */
  const legMinutes = l => (l && l.durationMin > 0 ? l.durationMin : l && l.estMin > 0 ? l.estMin : null);
  /** Nejdelší přestup letu v minutách; null = přímý let nebo časy úseků neznáme. */
  const maxLayover = l => (l && l.stops > 0 && Array.isArray(l.layovers) && l.layovers.length ? Math.max(...l.layovers.map(x => +x.min || 0)) : null);
  /** Přílet po hodině `by` (místní čas) nebo v noci (0–5 h; i po půlnoci dalšího dne). Ráno dalšího dne nevadí. */
  function arrLate(l, by) {
    const m = l && l.hasTime && l.arr ? clock(l.arr) : null;
    return m != null && (m > by * 60 || m < 5 * 60);
  }
  const timeActive = tf => Boolean(tf && ((tf.out || []).length || (tf.back || []).length || tf.arrBy != null || tf.stops != null || tf.maxDur || tf.maxLay || tf.reach));

  /* ---------- kdy vyrazit z domu a kdy budeš doma (odhad: čas letu ± letiště ± cesta na letiště, bez jízdních řádů) ---------- */
  // before / after = Ground.AIRPORT_BEFORE / AIRPORT_AFTER (test hlídá shodu); early = z domu před 4:30, late = doma
  // mezi 0:30 a 5:00. Domov a letiště odletu jsou ve stejném časovém pásmu (letiště v okruhu hledání).
  const REACH = { before: 120, after: 45, early: 270, lateFrom: 30, lateTo: 300 };
  const dayMin = m => ((Math.round(m) % 1440) + 1440) % 1440;
  /** „1:35“ z minut od půlnoci (i záporných a přes půlnoc). */
  const clockTxt = m => { m = dayMin(m); return `${Math.floor(m / 60)}:${pad(m % 60)}`; };
  /** Předložka před časem: „ve 2:40“, „ve 13:40“, „v 1:35“. */
  const ve = m => ([2, 3, 4, 12, 13, 14, 20, 21, 22, 23].includes(Math.floor(dayMin(m) / 60)) ? 've' : 'v');
  const NIGHT = ' Veřejná doprava v noci většinou nejede – ověř první spoj (IDOS), jinak taxi nebo noc u letiště.';
  /**
   * Kdy vyrazit z domu na let tam a kdy budeš doma po letu zpět; gOut / gBack = doprava na letiště ze serveru
   * (origins[].ground). → { out, back }, každé null (neznámý čas nebo doprava) nebo { min (od půlnoci dne letu, záporné =
   * předchozí den), clock, prevDay, early | late, mode, local, warn (veřejnou dopravou v noci, ne z letiště ve tvém městě),
   * text, title }. Texty jsou čisté – do HTML jen přes esc(). bare = bez clock, text a title (doporučené pořadí v rank.js
   * volá reach u každé nabídky hledání – stovky řetězců, které nikdo nečte, by na telefonu zdržely první vykreslení).
   */
  function reach(t, gOut, gBack, { before = REACH.before, bare = false } = {}) {
    const ok = g => Boolean(g && !g.off && g.minutes > 0);
    const how = g => (g.mode === 'car' ? 'autem' : 'vlak / bus a MHD');
    const note = (g, night, warn) => (warn ? NIGHT : night && g.local ? ' Letiště je ve tvém městě – v noci taxi nebo noční linka.' : g.mode === 'car' ? ' Autem – jen pro informaci.' : '');
    let out = null, back = null;
    const o = t && t.out, dep = o && o.hasTime ? clock(o.dep) : null;
    if (dep != null && ok(gOut)) {
      let gm = gOut.minutes, min = dep - before - gm;
      const car = gOut.mode === 'car', early = dayMin(min) < REACH.early;
      // letiště ve tvém městě v noci: taxi (čas autem, server nightMin) místo denní MHD
      const taxi = early && !car && gOut.local && gOut.nightMin > 0 && gOut.nightMin < gm;
      if (taxi) { gm = gOut.nightMin; min = dep - before - gm; }
      const c = bare ? '' : clockTxt(min), warn = early && !car && !gOut.local;
      out = { min, clock: c, prevDay: min < 0, early, mode: gOut.mode, local: Boolean(gOut.local), warn, ...(taxi ? { taxi: true } : {}) };
      if (!bare) Object.assign(out, {
        text: car ? `autem z domu ${ve(min)} ${c}` : taxi ? `taxi z domu ${ve(min)} ${c}` : `z domu už ${ve(min)} ${c}`,
        title: `Odlet ${hhmm(o)} − ${hm(before)} na letišti − ~${hm(gm)} cesta na letiště ${o.from} (${taxi ? 'v noci taxi' : how(gOut)}, odhad) = vyrazit z domu ~${c}${min < 0 ? ' předchozího dne' : ''}.${taxi ? ` Denní MHD by trvala ~${hm(gOut.minutes)}.` : note(gOut, early, warn)}`,
      });
    }
    const b = t && t.back, arr = b && b.hasTime && b.arr ? clock(b.arr) : null;
    if (arr != null && ok(gBack)) {
      const min = arr + REACH.after + gBack.minutes, c = bare ? '' : clockTxt(min), car = gBack.mode === 'car';
      const late = dayMin(min) >= REACH.lateFrom && dayMin(min) < REACH.lateTo, warn = late && !car && !gBack.local;
      back = { min, clock: c, prevDay: min < 0, late, mode: gBack.mode, local: Boolean(gBack.local), warn };
      if (!bare) Object.assign(back, {
        text: car ? `autem domů ~${c}` : `domů až ~${c}`,
        title: `Přílet ${String(b.arr).slice(11, 16)} + ${hm(REACH.after)} na letišti + ~${hm(gBack.minutes)} cesta z letiště ${b.to} domů (${how(gBack)}, odhad) = doma ~${c}.${note(gBack, late, warn).replace('první spoj', 'spoj')}`,
      });
    }
    return { out, back };
  }
  /** Pro filtr „Jen dostupné z domova“: veřejnou dopravou na letiště → { min: { IATA: minuty }, local: [IATA] } | null. */
  // Schengen (stav 2026, i mikrostáty uvnitř): let ven z něj = pasová kontrola → na letišti o půl hodiny dřív
  const SCHENGEN = ['AT', 'BE', 'BG', 'HR', 'CZ', 'DK', 'EE', 'FI', 'FR', 'DE', 'GR', 'HU', 'IS', 'IT', 'LV', 'LI', 'LT', 'LU', 'MT', 'NL', 'NO', 'PL', 'PT', 'RO', 'SK', 'SI', 'ES', 'SE', 'CH', 'MC', 'SM', 'VA'];
  /** Kolik minut před odletem být na letišti: 2 h, let mimo Schengen (známá země) 2,5 h – stejně u výsledků i v průvodci. */
  const beforeFor = cc => (typeof cc === 'string' && /^[A-Z]{2}$/.test(cc) && !SCHENGEN.includes(cc) ? REACH.before + 30 : REACH.before);
  /** Kontext filtru „Jen dostupné z domova“: minuty na letiště odletu (veřejnou dopravou) a země cílů (kvůli Schengenu). */
  function reachCtx(origins, groups = []) {
    const ors = (origins || []).filter(o => o && o.ground && o.ground.mode === 'transit' && !o.ground.off && o.ground.minutes > 0);
    const cc = Object.fromEntries((groups || []).filter(g => g && g.dest && g.dest.key && g.dest.cc).map(g => [g.dest.key, g.dest.cc]));
    return ors.length ? { min: Object.fromEntries(ors.map(o => [o.iata, o.ground.minutes])), local: ors.filter(o => o.ground.local).map(o => o.iata), cc } : null;
  }
  // Z domova se nejspíš nedostaneš (veřejnou dopravou v noci, ne z letiště ve tvém městě); neznámý čas nebo doprava neskrývá.
  function reachBad(t, ctx) {
    const g = iata => (ctx && ctx.min && Object.hasOwn(ctx.min, iata) ? { mode: 'transit', minutes: ctx.min[iata], local: (ctx.local || []).includes(iata) } : null);
    const r = reach(t, t.out && g(t.out.from), t.back && g(t.back.to), { before: beforeFor(ctx && ctx.cc && t.destKey ? ctx.cc[t.destKey] : null) });
    return Boolean((r.out && r.out.warn) || (r.back && r.back.warn));
  }

  /**
   * Které filtry času a přestupů cesta porušuje: ['tOut', 'tBack', 'arrBy', 'stops', 'maxDur', 'maxLay', 'reach'] (prázdné =
   * projde). tf = { out: [části dne odletu tam], back: [… zpět], arrBy: hodina (přílet nejpozději, tam i zpět), stops: max.
   * přestupů, maxDur: max. délka cesty jedním směrem (min), maxLay: max. délka jednoho přestupu (min), reach: reachCtx }.
   * Co o letu nevíme (čas, délku, časy úseků), filtr neskrývá.
   */
  function timeFails(t, tf) {
    const out = [];
    if (!t || !timeActive(tf)) return out;
    const legs = [t.out, t.back].filter(Boolean);
    const partOk = (l, parts) => { const p = dayPart(l); return p == null || parts.includes(p); };
    if ((tf.out || []).length && t.out && !partOk(t.out, tf.out)) out.push('tOut');
    if ((tf.back || []).length && t.back && !partOk(t.back, tf.back)) out.push('tBack');
    if (tf.arrBy != null && legs.some(l => arrLate(l, tf.arrBy))) out.push('arrBy');
    if (tf.stops != null && legs.some(l => (l.stops || 0) > tf.stops)) out.push('stops');
    if (tf.maxDur && legs.some(l => (legMinutes(l) || 0) > tf.maxDur)) out.push('maxDur');
    if (tf.maxLay && legs.some(l => (maxLayover(l) || 0) > tf.maxLay)) out.push('maxLay');
    if (tf.reach && reachBad(t, tf.reach)) out.push('reach');
    return out;
  }
  const timeOk = (t, tf) => timeFails(t, tf).length === 0;

  /**
   * Přesná data s filtry času a přestupů: let jednoho směru, který filtrům svého směru vyhoví, ale žádná jeho kombinace
   * ze serveru ne (vadil let druhým směrem – třeba „odlet zpět ráno“, nebo „jen přímé“, když server poslal jen
   * levnější dvojice s přestupem jedním směrem), se složí s nejlevnějším letem druhým směrem, který filtrům svého
   * směru vyhoví – i když žádná jeho kombinace ze serveru filtry neprošla. Jinak by filtr schoval i lety, které mu
   * vyhovují („Jen přímé“ Praha → Vídeň: přímé lety tam i zpět jsou, jen ne v jedné kombinaci).
   * pre = kombinace po ostatních filtrech, vis = kombinace, které prošly všemi filtry, opts = { adults, openJaw, keep }
   * jako u composeTrip. → nové složené cesty (jen ze samostatných letenek), každá jednou.
   */
  function fillLegs(pre, vis, tf, opts = {}) {
    if (!timeActive(tf)) return [];
    // jako cena nabídky a skládání na serveru: letenka + zavazadla – odhad dopravy na letiště a do města do výběru
    // nepatří (návrat na Vídeň s dražší cestou domů by jinak prohrál s dražší letenkou do Prahy)
    const cost = l => l.czk + l.bagCzk;
    const one = (side, l) => timeFails(side === 'out' ? { out: l } : { back: l }, tf).length === 0;
    const added = [], ids = new Set();
    for (const [side, other] of [['out', 'back'], ['back', 'out']]) {
      const have = new Set((vis || []).filter(t => t[side]).map(t => legSig(t[side])));
      // lety druhým směrem, které filtrům svého směru vyhoví, každý jednou, od nejlevnějšího (cena složené cesty = součet letů)
      const seen = new Set();
      const partners = [...(vis || []), ...(pre || [])].filter(t => {
        const l = t[other];
        if (t.combined || !l || !Number.isFinite(cost(l)) || seen.has(legSig(l))) return false;
        seen.add(legSig(l));
        return one(other, l);
      }).sort((a, b) => cost(a[other]) - cost(b[other]));
      const done = new Set();
      for (const t of pre || []) {
        const l = t[side];
        if (!l || t.combined || have.has(legSig(l)) || done.has(legSig(l))) continue;
        done.add(legSig(l));
        if (!one(side, l)) continue;
        for (const p of partners) {
          const c = side === 'out' ? composeTrip(t, p, opts) : composeTrip(p, t, opts);
          if (c && (!opts.keep || opts.keep(c))) {
            if (!ids.has(c.id)) { ids.add(c.id); added.push(c); }
            break;
          }
        }
      }
    }
    return added;
  }

  /**
   * Nejrychlejší cesta tam i zpět ze dvou samostatných letenek (přesná data, srovnání s vlakem/busem): server posílá
   * nejlevnější kombinace, takže přímý let tam bývá jen s levným návratem s přestupem na celý den. Z letů v kombinacích
   * složí dvojici, jejíž pomalejší směr je nejkratší (při shodě nejlevnější). door(leg, side) → minuty od dveří ke
   * dveřím | null, opts = { adults, openJaw, keep } jako u composeTrip. → složená cesta | null
   */
  function fastPair(trips, door, opts = {}) {
    const legs = side => {
      const m = new Map();
      for (const t of trips || []) {
        const l = t[side];
        if (!l || t.combined || m.has(legSig(l))) continue;
        const d = door(l, side);
        if (d > 0) m.set(legSig(l), { t, d });
      }
      return [...m.values()];
    };
    const backs = legs('back');
    let best = null;
    for (const o of legs('out')) {
      for (const b of backs) {
        const d = Math.max(o.d, b.d);
        if (best && d > best.d) continue;
        const c = composeTrip(o.t, b.t, opts);
        if (!c || (opts.keep && !opts.keep(c))) continue;
        if (!best || d < best.d || c.perPersonCzk < best.c.perPersonCzk) best = { c, d };
      }
    }
    return best ? best.c : null;
  }

  /**
   * ✈️ „Bez přestupu od …“ nad výpisem: nejlevnější nabídka má přestup, ale mezi nalezenými (pre = po ostatních
   * filtrech) je i let přímo tam i zpět, který projde ostatními filtry času – kolik stojí a o kolik víc. Filtr přestupů
   * už nastavený, nebo nejlevnější je přímý → null.
   */
  function directHint(vis, pre, tf) {
    if (!vis || !vis.length || (tf && tf.stops != null)) return null;
    const direct = t => [t.out, t.back].filter(Boolean).every(l => !(l.stops > 0));
    const low = vis.reduce((m, t) => (t.perPersonCzk < m.perPersonCzk ? t : m));
    if (direct(low)) return null;
    const tf0 = { ...(tf || freshTime()), stops: 0 };
    let best = null;
    for (const t of pre || []) if (direct(t) && timeOk(t, tf0) && (!best || t.perPersonCzk < best.perPersonCzk)) best = t;
    return best ? { czk: best.perPersonCzk, more: Math.max(0, best.perPersonCzk - low.perPersonCzk), from: best.out.from } : null;
  }

  /** Kolik nabídek skrývá každý filtr sám (by), všechny dohromady (any) a z kolika (total). */
  function timeHidden(trips, tf) {
    const by = {};
    let any = 0;
    for (const t of trips || []) {
      const f = timeFails(t, tf);
      if (f.length) any++;
      for (const k of f) by[k] = (by[k] || 0) + 1;
    }
    return { by, any, total: (trips || []).length };
  }

  /** Posuvník z rozsahu dat [a, b] v minutách: krok 15 / 30 / 60 min podle rozpětí. */
  function rangeOf(r) {
    if (!r) return null;
    const step = r[1] - r[0] > 600 ? 60 : r[1] - r[0] > 180 ? 30 : 15;
    const min = Math.max(step, Math.floor(r[0] / step) * step), max = Math.ceil(r[1] / step) * step;
    return max > min ? { min, max, step } : null;
  }
  /** Z dat výsledků: rozsah délky letu (dur) a nejdelšího přestupu (lay) pro posuvníky, nejvíc přestupů (maxStops). */
  function timeStats(trips) {
    const durs = [], lays = [];
    let maxStops = 0;
    for (const t of trips || []) {
      for (const l of [t.out, t.back]) {
        if (!l) continue;
        const d = legMinutes(l), w = maxLayover(l);
        if (d) durs.push(d);
        if (w != null) lays.push(w);
        maxStops = Math.max(maxStops, l.stops || 0);
      }
    }
    const span = a => (a.length ? [Math.min(...a), Math.max(...a)] : null);
    return { dur: rangeOf(span(durs)), lay: rangeOf(span(lays)), maxStops };
  }

  /** Čipy aktivních filtrů času a přestupů (opts.hidden = počty z timeHidden.by, opts.ret = zpáteční let). */
  function timeChips(tf, { hidden = {}, ret = true } = {}) {
    if (!timeActive(tf)) return [];
    const parts = list => DAYPARTS.filter(p => list.includes(p[0])).map(p => PART_TXT[p[0]]).join(', ');
    const out = [];
    const add = (key, label) => out.push({ key, label, hidden: hidden[key] || 0, time: true });
    if ((tf.out || []).length) add('tOut', `odlet ${ret ? 'tam ' : ''}${parts(tf.out)}`);
    if (ret && (tf.back || []).length) add('tBack', `odlet zpět ${parts(tf.back)}`);
    if (tf.arrBy != null) add('arrBy', tf.arrBy >= 24 ? 'přílet před půlnocí' : `přílet do ${tf.arrBy}:00`);
    if (tf.stops != null) add('stops', tf.stops === 0 ? 'bez přestupu' : `max. ${tf.stops} přestup`);
    if (tf.maxDur) add('maxDur', `cesta max. ${hm(tf.maxDur)}`);
    if (tf.maxLay) add('maxLay', `přestup max. ${hm(tf.maxLay)}`);
    if (tf.reach) add('reach', 'jen dostupné z domova');
    return out;
  }

  /**
   * Aktivní filtry jako čipy: ze serveru (max. cena, jen přímé – zrušení = nové hledání, hidden = kolik nabídek skryly)
   * i z výpisu (🔥 jen výhodné, 🆕 a ⭐ – extra.newHidden / favHidden = kolik cílů schovaly, posuvník ceny, den odletu – z mřížky termínů i s počtem nocí, vypnutá letiště, aerolinky, čas a přestupy – zruší se hned).
   * time = { hidden, ret } pro čipy času a přestupů (viz timeChips).
   */
  function activeFilters(filters, v = {}, names = {}, time = {}, extra = {}) {
    const f = filters || {};
    const h = f.hidden || {};
    const out = [];
    if (f.maxPrice) out.push({ key: 'maxPrice', label: `do ${kc(f.maxPrice)}`, hidden: h.maxPrice || 0, rerun: true });
    if (f.directOnly) out.push({ key: 'directOnly', label: 'jen přímé lety', hidden: h.directOnly || 0, rerun: true });
    if (v.onlyDeals) out.push({ key: 'onlyDeals', label: 'jen výhodné' });
    if (v.newOnly) out.push({ key: 'newOnly', label: 'jen nové země', hidden: extra.newHidden || 0 });
    if (v.favOnly) out.push({ key: 'favOnly', label: 'jen moje cíle', hidden: extra.favHidden || 0 });
    if (v.maxPrice) out.push({ key: 'viewPrice', label: `max. ${kc(v.maxPrice)}` });
    if (v.outDate) out.push({ key: 'outDate', label: `odlet ${dm(v.outDate)}${v.nights != null ? `, ${nightsTxt(v.nights)}` : ''}` });
    if (v.excludeOrigins && v.excludeOrigins.size) {
      // zbylo jediné letiště (klepnutí v „Odkud se vyplatí letět“) → „jen z X“, ne výčet všech ostatních
      const left = (extra.origins || []).filter(o => !v.excludeOrigins.has(o));
      out.push({ key: 'origins', label: left.length === 1 && extra.origins.length > 2 ? `jen z ${left[0]}` : `bez ${[...v.excludeOrigins].join(', ')}` });
    }
    if (v.excludeCarriers && v.excludeCarriers.size) {
      // vypnuté aerolinky; zbyla z aerolinek ve výsledcích jediná → „jen X“ (aerolinka, která přibude později, vidět bude)
      const used = extra.carriers || [], left = used.filter(c => !v.excludeCarriers.has(c)), nm = c => names[c] || c;
      out.push({ key: 'carriers', label: left.length === 1 && used.length > 2 ? `jen ${nm(left[0])}` : `bez ${[...v.excludeCarriers].map(nm).join(', ')}` });
    }
    return out.concat(timeChips(v.time, time));
  }

  // 🆕 Nové země = mimo mapu navštívených (S.visited). Až od 3 označených zemí – s prázdnou mapou by „nové“ bylo všechno.
  const NEW_MIN = 3;
  const visSet = v => (v instanceof Set ? v : new Set(v || []));
  /** Země na mapě navštívených, kterou filtr „🆕 jen nové země“ schová (jen když je označeno aspoň NEW_MIN zemí). */
  function wasThere(cc, visited) { const s = visSet(visited); return s.size >= NEW_MIN && Boolean(cc) && s.has(cc); }
  function isNewCountry(cc, visited) { const s = visSet(visited); return s.size >= NEW_MIN && /^[A-Z]{2}$/.test(cc || '') && !s.has(cc); }
  /** Kolik cílů filtr nechá a kolik schová (cíle bez známé země zůstávají). */
  function newSplit(groups, visited) {
    const s = visSet(visited);
    let keep = 0, hidden = 0;
    for (const g of groups || []) { if (wasThere(g.dest && g.dest.cc, s)) hidden++; else keep++; }
    return { keep, hidden };
  }

  /* ---------- ⭐ Moje cíle a 🙈 Nezajímá mě (S.fav, S.mute) ----------
     Po městech jako skupiny výsledků: { id: 'metro:LON' | 'ap:OPO', key: 'LON' | 'OPO' (klíč skupiny a karty radaru), label, cc }. */
  const DEST_MAX = 30; // v každém seznamu
  const RADAR_N = 12, RADAR_KEEP = 20; // karet radaru na obrazovce / uložených (🙈 později jednu schová a posune se další)
  /** Klíč cíle z id místa skupiny výsledků: metro:LON → LON, ap:OPO → OPO; jiné id (země, region, poloha) → null. */
  const destKeyOf = id => { const m = /^(?:metro|ap):([A-Z0-9]{3})$/.exec(String(id || '')); return m ? m[1] : null; };
  const inList = (l, key) => Array.isArray(l) && l.some(x => x && x.key === key);
  /** Klíče cílů seznamu → Set. */
  const destKeys = l => new Set((Array.isArray(l) ? l : []).filter(x => x && x.key).map(x => x.key));
  /** ⭐ / 🙈 u cíle s klíčem key (lists = { fav, mute }) → 'fav' | 'mute' | null. */
  function destPref(key, lists) {
    if (!key || !lists) return null;
    return inList(lists.fav, key) ? 'fav' : inList(lists.mute, key) ? 'mute' : null;
  }
  /**
   * Cíl d ({ id, label, cc } skupiny výsledků nebo karty radaru) do seznamu which ('fav' | 'mute') a z druhého pryč
   * (v obou být nemůže); which = null → z obou pryč. Už v seznamu → beze změny (pořadí zůstane). Plný seznam
   * (max) → null a nic se nemění. → nové { fav, mute } (vstup se nemění).
   */
  function destPrefSet(lists, d, which, max = DEST_MAX) {
    const key = d && destKeyOf(d.id), arr = l => (lists && Array.isArray(lists[l]) ? lists[l].filter(Boolean) : []);
    const fav = arr('fav'), mute = arr('mute');
    if (!key || ((which === 'fav' || which === 'mute') && inList(which === 'fav' ? fav : mute, key))) return { fav, mute };
    const out = { fav: fav.filter(x => x.key !== key), mute: mute.filter(x => x.key !== key) };
    if (which !== 'fav' && which !== 'mute') return out;
    if (out[which].length >= max) return null;
    out[which].push({ id: d.id, key, label: String(d.label || key), cc: /^[A-Z]{2}$/.test(d.cc || '') ? d.cc : '' });
    return out;
  }
  /** Cíl s klíčem key na začátek seznamu (⭐ Hledat moje cíle hledá prvních 5). */
  const destTop = (l, key) => { const a = Array.isArray(l) ? l.filter(Boolean) : [], x = a.find(y => y.key === key); return x ? [x, ...a.filter(y => y !== x)] : a; };
  /**
   * Karty radaru na obrazovku: uložené karty (items, po ceně) bez 🙈 cílů (mute = seznam), nejvýš n
   * → [{ x, i }] (i = pořadí v uloženém výsledku – proklik a předpověď na kartě podle něj).
   */
  function radarShown(items, mute, n = RADAR_N) {
    const skip = destKeys(mute), out = [];
    (items || []).forEach((x, i) => { if (x && out.length < n && !skip.has(destKeyOf(x.id))) out.push({ x, i }); });
    return out;
  }
  /**
   * Kamkoliv: skupiny výsledků (už po ostatních filtrech výpisu) podle seznamů – 🙈 cíle schované (showMuted je ukáže),
   * favOnly = jen ⭐ cíle, keep = klíče hledaných cílů, které 🙈 neschová nikdy (jediné město hledané země – Malta,
   * Lucembursko; server res.destination.sole). → { groups (zbylé v původním pořadí), muted (schováno 🙈), mutedIn (🙈
   * cílů ve výsledku, které jde schovat), favIn (⭐ cílů ve výsledku), notFav (schováno „⭐ jen moje cíle“) }.
   */
  function prefGroups(groups, lists, { showMuted = false, favOnly = false, keep = null } = {}) {
    const fav = destKeys(lists && lists.fav), mute = destKeys(lists && lists.mute), out = [], kept = new Set(Array.isArray(keep) ? keep : []);
    let muted = 0, mutedIn = 0, favIn = 0, notFav = 0;
    for (const g of groups || []) {
      const k = g && g.dest && g.dest.key;
      if (!k) { out.push(g); continue; }
      if (fav.has(k)) favIn++;
      if (mute.has(k) && !kept.has(k)) { mutedIn++; if (!showMuted) { muted++; continue; } }
      if (favOnly && !fav.has(k)) { notFav++; continue; }
      out.push(g);
    }
    return { groups: out, muted, mutedIn, favIn, notFav };
  }

  /** Málo výsledků: u konkrétního cíle méně než 3 kombinace, jinak méně než 3 destinace. */
  function isThin(res) {
    if (!res) return false;
    return res.mode === 'route' ? (res.top || []).length < 3 : (res.groups || []).length < 3;
  }

  // Velká přestupní letiště (stejná jako na serveru v longhaul.js), odkud bývá víc spojení než z domova.
  const HUBS = [['VIE', 'Vídeň', 'AT', 48.1103, 16.5697], ['MUC', 'Mnichov', 'DE', 48.3538, 11.7861], ['BER', 'Berlín', 'DE', 52.3667, 13.5033],
    ['FRA', 'Frankfurt', 'DE', 50.0333, 8.5706], ['BUD', 'Budapešť', 'HU', 47.4394, 19.2618], ['WAW', 'Varšava', 'PL', 52.1657, 20.9671],
    ['ZRH', 'Curych', 'CH', 47.4647, 8.5492]];
  const km = (a, b, c, d) => {
    const r = Math.PI / 180;
    const x = Math.sin((c - a) * r / 2) ** 2 + Math.cos(a * r) * Math.cos(c * r) * Math.sin((d - b) * r / 2) ** 2;
    return 12742 * Math.asin(Math.sqrt(x));
  };
  /**
   * Nejbližší přestupní letiště do 450 km, která hledání ještě neprošlo (ani jako odletová, ani jako přestupní).
   * Cíl sám (Berlín → „přidat Berlín“), letiště v zemi cíle a do 150 km od cíle (Bratislava → Vídeň) se nenabízejí.
   */
  function nearHubs(res, max = 3) {
    const at = res && (res.home || (res.origins || []).find(o => o.lat != null));
    if (!at || at.lat == null) return [];
    const dest = res.destination || {};
    const have = new Set([...(res.origins || []).map(o => o.iata), ...(res.hubs || []), ...(dest.airports || [])]);
    const labels = (res.destinationLabels || []).filter(Boolean);
    const destCc = new Set([...labels.map(x => x.cc), ...(dest.countries || [])].filter(Boolean));
    const nearDest = h => labels.some(x => Number.isFinite(x.lat) && Number.isFinite(x.lon) && km(x.lat, x.lon, h[3], h[4]) < 150);
    return HUBS.filter(h => !have.has(h[0]) && !destCc.has(h[2]) && !nearDest(h)).map(h => ({ iata: h[0], city: h[1], cc: h[2], km: km(at.lat, at.lon, h[3], h[4]) }))
      .filter(h => h.km <= 450).sort((a, b) => a.km - b.km).slice(0, max);
  }

  const CONT_KEY = { 'Asie': 'asia', 'Afrika': 'africa', 'Severní Amerika': 'namerica', 'Jižní Amerika': 'samerica', 'Oceánie': 'oceania', 'Evropa': 'europe' };
  const CONT = { asia: ['Asie', '🌏'], africa: ['Afrika', '🌍'], namerica: ['Severní a Střední Amerika', '🗽'], samerica: ['Jižní Amerika', '🌎'], oceania: ['Austrálie a Oceánie', '🦘'] };

  /**
   * Konkrétní úpravy hledání pro prázdný nebo chudý výsledek – každá je jedno kliknutí (patch formuláře → nové hledání).
   * form = formulář, se kterým se hledalo (položky Odkud/Kam jako {id,label,flag,type}); res = výsledek;
   * opts.country(cc) → { name, cont } (česky), opts.flag(cc) → vlajka. Vrací [{ key, label, patch }], nejslibnější první.
   * Cíl v dosahu vlaku/busu (res.ground, odhad ze serveru) → { key: 'ground', label, ground: true } – otevře spoje po zemi.
   * opts.time = { chips, any }: čipy filtrů času a přestupů (timeChips) a kolik nabídek skryly dohromady – ty, které
   * něco skryly, jdou úplně napřed jako { key, label, clear } (zruší se hned ve výpisu, bez nového hledání).
   */
  function smartActions(form, res, { today, country = () => null, flag = () => '', time = null } = {}) {
    const f = form || {};
    const r = res || {};
    const acts = [];
    const add = (key, label, patch) => acts.push({ key, label, patch });
    const hidden = (r.filters && r.filters.hidden) || {};
    const exact = f.dateMode === 'exact';
    const ret = f.trip === 'return';
    const tc = ((time && time.chips) || []).filter(c => c.hidden > 0).sort((a, b) => b.hidden - a.hidden);
    if (tc.length > 1) acts.push({ key: 'clearTime', label: `Zrušit filtry času a přestupů (skryly ${time.any || tc[0].hidden})`, clear: 'time' });
    for (const c of tc.slice(0, 3)) acts.push({ key: 'clear:' + c.key, label: `Zrušit „${c.label}“ (skryto ${c.hidden})`, clear: c.key });
    // Filtr, který nabídky opravdu skryl, je nejpravděpodobnější příčina.
    if (f.maxPrice && hidden.maxPrice) add('noPrice', `Zrušit limit ceny (skryl ${hidden.maxPrice})`, { maxPrice: '' });
    if (f.directOnly && hidden.directOnly) add('noDirect', `I lety s přestupem (skryto ${hidden.directOnly})`, { directOnly: false });
    // Blízký cíl: vlak nebo bus (když se to vyplatí, nebo když letadlem nic není).
    const g = r.ground;
    // cena jako ve srovnání nad nápovědou: u zpáteční cesty tam i zpět (jinak by vedle „běžně ~598 Kč tam i zpět“ stálo
    // „běžně ~299 Kč“); běžná cena, starší výsledek bez ní „od“
    if (g && g.min > 0 && (g.worth || !(r.groups || []).length)) acts.push({ key: 'ground', label: `Vlakem/busem ~${hhmmTxt(g.min)} · ${ret ? 'tam i zpět ' : ''}${g.typ > 0 ? 'běžně' : 'od'} ~${kc((g.typ > 0 ? g.typ : g.czk) * (ret ? 2 : 1))} (odhad)`, ground: true });
    if (exact) {
      const fl = +f.xFlex || 0;
      if (fl < 1) add('flex1', '± 1 den', { xFlex: 1 });
      if (fl < 3) add('flex3', '± 3 dny', { xFlex: 3 });
    } else {
      if ((f.outDays || []).length || (ret && (f.backDays || []).length)) add('anyDay', 'Libovolný den v týdnu', { outDays: [], backDays: [], len: 'custom' });
      // server hledá nejvýš 360 dní dopředu (dates.js clampRange) – delší konec by ořízl a hledalo by se totéž znovu
      if (f.dFrom && f.dTo && diffDays(f.dFrom, f.dTo) < 50) {
        const maxTo = today ? addDays(today, 360) : null, dTo = [addDays(f.dTo, 30), maxTo].filter(Boolean).sort()[0];
        if (dTo > f.dTo) add('longer', `Delší termín (až do ${dm(dTo)})`, { dTo });
      }
      if (ret && f.nMax - f.nMin < 4) {
        const nMin = Math.max(0, f.nMin - 2), nMax = Math.min(45, f.nMax + 2);
        add('nights', `Víc nocí (${nMin}–${nMax})`, { nMin, nMax, len: 'custom' });
      }
    }
    // Přestupní letiště jako další místa odletu (okruh nestačí: hledá se jen 8 nejbližších letišť).
    const hubs = nearHubs(r, Math.max(0, Math.min(3, 5 - (f.from || []).length)));
    if (hubs.length) {
      add('hubs', `Přidat přestupní letiště (${hubs.map(h => h.city).join(', ')})`,
        { from: [...(f.from || []), ...hubs.map(h => ({ id: 'ap:' + h.iata, label: h.city, flag: flag(h.cc), type: 'airport' }))] });
    } else if ((+f.radius || 0) < 150) {
      add('radius', 'Letiště do 250 km', { radius: 250 });
    }
    // Cíl: letiště / město → celá země → světadíl (u Evropy „kamkoliv“).
    const kind = r.destination && r.destination.kind;
    const types = (f.to || []).map(x => x.type);
    const ccs = [...new Set((r.destinationLabels || []).map(x => x.cc).filter(Boolean))];
    const conts = [...new Set(ccs.map(cc => (country(cc) || {}).cont).filter(Boolean))];
    const contKey = conts.length === 1 ? CONT_KEY[conts[0]] : null;
    let europe = false;
    if (kind === 'airports' && ccs.length === 1 && !types.includes('country')) {
      const c = country(ccs[0]);
      if (c) add('country', `Celá země: ${c.name}`, { to: [{ id: 'cc:' + ccs[0], label: c.name, flag: flag(ccs[0]), type: 'country' }] });
    }
    if (kind !== 'anywhere' && !types.includes('continent') && contKey) {
      if (CONT[contKey]) add('continent', `Celý světadíl: ${CONT[contKey][0]}`, { to: [{ id: 'ct:' + contKey, label: CONT[contKey][0], flag: CONT[contKey][1], type: 'continent' }] });
      else europe = contKey === 'europe';
    }
    if (ret) add('oneway', 'Jen tam (zpáteční let pak zvlášť)', { trip: 'oneway' });
    if (f.maxPrice && !hidden.maxPrice) add('noPrice', 'Zrušit limit ceny', { maxPrice: '' });
    if (f.directOnly && !hidden.directOnly) add('noDirect', 'I lety s přestupem', { directOnly: false });
    if (exact && f.xOut) {
      // Celý měsíc odletu flexibilně, počet nocí ± 2 kolem zadaného.
      const first = f.xOut.slice(0, 8) + '01';
      const last = addDays(addDays(first, 32).slice(0, 8) + '01', -1);
      const patch = { dateMode: 'flex', dFrom: today && first < today ? today : first, dTo: last, outDays: [], backDays: [] };
      let txt = '';
      if (ret && f.xBack) {
        Object.assign(patch, { len: 'custom', ...nightsAround(f.xOut, f.xBack) });
        txt = ` (${nightsRange(patch.nMin, patch.nMax)})`;
      }
      const m = +f.xOut.slice(5, 7) - 1;
      add('month', `${m === 8 ? 'Celé' : 'Celý'} ${MONTHS[m]} flexibilně${txt}`, patch);
    }
    if (europe) add('anywhere', 'Kamkoliv – kam se dá letět', { to: [] });
    // Za teplem a cíl v měsících odletu tak teplý nebývá: podnebí cíle nezmění letiště, dny, noci ani „jen tam“ –
    // pomůže jen širší cíl nebo delší termín (nižší limit teploty nabízí prázdný výsledek sám).
    const w = r.warm, cold = Boolean(w && !(r.groups || []).length && w.destHi != null && w.destHi < w.minTemp);
    // Každý klíč jen jednou (první výskyt má přednost).
    const seen = new Set();
    return acts.filter(a => !seen.has(a.key) && seen.add(a.key) && (!cold || WARM_ACTS.includes(a.key)));
  }
  const WARM_ACTS = ['longer', 'country', 'continent', 'anywhere'];

  /* ---------- cesta přes víc měst: výběr letu na každý úsek ---------- */
  /**
   * costs[i][a] = cena letu a v úseku i (Kč/os.), links[i][a][b] = null, když se let b úseku i+1 po letu a stihne
   * (jinak důvod ze serveru), picks[i] = vybraný let úseku i nebo null. Vrací
   *  through[i][a] = cena nejlevnější celé cesty s letem a (ostatní úseky podle výběru; vlastní výběr úseku i se
   *                  nebere v úvahu – jde o to, kolik by stála cesta, kdyby si vybral tenhle let) nebo null,
   *  best = { picks, total } nejlevnější celá cesta podle výběru, nebo null (vybrané lety nejdou spojit).
   * ends = autem s návratem domů { from: [letiště odletu každého letu 1. úseku], to: [letiště příletu každého letu
   * posledního úseku] }: cesta se vrací na letiště, kde auto parkuje (jako nejlevnější kombinace ze serveru). Jen když
   * taková cesta s vybranými lety není (ručně vybraný návrat jinam), platí cesta bez této podmínky.
   */
  function multiPlan(costs, links, picks = [], ends = null) {
    const free = planLegs(costs, links, picks);
    const n = costs.length;
    if (!ends || n < 2) return free;
    let best = null;
    const through = free.through.map(row => row.map(() => null));
    for (const h of new Set(ends.from)) {
      const c = costs.map((row, i) => row.map((x, a) => ((i === 0 && ends.from[a] !== h) || (i === n - 1 && ends.to[a] !== h) ? Infinity : x)));
      const r = planLegs(c, links, picks);
      r.through.forEach((row, i) => row.forEach((v, a) => { if (v != null && (through[i][a] == null || v < through[i][a])) through[i][a] = v; }));
      if (r.best && (!best || r.best.total < best.total)) best = r.best;
    }
    return { through: through.map((row, i) => row.map((v, a) => (v != null ? v : free.through[i][a]))), best: best || free.best };
  }
  function planLegs(costs, links, picks) {
    const n = costs.length;
    const ok = (i, a) => picks[i] == null || picks[i] === a;
    const fits = (i, a, b) => !(links[i] && links[i][a] && links[i][a][b]);
    // f[i][a] = nejlevnější úseky 0..i končící letem a, g[i][a] = nejlevnější úseky i..n-1 začínající letem a
    const f = [], g = [];
    for (let i = 0; i < n; i++) {
      f[i] = costs[i].map((c, a) => {
        if (!i) return c;
        let m = Infinity;
        costs[i - 1].forEach((_, x) => { if (ok(i - 1, x) && fits(i - 1, x, a) && f[i - 1][x] < m) m = f[i - 1][x]; });
        return m + c;
      });
    }
    for (let i = n - 1; i >= 0; i--) {
      g[i] = costs[i].map((c, a) => {
        if (i === n - 1) return c;
        let m = Infinity;
        costs[i + 1].forEach((_, y) => { if (ok(i + 1, y) && fits(i, a, y) && g[i + 1][y] < m) m = g[i + 1][y]; });
        return m + c;
      });
    }
    const through = costs.map((row, i) => row.map((c, a) => { const v = f[i][a] + g[i][a] - c; return Number.isFinite(v) ? v : null; }));
    // nejlevnější cesta: g už počítá s výběrem v dalších úsecích, takže stačí brát nejlevnější navazující let
    const path = [];
    for (let i = 0; i < n; i++) {
      let best = -1;
      costs[i].forEach((_, a) => {
        if (!ok(i, a) || (i && !fits(i - 1, path[i - 1], a)) || !Number.isFinite(g[i][a])) return;
        if (best < 0 || g[i][a] < g[i][best]) best = a;
      });
      if (best < 0) return { through, best: null };
      path.push(best);
    }
    return { through, best: n ? { picks: path, total: g[0][path[0]] } : null };
  }

  /**
   * Proč se let nedá navázat (důvod ze serveru: early / short / nextday / unknown), česky. side = 'prev': tenhle let po
   * vybraném předchozím, 'next': po tomhle letu vybraný další.
   */
  function multiWhy(x, side = 'prev') {
    if (!x) return '';
    const next = side === 'next';
    if (x.why === 'early') return next ? 'přistane až po odletu vybraného dalšího letu' : 'odlétá dřív, než vybraný předchozí let přistane';
    // let s přestupem z cache bez známého příletu → další let nejdřív 24 h po jeho odletu
    if (x.why === 'unknown') return `${next ? 'tenhle let má' : 'vybraný předchozí let má'} přestup a neznámý přílet (z cache) – ${next ? 'další let' : 'tenhle let'} nejdřív ${hm(x.needMin || 1440)} po jeho odletu`;
    if (x.why === 'short') return `${next ? 'do odletu vybraného dalšího letu' : 'od příletu předchozího letu'} jen ${hm(Math.max(0, x.gapMin))} – ${x.move ? 's přejezdem do jiného města ' : ''}potřeba aspoň ${hm(x.needMin)}`;
    return next ? 'další let je z jiného letiště nebo bez času – musel by být nejdřív další den'
      : 'jiné letiště než přílet předchozího letu (nebo neznámý čas) – odlet nejdřív další den';
  }

  /* ---------- doprava na letiště (stejně jako server/lib/access.js) ---------- */

  const LEGACY_KM_RATE = 1.1; // dřív Kč/km s výchozími 1,1 – uložená hledání a hlídané ceny
  // Auto: pohon, jednotka, výchozí spotřeba na 100 km a meze spotřeby a vlastní ceny – jako server (access.js CAR_FUELS).
  const CAR_FUELS = {
    diesel: { name: 'nafta', unit: 'l', cons: 6, consRange: [2, 30], priceRange: [5, 150] },
    petrol: { name: 'benzín N95', unit: 'l', cons: 7, consRange: [2, 30], priceRange: [5, 150] },
    ev: { name: 'nabíjení', unit: 'kWh', cons: 19, consRange: [8, 40], priceRange: [1, 40] },
  };
  const FUEL_KEYS = ['diesel', 'petrol', 'ev'];
  const CAR_KM_CZK = 2.6; // dřívější výchozí Kč/km za auto (formulář s carKm, dotaz s carKmCzk)
  const FUEL_IN = {
    DE: 'v Německu', AT: 'v Rakousku', SK: 'na Slovensku', PL: 'v Polsku', HU: 'v Maďarsku', BE: 'v Belgii', BG: 'v Bulharsku',
    CY: 'na Kypru', DK: 'v Dánsku', EE: 'v Estonsku', ES: 've Španělsku', FI: 've Finsku', FR: 've Francii', GR: 'v Řecku',
    HR: 'v Chorvatsku', IE: 'v Irsku', IT: 'v Itálii', LT: 'v Litvě', LU: 'v Lucembursku', LV: 'v Lotyšsku', MT: 'na Maltě',
    NL: 'v Nizozemsku', PT: 'v Portugalsku', RO: 'v Rumunsku', SE: 've Švédsku', SI: 've Slovinsku',
  };
  const given = v => v != null && v !== '';
  const clamp = (x, r) => Math.min(r[1], Math.max(r[0], x));
  const comma = x => String(x).replace('.', ',');
  /** Cena za litr / kWh v popisku: nafta a benzín na haléře („50,65“), nabíjení celé bez desetin („16“, „8,50“). */
  const priceTxt = (fuel, x) => (CAR_FUELS[fuel] && CAR_FUELS[fuel].unit === 'l') || !Number.isInteger(x) ? x.toFixed(2).replace('.', ',') : String(x);

  /** Auto z dotazu / formuláře → { carFuel, carCons, carPrice, carKmCzk } – jako server (access.js normalizeCar). */
  function carOpts(raw) {
    const r = raw || {};
    if (!given(r.carFuel) && given(r.carKmCzk)) {
      const km = Number(r.carKmCzk);
      return { carFuel: null, carCons: null, carPrice: null, carKmCzk: km > 0 ? Math.round(clamp(km, [0.5, 10]) * 10) / 10 : CAR_KM_CZK };
    }
    const fuel = FUEL_KEYS.includes(r.carFuel) ? r.carFuel : 'diesel';
    const f = CAR_FUELS[fuel], cons = Number(r.carCons), price = Number(r.carPrice);
    return {
      carFuel: fuel,
      carCons: given(r.carCons) && cons > 0 ? Math.round(clamp(cons, f.consRange) * 10) / 10 : f.cons,
      carPrice: given(r.carPrice) && price > 0 ? Math.round(clamp(price, f.priceRange) * 100) / 100 : null,
      carKmCzk: null,
    };
  }

  /**
   * Cena pohonu auta – jako server (access.js carEnergy): { fuel, cons, unit, price, priceLabel, kmCzk, custom, country,
   * date, source } | null. info = odpověď /api/fuel (ceny po zemích, ev = nabíjení), cc = země domova (neznámá → ČR).
   * Bez cen (info ještě nedorazilo) jen s vlastní cenou, jinak null.
   */
  function carEnergy(raw, info, cc = 'CZ') {
    const c = carOpts(raw);
    if (!c.carFuel) return null;
    const f = CAR_FUELS[c.carFuel];
    let price, priceLabel, src;
    if (c.carPrice) {
      price = c.carPrice;
      priceLabel = `${f.name} ${priceTxt(c.carFuel, price)} Kč/${f.unit} · vlastní cena`;
      src = { country: null, date: null, source: 'custom' };
    } else if (c.carFuel === 'ev') {
      const ev = info && info.ev;
      if (!ev || !(ev.default > 0)) return null;
      price = ev.default;
      priceLabel = ev.label;
      src = { country: null, date: ev.date, source: 'ev' };
    } else {
      const has = k => /^[A-Z]{2}$/.test(k) && Boolean(info && info[k]) && Number.isFinite(info[k][c.carFuel]);
      const code = has(String(cc || '').toUpperCase()) ? String(cc).toUpperCase() : 'CZ';
      if (!has(code)) return null;
      const p = info[code];
      price = p[c.carFuel];
      priceLabel = `${f.name} ${priceTxt(c.carFuel, price)} Kč/l${FUEL_IN[code] ? ` ${FUEL_IN[code]}` : ''} · ${p.label}`;
      src = { country: code, date: p.date, source: p.source };
    }
    return { fuel: c.carFuel, cons: c.carCons, unit: f.unit, price, priceLabel, kmCzk: Math.round(c.carCons * price / 100 * 1e5) / 1e5, custom: Boolean(c.carPrice), ...src };
  }
  /** Palivo za cestu po silnici (Kč, jedním směrem) – jako server (access.js carAccess fuelCzk). */
  const fuelCzk = (roadKm, kmCzk) => Math.round(roadKm * kmCzk);
  /** „≈ 3,04 Kč/km“ bez ≈ – Kč/km na haléře. */
  const kmTxt = x => (Math.round(x * 100) / 100).toFixed(2).replace('.', ',');
  const FUEL_WORD = { diesel: 'nafta', petrol: 'benzín', ev: 'elektroauto' };
  /** „nafta 6 l/100 km ≈ 3,04 Kč/km“ (e = carEnergy nebo položka fuel z rozpisu cesty autem). */
  const energyTxt = e => (e && e.fuel ? `${FUEL_WORD[e.fuel]} ${comma(e.cons)} ${e.unit}/100 km ≈ ${kmTxt(e.kmCzk)} Kč/km` : '');
  /** Řádek s cenou ve formuláři: „nafta 50,65 Kč/l · ČSÚ, týden 28. 9.–4. 10.“ (u ČSÚ kratší než priceLabel). */
  function fuelLine(e) {
    if (!e) return '';
    if (e.source === 'czso' && /^\d{4}-\d{2}-\d{2}$/.test(e.date || '')) return `${CAR_FUELS[e.fuel].name} ${priceTxt(e.fuel, e.price)} Kč/l · ČSÚ, týden ${dm(e.date)}–${dm(addDays(e.date, 6))}`;
    return e.priceLabel;
  }
  /** Položka paliva z rozpisu cesty autem (ground.breakdown) s pohonem a cenou, jinak null (dřívější Kč/km, vypnuto). */
  const fuelItem = g => (g && (g.breakdown || []).find(x => x.k === 'fuel' && x.fuel)) || null;
  /**
   * Palivo jedním směrem za auto: „palivo 330 km × 6 l/100 km × 50,65 Kč/l = 1 003 Kč“ (elektroauto „nabíjení … kWh …“,
   * dřívější Kč/km „palivo 330 km × 2,6 Kč/km = 858 Kč“). g = ground autem ze serveru.
   */
  function fuelFormula(g) {
    if (!g || !(g.roadKm > 0)) return '';
    const e = fuelItem(g);
    if (e) return `${e.fuel === 'ev' ? 'nabíjení' : 'palivo'} ${g.roadKm} km × ${comma(e.cons)} ${e.unit}/100 km × ${priceTxt(e.fuel, e.price)} Kč/${e.unit} = ${kc(g.fuelCzk)}`;
    return `palivo ${g.roadKm} km × ${comma(g.carKmCzk)} Kč/km = ${kc(g.fuelCzk)}`;
  }

  /**
   * Formulář uložený dřív → dnešní tvar. Bez groundMode s kmRate v Kč/km → veřejnou dopravou, kmRate jako násobek
   * odhadu (1,1 → 1). Auto: carFuel + spotřeba a vlastní cena pro každý pohon zvlášť (carCons / carPrice = { diesel,
   * petrol, ev }); dřívější Kč/km za auto (carKm) jiné než výchozí 2,6 → vlastní cena nafty při 6 l/100 km (3 Kč/km =
   * 50 Kč/l), výchozí 2,6 → aktuální ceny. Formulář v dnešním tvaru vrací beze změny.
   */
  function groundForm(f) {
    if (!f || typeof f !== 'object') return f;
    let out = f;
    if (f.groundMode == null && f.kmRate != null) {
      const k = Number(f.kmRate);
      out = { ...out, groundMode: 'transit', kmRate: Number.isFinite(k) && k >= 0 ? Math.round(k / LEGACY_KM_RATE * 10) / 10 : 1 };
    }
    const obj = v => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
    if (FUEL_KEYS.includes(f.carFuel) && obj(f.carCons) && obj(f.carPrice) && !('carKm' in f)) return out;
    const cons = {}, price = {};
    for (const k of FUEL_KEYS) {
      const c = carOpts({ carFuel: k, carCons: obj(f.carCons) ? f.carCons[k] : null, carPrice: obj(f.carPrice) ? f.carPrice[k] : null });
      cons[k] = c.carCons;
      price[k] = c.carPrice;
    }
    const km = Number(f.carKm);
    if (!FUEL_KEYS.includes(f.carFuel) && km > 0 && Math.abs(km - CAR_KM_CZK) > 0.001) {
      price.diesel = carOpts({ carFuel: 'diesel', carPrice: km * 100 / cons.diesel }).carPrice;
    }
    const { carKm, ...rest } = out;
    return { ...rest, carFuel: FUEL_KEYS.includes(f.carFuel) ? f.carFuel : 'diesel', carCons: cons, carPrice: price };
  }
  /** Auto do dotazu z formuláře: { carFuel, carCons, carPrice? } – spotřeba a cena zvoleného pohonu. */
  function carPayload(f) {
    const fuel = FUEL_KEYS.includes(f && f.carFuel) ? f.carFuel : 'diesel';
    const c = carOpts({ carFuel: fuel, carCons: f && f.carCons && f.carCons[fuel], carPrice: f && f.carPrice && f.carPrice[fuel] });
    return { carFuel: c.carFuel, carCons: c.carCons, ...(c.carPrice ? { carPrice: c.carPrice } : {}) };
  }
  // 🏠 Moje cena na letiště: nejvýš 12 letišť, celé Kč 0–5 000 na osobu jedním směrem (stejně server – access.js
  // normalizeOwn – i záloha)
  const OWN_MAX = 12, OWN_MAX_CZK = 5000;
  /** Vlastní ceny na letiště (S.accessOwn) → { IATA: Kč } jen platné, klíče podle abecedy, nebo null (nic). */
  function ownClean(o) {
    if (!o || typeof o !== 'object' || Array.isArray(o)) return null;
    const ok = Object.keys(o).filter(k => /^[A-Z]{3}$/.test(k) && Number.isInteger(o[k]) && o[k] >= 0 && o[k] <= OWN_MAX_CZK).slice(0, OWN_MAX).sort();
    return ok.length ? Object.fromEntries(ok.map(k => [k, o[k]])) : null;
  }
  /**
   * Hledání (q = jeho dotaz) počítalo cestu na letiště jinak, než je teď ve formuláři (g = groundPayload: 🏠 vlastní
   * ceny, jízdné ×, autem/veřejnou, pohon a spotřeba)? Pak jsou ceny dopravy ve výsledcích staré → „↻ Přepočítat“.
   */
  const GROUND_KEYS = ['kmRate', 'groundMode', 'carFuel', 'carCons', 'carPrice', 'accessOverride'];
  function groundChanged(q, g) {
    if (!q || !g) return false;
    const pick = o => JSON.stringify(GROUND_KEYS.map(k => (k === 'accessOverride' ? ownClean(o[k]) : o[k] ?? null)));
    return pick(q) !== pick(g);
  }
  /** Vlastní ceny do adresy /api/origins: „VIE:350,BTS:270“ ('' = žádné). */
  const ownQs = o => Object.entries(ownClean(o) || {}).map(([k, v]) => `${k}:${v}`).join(',');
  /**
   * Otisk 🏠 vlastních cen, které hledání opravdu použilo (letiště výsledku s ground.own): „BRQ:0,VIE:350“, '' = žádná.
   * Hlídaná cena podle něj pozná, že se posunula změnou vlastní ceny na letiště, ne letenky (Alerts.applyCheck own).
   */
  const ownPrint = res => ((res && res.origins) || []).filter(o => o && o.ground && o.ground.own && /^[A-Z]{3}$/.test(o.iata))
    .map(o => `${o.iata}:${Math.round(+o.ground.czk) || 0}`).sort().join(',');
  /** Týž otisk z vlastních cen own jen pro letiště aps (veřejnou dopravou se vlastní cena použije u každého z nich). */
  function ownPrintFor(own, aps) {
    const o = ownClean(own) || {}, set = new Set(Array.isArray(aps) ? aps : []);
    return Object.keys(o).filter(k => set.has(k)).map(k => `${k}:${o[k]}`).sort().join(',');
  }
  const tollSum = (g, pick) => (g.tolls || []).filter(pick).reduce((s, t) => s + t.czk, 0);
  /** Dní parkování pro cestu s N nocemi (odlet ráno, návrat večer = N + 1 započatých dní). */
  const parkDays = n => Math.max(1, Math.round(Number(n) || 0) + 1);
  /** Nocí parkování: do dne příletu zpět (noční let po půlnoci = o den déle), bez příletu do odletu zpět – jako server (access.js parkNights). */
  function parkNights(o, b) {
    const arr = /^\d{4}-\d{2}-\d{2}/.test(b.arr || '') ? String(b.arr).slice(0, 10) : null;
    return diffDays(o.date, arr && arr > b.date ? arr : b.date);
  }
  /** Parkování za auto na `days` dní: základ + sazba za den (online předem) – jako server (access.js parkStay). */
  const parkStay = (g, days) => (g.parkBlockDays > 0 ? Math.ceil(days / g.parkBlockDays) * (Number(g.parkBaseCzk) || 0)
    : (Number(g.parkBaseCzk) || 0) + g.parkDayCzk * days);
  /** Autem tam i zpět s N nocemi: parkování (+ druhá známka, když první nevystačí), Kč/os. – jako server (access.js parkCzk). */
  function parkCzk(g, nights) {
    if (!g || g.mode !== 'car' || g.off || g.dropOff) return 0;
    const days = parkDays(nights);
    return Math.round((parkStay(g, days) + tollSum(g, t => t.days && days > t.days)) / (g.adults || 1));
  }
  /** Celá cesta autem: { days, perPerson, fuel, park, tolls, total } (za auto kromě perPerson) – jako server (access.js carTrip). */
  function carTrip(g, nights) {
    if (!g || g.mode !== 'car') return null;
    const once = tollSum(g, t => t.days), each = tollSum(g, t => !t.days);
    if (g.dropOff) return { days: 0, perPerson: g.czk, fuel: 2 * g.fuelCzk, park: 0, tolls: once + 2 * each, total: 2 * g.fuelCzk + once + 2 * each };
    const days = parkDays(nights), park = parkStay(g, days), tolls = once + tollSum(g, t => t.days && days > t.days) + 2 * each;
    return { days, perPerson: g.off ? 0 : 2 * g.czk + parkCzk(g, nights), fuel: 2 * g.fuelCzk, park, tolls, total: 2 * g.fuelCzk + park + tolls };
  }
  const r10 = n => Math.round(n / 10) * 10;
  const dnu = n => (n === 1 ? 'den' : n >= 2 && n <= 4 ? 'dny' : 'dní');
  const rate = x => String(x).replace('.', ',');
  /**
   * Cesta z domova na letiště odletu (g = ground ze serveru) pro štítek a popisek: veřejnou dopravou „~X Kč/os. tam“,
   * autem tam i zpět „~X Kč/os. vč. parkování na N dní“ (nights = délka cesty; Pardubice „…, parkování zdarma“), autem jen
   * tam odvoz. → { text, title, own? } | null (doprava vypnutá nebo neznámá). Texty jsou čisté – do HTML jen přes esc();
   * own = vlastní cena uživatele (tlačítko letiště ji ukáže ikonou domova Letsi před textem – emoji v tlačítku ne).
   */
  function accessLabel(g, { nights = null } = {}) {
    if (!g || g.off || !(g.czk >= 0)) return null;
    if (g.mode === 'car') {
      const t = carTrip(g, nights), n = g.adults || 1, e = fuelItem(g);
      // známka na dny: když parkování trvá déle, než platí, počítá carTrip druhou – popisek musí sedět se součtem
      const tolls = (g.tolls || []).map(x => ` + ${x.label} ${x.days ? (!g.dropOff && t.days > x.days ? `2× ~${kc(x.czk)}` : `~${kc(x.czk)}`) : `~${kc(2 * x.czk)}`}`).join('');
      // palivo jedním směrem: km × spotřeba × aktuální cena, pak tam i zpět (dřívější dotaz: Kč/km)
      const fuel = e ? `${fuelFormula(g)}, tam i zpět ~${kc(t.fuel)}`
        : `palivo tam i zpět ${2 * g.roadKm} km × ${rate(g.carKmCzk)} Kč/km = ~${kc(t.fuel)}`;
      const src = e ? ` Cena: ${e.priceLabel}.${e.fuel === 'ev' ? ' Parkování a známky platí elektroauto stejně.' : ''}` : '';
      const per = `~${kc(t.total)} za auto, na osobu (${n} os.) ~${kc(t.perPerson)}`;
      if (g.dropOff) {
        return { text: `~${kc(r10(t.perPerson))}/os. (odvoz)`, title: `Autem jen tam: počítám, že tě někdo odveze a vrátí se (parkování neznámé) – ${fuel}${tolls} = ${per}. ~${hm(g.minutes)} jízdy.${src} Odhad.` };
      }
      // parkování online předem: základ + sazba za den (starší odpověď bez základu jen za den); základ i sazba 0 = zdarma
      const base = Number(g.parkBaseCzk) || 0;
      if (g.parkBlockDays > 0) {
        return {
          text: `~${kc(r10(t.perPerson))}/os. vč. parkování na ${t.days} ${dnu(t.days)}`,
          title: `Autem ${g.roadKm} km (~${hm(g.minutes)}): ${fuel} + parkování ${kc(base)} za každých započatých ${g.parkBlockDays} dní × ${Math.ceil(t.days / g.parkBlockDays)} = ~${kc(t.park)}${tolls} = ${per}.${src} Parkování ve výsledcích podle skutečné délky cesty. Odhad.`,
        };
      }
      if (!base && !g.parkDayCzk) {
        return {
          text: `~${kc(r10(t.perPerson))}/os. tam i zpět, parkování zdarma`,
          title: `Autem ${g.roadKm} km (~${hm(g.minutes)}): ${fuel} + parkování u letiště zdarma${tolls} = ${per}.${src} Odhad.`,
        };
      }
      return {
        text: `~${kc(r10(t.perPerson))}/os. vč. parkování na ${t.days} ${dnu(t.days)}`,
        title: `Autem ${g.roadKm} km (~${hm(g.minutes)}): ${fuel} + parkování ${base ? `online předem ~${kc(base)} + ` : '~'}${kc(g.parkDayCzk)}/den × ${t.days} ${dnu(t.days)} = ~${kc(t.park)}${tolls} = ${per}.${src} Parkování ve výsledcích podle skutečné délky cesty. Odhad.`,
      };
    }
    // 🏠 vlastní cena uživatele místo odhadu (čas zůstává odhad)
    if (g.own) return { own: true, text: `${kc(g.czk)}/os. tam`, title: `Veřejnou dopravou: vlastní cena ${kc(g.czk)} na osobu jedním směrem (zpět totéž)${g.estCzk >= 0 ? ` místo odhadu ~${kc(g.estCzk)}` : ''}, cesta ~${hm(g.minutes)} (odhad). Změníš ji v Letech → Cestující, zavazadla a další → ✏️ Jezdíš levněji? Uprav cenu.` };
    const items = (g.breakdown || []).map(x => `${x.label} ~${kc(x.czk)}`);
    const sum = items.length > 1 ? `${items.join(' + ')} = ~${kc(g.czk)}` : items.length ? items[0] : `~${kc(g.czk)}`;
    return { text: `~${kc(g.czk)}/os. tam`, title: `Veřejnou dopravou: ${sum} na osobu jedním směrem (zpět totéž), ~${hm(g.minutes)}. Odhad podle vzdálenosti a ceníků dopravců (vlak / bus za běžnou cenu), ne jízdní řád.` };
  }
  /**
   * „Odkud se vyplatí letět“: nejlevnější letenky z každého letiště odletu (o.best ze serveru)
   * proti nejbližšímu letišti (ref – ne přestupní) – o kolik levněji, o kolik dráž doprava na letiště na osobu (extraCzk:
   * veřejnou dopravou tam i zpět, autem palivo, parkování a známky jako carTrip; net = rozdíl i s dopravou) a o kolik
   * déle cesta na letiště (zpáteční tam i zpět).
   * Zpáteční s návratem na jiné letiště (open-jaw) server k žádnému letišti nepočítá (filtr letišť ve výpisu ji u obou
   * schová) – jaw = nejlevnější taková ve výpisu (res.top, v Kamkoliv nabídky cílů), r.jaw = kolik jich letiště řádku má.
   * → { rows (od nejlevnějšího, bez nabídky na konci), ref, win, jaw }; prázdné u cesty přes víc měst, u starších
   * výsledků bez best a když se něco našlo jen z jednoho letiště.
   */
  function originCompare(res, { trips = null } = {}) {
    const none = { rows: [], ref: null, win: null, jaw: null, filtered: false };
    if (!res || res.mode === 'multi') return none;
    // trips = nabídky, které výpis po filtrech ukazuje (bez filtru letišť) – pak ceny podle nich, ne ze serveru
    const own = trips ? {} : null;
    if (trips) for (const t of trips) {
      if (!t || !t.out || !Number.isFinite(t.perPersonCzk) || (t.back && t.back.to !== t.out.from)) continue;
      const k = t.out.from, c = Math.round(t.perPersonCzk), b = own[k];
      if (!b) own[k] = { czk: c, n: 1 }; else { b.n++; if (c < b.czk) b.czk = c; }
    }
    const bestOf = o => (own ? own[o.iata] || null : o.best);
    const os = (res.origins || []).filter(o => o && o.iata), priced = os.filter(o => bestOf(o) && bestOf(o).czk > 0);
    if (priced.length < 2) return none;
    const jaws = (trips || res.top || (res.groups || []).flatMap(g => g.options || [])).filter(t => t && t.out && t.back && t.back.to !== t.out.from && Number.isFinite(t.perPersonCzk));
    const dist = o => (Number.isFinite(o.distKm) ? o.distKm : 1e9);
    const near = list => list.reduce((m, o) => (!m || dist(o) < dist(m) ? o : m), null);
    // odkud = celá země (Česko): letiště bez vzdálenosti od domova – základ je nejlevnější, žádné „nejbližší“
    const flat = new Set(priced.map(dist)).size === 1 && !priced.some(o => o.ground);
    const ref = flat ? priced.reduce((m, o) => (!m || bestOf(o).czk < bestOf(m).czk ? o : m), null) : near(priced.filter(o => !o.hub)) || near(priced);
    // základ není nejbližší letiště vůbec (to nemá nabídku odsud a zpět) → „nejbližší s nabídkou“
    const nearest = !flat && ref === (near(os.filter(o => !o.hub)) || near(os));
    const q = res.query || {}, mult = q.trip === 'return' ? 2 : 1; // cesta na letiště tam i zpět
    const mins = o => (o.ground && o.ground.minutes > 0 ? o.ground.minutes : null);
    // doprava na letiště na osobu za celou cestu (autem s parkováním na typickou délku cesty hledání); vypnutá → null
    const nights = mult === 2 ? (q.exact && q.exact.back ? diffDays(q.exact.out, q.exact.back) : Math.round(((+q.nightsMin || 0) + (+q.nightsMax || 0)) / 2)) : null;
    const gCzk = o => { const g = o.ground; if (!g || g.off || !(g.czk >= 0)) return null; return g.mode === 'car' ? (carTrip(g, nights) || {}).perPerson ?? null : g.czk * mult; };
    const czkOf = o => (bestOf(o) && bestOf(o).czk > 0 ? bestOf(o).czk : null);
    // od nejlevnějšího; stejná cena → nejbližší letiště napřed, pak podle vzdálenosti; bez nabídky na konci
    const order = [...os].sort((a, b) => (czkOf(a) == null) - (czkOf(b) == null) || (czkOf(a) || 0) - (czkOf(b) || 0) || (b === ref) - (a === ref) || dist(a) - dist(b));
    const rows = order.map(o => {
      const isRef = o === ref, czk = czkOf(o), minutes = mins(o), g = o.ground || {};
      return {
        iata: o.iata, city: o.city || o.name || o.iata, hub: !!o.hub, czk, n: (bestOf(o) && bestOf(o).n) || 0,
        mode: g.mode || null, minutes, local: !!g.local, ref: isRef, nearest: isRef && nearest,
        diff: czk != null && !isRef ? czk - czkOf(ref) : null,
        extraCzk: !isRef && gCzk(o) != null && gCzk(ref) != null ? Math.round(gCzk(o) - gCzk(ref)) : null,
        extraMin: minutes != null && mins(ref) != null && !isRef ? (minutes - mins(ref)) * mult : null,
        jaw: jaws.filter(t => t.out.from === o.iata || t.back.to === o.iata).length,
      };
    });
    return { rows, ref: rows.find(r => r.ref), win: rows[0], jaw: jaws.length ? Math.round(Math.min(...jaws.map(t => t.perPersonCzk))) : null, filtered: Boolean(trips) };
  }
  /**
   * Patička karty „Odkud se vyplatí letět“ podle dotazu: co v ceně je (doprava na letiště – autem i parkování, zavazadla,
   * cesta do města) a co vypnuté ne; s nabídkami s návratem jinam, že se nepočítají.
   */
  function originFoot(res, oc = originCompare(res)) {
    const q = (res && res.query) || {}, ret = q.trip === 'return';
    // odkud = celá země: bez domova se cesta na letiště neodhaduje (ani její čas)
    const km = q.kmRate && ((res && res.origins) || []).some(o => o && o.ground);
    const bags = q.bags === 'cabin' || q.bags === 'checked';
    return `Cena letenek na osobu${bags ? ' vč. zavazadel' : ''} (doprava na letiště a do města je u nabídek zvlášť)`
      + ` – ${oc && oc.filtered ? 'nejlevnější z nabídek, které ukazují filtry výpisu' : 'nejlevnější ze všech nalezených nabídek, nejen z těch ve výpisu'}${oc && oc.jaw != null ? ', jen s odletem i návratem na totéž letiště (cesty s návratem jinam jsou jen ve výpisu)' : ''}.`
      + `${km ? ` Čas = odhad cesty na letiště${ret ? ' tam i zpět' : ''}; „s dopravou“ = rozdíl i s odhadem její ceny na osobu.` : ''} Klepnutím ukážeš jen lety z daného letiště, dalším klepnutím zase všechna.`;
  }
  /**
   * Rozdíl řádku srovnání proti nejbližšímu letišti: „−450 Kč · +2 h 40 min cesty“, s jinou cenou dopravy na letiště
   * „−450 Kč (s dopravou −130 Kč) · …“, „stejně“, „nejbližší letiště“.
   */
  function originDiffTxt(r) {
    if (!r) return '';
    if (r.ref) return r.nearest === false ? 'nejbližší s nabídkou' : 'nejbližší letiště';
    if (r.diff == null) return '';
    const sgn = d => (d === 0 ? 'stejně' : `${d < 0 ? '−' : '+'}${kc(Math.abs(d))}`);
    const net = r.extraCzk ? r10(r.diff + r.extraCzk) : null;
    return sgn(r.diff) + (net != null ? ` (s dopravou ${net === 0 ? 'nastejno' : sgn(net)})` : '') + (r.extraMin ? ` · ${r.extraMin > 0 ? '+' : '−'}${hm(Math.abs(r.extraMin))} cesty` : '');
  }

  /* ---------- cesta z letiště do města (stejně jako server/lib/arrival.js, data/arrival.json) ---------- */
  // Zvýraznit drahou nebo dlouhou cestu do města („levná“ letenka na vzdálené letiště) – stejné meze jako server
  // (ARRIVAL_WARN, test hlídá shodu): přes 350 Kč/os. jedním směrem nebo přes hodinu.
  const ARRIVAL_WARN = { czk: 350, min: 60 };
  const ARR_ICON = { bus: '🚌', train: '🚆', metro: '🚇', tram: '🚊', taxi: '🚕' };
  const CUR_SIGN = { EUR: '€', GBP: '£', USD: '$', CZK: 'Kč', PLN: 'zł', HUF: 'Ft', RON: 'lei' };
  const fareNum = x => (Number.isInteger(x) ? x.toLocaleString('cs-CZ') : x.toFixed(2).replace('.', ','));
  /** Jízdné „17,90 € (~440 Kč)“, „od 9,90 £ (~280 Kč)“ (cena online předem), bez ověřeného jízdného „~150 Kč“. */
  function arrivalFare(a) {
    if (!a) return '';
    // částka a měna s pevnou mezerou – v průběhu cesty, kartě „Dnes na cestě“ i štítku u letu se na telefonu „Kč)“
    // ani „€“ neodtrhne od čísla na další řádek
    const k = n => kc(n).replace(/ Kč$/, '\u00a0Kč');
    if (!(a.fare > 0) || !a.cur || a.cur === 'CZK') return `~${k(a.czk)}`;
    const sign = CUR_SIGN[a.cur] || a.cur;
    // od (online předem) i běžná cena v den cesty – v Kč (odhad do ceny cesty) ta běžná: „od 9,90 £, běžně 21 £ (~600 Kč)“
    if (a.from && a.typ > a.fare) return `od ${fareNum(a.fare)}\u00a0${sign}, běžně ${fareNum(a.typ)}\u00a0${sign} (~${k(a.czk)})`;
    return `${a.from ? 'od ' : ''}${fareNum(a.fare)}\u00a0${sign} (~${k(a.czk)})`;
  }
  /** Drahá (> 350 Kč/os.) nebo dlouhá (> 60 min) cesta do města. */
  const arrivalWarn = a => Boolean(a) && (a.czk > ARRIVAL_WARN.czk || a.min > ARRIVAL_WARN.min);
  const srcHost = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch (e) { return ''; } };
  /** Předložka „z“ / „ze“ před 2. pádem: „z Paříže“, „ze Stockholmu“, „ze Splitu“. */
  const zeOf = w => (/^[szšž]/i.test(w) ? 'ze' : 'z');
  /**
   * Spoj opačným směrem (z města na letiště) bez cíle cesty do města: „metro 14 do Châtelet“ → „metro 14“, s přestupem
   * v opačném pořadí („autobus 33 + metro E do centra“ → „metro E + autobus 33“).
   */
  function arrivalVia(how) {
    const parts = String(how || '').split(' + '), cut = parts.map(p => p.replace(/ (?:do|na|ke) .*$/, ''));
    return (cut[cut.length - 1] !== parts[parts.length - 1] ? cut.reverse() : cut).join(' + ');
  }
  /**
   * Jeden směr čistým textem: „Z letiště BVA do Paříže: autobus Aérobus do Paris Porte Maillot – 17,90 € (~440 Kč) na osobu,
   * ~1 h 15. Online; na místě 18 €.“ dir = 'from' (z letiště do města) | 'to' (z města na letiště). Odhad (letiště mimo
   * ověřenou tabulku) to říká i s tím, z čeho vychází.
   */
  function arrivalLine(a, dir = 'from') {
    if (!a) return '';
    const city = a.gen || `centra (${a.city})`;
    const where = dir === 'to' ? `${zeOf(city) === 'ze' ? 'Ze' : 'Z'} ${city} na letiště ${a.iata}` : `Z letiště ${a.iata} do ${city}`;
    const how = dir === 'to' ? arrivalVia(a.how) : a.how;
    if (a.basis === 'estimate') return `${where}: odhad ~${kc(a.czk)} na osobu, ~${hhmmTxt(a.min)} – podle vzdálenosti letiště od města (~${a.km} km) a cenové hladiny země, spoj si ověř.`;
    if (a.basis === 'access') return `${where}: ${how} ~${kc(a.czk)} na osobu, ~${hhmmTxt(a.min)} (odhad podle tabulky dopravy na letiště).`;
    return `${where}: ${how} – ${arrivalFare(a)} na osobu, ~${hhmmTxt(a.min)}.${a.note ? ` ${a.note[0].toUpperCase()}${a.note.slice(1)}.` : ''}`;
  }
  /** Odkud je jízdné: „Zdroj: aeroportparisbeauvais.com, ověřeno 7. 10. 2026.“ (odhad bez zdroje → ''), u staršího i stáří. */
  const arrivalSource = (a, today = localToday()) => (a && a.basis === 'table' && a.src ? `Zdroj${a.sec ? ' (sekundární, oficiální neuvádí)' : ''}: ${srcHost(a.src)}, ověřeno ${dm(a.date)} ${String(a.date).slice(0, 4)}${dataAge(a.date, today).txt}.` : '');
  const inPrice = (on, czk, both) => (on ? ` Odhad ${both ? 'tam i zpět ' : ''}~${kc(czk)}/os. – v ceně letenky není.` : ' Neukazuje se (vypnuto v Cestující, zavazadla a další).');
  // sub = čím jet a poznámka ve směru štítku (na letiště spoj bez cíle cesty do města – arrivalVia)
  const arrChip = (x, text, title, dir = 'from') => ({
    text: `${ARR_ICON[x.mode] || '🚌'} ${text} ${arrivalFare(x)} · ${hhmmTxt(x.min)}${x.basis !== 'table' ? ' (odhad)' : ''}`,
    title: [title, arrivalSource(x)].filter(Boolean).join(' '), warn: arrivalWarn(x),
    sub: [dir === 'to' ? arrivalVia(x.how) : x.how, x.note].filter(Boolean).join(' · '),
  });
  /**
   * Štítky u nabídky t („🚌 z letiště BVA do Paříže 17,90 € (~440 Kč) · 1 h 15“): k letišti příletu a u návratu z jiného
   * letiště (open-jaw v cíli) i k němu. arrivals = výsledek hledání (res.arrivals), on = cesta je v ceně (query.arrival;
   * kolik přesně, říká t.arrCzk). → [{ text, title, warn, sub }] – čisté texty, do HTML jen přes esc().
   */
  function arrivalChips(t, arrivals, { on = false } = {}) {
    if (!t || !t.out || !arrivals) return [];
    const a = arrivals[t.out.to] || null, b = t.back ? arrivals[t.back.from] || null : null;
    const same = Boolean(a && b && a.iata === b.iata);
    const out = [];
    if (a) out.push(arrChip(a, `z letiště ${a.iata} do ${a.gen || 'centra'}`, arrivalLine(a) + (same ? ' Zpět na letiště totéž.' : '') + inPrice(on, same ? t.arrCzk || 2 * a.czk : a.czk, same)));
    if (b && !same) out.push(arrChip(b, `zpět na letiště ${b.iata}`, arrivalLine(b, 'to') + inPrice(on, b.czk, false), 'to'));
    return out;
  }
  /**
   * Let cesty přes víc měst: štítek z města na letiště odletu („🚌 z Barcelony na letiště REU …“) a z letiště příletu do
   * města – kromě letišť domova (home: Set IATA). Tvar jako arrivalChips.
   */
  function arrivalLegChips(l, arrivals, home, { on = false } = {}) {
    if (!l || !arrivals) return [];
    const pick = x => (x && !(home && home.has(x)) && arrivals[x]) || null;
    const d = pick(l.from), a = pick(l.to), out = [];
    if (d) out.push(arrChip(d, `${zeOf(d.gen || 'centra')} ${d.gen || 'centra'} na letiště ${d.iata}`, arrivalLine(d, 'to') + inPrice(on, d.czk, false), 'to'));
    if (a) out.push(arrChip(a, `z letiště ${a.iata} do ${a.gen || 'centra'}`, arrivalLine(a) + inPrice(on, a.czk, false)));
    return out;
  }

  /* ---------- 🔎 Co tam je: náhled cíle z výsledků a radaru (flights.js) ---------- */
  /**
   * Střed města, kolem kterého náhled hledá místa k vidění: metropole ho má v datech; jinak město, kam vede cesta
   * z letiště započtená v ceně nabídky (ověřená tabulka – „Memmingen (Mnichov)“ → Mnichov, Mallorca → Palma). Odhad
   * cesty zná jen polohu letiště → null (střed dohledá api/geocode, viz geoNames a geoCenter).
   * dest = { id, label, lat, lon }, a = res.arrivals[letiště příletu] → { lat, lon, label } nebo null.
   */
  function destCenter(dest, a) {
    const ok = x => Boolean(x) && Number.isFinite(x.lat) && Number.isFinite(x.lon);
    if (ok(dest) && /^metro:/.test(dest.id || '')) return { lat: dest.lat, lon: dest.lon, label: dest.label };
    return ok(a) && a.city && a.basis !== 'estimate' ? { lat: a.lat, lon: a.lon, label: a.city } : null;
  }
  /** Názvy k dohledání středu: „Kréta (Heraklion)“ → Kréta, Heraklion; „Pécs-Pogány“ → celý, Pécs; „Karlsruhe/Baden-Baden“ → celý, Karlsruhe. */
  function geoNames(label) {
    const s = String(label || ''), out = s.replace(/\s*\(.*\)\s*$/, '').trim(), inner = (/\(([^)]*)\)/.exec(s) || [])[1];
    return [...new Set([out, out.split(/[-/]/)[0], inner].map(x => String(x || '').trim()).filter(x => x.length >= 2))];
  }
  /**
   * Výsledek api/geocode jako střed města: první obydlené místo (druh GeoNames PPL…, místní data druh nemají) v zemi cc
   * do maxKm od letiště near – ostrov, kraj ani stejnojmenné město jinde ne. → { lat, lon, label } nebo null.
   */
  function geoCenter(items, cc, near, maxKm = 60) {
    if (!near || !Number.isFinite(near.lat) || !Number.isFinite(near.lon)) return null;
    const h = (items || []).find(x => x && (!cc || x.cc === cc) && Number.isFinite(x.lat) && Number.isFinite(x.lon) && (!x.fc || /^PPL/.test(x.fc))
      && km(near.lat, near.lon, x.lat, x.lon) <= maxKm);
    return h ? { lat: h.lat, lon: h.lon, label: h.label } : null;
  }
  /**
   * Pobyt pro „🗺️ Naplánovat … v Objevuj“: dní od from do dne návratu včetně (od dne příletu = dny programu) a jestli je
   * to víkend (nejvýš 4 dny přes sobotu, s nedělí nebo od pátku či soboty – pá–ne, so–po, čt–ne, pá–so; st–so, čt–so ani
   * ne–út ne). Jen tam → { days: 0, weekend: false }.
   */
  function stayPlan(from, back) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(from || '') || !/^\d{4}-\d{2}-\d{2}$/.test(back || '')) return { days: 0, weekend: false };
    const days = Math.max(1, diffDays(from, back) + 1), dow = Array.from({ length: days }, (_, i) => new Date(ms(addDays(from, i))).getUTCDay());
    return { days, weekend: days <= 4 && dow.includes(6) && (dow.includes(0) || dow[0] >= 5) };
  }

  /* Živý radar na přehledu: nejlevnější zpáteční lety z okolí domova na příštích 6 týdnů – kdykoliv (2–7 nocí),
     nebo jen víkendy (odlet v pátek nebo sobotu, návrat v neděli nebo pondělí, 1–3 noci). */
  const RADAR = {
    all: { nMin: 2, nMax: 7, out: [], back: [], what: 'zpáteční 2–7 nocí', empty: 'Na příštích 6 týdnů se z okolí nic nenašlo. Zkus větší okruh.' },
    weekend: { nMin: 1, nMax: 3, out: [5, 6], back: [0, 1], what: 'víkendy: odlet pá nebo so, návrat ne nebo po', empty: 'Na víkendy v příštích 6 týdnech se z okolí nic nenašlo. Zkus větší okruh nebo Kdykoliv.' },
    holiday: { out: [], back: [], empty: 'Na nejbližší prodloužený víkend se z okolí nic nenašlo. Zkus větší okruh nebo Kdykoliv.' },
  };

  /* ---------- prodloužené víkendy kolem českých svátků ---------- */
  /** Velikonoční neděle (gregoriánský kalendář, anonymní algoritmus) → 'YYYY-MM-DD'. */
  function easter(y) {
    const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25);
    const g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4;
    const l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
    const month = Math.floor((h + l - 7 * m + 114) / 31), day = ((h + l - 7 * m + 114) % 31) + 1;
    return `${y}-${pad(month)}-${pad(day)}`;
  }
  /** Státní svátky a ostatní svátky v Česku (zákon č. 245/2000 Sb.) v roce y → Map datum → název. */
  function czHolidays(y) {
    const e = easter(y);
    return new Map([
      [`${y}-01-01`, 'Nový rok'], [addDays(e, -2), 'Velký pátek'], [addDays(e, 1), 'Velikonoční pondělí'], [`${y}-05-01`, 'Svátek práce'],
      [`${y}-05-08`, 'Den vítězství'], [`${y}-07-05`, 'Cyril a Metoděj'], [`${y}-07-06`, 'Mistr Jan Hus'], [`${y}-09-28`, 'Den české státnosti'],
      [`${y}-10-28`, 'Vznik Československa'], [`${y}-11-17`, 'Den boje za svobodu'], [`${y}-12-24`, 'Vánoce'], [`${y}-12-25`, 'Vánoce'], [`${y}-12-26`, 'Vánoce'],
    ]);
  }
  /**
   * Nejbližší prodloužený víkend od data from (do horizon dní): aspoň 3 volné dny v řadě se svátkem, svátek v úterý
   * nebo ve čtvrtek přemostí jeden den volna (bridge) → { start, end, nights, name, bridge } nebo null.
   * Svátek ve středu (bez dvou dnů dovolené žádný dlouhý víkend) se přeskočí.
   */
  function longWeekend(from, horizon = 150) {
    const y = +from.slice(0, 4), hol = new Map([...czHolidays(y), ...czHolidays(y + 1)]);
    const free = d => { const w = new Date(d + 'T12:00:00Z').getUTCDay(); return w === 0 || w === 6 || hol.has(d); };
    const last = addDays(from, horizon);
    for (let d = from; d <= last; d = addDays(d, 1)) {
      if (!hol.has(d)) continue;
      let a = d, b = d, bridge = null;
      while (free(addDays(a, -1))) a = addDays(a, -1);
      while (free(addDays(b, 1))) b = addDays(b, 1);
      if (diffDays(a, b) + 1 < 3) {
        // jeden pracovní den mezi svátkem a víkendem (út → po, čt → pá)
        if (free(addDays(a, -2))) { bridge = addDays(a, -1); a = addDays(a, -2); while (free(addDays(a, -1))) a = addDays(a, -1); }
        else if (free(addDays(b, 2))) { bridge = addDays(b, 1); b = addDays(b, 2); while (free(addDays(b, 1))) b = addDays(b, 1); }
      }
      if (diffDays(a, b) + 1 < 3 || a < from) { d = b; continue; }
      return { start: a, end: b, nights: diffDays(a, b), name: hol.get(d), bridge };
    }
    return null;
  }
  /**
   * Karty radaru ze skupin výsledku: nejlevnější nabídka cíle; u prodlouženého víkendu (lw) jen s odletem první volný
   * den, nebo večer předem (od 16:00; let bez známého času se bere) – jinak by karta potřebovala další den volna.
   * → [{ g, t }] (u svátků po ceně), n cílů; cíle s klíčem ve skip (🙈 Nezajímá mě) se do n nepočítají.
   * rank = doporučené pořadí (Rank.radar v rank.js): { pick(nabídky cíle) → nabídka, order([{ g, t }]) → pořadí } místo
   * nejlevnější letenky a pořadí podle ceny.
   */
  function radarPick(groups, lw = null, n = 12, skip = null, rank = null) {
    // 🙈 cíle (skip = klíče cílů) zůstanou na svém místě, místo nich se vezme další nejlevnější – radar je schová až při
    // vykreslení (radarShown), takže cíl vrácený z 🙈 se ukáže hned, bez nového hledání
    const take = ps => { const out = []; let k = 0; for (const p of ps) { if (k >= n) break; out.push(p); if (!(skip && p.g.dest && skip.has(p.g.dest.key))) k++; } return out; };
    const gs = (groups || []).filter(Boolean);
    if (!lw && !rank) return take(gs.filter(g => g.best).map(g => ({ g, t: g.best })));
    // server už ranní odlety v předvečer vyřadil (depAfter) – tady jen pojistka
    const ok = t => t && t.out && (!lw || t.out.date >= lw.start || !t.out.hasTime || String(t.out.dep || '').slice(11, 16) >= LW_DEP);
    const out = [];
    for (const g of gs) {
      const ts = [g.best, ...(g.options || [])].filter(ok);
      const t = rank ? rank.pick(ts) : ts.sort((a, b) => a.perPersonCzk - b.perPersonCzk)[0];
      if (t) out.push({ g, t });
    }
    return take(rank ? rank.order(out) : out.sort((a, b) => a.t.perPersonCzk - b.t.perPersonCzk));
  }
  // odlet v předvečer prodlouženého víkendu nejdřív v (po práci)
  const LW_DEP = '16:00';
  /**
   * Výsledek hledání radaru (radar: true): server posílá jen to, co radar čte (search.js radarResult), a nejlevnější
   * nabídku cíle jen jednou – best = první z options. Jména aerolinek posílá jednou (airlines: kód → jméno), lety jen
   * kód – carrierName se jim tu doplní (let s vlastním jménem nebo carrierName: null ho nechá). Výsledek bez zmenšení
   * (starší server) zůstane, jak je. → res
   */
  function radarRes(res) {
    const names = res && res.airlines && typeof res.airlines === 'object' ? res.airlines : null;
    const named = l => { if (l && l.carrier && l.carrierName === undefined && typeof names[l.carrier] === 'string') l.carrierName = names[l.carrier]; };
    for (const g of (res && res.groups) || []) {
      if (!g) continue;
      if (names && Array.isArray(g.options)) for (const t of g.options) if (t) { named(t.out); named(t.back); }
      if (!g.best && Array.isArray(g.options)) g.best = g.options[0];
    }
    return res;
  }
  /**
   * Dopravce, přestupy a čas nálezu ceny na kartu radaru (pro tabulku ceníku) – jen co zdroj opravdu dává, jinak pole
   * chybí (starší uložené karty je nemají vůbec): cr = jméno aerolinky (tam + zpět, když jiná), st = nejvíc přestupů
   * na jedné cestě (0 = tam i zpět přímý), fa = kdy zdroj cenu našel (ms; Ryanair priceUpdated, u obou letů – starší).
   * Aviasales u přestupů 0 hlásí i „neví“ (transfers chybí) – jako ve výpisu se z něj „přímý“ nedělá. → { cr?, st?, fa? }
   */
  function radarFacts(t) {
    const legs = [t && t.out, t && t.back].filter(Boolean), x = {};
    const who = [...new Set(legs.map(l => l.carrierName || l.carrier || '').filter(Boolean))].join(' + ');
    if (who) x.cr = who.slice(0, 60);
    const st = legs.map(l => (Number.isInteger(l.stops) && l.stops >= 0 && !(l.provider === 'travelpayouts' && !l.stops) ? l.stops : null));
    const most = Math.max(0, ...st.filter(n => n != null));
    if (legs.length && (most > 0 || st.every(n => n != null))) x.st = most;
    const fa = legs.map(l => (typeof l.foundAt === 'number' ? l.foundAt : l.foundAt ? Date.parse(l.foundAt) : NaN));
    if (legs.length && fa.every(n => n > 0)) x.fa = Math.min(...fa);
    return x;
  }
  /**
   * Kdy byla cena karty radaru nalezena (ms): fa od zdroje, jinak u živé ceny čas hledání radaru (at uloženého
   * výsledku); orientační cena z mezipaměti (Aviasales) bez fa → null, její stáří neznáme.
   */
  const radarFoundAt = (x, at) => (x && x.fa > 0 ? x.fa : !x || x.oc || x.prov === 'travelpayouts' ? null : at > 0 ? at : null);
  /**
   * Letiště na kartě radaru: „BRQ → WAW“; nejlevnější cesta z Kamkoliv se může vracet jinam (bf/bt = let zpět, jen když
   * nejde z cíle do místa odletu) – „JCL → POZ ↩ PED“, zpět z jiného letiště v cíli „BRQ → WAW ↩ WMI → BRQ“ (návrat
   * nerozdělitelně – na úzké kartě se zalomí před ↩).
   */
  const radarRoute = x => `${x.from} → ${x.to}${x.bt ? ` ↩\u00a0${x.bf && x.bf !== x.to ? `${x.bf}\u00a0→\u00a0` : ''}${x.bt}` : ''}`;
  /**
   * Plánovač: místo k názvu cíle („Lisabon“) z našeptávače (items z /api/places) – jen přesná shoda názvu. Metropole
   * (Londýn, Barcelona) vyhrává nad stejnojmennými letišti jinde; jinak velká letiště (big), a jen když všechna leží
   * v jedné zemi (Birmingham je v Anglii i v USA → nic). Víc zemí: rozhodne letiště s aspoň milionem cestujících, aspoň
   * 4× větší (size) než každé stejnojmenné jinde (Petrohrad LED × St. Petersburg na Floridě) – jen podle skutečných
   * počtů (bez údaje: velké 2 mil., jinak nic nehádat) a jen proti letištím, ne proti městům z geokódování.
   * → položka našeptávače ({ id, cc, label, flag }) nebo null.
   */
  function placeGuess(items, name) {
    const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
    const n = norm(name);
    if (!n) return null;
    const hits = (items || []).filter(s => s && s.cc && /^(ap|metro|geo):/.test(s.id || '') && norm(s.label) === n);
    const metro = hits.find(s => /^metro:/.test(s.id)), big = hits.filter(s => s.big);
    let pool = metro ? [metro] : big.length ? big : hits;
    const sz = s => s.size ?? (s.big ? 2000 : null);
    const top = hits.filter(s => /^ap:/.test(s.id) && s.size != null).sort((a, b) => b.size - a.size)[0];
    if (!metro && new Set(pool.map(s => s.cc)).size > 1 && top && top.size >= 1000
      && hits.every(s => s.cc === top.cc || (/^ap:/.test(s.id) && sz(s) != null && sz(s) * 4 <= top.size))) pool = [top];
    if (!pool.length || new Set(pool.map(s => s.cc)).size !== 1) return null;
    return metro || pool.find(s => /^ap:/.test(s.id)) || pool[0];
  }
  /* ---------- živé ověření cen z mezipaměti (Aviasales) ---------- */
  /** Cesta s cenou z mezipaměti (tam nebo zpět – Travelpayouts, až 48 h stará)? */
  const isCached = t => Boolean(t && t.out && (t.out.live === false || (t.back && t.back.live === false)));
  /** Klíč živého ověření: letiště, dny a počet cestujících (jako dotaz /api/verify). */
  const liveKey = (t, adults) => [t.out.from, t.out.to, t.out.date, t.back ? `${t.back.from}>${t.back.to}@${t.back.date}` : '', adults].join('|');
  /**
   * Verdikt živého ověření ceny letenky cachedCzk (na osobu) z nabídek /api/verify (items[].flightCzk): o víc než 10 %
   * dráž → dearer, jinak ok (stejné pravidlo jako průvodce cestou); bez nabídek none, s chybou err. → { st, min }
   */
  function liveVerdict(cachedCzk, items, error = null) {
    const prices = (Array.isArray(items) ? items : []).map(x => +(x && x.flightCzk)).filter(x => x > 0);
    if (!prices.length) return { st: error ? 'err' : 'none', min: null };
    const min = Math.min(...prices);
    return { st: min > cachedCzk * 1.1 ? 'dearer' : 'ok', min };
  }
  /** Které nabídky ověřit automaticky: první nabídka (vis[0]) z prvních rows skupin s cenou z mezipaměti, nejvýš max. */
  function livePick(groups, { rows = 10, max = 3, adults = 1, done = () => false } = {}) {
    const out = [];
    for (const g of (groups || []).slice(0, rows)) {
      const t = g && g.vis && g.vis[0];
      if (!t || !isCached(t) || done(liveKey(t, adults))) continue;
      out.push(t);
      if (out.length >= max) break;
    }
    return out;
  }
  /** Nejbližších n prodloužených víkendů od data from (do horizon dní) – na výběr v radaru. */
  function longWeekends(from, n = 3, horizon = 200) {
    const out = [], last = addDays(from, horizon);
    for (let d = from; out.length < n && d <= last;) {
      const lw = longWeekend(d, diffDays(d, last));
      if (!lw) break;
      out.push(lw);
      d = addDays(lw.end, 1);
    }
    return out;
  }
  /** Prodloužené víkendy na výběr ke dni today – radar i formulář (Délka pobytu → 🎉 Svátky): nejbližší tři, začátek aspoň za 2 dny. */
  const holidayList = today => longWeekends(addDays(today, 2));
  /**
   * Termín prodlouženého víkendu lw pro hledání ke dni today (karta radaru i předvolba 🎉 Svátky ve formuláři):
   * odlet večer před prvním volným dnem (od 16:00) nebo ráno první volný den, návrat poslední volný den (jinak by odlet
   * ráno s nejvíc nocemi vracel až v pracovní den) → { dFrom, dTo, nMin, nMax, outDays, backDays, depAfter | null }.
   */
  function holidayDates(lw, today) {
    const dFrom = [addDays(today, 1), addDays(lw.start, -1)].sort()[1], dTo = lw.start;
    const dow = d => new Date(d + 'T12:00:00Z').getUTCDay();
    return {
      dFrom, dTo, nMin: Math.max(1, lw.nights), nMax: diffDays(dFrom, lw.end), outDays: [...new Set([dow(dFrom), dow(dTo)])], backDays: [dow(lw.end)],
      // v předvečer jen odlety po práci – server je vyřadí hned (stejné výsledky v radaru i ve formuláři)
      depAfter: dFrom < lw.start ? { date: dFrom, time: LW_DEP } : null,
    };
  }
  /**
   * Rychlé volby termínu ve výběru Kdy (datepick.js, Flexibilně): odlet kdykoliv od dneška + from do dneška + to.
   * 2m = výchozí termín formuláře (Flights defaultForm), proto ho hlavička Přehledu kóduje jako ''.
   */
  const WHEN_PRESETS = {
    '2w': { label: 'Příští 2 týdny', from: 1, to: 14 },
    '2m': { label: 'Příští 2 měsíce', from: 7, to: 60 },
    '3m': { label: 'Příští 3 měsíce', from: 7, to: 90 },
  };
  // ne 2027-02-30 ani 2027-13-01 (neplatné datum → NaN, toISOString by vyhodil chybu)
  const realDay = d => /^\d{4}-\d{2}-\d{2}$/.test(d) && Number.isFinite(ms(d)) && new Date(ms(d)).toISOString().slice(0, 10) === d;
  /**
   * Hodnota pole Kdy v hlavičce Přehledu (tlačítko #heroWhen, kód z DatePick.code) ke dni today → termín pro hledání:
   * '' = výchozí termín → {}; rychlá volba '2w' | '2m' | '3m' → { dateMode: 'flex', dFrom, dTo }; měsíc 'YYYY-MM' → stejný
   * rozsah jako ✈️ Najít lety v Doporučení (Recs.monthRange, recFly); přesná data 'YYYY-MM-DD[-YYYY-MM-DD][~N]' (formát jako
   * #hledat=, ~N = okolní dny ± N) → { dateMode: 'exact', trip, xOut, xBack, xFlex } – u jen tam xBack = odlet + 7, ať
   * pozdější přepnutí na Tam i zpět nedá návrat před odletem. Měsíc, ze kterého zbývá míň než 3 dny, měsíc mimo nejbližší
   * rok i přesná data mimo meze serveru (odlet dnes až +359, pobyt nejvýš 45 nocí) → {} (výchozí termín).
   */
  function heroWhen(value, today) {
    const v = String(value || ''), p = Object.hasOwn(WHEN_PRESETS, v) && WHEN_PRESETS[v];
    if (p) return { dateMode: 'flex', dFrom: addDays(today, p.from), dTo: addDays(today, p.to) };
    const m = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(v);
    if (m) {
      const r = window.Recs ? window.Recs.monthRange(+m[2], today) : null;
      return r && r.dTo.slice(0, 7) === v ? { dateMode: 'flex', dFrom: r.dFrom, dTo: r.dTo } : {};
    }
    const x = /^(\d{4}-\d{2}-\d{2})(?:-(\d{4}-\d{2}-\d{2}))?(?:~([0-3]))?$/.exec(v);
    const [, out, back] = x || [];
    if (!x || !realDay(out) || out < today || out > addDays(today, 359)) return {};
    if (back && (!realDay(back) || back < out || diffDays(out, back) > 45)) return {};
    return { dateMode: 'exact', trip: back ? 'return' : 'oneway', xOut: out, xBack: back || addDays(out, 7), xFlex: +(x[3] || 0) };
  }
  /**
   * Odkaz /#hledat=[ODKUD]-[KAM][-KDY] (budoucí veřejné stránky zemí a měsíců) ke dni today → { from, to, dates } | null.
   * from = IATA nebo '' (odkud z minulého hledání / domova), to = IATA, ISO2 země nebo '' (Kamkoliv), dates = volby
   * pro Flights.searchTo: přesné { xOut[, xBack] }, měsíc MM → { dFrom, dTo } (nejbližší takový, Recs.monthRange),
   * nebo {}. Gramatika striktní (jen velká písmena a číslice) – cokoli jiného → null. Termín mimo meze serveru se
   * zahodí jako v searchTo: odlet ode dneška nejvýš +359 dní, návrat nejvýš 45 nocí (jinak jen tam).
   * Odkaz jen vyplní formulář – hledání (drahé /api/search) z něj nikdy nespustí ani robot, který spouští JS.
   */
  function hledatFromHash(hash, today) {
    const m = /^#hledat=([A-Z]{3})?-([A-Z]{2,3})?(?:-(\d{2}|\d{4}-\d{2}-\d{2}(?:-\d{4}-\d{2}-\d{2})?))?$/.exec(String(hash || ''));
    if (!m) return null;
    const w = m[3] || '';
    let dates = {};
    if (w.length === 2) {
      const mm = +w;
      if (mm < 1 || mm > 12) return null;
      const r = window.Recs ? window.Recs.monthRange(mm, today) : null; // z měsíce zbývají < 3 dny → výchozí termín
      if (r) dates = { dFrom: r.dFrom, dTo: r.dTo };
    } else if (w) {
      const x = w.slice(0, 10), y = w.slice(11);
      if (!realDay(x) || (y && !realDay(y))) return null;
      // (359: server v UTC má po půlnoci našeho času ještě včerejšek – viz searchTo)
      if (x >= today && x <= addDays(today, 359)) dates = y && y >= x && diffDays(x, y) <= 45 ? { xOut: x, xBack: y } : { xOut: x };
    }
    return { from: m[1] || '', to: m[2] || '', dates };
  }
  /** Prodloužený víkend, jehož termín (dFrom, dTo) formulář f ke dni today má → lw ze seznamu, nebo null (termín upravený). */
  function holidayOf(f, today) {
    return (f && holidayList(today).find(lw => { const h = holidayDates(lw, today); return f.dFrom === h.dFrom && f.dTo === h.dTo; })) || null;
  }
  /** „14.–17. 11.“, „24.–27. 12.“, „31. 12.–3. 1.“ – rozsah dnů na čip (měsíc jen jednou, když je stejný). */
  const dmRange = (a, b) => (a.slice(0, 7) === b.slice(0, 7) ? `${+a.slice(8, 10)}.–${dm(b)}` : `${dm(a)}–${dm(b)}`);
  const DOW_LC = ['ne', 'po', 'út', 'st', 'čt', 'pá', 'so'];
  const dowSet = days => [...new Set((Array.isArray(days) ? days : []).filter(d => Number.isInteger(d) && d >= 0 && d <= 6))];
  /**
   * Dny v týdnu do textu jako jinde v aplikaci (malá zkratka jako u data „pá 21. 11.“), od pondělí: [5, 6] → „pá nebo so“,
   * [4, 5, 6] → „čt, pá nebo so“, [0] → „ne“. Dny odletu jsou možnosti, ne výčet – proto „nebo“ (dřív „Pá,So“).
   * from = den, od kterého se týden počítá (0 = ne … 6 = so; dny návratu po odletu – dowBits).
   */
  function dowList(days, from = 1) {
    const ds = dowSet(days).sort((a, b) => ((a - from + 7) % 7) - ((b - from + 7) % 7)).map(d => DOW_LC[d]);
    return ds.length > 1 ? `${ds.slice(0, -1).join(', ')} nebo ${ds[ds.length - 1]}` : ds.join('');
  }
  /** První den bloku dnů v týdnu (den za nejdelší mezerou): [4, 5, 6] → 4, [0, 1] → 0 (ne + po přes konec týdne), [] → null. */
  function dowStart(days) {
    const b = dowSet(days).sort((x, y) => x - y);
    let first = b.length ? b[0] : null, gap = 0;
    b.forEach((d, i) => { const g = (d - b[(i + b.length - 1) % b.length] + 7) % 7 || 7; if (g > gap) { gap = g; first = d; } });
    return first;
  }
  /**
   * Odkud počítat týden u dnů návratu: návrat je po odletu – od dne za prvním dnem odletu (čt–so a návrat ne, po →
   * „ne nebo po“, ne „po nebo ne“; odlet pá a návrat pá nebo ne → „ne nebo pá“); bez dnů odletu od začátku bloku dnů
   * návratu (ne + po přes konec týdne).
   */
  function backFrom(outDays, backDays) {
    const o = dowStart(outDays);
    if (o != null) return (o + 1) % 7;
    const b = dowStart(backDays);
    return b == null ? 1 : b;
  }
  /**
   * Dny v týdnu do shrnutí „Cestující, zavazadla a další“ v Letech (formulář f): ['odlet čt, pá nebo so', 'návrat ne nebo po']. Jen kde
   * je hledání použije (jako dotaz na server): přesná data a cesta přes víc měst dny nemají, dny návratu jen zpáteční let.
   */
  function dowBits(f) {
    if (!f || f.trip === 'multi' || f.dateMode === 'exact') return [];
    const out = dowList(f.outDays), back = f.trip === 'return' ? dowList(f.backDays, backFrom(f.outDays, f.backDays)) : '';
    return [out && 'odlet ' + out, back && 'návrat ' + back].filter(Boolean);
  }
  /** Řádek pod čipy svátků: „Odlet pá 13. 11. od 16:00 nebo so 14. 11. · návrat út 17. 11. · s volnem po 16. 11.“ */
  function holidayHint(lw, today) {
    if (!lw) return '';
    const h = holidayDates(lw, today), d = x => `${DOW_LC[new Date(x + 'T12:00:00Z').getUTCDay()]} ${dm(x)}`;
    const out = h.depAfter ? `${d(h.dFrom)} od ${h.depAfter.time} nebo ${d(h.dTo)}` : d(h.dTo);
    return `Odlet ${out} · návrat ${d(lw.end)}${lw.bridge ? ` · s volnem ${d(lw.bridge)}` : ''}`;
  }
  /* ---------- dny dovolené: volno = víkendy a svátky ČR (státní i ostatní) ---------- */
  const holCache = new Map();
  const holOf = y => holCache.get(y) || holCache.set(y, czHolidays(y)).get(y);
  const dowOf = d => new Date(d + 'T12:00:00Z').getUTCDay();
  const isFree = d => { const w = dowOf(d); return w === 0 || w === 6 || holOf(+d.slice(0, 4)).has(d); };
  // převod tam a zpět: samotný tvar propustí i 2026-02-31
  const isYmd = d => { if (typeof d !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(d)) return false; const x = new Date(d + 'T00:00:00Z'); return !isNaN(x) && x.toISOString().slice(0, 10) === d; };
  /**
   * Dny dovolené na cestu out → back (lety { date, hasTime, dep, arr }): pracovní dny (po–pá mimo svátky) od dne
   * odletu do dne návratu včetně. Odlet v pracovní den od after (16:00) je po práci, bez času odletu se den počítá celý.
   * Přílet zpět až další den: od 5:00 je posledním dnem den příletu (dálkový let), noční přílet do 4:59 ne (ráno do práce).
   * → { n, days, holidays: [{ date, name }] (svátky v pracovní dny cesty), freeOut, outUnknown }; jen tam, nesmysl
   * nebo přes 60 dní → null.
   */
  function leaveDays(out, back, { after = LW_DEP } = {}) {
    if (!out || !back || !isYmd(out.date) || !isYmd(back.date) || back.date < out.date) return null;
    const arr = String(back.arr || ''), ad = arr.slice(0, 10);
    let last = back.date;
    if (arr.length >= 16 && isYmd(ad) && ad > back.date) last = arr.slice(11, 16) >= '05:00' ? ad : [back.date, addDays(ad, -1)].sort()[1];
    if (diffDays(out.date, last) > 60) return null;
    const r = { n: 0, days: [], holidays: [], freeOut: false, outUnknown: false };
    for (let d = out.date; d <= last; d = addDays(d, 1)) {
      const w = dowOf(d), h = holOf(+d.slice(0, 4)).get(d);
      if (w === 0 || w === 6) continue;
      if (h) { r.holidays.push({ date: d, name: h }); continue; }
      if (d === out.date) {
        if (out.hasTime && hhmm(out) >= after) { r.freeOut = true; continue; }
        if (!out.hasTime) r.outUnknown = true;
      }
      r.days.push(d);
    }
    r.n = r.days.length;
    return r;
  }
  /** Dny dovolené na štítek: „2 dny dovolené“ / „bez dovolené“ (štítky bez emoji – nález U21) a do title které dny, který svátek pomáhá a proč. */
  function leaveTxt(x) {
    const n = x.n, d = s => `${DOW_LC[dowOf(s)]} ${dm(s)}`, hs = x.holidays || [];
    return {
      text: n === 0 ? 'bez dovolené' : `${n} ${n === 1 ? 'den' : n <= 4 ? 'dny' : 'dní'} dovolené`,
      title: (n ? `Dny dovolené: ${x.days.map(d).join(', ')}` : 'Bez dovolené: celá cesta vychází na volné dny')
        + (hs.length ? ` · ${hs.length === 1 ? 'pomáhá svátek' : 'pomáhají svátky'} ${hs.map(h => `${d(h.date)} (${h.name})`).join(', ')}` : '')
        + (x.freeOut ? ` · odlet v pracovní den od ${LW_DEP} počítám jako po práci` : '')
        + (x.outUnknown ? ' · čas odletu neznám – počítám celý den' : '')
        + ' · volno = víkendy a svátky ČR',
    };
  }
  /* ---------- 📅 termín letu v kalendáři (karta nabídky, náhled cíle) ---------- */
  const SPAN_DOW = ['Po', 'Út', 'St', 'Čt', 'Pá', 'So', 'Ne'];
  /** Den příletu letu l, když je pozdější než den odletu (noční / dálkový let), jinak null. */
  const arrDay = l => { const a = String((l && l.arr) || '').slice(0, 10); return l && l.hasTime && isYmd(a) && a > l.date ? a : null; };
  const hmOf = s => { const v = String(s || '').slice(11, 16); return /^\d\d:\d\d$/.test(v) ? v : ''; };
  /**
   * Kalendář jedné nabídky: lety out (a back) { date, dep, arr, hasTime } → měsíce k nakreslení a souhrn termínu.
   * Měsíce od odletu po poslední den cesty (přílet zpět, když je až další den); přes víc než dva měsíce jen první
   * a poslední (gap: true – mezi nimi se nic nekreslí). Buňka { date, d, role: 'out' | 'back' | 'both' (tam i zpět týž den) | 'night' | null
   * (night = dny mezi odletem a návratem; jen tam: jen den odletu), arr: 'out' | 'back' | null (přílet až další den –
   * noční let), wknd, hol (název českého svátku), today, past }. Měsíc { key: 'YYYY-MM', y, m, name, lead (prázdných
   * buněk před 1. dnem – týden od pondělí), cells }.
   * Souhrn { out, back, nights (opts.nights z nabídky, jinak dny mezi odletem a návratem), days (dny na cestě od
   * odletu po přílet zpět), leave (leaveDays), holidays: [{ date, name, inTrip }] (svátky ČR v nakreslených měsících,
   * inTrip = v termínu cesty, i o víkendu), times:
   * { outDep, outArr, backDep, backArr } ('HH:MM' nebo '') } · neplatný odlet → null.
   */
  function spanCal(out, back = null, { today = '', nights = null } = {}) {
    if (!out || !isYmd(out.date)) return null;
    const b = back && isYmd(back.date) && back.date >= out.date ? back : null;
    const oa = arrDay(out), ba = b ? arrDay(b) : null;
    const last = [out.date, oa, b && b.date, ba].filter(Boolean).sort().pop();
    const mk = d => d.slice(0, 7);
    const keys = [];
    for (let k = mk(out.date); k <= mk(last);) {
      keys.push(k);
      const [y, m] = k.split('-').map(Number);
      k = m === 12 ? `${y + 1}-01` : `${y}-${pad(m + 1)}`;
    }
    const gap = keys.length > 2;
    const show = gap ? [keys[0], keys[keys.length - 1]] : keys;
    const hols = [];
    const months = show.map(key => {
      const [y, m] = key.split('-').map(Number), n = new Date(Date.UTC(y, m, 0)).getUTCDate();
      const cells = [];
      for (let i = 1; i <= n; i++) {
        const date = `${key}-${pad(i)}`, w = dowOf(date), hol = holOf(y).get(date) || '';
        const role = date === out.date ? (b && b.date === out.date ? 'both' : 'out') : b && date === b.date ? 'back' : b && date > out.date && date < b.date ? 'night' : null;
        const arr = oa && date === oa ? 'out' : ba && date === ba ? 'back' : null;
        if (hol) hols.push({ date, name: hol, inTrip: date >= out.date && date <= last });
        cells.push({ date, d: i, role, arr, wknd: w === 0 || w === 6, hol, today: date === today, past: Boolean(today) && date < today });
      }
      return { key, y, m, name: MONTHS[m - 1], lead: (dowOf(`${key}-01`) + 6) % 7, cells };
    });
    return {
      out: out.date, back: b ? b.date : null, gap, months,
      nights: b ? (Number.isFinite(nights) ? nights : diffDays(out.date, b.date)) : null,
      days: diffDays(out.date, last) + 1,
      leave: b ? leaveDays(out, b) : null,
      holidays: hols,
      times: { outDep: out.hasTime ? hmOf(out.dep) : '', outArr: out.hasTime ? hmOf(out.arr) : '', backDep: b && b.hasTime ? hmOf(b.dep) : '', backArr: b && b.hasTime ? hmOf(b.arr) : '' },
    };
  }

  /**
   * Kdy si vzít dovolenou: nejdelší volna kolem státních svátků v příštích horizon dnech (začátek aspoň za 2 dny) za nejvýš
   * maxLeave dní dovolené – i se svátkem ve středu, který longWeekend přeskakuje. Okno = minLen–maxLen dní v řadě
   * s aspoň jedním svátkem v pracovní den, před ním i za ním pracovní den (víc volna připojit nejde). Výběr: víc dní,
   * méně dovolené, návrat v sobotu nebo v neděli, dřívější začátek; okna, která se překrývají s už vybraným, vypadnou.
   * → [{ start, end, nights, days, leave, holidays, name, bridge: null }] podle začátku (jako lw – holidayDates z něj udělá termín).
   */
  function leaveWindows(today, { maxLeave = 2, horizon = 365, maxLen = 16, minLen = 3 } = {}) {
    const first = addDays(today, 2), last = addDays(today, horizon), all = [];
    for (let a = first; a <= last; a = addDays(a, 1)) {
      if (a > first && isFree(addDays(a, -1))) continue; // začátek uprostřed volna – delší okno začíná dřív
      const leave = [], hol = [];
      for (let b = a, len = 1; len <= maxLen && b <= last; b = addDays(b, 1), len++) {
        const w = dowOf(b), h = w > 0 && w < 6 ? holOf(+b.slice(0, 4)).get(b) : null;
        if (h) hol.push({ date: b, name: h });
        else if (w > 0 && w < 6) { leave.push(b); if (leave.length > maxLeave) break; }
        if (len >= minLen && hol.length && !isFree(addDays(b, 1))) all.push({ start: a, end: b, nights: len - 1, days: len, leave: leave.slice(), holidays: hol.slice() });
      }
    }
    const wkEnd = w => (dowOf(w.end) % 6 === 0 ? 1 : 0);
    all.sort((x, y) => y.days - x.days || x.leave.length - y.leave.length || wkEnd(y) - wkEnd(x) || (x.start < y.start ? -1 : 1));
    const pick = [];
    for (const w of all) if (!pick.some(p => w.start <= p.end && p.start <= w.end)) pick.push(w);
    return pick.sort((x, y) => (x.start < y.start ? -1 : 1)).map(w => ({ ...w, name: [...new Set(w.holidays.map(h => h.name))].join(', '), bridge: null }));
  }
  /**
   * Ceny prodloužených víkendů z uložených výsledků radaru – bez nového hledání. map = { [začátek víkendu]: záznam radaru
   * ({ key, at, items }) }, keyOf(lw) = klíč dotazu radaru pro ten víkend teď (jiný domov, okruh nebo počet lidí → nic).
   * Jen záznamy mladší než maxAge a karty s odletem od dneška → { [začátek]: { czk, at, partial } }.
   */
  function lwPrices(map, list, keyOf, now, today, maxAge = 12 * 36e5) {
    const out = {};
    for (const lw of list || []) {
      const e = map && map[lw.start];
      if (!e || typeof e.key !== 'string' || !Array.isArray(e.items) || !(now - e.at < maxAge) || !radarSame(e.key, keyOf(lw))) continue;
      const p = e.items.filter(x => x && x.d1 >= today && x.czk > 0).map(x => x.czk);
      if (p.length) out[lw.start] = { czk: Math.min(...p), at: e.at, partial: Boolean(e.partial) };
    }
    return out;
  }
  /** Uložené výsledky radaru po víkendech: záznam entry víkendu start, z ostatních jen víkendy ze seznamu list (minulé zmizí). */
  function lwKeep(map, list, start, entry) {
    const keep = new Set((list || []).map(x => x.start)), out = {};
    if (map && typeof map === 'object' && !Array.isArray(map)) for (const k of Object.keys(map)) if (keep.has(k) && map[k] && typeof map[k].key === 'string') out[k] = map[k];
    out[start] = entry;
    return out;
  }
  /**
   * Radar v režimu mode ('all' | 'weekend' | 'holiday', jiný → 'all') z domova home ({ from: [{ id, label }], radius,
   * adults – počet cestujících, výchozí 1, own – 🏠 vlastní ceny na letiště { IATA: Kč } → accessOverride) ke dni today:
   * { mode, payload (hledání), form (formulář po kliknutí na kartu – stejné podmínky, ukáže všechny termíny), sub, empty }.
   */
  function radarQuery(mode, home, today, pick = null) {
    const m = RADAR[mode] ? mode : 'all', radiusKm = home.radius ?? 200;
    // cena za osobu pro tolik lidí, kolik jich bývá ve formuláři – jinak by proklik z karty (2 os.) ukázal jinou cenu
    const adults = Math.min(9, Math.max(1, Math.round(+home.adults) || 1));
    let r = RADAR[m], dateFrom = addDays(today, 3), dateTo = addDays(today, 45), when = 'příštích 6\u00a0týdnů', lw = null;
    if (m === 'holiday') {
      // odlet večer před prvním volným dnem nebo ráno, návrat poslední volný den
      // vybraný víkend (pick = jeho začátek), jinak nejbližší
      const lws = holidayList(today);
      lw = lws.find(x => x.start === pick) || lws[0] || null;
      if (lw) lw = { ...lw, all: lws };
      if (!lw) return { mode: m, none: true, sub: `· ${home.from.map(x => x.label).join(', ')} +${radiusKm} km · prodloužené víkendy`, empty: 'V příštích 5 měsících není prodloužený víkend kolem svátku – zkus Kdykoliv nebo Víkendy.' };
      const h = holidayDates(lw, today);
      dateFrom = h.dFrom; dateTo = h.dTo;
      r = { ...r, nMin: h.nMin, nMax: h.nMax, out: h.outDays, back: h.backDays, ...(h.depAfter ? { depAfter: h.depAfter } : {}) };
      when = `prodloužený víkend ${dm(lw.start)}–${dm(lw.end)} (${lw.name}${lw.bridge ? `, s volnem ${dm(lw.bridge)}` : ''})`;
    }
    return {
      mode: m,
      ...(lw ? { lw } : {}),
      payload: {
        from: home.from.map(x => x.id), radiusKm, to: [], dateFrom, dateTo, trip: 'return', nightsMin: r.nMin, nightsMax: r.nMax,
        ...(r.out.length ? { outDays: r.out, backDays: r.back } : {}), ...(r.depAfter ? { depAfter: r.depAfter } : {}), adults, kmRate: 1, groundMode: 'transit', arrival: true,
        ...(ownClean(home.own) ? { accessOverride: ownClean(home.own) } : {}),
      },
      // formulář po kliknutí na kartu: tvar cesty z radaru, počet lidí a ostatní nastavení zůstanou uživatele
      form: { radius: radiusKm, dFrom: dateFrom, dTo: dateTo, nMin: r.nMin, nMax: r.nMax, outDays: r.out, backDays: r.back, ...(r.depAfter ? { depAfter: r.depAfter } : {}), len: m === 'holiday' ? 'holiday' : 'custom', dateMode: 'flex', trip: 'return', maxPrice: '' },
      sub: `· ${home.from.map(x => x.label).join(', ')} +${radiusKm} km · ${m === 'holiday' ? when : `${r.what} · ${when}`}`,
      empty: r.empty,
    };
  }

  /**
   * Starší uložený výsledek radaru k okamžitému zobrazení, než doběhne nové hledání (po uspání serveru to trvá i přes
   * minutu): jen stejný dotaz (domov, okruh, režim – data rozsahu se den ode dne posouvají) a bez karet s odletem
   * před dneškem. entry = { key, at, items: [{ d1, … }] }, key = dotaz teď (JSON) → { ...entry, items } nebo null.
   */
  function radarStale(entry, key, today) {
    if (!entry || typeof entry.key !== 'string' || !Array.isArray(entry.items) || !radarSame(entry.key, key)) return null;
    const items = entry.items.filter(x => x && typeof x.d1 === 'string' && x.d1 >= today);
    return items.length ? { ...entry, items } : null;
  }
  /**
   * Stejný dotaz radaru (JSON) až na rozsah dat, který se den ode dne posouvá, a 🏠 vlastní ceny na letiště
   * (accessOverride – nastavení celého zařízení, i letišť daleko mimo okruh radaru; změnu cen letišť radaru hlídá
   * otisk own v uloženém výsledku, radarOwnOk).
   */
  function radarSame(a, b) {
    const strip = k => { try { const { dateFrom, dateTo, accessOverride, ...rest } = JSON.parse(k); return JSON.stringify(rest); } catch (e) { return null; } };
    const x = strip(a);
    return Boolean(x) && x === strip(b);
  }
  /**
   * Co se na radaru změnilo od minula (náhrada upozornění – vidět při každém otevření): u karty dřívější cena téhož cíle
   * (was = { czk, at }, jen při změně aspoň o 3 % a 30 Kč) a „nové“ (newAt) u cíle, který v minulém výsledku stejného
   * dotazu nebyl. Nezměněná cena si značku z minula nechá (was 3 dny, nové 1 den) – nezmizí při obnovení za půl hodiny.
   * prev = minulý uložený výsledek ({ key, at, items }) nebo null, key = dotaz teď → nové pole karet.
   * Minule = jen karty, které radar ukazoval (radarShown: bez 🙈 – mute = seznam, prvních 12 z uložené rezervy):
   * cíl, který byl minule uložený, ale neukázaný (13.–20.), je „nové“, ne „↓“ od ceny, kterou uživatel neviděl.
   */
  // own = otisk 🏠 vlastních cen nového výsledku (ownPrint): jiný než minule → ceny se posunuly změnou vlastní ceny na
  // letiště, ne letenek – bez značek (žádné falešné „↓“)
  function radarDiff(prev, items, key, now, mute = null, own) {
    if (!prev || !Array.isArray(prev.items) || typeof prev.key !== 'string' || !radarSame(prev.key, key)) return items;
    if (own != null && String(prev.own || '') !== String(own)) return items;
    const old = new Map(radarShown(prev.items, mute).map(s => s.x).filter(x => x.id).map(x => [x.id, x])), skip = destKeys(mute);
    return items.map(x => {
      const o = old.get(x.id), y = { ...x };
      // 🙈 cíl bez „nové“ – neukazuje se a po vrácení z 🙈 se vrátí známé město, ne nové
      if (!o) return skip.has(destKeyOf(x.id)) ? y : { ...y, newAt: now };
      const moved = Math.abs(x.czk - o.czk) >= Math.max(30, o.czk * 0.03);
      // doporučené pořadí (rank.js) může u cíle vybrat jinou nabídku (jiný den, letiště – lepší časy) s dražší letenkou:
      // to není zdražení – bez značky „↑“ (levnější jiná nabídka je „↓“ dál, cíl opravdu zlevnil)
      const same = o.from === x.from && o.to === x.to && o.d1 === x.d1 && o.d2 === x.d2 && (o.bt || '') === (x.bt || '');
      // (značka „nové“ z minula ale zůstane – cíl je pořád nový, jen s jinou nabídkou)
      const other = moved && !same && x.czk > o.czk;
      if (moved && !other) y.was = { czk: o.czk, at: prev.at };
      else if (!moved && o.was && now - o.was.at < 3 * 864e5) y.was = o.was;
      if (o.newAt && now - o.newAt < 864e5) y.newAt = o.newAt;
      return y;
    });
  }

  /**
   * Nový uložený výsledek radaru. Při výpadku zdroje (partial) bez značek změn a se základem pro příští porovnání
   * z posledního úplného výsledku – jinak by vyšší ceny z výpadku příště ukázaly falešné „↓“ a vrácené cíle „nové“.
   * mute = 🙈 seznam (radarDiff porovnává jen s kartami, které radar ukazoval).
   */
  // own = otisk 🏠 vlastních cen výsledku (ownPrint), ap = jeho letiště (res.origins) – radarOwnOk podle nich pozná,
  // jestli uložené ceny platí i s dnešními vlastními cenami; apc = města těch letišť {PRG: 'Praha'} (web, app.js webAirports)
  function radarEntry(prev, items, key, at, { demo = false, partial = false, mute = null, own, ap, apc } = {}) {
    const base = prev && prev.partial ? prev.base || null : prev || null;
    const extra = { ...(own != null ? { own: String(own) } : {}), ...(Array.isArray(ap) ? { ap: ap.slice(0, 40) } : {}), ...(apc ? { apc } : {}) };
    if (partial) return { key, at, demo, items, partial: true, ...extra, base: base && radarSame(base.key, key) ? { key: base.key, at: base.at, items: base.items, ...(base.own != null ? { own: base.own } : {}) } : null };
    return { key, at, demo, items: radarDiff(base, items, key, at, mute, own), ...extra };
  }
  /**
   * Platí uložený výsledek radaru i s dnešními 🏠 vlastními cenami na letiště? Jen podle letišť toho výsledku (ap) –
   * cena zadaná u letiště mimo okruh radaru (MUC z Brna) radar nezahodí. Starší výsledek bez ap: ano, když vlastní
   * ceny nemá ani teď (jinak se hledá znovu, staré karty zůstanou vidět).
   */
  function radarOwnOk(entry, own) {
    if (!entry) return false;
    if (!Array.isArray(entry.ap)) return !ownClean(own) && !entry.own;
    return String(entry.own || '') === ownPrintFor(own, entry.ap);
  }

  /* ---------- řazení „cena + délka cesty“ ---------- */
  /**
   * Délka letu v minutách pro řazení: známá (durationMin / odhad estMin), jinak opatrný odhad ze vzdálenosti – 750 km/h,
   * půl hodiny navíc a u přestupu 6 h na každý: přestup bez známých časů bývá dlouhý (Air Arabia přes Šardžá) a nabídka
   * s nejistou délkou nemá předběhnout skoro stejně drahou se známým přestupem (živě Bangkok: 11 419 Kč bez délky
   * vs. 11 871 Kč se 14 h 40 – při 4 h na přestup vyhrála ta nejistá o 7 Kč).
   */
  function tripMinutes(l, km) {
    const m = legMinutes(l);
    if (m) return m;
    return Math.round((Number(km) || 1000) / 750 * 60 + 30 + (l && l.stops ? l.stops * 360 : 0));
  }
  /**
   * Klíč řazení: cena na osobu i s odhadem dopravy na letiště a do města (tripCzk; starší nabídka bez něj jen
   * perPersonCzk) + 250 Kč za každou hodinu cesty tam i zpět (čas v letadle a na přestupech) i cesty na letiště
   * a z něj domů (accessMin).
   */
  const fastKey = (t, perHour = 250, accessMin = 0) => (t.tripCzk ?? t.perPersonCzk) + ((tripMinutes(t.out, t.distanceKm) + (t.back ? tripMinutes(t.back, t.distanceKm) : 0) + (Number(accessMin) || 0)) / 60) * perHour;

  /* ---------- mřížka termínů: den odletu × počet nocí (kalendář u flexibilního termínu) ---------- */
  // zpět týž den (sloupec 0 nocí) jako ve výběru data, ne „0 nocí“
  const nightsTxt = n => (n === 0 ? 'týž den' : `${n} ${n === 1 ? 'noc' : n >= 2 && n <= 4 ? 'noci' : 'nocí'}`);
  /**
   * Mřížka ze serveru (calendar.grid { nights: [od, do], cells: [[den odletu, noci, Kč/os.], …] }) pro tabulku; s trips
   * (filtry času a přestupů) z načtených nabídek, které jimi prošly – jen dny a noci mřížky serveru, gone = server cenu
   * měl, ale žádná nabídka neprošla. → { nights: [n…], rows: [{ date, min, cells: [{ n, cost, gone }] }], cells: [[den,
   * noci, Kč]…], best (gridSummary) }; stará odpověď bez mřížky → null.
   */
  function gridModel(grid, trips = null) {
    if (!grid || !Array.isArray(grid.cells) || !Array.isArray(grid.nights) || !grid.cells.length) return null;
    const nights = [];
    for (let n = +grid.nights[0]; n <= +grid.nights[1] && nights.length < 31; n++) nights.push(n);
    const srv = new Map(grid.cells.map(c => [c[0] + '|' + c[1], c[2]]));
    let val = srv;
    if (trips) {
      val = new Map();
      for (const t of trips) {
        if (!t || !t.back) continue;
        const k = t.out.date + '|' + diffDays(t.out.date, t.back.date), p = val.get(k);
        if (p == null || t.perPersonCzk < p) val.set(k, t.perPersonCzk);
      }
    }
    const rows = [...new Set(grid.cells.map(c => c[0]))].sort().map(date => {
      const cells = nights.map(n => { const k = date + '|' + n, c = val.get(k); return { n, cost: c == null ? null : Math.round(c), gone: c == null && Boolean(trips) && srv.has(k) }; });
      const got = cells.filter(c => c.cost != null).map(c => c.cost);
      return { date, cells, min: got.length ? Math.min(...got) : null };
    });
    const cells = rows.flatMap(r => r.cells.filter(c => c.cost != null).map(c => [r.date, c.n, c.cost]));
    return { nights, rows, cells, best: gridSummary(cells) };
  }
  /**
   * Nejlevnější buňka mřížky [[den odletu, noci, Kč], …] (stejná cena → dřívější odlet, pak méně nocí) →
   * { date, n, cost, text: „Nejlevněji: odlet st 21. 10., 4 noci“ }; prázdná → null.
   */
  function gridSummary(cells) {
    let b = null;
    for (const c of cells || []) {
      if (!c || !Number.isFinite(c[2])) continue;
      if (!b || c[2] < b[2] || (c[2] === b[2] && (c[0] < b[0] || (c[0] === b[0] && c[1] < b[1])))) b = c;
    }
    return b && { date: b[0], n: b[1], cost: b[2], text: `Nejlevněji: odlet ${DOW_LC[new Date(b[0] + 'T12:00:00Z').getUTCDay()]} ${dm(b[0])}, ${nightsTxt(b[1])}` };
  }
  /**
   * 📅 Kalendář „Kamkoliv“ a hledání do země (kalendář ze serveru je jen u jednoho cíle): z načtených nabídek
   * t { out: { date, from, to }, back?: { date }, perPersonCzk, destKey } pro každý den odletu nejlevnější cesta
   * a kolik různých cílů ten den odlétá; u zpátečních totéž podle dne návratu. destOf(t) → { key, label, cc } (cíl
   * nabídky; bez něj destKey). → { out: [{ date, cost, key, label, cc, from, to, backDate, n }], back: [{ …, outDate }] }
   * seřazené podle dne; stejná cena → první nalezená (pořadí výpisu).
   */
  function dayCal(trips, { destOf = null } = {}) {
    const by = (pick, other) => {
      const m = new Map();
      for (const t of trips || []) {
        if (!t || !t.out || !Number.isFinite(t.perPersonCzk)) continue;
        const d = pick(t); if (!d) continue;
        const x = (destOf && destOf(t)) || {}, key = x.key != null ? x.key : t.destKey != null ? t.destKey : x.label || '';
        let e = m.get(d);
        if (!e) m.set(d, e = { date: d, cost: Infinity, keys: new Set() });
        e.keys.add(key);
        if (t.perPersonCzk < e.cost) Object.assign(e, { cost: t.perPersonCzk, key, label: x.label || '', cc: x.cc || '', from: t.out.from, to: t.out.to, [other]: other === 'backDate' ? (t.back ? t.back.date : null) : t.out.date });
      }
      return [...m.values()].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0)).map(({ keys, ...e }) => ({ ...e, cost: Math.round(e.cost), n: keys.size }));
    };
    return { out: by(t => t.out.date, 'backDate'), back: by(t => t.back && t.back.date, 'outDate') };
  }
  /**
   * Cesty buněk z calendar.grid jako celé nabídky (cell: true). Server je posílá kompaktně: řádek hodnot v pořadí
   * grid.keys, lety jako pořadí v grid.legs, bez toho, co jde dopočítat – id (jako fares.makeTrip), noci, dopravce,
   * cena na osobu (letenky + zavazadla), s dopravou a cestou do města (tripCzk) a celkem (× počet osob); „Je to dobrá cena?“
   * dopočítá výpis ze statistiky hledání (PriceCheck). Starší odpověď s celými objekty taky. → [trip]
   */
  function cellTrips(g, adults = 1) {
    if (!g || !Array.isArray(g.trips) || !Array.isArray(g.legs)) return [];
    const keys = Array.isArray(g.keys) ? g.keys : [], out = [];
    for (const row of g.trips) {
      const x = Array.isArray(row) ? Object.fromEntries(keys.map((k, i) => [k, row[i]])) : row;
      const o = x && g.legs[x.out], b = x && g.legs[x.back];
      if (!o || !b) continue;
      if (!Array.isArray(row)) { out.push({ ...x, out: { ...o }, back: { ...b }, cell: true }); continue; }
      const prov = new Set([o.provider, b.provider].filter(Boolean)), d = Array.isArray(x.deal) ? x.deal : [];
      const per = x.flightCzk + x.bagCzk; // cena nabídky = letenky + zavazadla, s dopravou na letiště a do města tripCzk
      out.push({
        id: [o.provider, o.from, o.to, o.dep, b.provider, b.from, b.to, b.dep].filter(Boolean).join('|'),
        out: { ...o }, back: { ...b }, flightCzk: x.flightCzk, nights: diffDays(o.date, b.date),
        provider: prov.size === 1 ? [...prov][0] : 'mix', combined: Boolean(x.combined), bookUrl: x.bookUrl || null,
        groundCzk: x.groundCzk, ...(x.parkCzk ? { parkCzk: x.parkCzk } : {}), bagCzk: x.bagCzk, ...(x.bagEst ? { bagEst: true } : {}),
        arrCzk: x.arrCzk, perPersonCzk: per, tripCzk: per + x.groundCzk + x.arrCzk, totalCzk: per * adults, tempHi: x.tempHi ?? null, distanceKm: x.distanceKm,
        deal: { score: d[0] ?? null, level: d[1] || 'normal', drop: d[2] ?? null }, destKey: x.destKey, cell: true,
      });
    }
    return out;
  }
  /**
   * Nejlevnější cesty buněk mřížky, které výpis (res.top) nemá (cellTrips z calendar.grid), přidá do res.top (podle
   * ceny) – výpis, kalendář i mřížka s filtry s nimi počítají jako s ostatními; co už v top je, podruhé nepřidá.
   * Stará odpověď bez nich se nezmění. → res
   */
  function gridTrips(res) {
    const g = res && res.calendar && res.calendar.grid;
    if (!g || !Array.isArray(res.top)) return res;
    const have = new Set(res.top.map(t => t.id));
    const add = cellTrips(g, paxOf(res.query).seats).filter(t => !have.has(t.id)); // celkem za sedadla (dospělí i děti)
    if (add.length) res.top = res.top.concat(add).sort((a, b) => a.perPersonCzk - b.perPersonCzk);
    return res;
  }

  /* ---------- stáří ověřených údajů ---------- */
  const localToday = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
  /**
   * Jak starý je ověřený údaj (vstupní podmínky, jízdné z letiště, příprava na cestu): checked „2026-10“ nebo
   * „2026-10-07“, today „YYYY-MM-DD“ → { months, txt, old }. txt se připojí za datum ověření: do 3 měsíců nic,
   * pak „ · před 4 měsíci“, od půl roku „ · před 8 měsíci – mohlo se změnit“ (old). Nikdo to nemusí přepisovat.
   */
  function dataAge(checked, today = localToday()) {
    const m = /^(\d{4})-(\d{2})/.exec(String(checked || '')), t = /^(\d{4})-(\d{2})/.exec(String(today || ''));
    if (!m || !t) return { months: null, txt: '', old: false };
    const months = Math.max(0, (+t[1] - +m[1]) * 12 + (+t[2] - +m[2]));
    const ago = months < 12 ? `před ${months} měsíci` : months < 24 ? 'před rokem' : `před ${Math.floor(months / 12)} lety`;
    const old = months >= 6;
    return { months, old, txt: months < 3 ? '' : ` · ${ago}${old ? ' – mohlo se změnit' : ''}` };
  }

  /* ---------- poslední výsledky a nedávná hledání (uložené v tomto prohlížeči) ---------- */
  /**
   * Poslední hledání k uložení ({ at, form, payload, res }) jako text: celé, nebo – když je delší než cap znaků (místo
   * v localStorage, kolem 5 MB, musí zbýt pro stav aplikace) – s nejvýš `keep` nabídkami na cíl (nevejde-li se ani to,
   * s jednou, nejlevnější) a ve výpisu (res.top)
   * s tolika nejlevnějšími kombinacemi, kolik se vejde, vždy ale s nejlevnější z každého dne odletu (kalendář) a z každé
   * buňky mřížky termínů, která svou cestu v calendar.grid nemá. Když se nevejdou ani ty, bez mřížky (buňka bez cesty
   * by po klepnutí nic neukázala); null = nevejde se ani tak. Cesty buněk, které do top přidal gridTrips (cell),
   * zůstanou jen kompaktně v calendar.grid (po načtení je gridTrips přidá znovu).
   */
  function lastPack(c, cap = 1.2e6, keep = 3) {
    let r = c.res || {};
    if (Array.isArray(r.top) && r.top.some(t => t && t.cell)) c = { ...c, res: r = { ...r, top: r.top.filter(t => !(t && t.cell)) } };
    const s = JSON.stringify(c);
    if (s.length <= cap) return s;
    // prvních keep nabídek cíle + nejlevnější z každého dalšího letiště odletu (filtr „jen lety z X“ i po obnovení)
    const opts = o => { const out = o.slice(0, keep), have = new Set(out.map(t => t && t.out && t.out.from)); for (const t of o.slice(keep)) if (t && t.out && !have.has(t.out.from)) { have.add(t.out.from); out.push(t); } return out; };
    const cal = r.calendar && r.calendar.grid ? (({ grid, ...rest }) => rest)(r.calendar) : null;
    const pack = groups => {
      const res = { ...r, groups };
      if (!Array.isArray(r.top)) { const t = JSON.stringify({ ...c, res }); return t.length <= cap ? t : null; }
      return topPack(c, res, cap) || (cal ? topPack(c, { ...res, calendar: cal }, cap) : null);
    };
    const gs = r.groups || [];
    return pack(gs.map(g => ({ ...g, options: opts(g.options || []) })))
      // Kamkoliv z víc letišť (150 cílů po 6–8 nabídkách) se nevejde ani tak – aspoň nejlevnější nabídka každého cíle:
      // bez ní by po zavření aplikace (třeba na cestě bez signálu) z hledání nezbylo nic
      || pack(gs.map(g => ({ ...g, options: (g.options || []).slice(0, 1) })));
  }
  // lastPack: výpis (res.top) zkrácený tak, aby se celé hledání vešlo do cap znaků – povinné nejlevnější z každého dne
  // odletu a z každé buňky mřížky bez vlastní cesty, k nim co nejvíc nejlevnějších bez mezer → text, nebo null.
  function topPack(c, r, cap) {
    const top = r.top, price = i => (top[i] && Number.isFinite(top[i].perPersonCzk) ? top[i].perPersonCzk : Infinity);
    const order = top.map((t, i) => i).sort((a, b) => price(a) - price(b));
    const g = r.calendar && r.calendar.grid;
    const cells = new Set(g && Array.isArray(g.cells) ? g.cells.map(x => x[0] + '|' + x[1]) : []);
    for (const t of cellTrips(g)) cells.delete(t.out.date + '|' + diffDays(t.out.date, t.back.date));
    const must = new Set(), days = new Set();
    for (const i of order) {
      const t = top[i], d = t && t.out && t.out.date;
      if (!d) continue;
      if (!days.has(d)) { days.add(d); must.add(i); }
      if (t.back && cells.delete(d + '|' + diffDays(d, t.back.date))) must.add(i);
    }
    const len = i => (JSON.stringify(top[i]) || 'null').length + 1; // + čárka
    let room = cap - JSON.stringify({ ...c, res: { ...r, top: [] } }).length;
    for (const i of must) room -= len(i);
    if (room < 0) return null;
    const kept = new Set(must);
    for (const i of order) {
      if (kept.has(i)) continue;
      const n = len(i);
      if (n > room) break; // nejlevnější bez mezer: další (dražší) už ne
      room -= n; kept.add(i);
    }
    const s = JSON.stringify({ ...c, res: { ...r, top: top.filter((t, i) => kept.has(i)) } });
    return s.length <= cap ? s : null;
  }
  /** Uložené poslední hledání zpět – jen mladší než maxAge (ceny stárnou), jinak null. */
  function lastLoad(s, now, maxAge = 12 * 36e5) {
    try {
      const c = JSON.parse(s);
      // starší verze počítala do ceny i dopravu na letiště (nabídky bez tripCzk) – takový výsledek už neobnovovat
      const old = c && c.res && Array.isArray(c.res.groups) && (c.res.groups.some(g => g && (g.options || []).some(t => t && t.tripCzk == null))
        || (c.res.mode === 'multi' && (c.res.combos || []).some(x => x && x.tripCzk == null)));
      return c && c.res && Array.isArray(c.res.groups) && !old && c.form && c.at > now - maxAge && c.at <= now + 6e4 ? c : null;
    } catch (e) { return null; }
  }
  /** „9:12 (před 3 h)“, „včera 21:40 (před 11 h)“ – kdy se hledalo. */
  function savedWhen(at, now) { const a = resultAge(at, now); return a ? a.txt : ''; }
  /**
   * Stáří cen (výsledků hledání, ceny letu v průvodci) z času at: min = minut, stale = aspoň hodina, old = aspoň 3 h,
   * when = „9:12“ / „včera 21:40“ / „3. 10. 14:12“, txt = when + „(před 3 h)“ (od předvčerejška „(před 8 dny)“),
   * z = předložka před when („ze včera“). Bez času (starší cesta) → null.
   */
  function resultAge(at, now) {
    if (!(at > 0) || !Number.isFinite(at)) return null;
    const d = new Date(at), n = new Date(now);
    const day = x => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
    const dd = Math.max(0, Math.round((day(n) - day(d)) / 864e5)), m = Math.max(0, Math.round((now - at) / 6e4));
    const ago = m < 2 ? 'před chvílí' : m < 60 ? `před ${m} min` : dd < 2 ? `před ${Math.floor(m / 60)} h` : `před ${dd} dny`;
    const when = `${dd === 0 ? '' : dd === 1 ? 'včera ' : `${d.getDate()}. ${d.getMonth() + 1}. ${d.getFullYear() !== n.getFullYear() ? d.getFullYear() + ' ' : ''}`}${d.getHours()}:${pad(d.getMinutes())}`;
    return { min: m, stale: m >= 60, old: m >= 180, when, txt: `${when} (${ago})`, z: dd === 1 ? 'ze' : 'z' };
  }
  /** Odkdy jsou ceny výsledku na obrazovce: konečný z času hledání (at), náhled (i po nedokončeném hledání) ze svého času. */
  function shownAt(res, at, now) { return !res ? 0 : res.partial ? (res.at > 0 ? res.at : now) : at; }
  /**
   * Poznámka 🕘 nad obnovenými a starými výsledky (a = resultAge) – u náhledu nedokončeného hledání i to, že je jen
   * průběžný. „ceny se mezitím mohly změnit“ až po hodině (a.stale), jak slibuje i Co je nového – po obnovení stránky
   * „před chvílí“ by jen strašila.
   */
  function ageNote(a, partial) {
    const why = [partial && 'hledání se nedokončilo', a.stale && 'ceny se mezitím mohly změnit'].filter(Boolean).join(' a ');
    return `${partial ? 'Průběžné výsledky' : 'Výsledky hledání'} ${a.z} ${a.txt}${why ? ` – ${why}` : ''}.`;
  }
  /* ---------- průběžné výsledky (pomalejší zdroje ještě hledají) ---------- */
  /**
   * Pruh nad průběžnými výsledky: „Průběžné výsledky – Kiwi.com ještě hledá (12/30)…“, „… – Wizz Air (5/9) a Kiwi.com
   * (12/30) ještě hledají…“ (zdroje, které ještě neskončily, s hotovými dotazy, když je hlásí); nic už nehledá →
   * „… – dokončuji…“ (skládání, letový řád). nameOf(id) = jméno zdroje.
   */
  function partialHead(providers, nameOf = id => id) {
    const busy = (providers || []).filter(p => p && (p.state === 'pending' || p.state === 'running'));
    const n = p => (p.calls ? ` (${p.done}/${p.calls})` : '');
    const one = p => nameOf(p.id) + n(p);
    if (!busy.length) return 'Průběžné výsledky – dokončuji…';
    if (busy.length === 1) return `Průběžné výsledky – ${nameOf(busy[0].id)} ještě hledá${n(busy[0])}…`;
    return `Průběžné výsledky – ${busy.slice(0, -1).map(one).join(', ')} a ${one(busy[busy.length - 1])} ještě hledají…`;
  }
  /**
   * Výsledek na obrazovce jako výchozí cena ♡ hlídání: jen konečný (ne průběžný – část zdrojů), k tomuto dotazu (key =
   * JSON dotazu výsledku, want = JSON hlídaného) a čerstvý (do maxAge od hledání v at). Jinak se hledá znovu.
   */
  function reusable(res, { at, key, want, now, maxAge = 30 * 6e4 }) {
    return Boolean(res && !res.partial && now - at < maxAge && key === want);
  }
  /** Chyba hledání, které už ukázalo průběžné výsledky: hláška jako věta (tečka, chybí-li – „Server neposlal výsledek“, „network error“) + co znamená výpis níž. */
  function partialFail(msg) {
    const m = String(msg || '').trim() || 'Hledání selhalo';
    return `${/[.!?…]$/.test(m) ? m : m + '.'} Výsledky níž jsou jen průběžné – hledání se nedokončilo.`;
  }
  /**
   * Chyba hledání (bez signálu, 429) – dosavadní výsledky zůstanou pod hláškou zašedlé; věta řekne, z kdy jsou
   * (at = ms), ať je nikdo nebere za výsledek hledání, které právě selhalo. Obnovené výsledky z jiného dne i s dnem
   * („ze včera 18:20“) – samotný čas by vypadal jako dnešní.
   */
  function keptNote(at, now = at) {
    const a = resultAge(at, now);
    return a ? `Níže zůstávají výsledky ${a.z} ${a.when}.` : 'Níže zůstávají dřívější výsledky.';
  }
  /**
   * Klepnutí na dlaždici „Nápady, kam letět“ (#flIdeas) spustí hledání jen mimo běžící hledání a ne hned po startu:
   * formulář se po „Najít lety“ sbalí a druhé klepnutí (dvojklik, netrpělivost) by padlo na dlaždici pod prstem –
   * spustilo by „Kamkoliv levně“ a zahodilo zadaný cíl. searchAt = čas spuštění hledání (ms).
   */
  const ideaClickOk = (running, searchAt, now) => !running && !(now - (searchAt || 0) < 1000);
  /**
   * „Nedávno“: dvě hledání se stejným štítkem („Praha → Řím · týden“) se liší termínem nebo cenovým stropem, který
   * štítek nepíše – u takových doplnit rozmezí dní a „do X Kč“, ať jdou čipy rozlišit. items = [{ text, f }] →
   * doplněk ke každému ('' nebo „ · 1.–15. 12.“). Rozmezí jen u volných termínů (přesná data a multi je v textu mají).
   */
  function recentNotes(items) {
    const list = Array.isArray(items) ? items : [];
    const range = f => (f && f.dateMode !== 'exact' && f.trip !== 'multi' && f.dFrom && f.dTo ? dmRange(f.dFrom, f.dTo) : '');
    const price = f => (f && +f.maxPrice ? `do ${kc(+f.maxPrice)}` : '');
    return list.map(x => {
      const same = list.filter(y => y.text === x.text);
      if (same.length < 2) return '';
      const bits = [];
      if (new Set(same.map(y => range(y.f))).size > 1 && range(x.f)) bits.push(range(x.f));
      if (new Set(same.map(y => price(y.f))).size > 1 && price(x.f)) bits.push(price(x.f));
      return bits.length ? ' · ' + bits.join(' · ') : '';
    });
  }
  /**
   * Sbalený výpis (.trip-mini): řádky se stejným dnem tam i zpět, trasou a nocemi vypadají stejně (liší se jen časem
   * nebo aerolinkou) – vrátí Set id takových „dvojčat“, u nich řádek doplní časy odletu.
   */
  function miniTwins(list) {
    const sig = t => [t.out.date, t.out.from, t.out.to, t.back ? `${t.back.date}|${t.back.from}|${t.back.to}` : '', t.nights].join('|');
    const n = new Map();
    for (const t of list || []) n.set(sig(t), (n.get(sig(t)) || 0) + 1);
    return new Set((list || []).filter(t => n.get(sig(t)) > 1).map(t => t.id));
  }
  /** Časy odletu tam (a zpět) do sbaleného řádku: „6:00 / 21:50“; bez známého času nic. */
  function miniTimes(t) {
    const c = l => (l && l.hasTime !== false && hhmm(l) ? hhmm(l).replace(/^0(\d)/, '$1') : '');
    const o = c(t.out), b = t.back ? c(t.back) : '';
    return o && (!t.back || b) ? (b ? `${o} / ${b}` : o) : '';
  }

  /** Nedávná hledání: nejnovější první, stejné hledání (podle klíče) jen jednou, nejvýš cap. */
  function recentAdd(list, e, key, cap = 5) {
    const k = key(e);
    return [e, ...(Array.isArray(list) ? list : []).filter(x => x && x.form && key(x) !== k)].slice(0, cap);
  }
  /**
   * 👀 Cíle, které uživatele ve výsledcích hledání víc cílů zaujaly (rozbalil je, otevřel náhled): nejnovější první,
   * každý jednou (podle klíče destKeyOf – letiště / metropole), nejvýš cap. e = { id, label, cc, czk, at }.
   */
  function viewedAdd(list, e, cap = 6) {
    const k = destKeyOf(e && e.id);
    if (!k) return Array.isArray(list) ? list : [];
    return [e, ...(Array.isArray(list) ? list : []).filter(x => x && destKeyOf(x.id) !== k)].slice(0, cap);
  }
  /** Hledá uživatel hlavně víkendy? Aspoň 3 z posledních 5 hledání (ne víc měst) na víkend, prodloužený víkend nebo svátek. */
  function weekendHabit(recent) {
    const lens = (Array.isArray(recent) ? recent : []).map(e => e && e.form).filter(f => f && f.trip !== 'multi').slice(0, 5).map(f => f.len);
    return lens.filter(l => ['weekend', 'long', 'holiday'].includes(l)).length >= 3;
  }
  /** Tip z prohlížených cílů: posledních 21 dní, bez ⭐ a 🙈 (skip = množina klíčů), nejvýš n. */
  function viewedPick(list, now, skip = new Set(), n = 3) {
    return (Array.isArray(list) ? list : []).filter(x => x && destKeyOf(x.id) && !skip.has(destKeyOf(x.id)) && now - (x.at || 0) <= 21 * 864e5).slice(0, n);
  }
  /** Formulář nedávného hledání pro dnešek: termín celý v minulosti → null, rozsah, který už začal, od dneška. */
  function recentForm(f, today) {
    if (!f || !Array.isArray(f.from) || !f.from.length) return null;
    if (f.trip === 'multi') return Array.isArray(f.legs) && f.legs.length && f.legs[0].date >= today ? f : null;
    if (f.dateMode === 'exact') return f.xOut && f.xOut >= today ? f : null;
    if (!f.dTo || f.dTo < today) return null;
    return f.dFrom && f.dFrom >= today ? f : { ...f, dFrom: today };
  }

  /* ---------- rozepsané hledání (koncept formuláře Letů, který se ještě nehledal) ---------- */
  // Start aplikace vrací formulář na poslední hledání (S.form) – úpravy, které se ještě nehledaly, by obnovení stránky
  // nebo Android, který aplikaci na pozadí zavře, zahodily. Koncept platí jen nad tím hledáním, ze kterého vznikl
  // (base = otisk S.form): pozdější hledání (i v jiném okně), ↺ Začít znovu nebo obnova zálohy ho tak vždy přebijí.
  const DRAFT_MAX_AGE = 3 * 864e5;
  /** Krátký otisk hodnoty (FNV-1a z JSON + délka) – stačí poznat, jestli je uložené hledání pořád totéž. */
  function formSig(f) {
    const s = JSON.stringify(f == null ? null : f);
    let h = 0x811c9dc5;
    for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
    return (h >>> 0).toString(36) + '.' + s.length.toString(36);
  }
  /** Klíč formuláře pro „změnil se?“: vyřazená letiště bez ohledu na pořadí (náhled letišť je po startu načte znovu). */
  function formKey(f) {
    return JSON.stringify(f && typeof f === 'object' ? { ...f, exclude: [...(Array.isArray(f.exclude) ? f.exclude : [])].sort() } : null);
  }
  /** Koncept k uložení jako text: formulář, kdy se naposledy upravil (at) a nad jakým hledáním vznikl (base = formSig). */
  function draftPack(form, base, now) { return JSON.stringify({ v: 1, at: now, base, form }); }
  /**
   * Uložený koncept zpět → formulář, nebo null: poškozený, starší než maxAge (3 dny) od poslední úpravy, z budoucnosti
   * nebo vzniklý nad jiným hledáním, než je teď uložené (base ≠ formSig(S.form) – mezitím se hledalo). Minulé termíny
   * pryč (formulář doplní výchozí): rozsah, který celý minul, a přesný odlet v minulosti; rozsah, který už začal, od
   * dneška; minulé datum letu cesty přes víc měst prázdné; odlet „v předvečer volna“ z minulého svátku vypnutý.
   */
  function draftLoad(s, { base, now, today, maxAge = DRAFT_MAX_AGE }) {
    let d = null;
    try { d = JSON.parse(s); } catch (e) { return null; }
    if (!d || d.v !== 1 || !d.form || typeof d.form !== 'object' || Array.isArray(d.form)) return null;
    if (!(d.at > now - maxAge) || d.at > now + 6e4 || d.base !== base) return null;
    const f = { ...d.form }, ymd = v => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);
    if (!ymd(f.dTo) || f.dTo < today) { delete f.dFrom; delete f.dTo; } else if (!ymd(f.dFrom) || f.dFrom < today) f.dFrom = today;
    if (!ymd(f.xOut) || f.xOut < today) { delete f.xOut; delete f.xBack; }
    if (Array.isArray(f.legs)) f.legs = f.legs.map(l => (l && typeof l === 'object' && ymd(l.date) && l.date < today ? { ...l, date: '' } : l));
    if (f.depAfter && !(typeof f.depAfter === 'object' && ymd(f.depAfter.date) && f.depAfter.date >= today)) f.depAfter = null;
    return f;
  }

  /** Termín nedávného hledání na čip, když ho uživatel zúžil: celý měsíc („prosinec“), krátký rozsah („1.–14. 12.“); výchozí okno na týdny dopředu → ''. */
  function recentWhen(f) {
    if (!f || f.dateMode === 'exact' || !f.dFrom || !f.dTo) return '';
    const span = diffDays(f.dFrom, f.dTo);
    if (f.dFrom.slice(0, 7) === f.dTo.slice(0, 7) && span >= 20) return MONTHS[+f.dFrom.slice(5, 7) - 1];
    return span <= 16 ? dmRange(f.dFrom, f.dTo) : '';
  }

  /**
   * „Jen lety odsud“ (Odkud se vyplatí letět): vyřazená všechna letiště výsledku kromě only – i ta, která přibyla
   * s dalším výsledkem téhož hledání. Letiště only ve výsledku není → vyřazení beze změny (jinak by schovalo vše).
   */
  function onlyOriginSet(only, origins, excluded = new Set()) {
    if (!origins.includes(only)) return excluded;
    return new Set([...excluded, ...origins].filter(x => x !== only));
  }

  /**
   * „jen přímé“ z věty v chytrém hledání platí pro tu větu, ne napořád: → { directOnly?, smart } (smart = zapnula ho věta).
   * Věta s „přímé“ ho zapne, další věta bez něj ho vypne – jen když ho předtím zapnula věta (wasSmart), ne když si ho
   * uživatel zaškrtl ve formuláři; bez directOnly ve výsledku zůstane, co je ve formuláři.
   */
  function smartDirect(patch, wasSmart) {
    if (patch && patch.directOnly != null) return { directOnly: Boolean(patch.directOnly), smart: Boolean(patch.directOnly) };
    return wasSmart ? { directOnly: false, smart: false } : { smart: false };
  }

  /* ---------- Odkazy do aplikací v mobilu (otevřou nainstalovanou aplikaci, jinak web) ---------- */
  /**
   * Waze: navigace autem na místo p = { lat, lon } – oficiální formát https://waze.com/ul?ll=…&navigate=yes
   * (developers.google.com/waze/deeplinks, ověřeno 20. 10. 2026). Souřadnice na 5 desetinných míst (~1 m), bez platných
   * souřadnic jen hledání podle názvu (p.q – Waze ukáže výsledky, navigaci spustíš klepnutím), jinak null.
   */
  function wazeUrl(p) {
    const ok = (v, max) => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= max;
    if (p && ok(p.lat, 90) && ok(p.lon, 180) && (p.lat || p.lon)) {
      const r = v => String(Math.round(v * 1e5) / 1e5);
      return `https://waze.com/ul?ll=${r(p.lat)},${r(p.lon)}&navigate=yes`;
    }
    const q = String((p && p.q) || '').trim().slice(0, 200);
    return q ? `https://waze.com/ul?q=${encodeURIComponent(q)}` : null;
  }
  // Waze: navigace domů – oblíbené místo Domov uložené ve Waze (favorite=home, stejný zdroj)
  const WAZE_HOME = 'https://waze.com/ul?favorite=home&navigate=yes';
  // PID Lítačka – oficiální aplikace Pražské integrované dopravy (jízdenky PID v mobilu): její stránka s odkazy do App
  // Store a Google Play (odkaz z pid.cz/informace-k-cestovani/mobilni-aplikace, ověřeno 20. 10. 2026). Odkaz s předvyplněnou
  // jízdenkou aplikace nemá.
  const PID_APP = 'https://app.pidlitacka.cz/';
  /** Cesta na letiště veřejnou dopravou vede pražskou MHD (rozpis ze serveru: „… (PID 90 min …)“, „MHD na nádraží (PID)“). */
  const pidLeg = g => Boolean(g && g.mode !== 'car' && (g.breakdown || []).some(x => /\bPID\b/.test(String((x && x.label) || ''))));

  /**
   * Cesta z průvodce na kartě ↩ Pokračuj (Přehled): 'shared' = otevřená z cizího odkazu (#trip=) a ještě neuložená –
   * není příjemcova, proto „Sdílená cesta“ jako poznámka v průvodci, ne „Tvoje cesta“ (vlastní je až po 💾 Uložit si ji);
   * 'done' = vlastní sestavená (Shrnutí), 'draft' = rozpracovaná.
   */
  const resumeKind = t => (t && t.shared ? 'shared' : t && t.step === 'summary' ? 'done' : 'draft');

  /* ---------- první spuštění: „Odkud letíš?“ v uvítání ---------- */
  // Města domova se stejným ID jako v našeptávači (server/lib/names.js CITIES → places.js citySuggestion): domov z čipu
  // je totéž, jako vybrat město v „Odkud obvykle létáš?“ (radar, pořadí návrhů, cesta na letiště podle města)
  const HOME_CITIES = [['Praha', 'CZ', 50.0880, 14.4208], ['Brno', 'CZ', 49.1952, 16.6080], ['Ostrava', 'CZ', 49.8347, 18.2820],
    ['Vídeň', 'AT', 48.2085, 16.3721], ['Bratislava', 'SK', 48.1482, 17.1067]];
  const ccFlag = cc => String.fromCodePoint(...[...cc].map(c => 127397 + c.charCodeAt(0)));
  const cityPlace = ([label, cc, lat, lon]) => ({ id: `geo:${lat.toFixed(4)},${lon.toFixed(4)}|${label}`, type: 'city', label, flag: ccFlag(cc), cc, lat, lon });
  /** 📍 Moje poloha jako místo Odkud (v Letech i v uvítání) – poloha na 2 desetinná místa (~1 km): na hledání letišť
   *  v okruhu stačí a domov se posílá při každém otevření, přesnější by v logu serveru byla skoro adresa (app.js coarseGeo). */
  const myPlace = (lat, lon) => ({ id: `geo:${(+lat).toFixed(2)},${(+lon).toFixed(2)}|Moje poloha`, label: 'Moje poloha', flag: '📍', type: 'place' });
  /**
   * Domov radaru z čipu uvítání: název města z HOME_CITIES nebo hotové místo (📍 Moje poloha) → tvar S.home jako
   * z nastavení domova, letiště do 150 km a ceny pro 2 osoby. Neznámé město = null.
   */
  function homeOf(chip) {
    const c = typeof chip === 'string' ? HOME_CITIES.find(x => x[0] === chip) : null;
    const place = c ? cityPlace(c) : chip && typeof chip === 'object' && chip.id ? chip : null;
    return place ? { from: [place], radius: 150, adults: 2 } : null;
  }

  /* ---------- 👨‍👩‍👧 cestující: dospělí, děti 2–11 let, miminka do 2 let ---------- */
  // Stejná pravidla jako server (search.js paxQuery): dospělí 1–9, dítě platí sedadlo (sedadel nejvýš 9), miminko letí
  // na klíně – nejvýš jedno na dospělého a do ceny se nepočítá (poplatek aerolinky za let ATLAS nezná). Starší formuláře,
  // výsledky a odložené nabídky bez dětí = jen dospělí.
  const PAX_MAX = 9;
  function paxOf(x) {
    const n = (v, lo, hi, d) => { const k = Math.round(Number(v)); return Number.isFinite(k) && v !== '' && v != null ? Math.min(hi, Math.max(lo, k)) : d; };
    const o = x && typeof x === 'object' ? x : {};
    const adults = n(o.adults, 1, PAX_MAX, 1);
    const children = n(o.children, 0, PAX_MAX - adults, 0);
    const infants = n(o.infants, 0, adults, 0);
    return { adults, children, infants, seats: adults + children };
  }
  const plural3 = (n, one, few, many) => `${n} ${n === 1 ? one : n >= 2 && n <= 4 ? few : many}`;
  const kidsOf = p => p.children + p.infants;
  /** „2 dospělí · 2 děti · 1 miminko“ (tlačítko Cestující), bez dětí „2 dospělí“. */
  function paxTxt(x) {
    const p = paxOf(x);
    return [plural3(p.adults, 'dospělý', 'dospělí', 'dospělých'), p.children ? plural3(p.children, 'dítě', 'děti', 'dětí') : '', p.infants ? plural3(p.infants, 'miminko', 'miminka', 'miminek') : ''].filter(Boolean).join(' · ');
  }
  /** Krátce do souhrnů: bez dětí jako dřív „2 os.“, s dětmi „2 dosp. + 2 děti + miminko“. */
  function paxShort(x) {
    const p = paxOf(x);
    if (!kidsOf(p)) return `${p.adults} os.`;
    return [`${p.adults} dosp.`, p.children ? plural3(p.children, 'dítě', 'děti', 'dětí') : '', p.infants ? (p.infants === 1 ? 'miminko' : plural3(p.infants, 'miminko', 'miminka', 'miminek')) : ''].filter(Boolean).join(' + ');
  }
  /**
   * Popisek ceny celkem: bez dětí jako dřív „celkem 2 os.“, s dětmi „celkem za 4 osoby“. S miminkem „celkem za 3 osoby
   * (bez poplatku za miminko)“ – dřív „+ miminko“ vypadalo, že poplatek za miminko v částce je, ATLAS ho ale nezná.
   */
  function paxTotalLbl(x) {
    const p = paxOf(x);
    if (!kidsOf(p)) return `celkem ${p.seats} os.`;
    return `celkem za ${p.seats} ${p.seats === 1 ? 'osobu' : p.seats <= 4 ? 'osoby' : 'osob'}${p.infants ? ` (bez poplatku za ${p.infants === 1 ? 'miminko' : 'miminka'})` : ''}`;
  }
  /** Ukázat cenu celkem: víc sedadel, nebo miminko navíc (i u jednoho dospělého). */
  const paxTotalOn = x => { const p = paxOf(x); return p.seats > 1 || p.infants > 0; };
  /**
   * Cestující do formuláře z radaru (karta, ⭐ Moje cíle, 📌 odložená karta radaru – n = počet lidí radaru): radar děti
   * nezná a cena za osobu je stejná – rodina z minulého hledání (form s dětmi) zůstane ({}), jinak n dospělých bez dětí.
   */
  const radarPax = (form, n) => (form && (form.children > 0 || form.infants > 0) ? {} : { adults: n, children: 0, infants: 0 });
  /** Poznámka k ceně s dětmi: dítě platí sedadlo jako dospělý, miminko jen poplatek aerolinky (ten ATLAS nezná); bez dětí ''. */
  function paxNote(x) {
    const p = paxOf(x);
    if (!kidsOf(p)) return '';
    const kids = p.children ? `${p.children === 1 ? 'dítě platí' : 'děti platí'} sedadlo jako ${p.children === 1 ? 'dospělý' : 'dospělí'}` : '';
    const baby = p.infants ? `${p.infants === 1 ? 'miminko' : 'miminka'} na klíně – poplatek aerolinky v ceně není, doplní se při nákupu` : '';
    return [kids, baby].filter(Boolean).join(', ');
  }
  // Rezervační odkazy, které děti a miminka umí předvyplnit (server/providers: Ryanair i Wizz Air v adrese); ostatní
  // (Kiwi.com, Aviasales, Ověřit na Google Flights / Skyscanneru) otevřou jen dospělé.
  const KIDS_LINK = ['ryanair', 'wizzair'];
  /**
   * Věta pod tlačítky Koupit s dětmi (provs = zdroje odkazů nabídky, nameOf = jméno prodejce): kde jsou děti v odkazu
   * a kde je přidat na webu. Bez dětí nebo bez odkazu ''.
   */
  function kidsBuyNote(x, provs, nameOf = id => id) {
    const p = paxOf(x), n = kidsOf(p);
    const list = [...new Set((provs || []).filter(Boolean))];
    if (!n || !list.length) return '';
    const who = [p.children ? (p.children === 1 ? 'dítě' : 'děti') : '', p.infants ? (p.infants === 1 ? 'miminko' : 'miminka') : ''].filter(Boolean).join(' a ');
    const names = ids => ids.map(nameOf).join(' a ');
    const yes = list.filter(id => KIDS_LINK.includes(id)), no = list.filter(id => !KIDS_LINK.includes(id));
    return [yes.length ? `${names(yes)}: ${who} už v odkazu` : '', no.length ? `${names(no)}: ${who} přidej na webu (odkaz jen s dospělými)` : ''].filter(Boolean).join(' · ');
  }

  /*
   * Podrobné počty v Letech (Count.deep – jen se zapnutou pomocí „Pomáhat se zlepšováním“). Názvy událostí jsou tu
   * vypsané celé, aby šly dohledat (server/lib/counts.js EVENTS, statistiky.js).
   */

  /** Výsledek bez nabídek (prázdný stav s nápovědou): cesta přes víc měst má kombinace (combos), ostatní skupiny. */
  const resEmpty = r => Boolean(r) && !((r.mode === 'multi' ? r.combos : r.groups) || []).length;

  /**
   * Klepnutí na nápovědu u prázdného výsledku → událost fix_*, u neprázdného null („Málo výsledků?“ by nafouklo poměr
   * prázdný výsledek → oprava). key = klíč akce ze smartActions, 'clear:<filtr>' u čipu filtru, 'warm' u teploty.
   * „Jen tam“ patří k termínům: zpáteční let chudý výsledek nejčastěji dělají data návratu.
   */
  function fixKind(key, res) {
    if (!resEmpty(res)) return null;
    const k = String(key || '');
    if (k === 'warm') return 'fix_warm';
    if (k === 'ground') return 'fix_ground';
    if (k === 'clearTime' || k.startsWith('clear:') || k === 'noPrice' || k === 'noDirect') return 'fix_filter';
    if (['hubs', 'radius', 'country', 'continent', 'anywhere'].includes(k)) return 'fix_place';
    if (['flex1', 'flex3', 'anyDay', 'longer', 'nights', 'month', 'oneway'].includes(k)) return 'fix_date';
    return null;
  }

  /**
   * Proč formulář hledání odmítl (stejné pořadí kontrol jako startSearch ve flights.js) → form_err_* | null.
   * multiBad = mlProblem() u cesty přes víc měst (potřebuje pole formuláře, proto ho dodá volající).
   */
  function formErrKind(f, today, multiBad = null) {
    if (!f || !(f.from || []).length) return 'form_err_from';
    if (f.trip === 'multi') return multiBad ? 'form_err_multi' : null;
    if (f.dateMode !== 'exact') return f.dTo < f.dFrom || f.dTo < today || f.dTo > addDays(today, 359) ? 'form_err_range' : null;
    if (!f.xOut || f.xOut < today || (f.trip === 'return' && (!f.xBack || f.xBack < f.xOut))) return 'form_err_date';
    return null;
  }

  /** Kolikátá nabídka ve výpisu (index od 0) šla k prodejci → buy_rank_*; mimo výpis (-1) null. */
  const buyRank = i => (!(i >= 0) ? null : i === 0 ? 'buy_rank_1' : i < 5 ? 'buy_rank_2_5' : 'buy_rank_6p');

  /**
   * Obojí v jedné rezervaci: odkaz na zpáteční let u Ryanairu a Wizz Air z odkazu na let tam – stejná aerolinka, zpět
   * stejnou trasou. Formát jako bookingUrl v server/providers s datem zpět (test hlídá shodu). Pod dvěma odkazy jako
   * volba, když je let zpět v jiné měně (z Prahy tam Kč, zpět eura): v jedné rezervaci ho aerolinka přepočte svým
   * kurzem (search.js roundTripUrl). → url | null
   */
  function roundBookUrl(t) {
    const o = t && t.out, b = t && t.back;
    if (!o || !b || o.provider !== b.provider || b.from !== o.to || b.to !== o.from || !o.bookUrl || !/^\d{4}-\d{2}-\d{2}$/.test(b.date || '') || !(b.date >= o.date)) return null;
    if (o.provider === 'wizzair') {
      const u = String(o.bookUrl).replace(/(\/select-flight\/[A-Z]{3}\/[A-Z]{3}\/\d{4}-\d{2}-\d{2}\/)null\//, `$1${b.date}/`);
      return u !== o.bookUrl ? u : null;
    }
    if (o.provider === 'ryanair') {
      try {
        const u = new URL(o.bookUrl);
        if (u.searchParams.get('isReturn') !== 'false') return null;
        [['dateIn', b.date], ['isReturn', 'true'], ['tpEndDate', b.date]].forEach(([k, v]) => u.searchParams.set(k, v));
        return u.toString();
      } catch (e) { return null; }
    }
    return null;
  }

  /**
   * Řádek nad výpisem: podle čeho je seřazeno a odkaz na opačné řazení. Hlavička hlásí „nejlevněji 1 599 Kč“, ale
   * doporučené pořadí počítá i s cestou na letiště, a tak nahoře bývá dražší letenka – bez vysvětlení to vypadalo, že
   * aplikace něco tají. sort = view.sort, label = popisek té volby v Řazení ve Filtrech.
   */
  function sortLine(sort, label = '') {
    if (sort === 'total') return { now: 'od nejlevnější', to: 'best', link: 'Doporučené' };
    const now = sort === 'best' ? 'doporučené (i s cestou na letiště)' : String(label).charAt(0).toLowerCase() + String(label).slice(1);
    return { now, to: 'total', link: 'Seřadit od nejlevnější' };
  }
  /**
   * Letiště odletu a cíle ve výsledku: „z Prahy“ prohledá i PED, KLV, DRS a JCL, „do Barcelony“ i GRO a REU – ve výpisu
   * byly jen kódy a let z Karlových Varů do Girony vypadal jako Praha → Barcelona. home = letiště zadaného města odletu
   * (stejné město, jinak nejbližší; „Brno, Vídeň“ = letiště obou; odlet ze země nebo oblasti – „Česko“ – nic, zadaná
   * jsou všechna), main = letiště zadaného cíle (null = nejde poznat: Kamkoliv, hledání do země),
   * names = IATA → český název města bez zadaného města („Barcelona-Girona“ → „Girona“).
   */
  function apCtx(res) {
    const origins = (res && res.origins) || [], hl = (res && res.home && res.home.label) || '';
    // zadaná místa odletu (query.from: „geo:…|Brno“, „ap:VIE“, „cc:CZ“) – res.home je jen to první
    const from = (res && res.query && Array.isArray(res.query.from) ? res.query.from : []).map(String);
    const wide = from.some(id => /^(cc|rg):/.test(id));
    const labels = new Set([hl, ...from.map(id => id.split('|')[1])].filter(Boolean));
    const aps = new Set(from.filter(id => id.startsWith('ap:')).map(id => id.slice(3)));
    const dl = (res && res.destination && res.destination.label) || '', cities = (res && res.destination && res.destination.cities) || {};
    const short = (c, l) => (l && c.startsWith(l + '-') ? c.slice(l.length + 1) : c);
    const names = {};
    for (const o of origins) if (o.city) names[o.iata] = short(o.city, hl);
    for (const k of Object.keys(cities)) if (cities[k] && cities[k] !== k) names[k] = short(cities[k], dl);
    const same = origins.filter(o => (o.city && labels.has(o.city)) || aps.has(o.iata));
    const main = Object.keys(cities).filter(k => cities[k] === dl);
    return { home: new Set(wide ? [] : (same.length ? same : origins.filter(o => !o.hub).slice(0, 1)).map(o => o.iata)), main: main.length ? new Set(main) : null, names };
  }
  /** Název města letiště (bez názvu kód). */
  const apName = (iata, c) => (c && c.names[iata]) || iata;
  /**
   * Štítky u nabídky, která letí odjinud nebo jinam než zadané město: ['z letiště Karlovy Vary', 'na letiště Girona',
   * 'zpět na letiště Pardubice'].
   */
  function apTags(t, c) {
    const out = [];
    if (!t || !t.out || !c) return out;
    if (c.home.size && !c.home.has(t.out.from)) out.push(`z letiště ${apName(t.out.from, c)}`);
    if (c.main && !c.main.has(t.out.to)) out.push(`na letiště ${apName(t.out.to, c)}`);
    // návrat jinam než odlet a mimo zadané město (Praha → … → Pardubice): auto, cesta domů
    if (t.back && t.back.to !== t.out.from && c.home.size && !c.home.has(t.back.to)) out.push(`zpět na letiště ${apName(t.back.to, c)}`);
    return out;
  }
  /**
   * Meta řádek výsledků: „z Prahy a okolí (5 letišť)“ místo „z PRG, PED, KLV, DRS, JCL“ (kódy nováček nezná). gen = 2. pád
   * jména (app.js doGen) – když jméno vyskloňovat nejde, „odlet: Kolín a okolí (3 letiště)“. Jedno letiště nebo víc
   * zadaných míst („Brno, Vídeň“ – „z Brna a okolí“ by Vídeň zamlčelo) → null (kódy).
   */
  function originsTxt(res, gen) {
    const o = (res && res.origins) || [], hl = res && res.home && res.home.label;
    if (o.length < 2 || !hl || (res.query && Array.isArray(res.query.from) && res.query.from.length > 1)) return null;
    const n = `${o.length} ${o.length <= 4 ? 'letiště' : 'letišť'}`, g = gen ? gen(hl) : null;
    return g ? `${zeOf(g)} ${g} a okolí (${n})` : `odlet: ${hl} a okolí (${n})`;
  }

  window.SearchHelp = {
    HOME_CITIES, myPlace, homeOf,
    onlyOriginSet, recentWhen,
    ARRIVAL_WARN, arrivalFare, arrivalWarn, arrivalVia, arrivalLine, arrivalSource, arrivalChips, arrivalLegChips,
    groundForm, parkDays, parkNights, parkStay, parkCzk, carTrip, accessLabel, originCompare, originDiffTxt, originFoot,
    CAR_FUELS, carOpts, carEnergy, carPayload, fuelCzk, fuelItem, fuelFormula, fuelLine, energyTxt, kmTxt, priceTxt, OWN_MAX, OWN_MAX_CZK, ownClean, ownQs, groundChanged, ownPrint, ownPrintFor,
    legSig, returnFits, composeTrip, distinctLegs, sortLegs, pricedTimes, freeDeps, nearStrip, nearHeadline, kiwiOutage, lowcostOutage, allDown, nightsRange, nightsAround, activeFilters, isThin, nearHubs, smartActions, dm, addDays, diffDays,
    DAYPARTS, freshTime, dayPart, legMinutes, maxLayover, timeActive, timeFails, timeOk, fillLegs, fastPair, directHint, directNear, timeHidden, timeStats, timeChips, hm, multiPlan, multiWhy,
    REACH, reach, reachCtx, clockTxt, ve,
    radarQuery, radarStale, radarSame, radarDiff, radarEntry, radarOwnOk,
    easter, czHolidays, longWeekend, longWeekends, radarPick, radarRes, radarFacts, radarFoundAt, radarRoute, placeGuess, isCached, liveKey, liveVerdict, livePick, holidayList, holidayDates, WHEN_PRESETS, heroWhen, hledatFromHash, holidayOf, holidayHint, dmRange, dowList, dowBits, lwPrices, lwKeep,
    leaveDays, leaveTxt, leaveWindows, spanCal, SPAN_DOW,
    lastPack, lastLoad, savedWhen, resultAge, shownAt, ageNote, recentAdd, viewedAdd, viewedPick, weekendHabit, recentForm, DRAFT_MAX_AGE, formSig, formKey, draftPack, draftLoad, dataAge, tripMinutes, fastKey, nightsTxt, gridModel, gridSummary, gridTrips, cellTrips, dayCal,
    partialHead, reusable, partialFail, keptNote, ideaClickOk, recentNotes, miniTwins, miniTimes,
    NEW_MIN, wasThere, isNewCountry, newSplit, SCHENGEN, beforeFor,
    DEST_MAX, RADAR_N, RADAR_KEEP, destKeyOf, destKeys, destPref, destPrefSet, destTop, radarShown, prefGroups,
    destCenter, geoNames, geoCenter, stayPlan, smartDirect,
    wazeUrl, WAZE_HOME, PID_APP, pidLeg, resumeKind,
    PAX_MAX, paxOf, paxTxt, paxShort, paxTotalLbl, paxTotalOn, paxNote, kidsBuyNote, radarPax, roundBookUrl,
    resEmpty, fixKind, formErrKind, buyRank,
    sortLine, apCtx, apName, apTags, originsTxt,
  };
})();
