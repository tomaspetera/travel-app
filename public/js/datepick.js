/* Letsi – výběr termínu Kdy, jako ve Skyscanneru: kalendář „Přesná data“ (první klepnutí odlet tam, druhé návrat, okolní
   dny ± 0–3) a „Flexibilně“ (příští 2 týdny / 2 měsíce / 3 měsíce nebo celý měsíc). Jeden pro hlavičku Přehledu na webu
   (#heroWhen) i formulář Lety (#whenBtn): pod 1024 px list zespodu (modalOpen z app.js – Escape, Zpět, inertní stránka
   a návrat fokusu má jako okno Cestující), od 1024 px panel pod polem se dvěma měsíci vedle sebe. Výsledek dostane onDone
   ve tvaru stavu formuláře (dateMode, trip, xOut, xBack, xFlex, dFrom, dTo) – hledání, server, uložená hledání ani
   #hledat= se tak nemění. Čisté funkce bez DOM jsou venku kvůli testům (test/datepick.test.js). */
(() => {
  const H = () => window.SearchHelp;
  const MAX_OUT = 359; // odlet nejvýš dnes + 359: server bere 360, ale v UTC má po půlnoci našeho času ještě včerejšek
  const MAX_NIGHTS = 45; // pobyt nejvýš 45 nocí (server/lib/search.js)
  const MON = ['leden', 'únor', 'březen', 'duben', 'květen', 'červen', 'červenec', 'srpen', 'září', 'říjen', 'listopad', 'prosinec'];
  const MON_GEN = ['ledna', 'února', 'března', 'dubna', 'května', 'června', 'července', 'srpna', 'září', 'října', 'listopadu', 'prosince'];
  const DAY = ['neděle', 'pondělí', 'úterý', 'středa', 'čtvrtek', 'pátek', 'sobota'];
  const DOW = ['ne', 'po', 'út', 'st', 'čt', 'pá', 'so'];
  const pad = n => String(n).padStart(2, '0');
  const cap = s => s[0].toUpperCase() + s.slice(1);
  const add = (d, n) => H().addDays(d, n);
  const dow = d => new Date(Date.parse(d + 'T12:00:00Z')).getUTCDay();
  const dm = d => H().dm(d); // „12. 12.“
  const dDm = d => `${DOW[dow(d)]} ${dm(d)}`; // „so 12. 12.“
  const long = d => `${DAY[dow(d)]} ${+d.slice(8)}. ${MON_GEN[+d.slice(5, 7) - 1]}`; // „sobota 12. prosince“ pro čtečku
  const nights = n => (n === 0 ? 'týž den' : `${n} ${n === 1 ? 'noc' : n <= 4 ? 'noci' : 'nocí'}`);
  const around = f => (f ? `± ${f} ${f === 1 ? 'den' : 'dny'}` : '');
  const list = (sep, ...a) => a.filter(Boolean).join(sep);
  const nextMonth = k => (k.slice(5) === '12' ? `${+k.slice(0, 4) + 1}-01` : `${k.slice(0, 5)}${pad(+k.slice(5) + 1)}`);
  const monthName = k => `${cap(MON[+k.slice(5) - 1])} ${k.slice(0, 4)}`;

  /** Flexibilně → Celý měsíc: 12 měsíců od běžného; ten, ze kterého zbývají < 3 dny, vynechá (SearchHelp.heroWhen). */
  function months(today) {
    const out = [];
    for (let i = 0, k = today.slice(0, 7); i < 13; i++, k = nextMonth(k)) if (H().heroWhen(k, today).dFrom) out.push(k);
    return out.slice(0, 12);
  }
  /** Měsíce kalendáře: od běžného po měsíc, kam dosáhne návrat z nejzazšího odletu (dnes + 359 + 45). */
  function calMonths(today) {
    const end = add(today, MAX_OUT + MAX_NIGHTS).slice(0, 7), out = [];
    for (let k = today.slice(0, 7); k <= end; k = nextMonth(k)) out.push(k);
    return out;
  }
  /** Další klepnutí vybere návrat: odlet bez návratu, nebo výběr otevřený z poloviny Zpět v Letech (edit). */
  const pickingBack = sel => Boolean(sel.out && (!sel.back || sel.edit) && !sel.oneway);
  /**
   * Den d při výběru sel = { out, back, oneway, edit? } → { off, role }. off = nejde vybrat: minulost, odlet za dnes + 359,
   * a když se čeká na návrat, den za odletem + 45 nocí (den před odletem jde – začne nový výběr). role: 'out' | 'back' |
   * 'in' (noc mezi) | 'near' (okolní dny ± xFlex kolem odletu nebo návratu, jen dny, které jdou vybrat) | null.
   */
  function dayState(d, today, sel = {}, xFlex = 0) {
    const off = d < today || d > (pickingBack(sel) ? add(sel.out, MAX_NIGHTS) : add(today, MAX_OUT));
    const near = x => Boolean(x) && Math.abs(H().diffDays(x, d)) <= xFlex;
    const role = d === sel.out ? 'out' : d === sel.back ? 'back' : sel.back && d > sel.out && d < sel.back ? 'in'
      : !off && xFlex && (near(sel.out) || near(sel.back)) ? 'near' : null;
    return { off, role };
  }
  /** Měsíc ym ('YYYY-MM') → { key, name, lead (prázdná místa před 1. dnem, týden od pondělí), cells }; hol = název svátku ČR. */
  function grid(ym, today, sel, xFlex) {
    const y = +ym.slice(0, 4), n = new Date(Date.UTC(y, +ym.slice(5), 0)).getUTCDate(), hol = H().czHolidays(y);
    const cells = Array.from({ length: n }, (_, i) => {
      const date = `${ym}-${pad(i + 1)}`, w = dow(date);
      return { date, d: i + 1, wknd: w === 0 || w === 6, hol: hol.get(date) || '', today: date === today, ...dayState(date, today, sel, xFlex) };
    });
    return { key: ym, name: monthName(ym), lead: (dow(`${ym}-01`) + 6) % 7, cells };
  }
  /**
   * Klepnutí na den d → nový výběr. Jen tam: vždy jen odlet. Tam i zpět: odlet, pak návrat (den před odletem = nový odlet,
   * týž den = návrat týž den – server ho bere); po vybraném návratu začne výběr znovu – kromě výběru z poloviny Zpět
   * (edit, jako Skyscanner): tam první klepnutí změní jen návrat. Neaktivní den nic nezmění.
   */
  function tap(sel, d, today) {
    if (dayState(d, today, sel).off) return sel;
    if (sel.oneway) return { out: d, back: null, oneway: true };
    return pickingBack(sel) && d >= sel.out ? { out: sel.out, back: d, oneway: false } : { out: d, back: null, oneway: false };
  }
  /** Rozsah odletu formuláře (dFrom, dTo) → rychlá volba '2w' | '2m' | '3m', měsíc 'YYYY-MM', nebo null (jiný rozsah:
   *  Svátky, radar, starší hledání – výběr ho nechá, dokud uživatel nezvolí jiný). */
  function flexOf(w, today) {
    const P = H().WHEN_PRESETS;
    const k = Object.keys(P).find(x => w.dFrom === add(today, P[x].from) && w.dTo === add(today, P[x].to));
    if (k) return k;
    const ym = String(w.dTo || '').slice(0, 7), r = H().heroWhen(ym, today);
    return r.dFrom && r.dFrom === w.dFrom && r.dTo === w.dTo ? ym : null;
  }
  /**
   * Souhrn pole Kdy z formuláře w (dateMode, trip, xOut, xBack, xFlex, dFrom, dTo, nMin, nMax) → { txt, sub, aria, out?, back? }.
   * Přesná data „12.–19. 12.“ (SearchHelp.dmRange – krátké i v úzké hlavičce) + „7 nocí · ± 1 den“ (out / back s dnem
   * v týdnu pro poloviny Tam | Zpět v Letech), jen tam „12. 12.“ + „jen tam“, rychlá volba, měsíc nebo svátek jménem, jiný
   * rozsah „odlet 12. 12. – 2. 3.“ (ne jako přesná data). aria začíná viditelným textem hlavičky (txt, sub), za ním data
   * se dnem v týdnu, jak je ukazují poloviny v Letech – hlasové ovládání zná jen to, co je vidět (WCAG 2.5.3).
   */
  function label(w, today) {
    const ret = w.trip !== 'oneway', fl = around(+w.xFlex || 0);
    if (w.dateMode === 'exact' && w.xOut) {
      // návrat před odletem (starý koncept z dřívějších polí data): hledání ho zastaví hláškou, pole neukáže záporné noci
      const bad = ret && w.xBack && w.xBack < w.xOut, one = bad ? 'návrat před odletem' : 'jen tam';
      if (!ret || !w.xBack || bad) return { txt: dm(w.xOut), sub: list(' · ', one, fl), aria: list(', ', dm(w.xOut), one, fl, `odlet ${dDm(w.xOut)}`), out: dDm(w.xOut) };
      const n = nights(H().diffDays(w.xOut, w.xBack)), txt = H().dmRange(w.xOut, w.xBack);
      return { txt, sub: list(' · ', n, fl), aria: list(', ', txt, n, fl, `tam ${dDm(w.xOut)}`, `zpět ${dDm(w.xBack)}`), out: dDm(w.xOut), back: dDm(w.xBack) };
    }
    const P = H().WHEN_PRESETS, k = flexOf(w, today), lw = !k && H().holidayOf(w, today);
    const txt = k ? (P[k] ? P[k].label : monthName(k)) : lw ? `${lw.name} ${H().dmRange(lw.start, lw.end)}` : `odlet ${dm(w.dFrom)} – ${dm(w.dTo)}`;
    const sub = lw ? 'prodloužený víkend' : ret ? H().nightsRange(w.nMin, w.nMax) : 'jen tam';
    return { txt, sub, aria: list(', ', txt, sub) };
  }
  /** Výběr w → hodnota pole Kdy v hlavičce Přehledu (dekóduje SearchHelp.heroWhen): '' = výchozí příští 2 měsíce, '2w',
   *  '3m', 'YYYY-MM', přesná data 'YYYY-MM-DD[-YYYY-MM-DD][~N]' (formát jako #hledat=). */
  function code(w, today) {
    if (w.dateMode === 'exact') return `${w.xOut}${w.trip !== 'oneway' && w.xBack ? '-' + w.xBack : ''}${+w.xFlex ? '~' + w.xFlex : ''}`;
    const k = flexOf(w, today);
    return k && k !== '2m' ? k : '';
  }
  /** Výchozí stav výběru z formuláře w. Přesná data předvyplní jen u dateMode 'exact' (výchozí odlet za 14 dní uživatel
   *  nevybral); den, který už nejde vybrat (minulost, za hranicí, návrat před odletem), zahodí. Výchozí termín (příští
   *  2 měsíce) uživatel nevybral → otevře kalendář jako Skyscanner (hlavně „od kdy do kdy“). U přesných dat Flexibilně
   *  nic nepředvybere – jen nahlédnutí na záložku (a klik vedle panelu) by data přepsalo výchozím rozsahem. */
  function initial(w, today) {
    const oneway = w.trip === 'oneway';
    let sel = { out: null, back: null, oneway };
    if (w.dateMode === 'exact' && w.xOut && !dayState(w.xOut, today).off) {
      sel = { out: w.xOut, back: null, oneway };
      if (!oneway && w.xBack && w.xBack >= w.xOut && !dayState(w.xBack, today, sel).off) sel.back = w.xBack;
    }
    const ex = w.dateMode === 'exact', flex = ex ? null : flexOf(w, today);
    return { tab: ex || flex === '2m' ? 'exact' : 'flex', from: w.dateMode, sel, xFlex: Math.min(3, Math.max(0, +w.xFlex || 0)), flex, view: 0 };
  }
  /**
   * Stav výběru st → výsledek pro formulář (onDone), nebo null, dokud u přesných dat chybí den (Hotovo neaktivní). Jen tam:
   * návrat = odlet + 7 (jako setForm), ať pozdější přepnutí na Tam i zpět nedá návrat před odletem. Flexibilně bez volby
   * (jiný rozsah z formuláře) → jen { dateMode: 'flex', trip } – rozsah zůstane. Cesta u Flexibilně podle přepínače jen
   * s st.tripFlex (Lety); hlavička Přehledu jen tam s volným termínem uložit neumí (SearchHelp.heroWhen), tam vždy zpáteční.
   */
  function result(st, today) {
    if (st.tab === 'flex') {
      if (!st.flex && st.from === 'exact') return null; // přesná data a ve Flexibilně nic nevybráno
      return { ...H().heroWhen(st.flex, today), dateMode: 'flex', trip: st.tripFlex && st.sel.oneway ? 'oneway' : 'return' };
    }
    const { out, back, oneway } = st.sel;
    if (!out || (!oneway && !back)) return null;
    return { dateMode: 'exact', trip: oneway ? 'oneway' : 'return', xOut: out, xBack: oneway ? add(out, 7) : back, xFlex: st.xFlex };
  }
  /** Řádek nad Hotovo [tučně, podřádek]: co výběr znamená, nebo co ještě chybí. when = formulář (noci, cesta, rozsah). */
  function summary(st, today, when) {
    const r = result(st, today);
    if (!r && st.tab === 'flex') return ['Vyber termín', 'příští 2 týdny, 2 měsíce nebo celý měsíc'];
    if (!r) return st.sel.out ? [`${dDm(st.sel.out)} – …`, `vyber den návratu (nejvýš ${MAX_NIGHTS} nocí)`] : ['Vyber den odletu', st.sel.oneway ? 'jen tam' : 'potom den návratu'];
    const w = { ...when, ...r }, l = label(w, today);
    // otevřeno z poloviny Zpět v Letech (edit): další klepnutí změní jen návrat – říct to, jako Skyscanner u pole Návrat
    if (r.dateMode === 'exact') return [l.back ? `${l.out} – ${l.back}` : l.out, st.sel.edit && !st.sel.oneway ? 'vyber nový den návratu' : l.sub];
    return [l.txt, l.txt.startsWith('odlet ') ? l.sub : `odlet ${dm(w.dFrom)} – ${dm(w.dTo)} · ${l.sub}`];
  }

  /* ---------- okno / panel ---------- */
  const WD = `<div class="kdy-wd" aria-hidden="true">${['po', 'út', 'st', 'čt', 'pá', 'so', 'ne'].map(x => `<span>${x}</span>`).join('')}</div>`;
  const NEAR = ['jen tyto dny', '± 1 den', '± 2 dny', '± 3 dny'];
  // vysvětlivka teček (ať se nečtou jako cena): „svátek“ kryje státní i ostatní svátky (Vánoce, 1. 5.) – czHolidays;
  // čtečka má jméno svátku v aria-label dne
  const LEG = '<span class="kdy-leg" aria-hidden="true">svátek</span>';
  // stav (třídy, aria) kreslí paint() bez nového vykreslení – fokus i posun seznamu měsíců zůstanou; šipky ‹ › v HTML
  // před měsíci, ať jsou v pořadí Tab před dny (na počítači stejně visí nahoře nad nimi)
  function html(today) {
    const P = H().WHEN_PRESETS;
    const cal = calMonths(today).map((k, i) => {
      const g = grid(k, today);
      return `<div class="kdy-m" role="group" aria-labelledby="kdyM${i}"><div class="kdy-mt" id="kdyM${i}">${g.name}${i ? '' : LEG}</div>${WD}<div class="kdy-g">${'<span></span>'.repeat(g.lead)}${g.cells.map(c => `<button type="button" class="kdy-d${c.wknd ? ' wk' : ''}${c.hol ? ' hol' : ''}${c.today ? ' now' : ''}" data-d="${c.date}" tabindex="-1"${c.hol ? ` title="${c.hol}"` : ''}><span>${c.d}<small></small></span></button>`).join('')}</div></div>`;
    }).join('');
    const pre = Object.keys(P).map(k => { const r = H().heroWhen(k, today); return `<button type="button" class="kdy-pre" data-fx="${k}"><span class="kdy-r" aria-hidden="true"></span><span><b>${P[k].label}</b><small>odlet ${dm(r.dFrom)} – ${dm(r.dTo)}</small></span></button>`; }).join('');
    const mo = months(today).map(k => `<button type="button" class="kdy-mo" data-fx="${k}"><b>${cap(MON[+k.slice(5) - 1])}</b><small>${k.slice(0, 4)}</small></button>`).join('');
    return `<div class="kdy">
      <div class="kdy-top">
        <div class="row kdy-head"><h3>Kdy</h3><button type="button" class="icon-btn" data-close aria-label="Zavřít">${ico('M18 6L6 18M6 6l12 12')}</button></div>
        <div class="kdy-sw"><div class="seg kdy-tabs" role="group" aria-label="Termín"><button type="button" data-tab="exact">Přesná data</button><button type="button" data-tab="flex">Flexibilně</button></div>
          <div class="seg kdy-trip" role="group" aria-label="Cesta"><button type="button" data-trip="return">Tam i zpět</button><button type="button" data-trip="oneway">Jen tam</button></div></div>
      </div>
      <div class="kdy-cal">${WD}<button type="button" class="kdy-nav" data-nav="-1" aria-label="Předchozí měsíc">‹</button><button type="button" class="kdy-nav" data-nav="1" aria-label="Další měsíc">›</button><div class="kdy-ms">${cal}</div>${LEG}</div>
      <div class="kdy-flex"><div class="kdy-h">Odlet kdykoliv</div><div class="kdy-pres">${pre}</div><div class="kdy-h">Celý měsíc</div><div class="kdy-mos">${mo}</div></div>
      <div class="kdy-foot">
        <div class="kdy-near"><span class="kdy-h" aria-hidden="true">Okolní dny</span><div class="seg" role="group" aria-label="Okolní dny">${NEAR.map((t, i) => `<button type="button" data-fl="${i}">${t}</button>`).join('')}</div></div>
        <div class="kdy-sum" aria-live="polite"><b></b><span></span></div>
        <button type="button" class="linkbtn kdy-len" data-len="1" hidden>Změnit délku</button>
        <button type="button" class="btn primary kdy-done">Hotovo</button>
      </div></div>`;
  }
  const monthShift = (d, k) => {
    let y = +d.slice(0, 4), m = +d.slice(5, 7) + k;
    if (m > 12) { y++; m = 1; } else if (m < 1) { y--; m = 12; }
    return `${y}-${pad(m)}-${pad(Math.min(+d.slice(8), new Date(Date.UTC(y, m, 0)).getUTCDate()))}`;
  };
  /** Obsluha výběru v kořeni root (okno i panel): klepnutí, klávesy, překreslení stavu. finish(r) po Hotovo, len(r) po
   *  Změnit délku (r = úplný výběr, nebo null). */
  function wire(root, st, today, when, finish, len = null) {
    const days = [...root.querySelectorAll('[data-d]')], ms = [...root.querySelectorAll('.kdy-m')];
    let focusD = (st.sel.edit && st.sel.back) || st.sel.out || today; // roving tabindex: v Tab pořadí je jediný den
    const monthOf = d => ms.indexOf(days.find(b => b.dataset.d === d)?.closest('.kdy-m'));
    const show = mi => { if (mi >= 0) st.view = Math.max(0, Math.min(ms.length - 2, mi < st.view ? mi : mi > st.view + 1 ? mi - 1 : st.view)); };
    show(monthOf(focusD));
    const $r = s => root.querySelector(s), $$r = s => root.querySelectorAll(s);
    const paint = () => {
      root.dataset.mode = st.tab; // ne data-tab: ten mají tlačítka záložek a [data-tab="flex"] by trefil napřed kořen
      root.classList.toggle('kdy-tf', Boolean(st.tripFlex));
      // .seg>button: aria-pressed podle třídy on doplní observer SEG_BTN v app.js
      $$r('[data-tab]').forEach(b => b.classList.toggle('on', b.dataset.tab === st.tab));
      $$r('[data-trip]').forEach(b => b.classList.toggle('on', (b.dataset.trip === 'oneway') === st.sel.oneway));
      $$r('[data-fl]').forEach(b => b.classList.toggle('on', +b.dataset.fl === st.xFlex));
      $$r('[data-fx]').forEach(b => { b.classList.toggle('on', b.dataset.fx === st.flex); b.setAttribute('aria-pressed', String(b.dataset.fx === st.flex)); });
      const pair = Boolean(st.sel.back && st.sel.back !== st.sel.out), pickBack = pickingBack(st.sel);
      for (const b of days) {
        const d = b.dataset.d, s = dayState(d, today, st.sel, st.xFlex), end = s.role === 'out' || s.role === 'back';
        for (const k of ['out', 'back', 'in', 'near']) b.classList.toggle(k, s.role === k);
        // vybraný návrat a noci za dnes + 359 (pobyt až 45 nocí) patří k výběru – nešednout je; nový odlet z nich nezačne (off)
        b.classList.toggle('off', s.off && !s.role);
        b.classList.toggle('pair', pair && end); // pás nocí začíná a končí uprostřed krajních dnů
        b.querySelector('small').textContent = s.role === 'out' ? 'tam' : s.role === 'back' ? 'zpět' : '';
        b.setAttribute('aria-disabled', String(s.off));
        if (end) b.setAttribute('aria-pressed', 'true'); else b.removeAttribute('aria-pressed');
        b.setAttribute('aria-label', list(', ', `${long(d)} ${d.slice(0, 4)}`, b.title, s.role === 'out' ? 'odlet tam' : s.role === 'back' ? 'návrat zpět' : '',
          s.off && pickBack && d > st.sel.out ? `pobyt nejvýš ${MAX_NIGHTS} nocí` : ''));
        b.tabIndex = d === focusD ? 0 : -1;
      }
      ms.forEach((m, i) => m.classList.toggle('vis', i === st.view || i === st.view + 1)); // počítač: dva měsíce vedle sebe
      $r('[data-nav="-1"]').setAttribute('aria-disabled', String(st.view <= 0));
      $r('[data-nav="1"]').setAttribute('aria-disabled', String(st.view >= ms.length - 2));
      // souhrn (aria-live) jen při změně – listování měsíci by čtečka jinak pokaždé předčítala
      const [b, s] = summary(st, today, when);
      for (const [el, t] of [[$r('.kdy-sum b'), b], [$r('.kdy-sum span'), s]]) if (el._t !== t) el.textContent = el._t = t; // ne podle textContent: app.js tieText v něm mění mezery
      $r('.kdy-done').setAttribute('aria-disabled', String(!result(st, today)));
      // noci v souhrnu (Flexibilně, tam i zpět, vybraný termín) jdou z Délky pobytu formuláře – tady se nemění, tlačítko
      // vede k ní; bez výběru by formulář zůstal u přesných dat, kde Délka pobytu není vidět
      $r('.kdy-len').hidden = !(len && st.tab === 'flex' && !st.sel.oneway && result(st, today));
    };
    root.addEventListener('click', e => {
      const b = e.target.closest('button'), ds = b ? b.dataset : {};
      if (!b || !root.contains(b)) return;
      if (ds.tab) st.tab = ds.tab;
      else if (ds.trip) st.sel = { ...st.sel, oneway: ds.trip === 'oneway', back: ds.trip === 'oneway' ? null : st.sel.back };
      else if (ds.d) { st.sel = tap(st.sel, ds.d, today); focusD = ds.d; }
      else if (ds.fl) st.xFlex = +ds.fl;
      else if (ds.fx) st.flex = ds.fx;
      else if (ds.nav) {
        if (b.getAttribute('aria-disabled') !== 'true') st.view += +ds.nav;
        // den v pořadí Tab (roving tabindex) ve skrytém měsíci by Tab přeskočil celý kalendář – první povolený den vlevo
        const mi = monthOf(focusD), vd = [...ms[st.view].querySelectorAll('[data-d]')];
        if (mi !== st.view && mi !== st.view + 1) focusD = (vd.find(x => !dayState(x.dataset.d, today, st.sel).off) || vd[0]).dataset.d;
      }
      else if (ds.len) { len(result(st, today)); return; }
      else if (b.classList.contains('kdy-done')) {
        const r = result(st, today);
        // Hotovo bez disabled (fokus nezmizí) – jen řekne, co chybí (aria-live)
        if (r) finish(r); else $r('.kdy-sum span').textContent = st.tab === 'flex' ? 'Vyber 2 týdny, 2 měsíce nebo měsíc' : st.sel.out ? 'Vyber den návratu, nebo Jen tam' : 'Vyber den odletu';
        return;
      } else return;
      paint();
    });
    // šipky ± den / týden, Home / End začátek a konec týdne, PageUp / PageDown ± měsíc; Enter a mezerník vybere (tlačítko)
    root.addEventListener('keydown', e => {
      const b = e.target.closest && e.target.closest('[data-d]');
      if (!b || e.altKey || e.ctrlKey || e.metaKey) return;
      const d = b.dataset.d, wd = (dow(d) + 6) % 7;
      const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7, Home: -wd, End: 6 - wd }[e.key];
      const n = step !== undefined ? add(d, step) : e.key === 'PageUp' || e.key === 'PageDown' ? monthShift(d, e.key === 'PageUp' ? -1 : 1) : null;
      const t = n && days.find(x => x.dataset.d === n);
      if (!n) return;
      e.preventDefault();
      if (!t) return;
      focusD = n; show(ms.indexOf(t.closest('.kdy-m')));
      paint(); t.focus();
    });
    paint();
    // fokus dovnitř: vybraný den (jinak dnešek), ve Flexibilně vybraná volba; na telefonu měsíc dne nahoru v seznamu. Na šířku
    // roluje celý list (flights.css, max-height:500px) – posun měsíce nahoru by schoval záložky, jen dorolovat k dni mimo dohled
    const t = st.tab === 'exact' ? days.find(x => x.dataset.d === focusD) : $r('[data-fx].on') || $r('[data-tab].on');
    if (st.tab === 'exact' && t && !root.closest('.kdy-pop')) {
      if (matchMedia('(max-height:500px)').matches) t.scrollIntoView({ block: 'nearest' }); else t.closest('.kdy-m').scrollIntoView({ block: 'start' });
    }
    if (t) t.focus({ preventScroll: true });
  }

  let pop = null; // otevřený panel na počítači { el, anchor, off }
  function close(focus) {
    if (!pop) return;
    const p = pop;
    pop = null; p.off(); p.el.remove();
    p.anchor.setAttribute('aria-expanded', 'false');
    if (focus) p.anchor.focus();
  }
  /**
   * Otevře výběr: when = stav formuláře (getForm nebo hlavička), anchor = pole (panel pod ním, fokus po zavření), today,
   * onDone(w) po Hotovo (na počítači i po kliku vedle a fokusu jinam, je-li výběr úplný), tripFlex = Tam i zpět | Jen tam
   * i u Flexibilně (Lety), back = otevřeno z poloviny Zpět (Lety: první klepnutí změní jen návrat, tap), onLen = Změnit
   * délku u nocí ve Flexibilně (Lety): zavře, úplný výběr uloží jako Hotovo a zavolá onLen(). Bez změny zavře ✕,
   * Escape a Zpět (telefon); druhé klepnutí na pole panel zavře jako klik vedle.
   */
  function open({ when, anchor, today, onDone, tripFlex = false, back = false, onLen = null }) {
    if (pop) { const same = pop.anchor === anchor; pop.keep(); if (same) return; } // klik na pole zavře jako klik vedle
    const st = { ...initial(when, today), tripFlex };
    if (back && st.sel.back) st.sel.edit = true;
    const mq = matchMedia('(min-width:1024px)');
    if (!mq.matches) {
      modalOpen(html(today));
      wire(document.querySelector('#modal .kdy'), st, today, when, r => { modalClose(); onDone(r); }, onLen && (r => { modalClose(); if (r) onDone(r); onLen(); }));
      return;
    }
    // počítač: nemodální panel v buňce pole (position:relative v desktop-web.css / desktop-flights.css)
    const el = document.createElement('div');
    el.className = 'kdy-pop'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Kdy');
    // klik mimo tlačítko (název měsíce, mezera mezi dny, okraj) zaměří panel, ne <main> – fokus zůstane v panelu (Tab dál po
    // něm, Escape vrátí fokus poli); Safari a Firefox na Macu dávají fokus nejbližšímu zaměřitelnému předkovi i po kliku na tlačítko
    el.tabIndex = -1;
    el.innerHTML = html(today);
    anchor.closest('.hs-field,.field').append(el);
    // klik vedle a fokus jinam úplný výběr uloží jako Hotovo: uživatel vybere data a hned klikne na Najít lety vedle pole –
    // hledání musí vzít termín, který viděl v kalendáři. Rozdělaný výběr (jen odlet) zahodí; Escape a ✕ jen zavřou.
    // later (klik vedle): uložit až při click (zachycení – před obsluhou cíle). Lety po uložení přestaví formulář (ukáže nebo
    // skryje Délku pobytu) a mezi pointerdown a pointerup by Najít lety ujelo pod myší – klik by se ztratil. Bez kliku
    // (posun prstem, tažení) po puštění
    const keep = later => {
      const r = result(st, today);
      close();
      if (!r) return;
      if (!later) return onDone(r);
      let todo = true;
      const go = () => { if (todo) { todo = false; onDone(r); } };
      document.addEventListener('click', go, { capture: true, once: true });
      document.addEventListener('pointercancel', go, { capture: true, once: true });
      document.addEventListener('pointerup', () => setTimeout(go, 300), { capture: true, once: true });
    };
    // štítek pole (<label for>) klikem pole sám otevře/zavře – tady by ho zavřel a hned znovu otevřel bez rozdělaného výběru
    const outside = e => { if (!el.contains(e.target) && !anchor.contains(e.target) && ![...anchor.labels].some(l => l.contains(e.target))) keep(true); };
    // Escape s fokusem v panelu nebo na poli (Shift+Tab z panelu ho nezavře) panel zavře a fokus vrátí poli; s fokusem jinde
    // ho zavře potichu a Escape nechá tomu, komu patří (našeptávač Kam, okno Cestující)
    const esc = e => { if (e.key !== 'Escape') return; const a = document.activeElement; if (el.contains(a) || a === anchor) { e.stopPropagation(); close(true); } else close(); };
    // fokus jinam panel zavře – i další Shift+Tab z pole, kam se z panelu vrátil (focusout panelu ten už nepozná a panel by
    // zakryl zaměřený prvek pod sebou). Jen prvek v pořadí Tab: klik do textu stránky dá fokus <main tabindex="-1"> (klik
    // vedle panel zavře sám, outside), klik na štítek pole fokus poli
    // Lety po uložení přestaví formulář: Tab z panelu na Délku pobytu, kterou přesná data skryjí, by fokus shodil na <body>
    // (čtečka nic neohlásí, Safari začne od začátku stránky) – pak zůstane na poli Kdy
    const fin = e => { const t = e.target; if (!el.contains(t) && t !== anchor && t.tabIndex >= 0) { keep(); if (!t.getClientRects().length) anchor.focus(); } };
    // okno zúžené pod 1024 px: styly panelu platí jen od 1024 px (desktop-flights.css), bez nich by se kreslil v poli
    const narrow = () => close(el.contains(document.activeElement));
    document.addEventListener('pointerdown', outside, true);
    document.addEventListener('keydown', esc, true);
    document.addEventListener('focusin', fin, true);
    mq.addEventListener('change', narrow);
    pop = { el, anchor, keep, off: () => {
      document.removeEventListener('pointerdown', outside, true); document.removeEventListener('keydown', esc, true);
      document.removeEventListener('focusin', fin, true); mq.removeEventListener('change', narrow);
    } };
    anchor.setAttribute('aria-expanded', 'true');
    // panel by přetekl kartu formuláře / lištu hlavičky (nebo okno) vpravo – posunout doleva, nejvýš k levému okraji okna
    const box = anchor.closest('.search-card,.hero-search2'), r = el.getBoundingClientRect();
    const right = Math.min(document.documentElement.clientWidth - 16, box ? box.getBoundingClientRect().right : Infinity);
    if (r.right > right) el.style.left = `${Math.max(16 - (r.left - el.offsetLeft), el.offsetLeft - (r.right - right))}px`;
    // panel přesahuje dolů: stránku posunout jen o tolik, nejvýš ale tak, aby pole zůstalo pod lepicí lištou (scroll-padding-top
    // stránky) – na nízkém okně (notebook 1366 × 768 s lištou prohlížeče) by jinak zajelo pod ni; ke zbytku panelu se doroluje
    const over = el.getBoundingClientRect().bottom + 16 - innerHeight;
    if (over > 0) scrollBy(0, Math.min(over, el.parentElement.getBoundingClientRect().top - (parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0)));
    wire(el.firstElementChild, st, today, when, w => { close(true); onDone(w); }, onLen && (w => { close(); if (w) onDone(w); onLen(); }));
  }

  window.DatePick = { MAX_OUT, MAX_NIGHTS, months, calMonths, dayState, grid, tap, flexOf, label, code, initial, result, summary, open, close };
})();
