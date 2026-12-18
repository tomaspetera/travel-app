// Výběr termínu Kdy (public/js/datepick.js): čistá logika kalendáře a převod na stav formuláře Letů.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

// pořadí jako v index.html: recs.js (Recs.monthRange) → searchhelp.js → datepick.js
const c = { window: {} };
vm.createContext(c);
for (const f of ['recs.js', 'searchhelp.js', 'datepick.js']) vm.runInContext(readFileSync(new URL(`../public/js/${f}`, import.meta.url), 'utf8'), c);
const D = c.window.DatePick, H = c.window.SearchHelp;
const plain = (v) => JSON.parse(JSON.stringify(v));
const src = (f) => readFileSync(new URL(`../public/${f}`, import.meta.url), 'utf8');
const T = '2026-12-05'; // sobota

test('grid: týden od pondělí, víkendy, svátky ČR, minulost a odlet nejvýš dnes + 359', () => {
  const g = D.grid('2026-12', T, {}, 0);
  assert.equal(g.name, 'Prosinec 2026');
  assert.equal(g.lead, 1, '1. 12. 2026 je úterý – jedno prázdné místo za pondělí');
  assert.equal(g.cells.length, 31);
  const at = (d) => g.cells[d - 1];
  assert.deepEqual([5, 6, 7].map((d) => at(d).wknd), [true, true, false]);
  assert.deepEqual([24, 25, 26].map((d) => Boolean(at(d).hol)), [true, true, true]);
  assert.equal(at(23).hol, '');
  assert.deepEqual([1, 4, 5].map((d) => at(d).off), [true, true, false], 'minulost neaktivní, dnešek jde');
  assert.equal(at(5).today, true);
  const last = H.addDays(T, 359);
  assert.equal(last, '2027-11-29');
  assert.equal(D.dayState(last, T).off, false);
  assert.equal(D.dayState(H.addDays(T, 360), T).off, true);
  assert.equal(D.grid('2027-03', T).lead, 0, 'březen 2027 začíná pondělím');
});

test('dayState: při výběru návratu nejvýš 45 nocí (i za hranicí odletu), role tam/zpět/noci/okolní dny', () => {
  const out = '2027-11-20', sel = { out, back: null, oneway: false };
  assert.equal(D.dayState(H.addDays(out, 45), T, sel).off, false, 'návrat 45 nocí po odletu jde i za dnes + 359');
  assert.equal(D.dayState(H.addDays(out, 46), T, sel).off, true);
  assert.equal(D.dayState('2026-12-10', T, sel).off, false, 'den před odletem jde – začne nový výběr');
  // vybraný návrat za dnes + 359: klepnutí z něj nový odlet nezačne (off), ale kalendář ho nešedne jako nedostupný den
  const far = { out, back: '2027-12-10', oneway: false };
  assert.deepEqual(plain(D.dayState('2027-12-10', T, far)), { off: true, role: 'back' });
  assert.deepEqual(plain(D.dayState('2027-12-01', T, far)), { off: true, role: 'in' });
  assert.equal(D.tap(far, '2027-12-10', T), far);
  assert.match(src('js/datepick.js'), /b\.classList\.toggle\('off', s\.off && !s\.role\)/);
  const s = { out: '2026-12-12', back: '2026-12-19', oneway: false };
  assert.equal(D.dayState('2026-12-12', T, s).role, 'out');
  assert.equal(D.dayState('2026-12-19', T, s).role, 'back');
  assert.equal(D.dayState('2026-12-15', T, s).role, 'in');
  assert.equal(D.dayState('2026-12-11', T, s, 1).role, 'near');
  assert.equal(D.dayState('2026-12-21', T, s, 2).role, 'near');
  assert.equal(D.dayState('2026-12-22', T, s, 2).role, null);
  assert.equal(D.dayState('2026-12-11', T, s, 0).role, null);
  // okolní dny jen tam, kde jde den vybrat: odlet zítra ± 3 – dny před dneškem ne; čekání na návrat – ne za 45 nocí
  const tm = { out: '2026-12-06', back: null, oneway: false };
  assert.deepEqual(['2026-12-03', '2026-12-04', '2026-12-05', '2026-12-09'].map((d) => D.dayState(d, T, tm, 3).role), [null, null, 'near', 'near']);
  assert.equal(D.dayState(H.addDays('2026-12-06', 46), T, { out: '2026-12-06', back: H.addDays('2026-12-06', 45), oneway: false, edit: true }, 2).role, null);
});

test('tap: první klepnutí odlet, druhé návrat, pak znovu; den před odletem = nový odlet; Jen tam jen odlet; neaktivní den nic', () => {
  let s = { out: null, back: null, oneway: false };
  s = D.tap(s, '2026-12-12', T);
  assert.deepEqual(plain(s), { out: '2026-12-12', back: null, oneway: false });
  assert.deepEqual(plain(D.tap(s, '2026-12-10', T)), { out: '2026-12-10', back: null, oneway: false });
  assert.deepEqual(plain(D.tap(s, '2026-12-12', T)), { out: '2026-12-12', back: '2026-12-12', oneway: false }, 'týž den');
  s = D.tap(s, '2026-12-19', T);
  assert.deepEqual(plain(s), { out: '2026-12-12', back: '2026-12-19', oneway: false });
  assert.deepEqual(plain(D.tap(s, '2026-12-22', T)), { out: '2026-12-22', back: null, oneway: false }, 'po návratu nový výběr');
  assert.equal(D.tap(s, '2026-12-01', T), s, 'minulost');
  const half = { out: '2026-12-12', back: null, oneway: false };
  assert.equal(D.tap(half, H.addDays('2026-12-12', 46), T), half, 'víc než 45 nocí');
  const ow = { out: '2026-12-12', back: null, oneway: true };
  assert.deepEqual(plain(D.tap(ow, '2026-12-20', T)), { out: '2026-12-20', back: null, oneway: true });
  // z poloviny Zpět v Letech (edit, jako Skyscanner): první klepnutí změní jen návrat, odlet zůstane; den před odletem = nový
  // odlet; návrat nejvýš 45 nocí jako při výběru návratu
  const ed = { out: '2026-12-12', back: '2026-12-19', oneway: false, edit: true };
  assert.deepEqual(plain(D.tap(ed, '2026-12-22', T)), { out: '2026-12-12', back: '2026-12-22', oneway: false });
  assert.deepEqual(plain(D.tap(ed, '2026-12-10', T)), { out: '2026-12-10', back: null, oneway: false });
  assert.equal(D.tap(ed, H.addDays('2026-12-12', 46), T), ed);
  assert.equal(D.dayState(H.addDays('2026-12-12', 46), T, ed).off, true);
});

test('months a calMonths: 12 celých měsíců (běžný jen když z něj zbývají aspoň 3 dny), kalendář do odletu + 359 + 45 nocí', () => {
  assert.deepEqual(plain(D.months(T)), ['2026-12', '2027-01', '2027-02', '2027-03', '2027-04', '2027-05', '2027-06', '2027-07', '2027-08', '2027-09', '2027-10', '2027-11']);
  // z listopadu zbývají 2 dny; listopad za rok heroWhen (Recs.monthRange) nezná – nabídka končí říjnem
  assert.deepEqual(plain(D.months('2026-11-28')).slice(0, 1).concat(D.months('2026-11-28').slice(-1)), ['2026-12', '2027-10']);
  const cm = D.calMonths(T);
  assert.equal(cm[0], '2026-12');
  assert.equal(cm.at(-1), H.addDays(T, 404).slice(0, 7));
});

test('WHEN_PRESETS: výchozí „Příští 2 měsíce“ je přesně výchozí rozsah formuláře (defaultForm: +7 až +60)', () => {
  assert.deepEqual(plain(H.WHEN_PRESETS['2m']), { label: 'Příští 2 měsíce', from: 7, to: 60 });
  assert.match(src('js/flights.js'), /dFrom: addDays\(today\(\), 7\), dTo: addDays\(today\(\), 60\)/);
  assert.deepEqual(Object.keys(H.WHEN_PRESETS), ['2w', '2m', '3m']);
  assert.equal(H.WHEN_PRESETS['2w'].label, 'Příští 2 týdny');
});

test('heroWhen: rychlé volby, měsíc a přesná data (s hranicemi 359 dní a 45 nocí)', () => {
  const W = (v) => plain(H.heroWhen(v, T));
  assert.deepEqual(W(''), {});
  assert.deepEqual(W('2w'), { dateMode: 'flex', dFrom: '2026-12-06', dTo: '2026-12-19' });
  assert.deepEqual(W('2m'), { dateMode: 'flex', dFrom: '2026-12-12', dTo: '2027-02-03' });
  assert.deepEqual(W('3m'), { dateMode: 'flex', dFrom: '2026-12-12', dTo: '2027-03-05' });
  assert.deepEqual(W('2026-12-12-2026-12-19~1'), { dateMode: 'exact', trip: 'return', xOut: '2026-12-12', xBack: '2026-12-19', xFlex: 1 });
  assert.deepEqual(W('2026-12-12'), { dateMode: 'exact', trip: 'oneway', xOut: '2026-12-12', xBack: '2026-12-19', xFlex: 0 });
  assert.deepEqual(W('2026-12-05-2026-12-05'), { dateMode: 'exact', trip: 'return', xOut: '2026-12-05', xBack: '2026-12-05', xFlex: 0 });
  assert.equal(W('2027-11-29').xOut, '2027-11-29');
  for (const v of ['2027-11-30', '2026-12-04', '2026-12-12-2027-01-27', '2026-12-12-2026-12-11', '2026-02-30', '2026-12-12~4', 'toString', '__proto__', '2026-12-12-x'])
    assert.deepEqual(W(v), {}, v);
  assert.equal(W('2026-12-12-2027-01-26').xBack, '2027-01-26', '45 nocí jde');
});

const form = (o) => ({ trip: 'return', dateMode: 'flex', nMin: 5, nMax: 9, xFlex: 0, dFrom: H.addDays(T, 7), dTo: H.addDays(T, 60), ...o });

test('flexOf, label a code: souhrn pole Kdy a hodnota v hlavičce Přehledu (tam a zpět přes heroWhen)', () => {
  assert.equal(D.flexOf(form(), T), '2m');
  assert.equal(D.code(form(), T), '', 'výchozí = prázdná hodnota');
  assert.deepEqual(plain(D.label(form(), T)), { txt: 'Příští 2 měsíce', sub: '5–9 nocí', aria: 'Příští 2 měsíce, 5–9 nocí' });
  const w2 = form(H.heroWhen('2w', T));
  assert.equal(D.code(w2, T), '2w');
  assert.equal(D.label(w2, T).txt, 'Příští 2 týdny');
  const jan = form(H.heroWhen('2027-01', T));
  assert.equal(D.flexOf(jan, T), '2027-01');
  assert.equal(D.code(jan, T), '2027-01');
  assert.equal(D.label(jan, T).txt, 'Leden 2027');
  assert.equal(D.label(form({ trip: 'oneway' }), T).sub, 'jen tam');
  const odd = form({ dFrom: '2026-12-08', dTo: '2027-02-03' });
  assert.equal(D.flexOf(odd, T), null);
  assert.equal(D.code(odd, T), '');
  assert.equal(D.label(odd, T).txt, 'odlet 8. 12. – 3. 2.');

  const ex = form({ dateMode: 'exact', xOut: '2026-12-12', xBack: '2026-12-19', xFlex: 1 });
  const l = D.label(ex, T);
  assert.equal(l.txt, '12.–19. 12.', 'krátce jako jinde v aplikaci (SearchHelp.dmRange) – vejde se i do úzké hlavičky');
  assert.equal(D.label(form({ dateMode: 'exact', xOut: '2026-12-28', xBack: '2027-01-03' }), T).txt, '28. 12.–3. 1.');
  assert.equal(l.sub, '7 nocí · ± 1 den');
  assert.equal(l.out, 'so 12. 12.');
  assert.equal(l.back, 'so 19. 12.');
  // jméno pole začíná viditelným textem hlavičky (txt, sub), za ním data jako poloviny Tam | Zpět v Letech – hlasové ovládání
  // zná jen viditelný text (WCAG 2.5.3)
  assert.equal(l.aria, '12.–19. 12., 7 nocí, ± 1 den, tam so 12. 12., zpět so 19. 12.');
  assert.equal(D.code(ex, T), '2026-12-12-2026-12-19~1');
  assert.deepEqual(plain(H.heroWhen(D.code(ex, T), T)), { dateMode: 'exact', trip: 'return', xOut: '2026-12-12', xBack: '2026-12-19', xFlex: 1 });
  const ow = form({ dateMode: 'exact', trip: 'oneway', xOut: '2026-12-12', xBack: '2026-12-19', xFlex: 2 });
  assert.deepEqual([D.label(ow, T).txt, D.label(ow, T).sub, D.label(ow, T).out], ['12. 12.', 'jen tam · ± 2 dny', 'so 12. 12.']);
  assert.equal(D.label(ow, T).aria, '12. 12., jen tam, ± 2 dny, odlet so 12. 12.');
  assert.equal(D.code(ow, T), '2026-12-12~2');
  assert.equal(D.label(form({ dateMode: 'exact', xOut: '2026-12-12', xBack: '2026-12-12' }), T).sub, 'týž den');
  // starý koncept z dřívějších polí data s návratem před odletem: ne „12.–9. 12., -3 noci“ (hledání ho zastaví hláškou)
  const bad = D.label(form({ dateMode: 'exact', xOut: '2026-12-12', xBack: '2026-12-09' }), T);
  assert.deepEqual([bad.txt, bad.sub, bad.back], ['12. 12.', 'návrat před odletem', undefined]);
  assert.doesNotMatch(bad.aria, /-\d/);
});

test('initial, result a summary: výběr z formuláře a zpět do formuláře (Jen tam: návrat = odlet + 7)', () => {
  let st = D.initial(form(), T);
  assert.equal(st.tab, 'exact', 'výchozí termín uživatel nevybral – otevře kalendář');
  assert.equal(st.flex, '2m');
  assert.equal(D.initial(form({ dFrom: '2026-12-06', dTo: '2026-12-19' }), T).tab, 'flex', 'vybrané příští 2 týdny');
  st = { ...st, tab: 'flex' };
  assert.deepEqual(plain(st.sel), { out: null, back: null, oneway: false }, 'výchozí odlet za 14 dní uživatel nevybral');
  assert.deepEqual(plain(D.result(st, T)), { dateMode: 'flex', dFrom: '2026-12-12', dTo: '2027-02-03', trip: 'return' });
  assert.deepEqual(plain(D.summary(st, T, form())), ['Příští 2 měsíce', 'odlet 12. 12. – 3. 2. · 5–9 nocí']);
  assert.deepEqual(plain(D.result({ ...st, flex: '2027-02' }, T)), { dateMode: 'flex', dFrom: '2027-02-01', dTo: '2027-02-28', trip: 'return' });
  assert.deepEqual(plain(D.result({ ...st, flex: null }, T)), { dateMode: 'flex', trip: 'return' }, 'jiný rozsah zůstane');
  // Jen tam u Flexibilně jen s tripFlex (Lety); hlavička Přehledu ho s volným termínem neuloží – tam zpáteční, i když
  // z Přesných dat zůstal přepínač na Jen tam (a souhrn pak neslibuje „jen tam“)
  const ow1 = { ...st, sel: { out: null, back: null, oneway: true } };
  assert.equal(D.result({ ...ow1, tripFlex: true }, T).trip, 'oneway');
  assert.equal(D.result(ow1, T).trip, 'return');
  assert.deepEqual(plain(D.summary(ow1, T, form({ trip: 'oneway' }))), ['Příští 2 měsíce', 'odlet 12. 12. – 3. 2. · 5–9 nocí']);
  assert.equal(D.summary({ ...ow1, tripFlex: true }, T, form()).at(1), 'odlet 12. 12. – 3. 2. · jen tam');

  st = { ...st, tab: 'exact' };
  assert.equal(D.result(st, T), null);
  assert.deepEqual(plain(D.summary(st, T, form())), ['Vyber den odletu', 'potom den návratu']);
  st.sel = D.tap(st.sel, '2026-12-12', T);
  assert.equal(D.result(st, T), null, 'chybí návrat');
  assert.deepEqual(plain(D.summary(st, T, form())), ['so 12. 12. – …', 'vyber den návratu (nejvýš 45 nocí)']);
  st.sel = D.tap(st.sel, '2026-12-19', T);
  st.xFlex = 2;
  assert.deepEqual(plain(D.result(st, T)), { dateMode: 'exact', trip: 'return', xOut: '2026-12-12', xBack: '2026-12-19', xFlex: 2 });
  assert.deepEqual(plain(D.summary(st, T, form())), ['so 12. 12. – so 19. 12.', '7 nocí · ± 2 dny']);
  st.sel = { out: '2026-12-12', back: null, oneway: true };
  assert.deepEqual(plain(D.result(st, T)), { dateMode: 'exact', trip: 'oneway', xOut: '2026-12-12', xBack: '2026-12-19', xFlex: 2 });

  // otevřeno z poloviny Zpět v Letech (edit): souhrn řekne, že další klepnutí změní jen návrat; po klepnutí zase noci
  const ed = { tab: 'exact', xFlex: 0, sel: { out: '2026-12-12', back: '2026-12-19', oneway: false, edit: true } };
  assert.deepEqual(plain(D.summary(ed, T, form())), ['so 12. 12. – so 19. 12.', 'vyber nový den návratu']);
  assert.deepEqual(plain(D.summary({ ...ed, sel: D.tap(ed.sel, '2026-12-22', T) }, T, form())), ['so 12. 12. – út 22. 12.', '10 nocí']);
  assert.deepEqual(plain(D.summary({ ...ed, sel: { ...ed.sel, oneway: true, back: null } }, T, form())), ['so 12. 12.', 'jen tam']);

  // přesná data: Flexibilně nic nepředvybere, nahlédnutí na záložku (a klik vedle panelu) data nepřepíše
  const ex = D.initial(form({ dateMode: 'exact', xOut: '2026-12-12', xBack: '2026-12-19' }), T);
  assert.deepEqual([ex.tab, ex.flex], ['exact', null]);
  assert.equal(D.result({ ...ex, tab: 'flex' }, T), null);
  assert.deepEqual(plain(D.summary({ ...ex, tab: 'flex' }, T, form())), ['Vyber termín', 'příští 2 týdny, 2 měsíce nebo celý měsíc']);
  assert.equal(D.result({ ...ex, tab: 'flex', flex: '2w' }, T).dFrom, '2026-12-06');
  const back = D.initial(form({ dateMode: 'exact', xOut: '2026-12-12', xBack: '2026-12-19', xFlex: 9 }), T);
  assert.deepEqual(plain(back.sel), { out: '2026-12-12', back: '2026-12-19', oneway: false });
  assert.equal(back.xFlex, 3, '± nejvýš 3 dny');
  const stale = D.initial(form({ dateMode: 'exact', xOut: '2026-11-20', xBack: '2026-11-27' }), T);
  assert.deepEqual(plain(stale.sel), { out: null, back: null, oneway: false }, 'propadlý odlet zahodí');
  const far = D.initial(form({ dateMode: 'exact', xOut: '2026-12-12', xBack: '2027-02-12' }), T);
  assert.deepEqual(plain(far.sel), { out: '2026-12-12', back: null, oneway: false }, 'návrat za 45 nocí zahodí');
});

test('napojení: formulář Lety a hlavička Přehledu čtou a píšou stav jen přes pole Kdy', () => {
  const fl = src('js/flights.js'), html = src('index.html'), dp = src('js/datepick.js');
  assert.match(fl, /dateMode: \$\('#dateMode'\)\.value === 'exact' \? 'exact' : 'flex'/);
  assert.match(fl, /xFlex: \+\$\('#xFlex'\)\.value \|\| 0/);
  assert.match(fl, /\$\('#whenBtn'\)\.onclick = whenOpen;/);
  assert.match(fl, /function whenSet\(w\)/);
  assert.match(fl, /\$\('#heroWhen'\)\.value = DatePick\.code\(w, today\(\)\)/);
  assert.match(fl, /SearchHelp\.heroWhen\(\$\('#heroWhen'\)\.value, today\(\)\)/);
  for (const id of ['dateMode', 'xOut', 'xBack', 'xFlex', 'dFrom', 'dTo']) assert.match(html, new RegExp(`<input type="hidden" id="${id}"`), id);
  assert.match(html, /<button type="button" class="input when-btn" id="whenBtn" aria-haspopup="dialog" aria-expanded="false">/);
  assert.match(html, /<button type="button" id="heroWhen" value="" aria-haspopup="dialog" aria-expanded="false"/);
  assert.match(fl, /onDone: whenSet, tripFlex: true, back: Boolean\(e\?\.target\.closest\('\.wb-h\+\.wb-h'\)\), onLen: lenFocus \}/, 'Lety: Tam i zpět | Jen tam i u Flexibilně, polovina Zpět mění návrat, Změnit délku');
  // okolní dny platí pro odlet i návrat (flexDays) – pod oběma polovinami pole
  assert.match(fl, /half\('Zpět', l\.back, l\.sub\)/);
  assert.ok(html.indexOf('js/datepick.js') > html.indexOf('js/searchhelp.js') && html.indexOf('js/datepick.js') < html.indexOf('js/flights.js'));
  assert.doesNotMatch(html, /id="(quickRange|exactField|flexField|dateModeLbl)"/);
  // Kdy v HTML před Délkou pobytu – na počítači (desktop.css) se kreslí před ní, pořadí Tab musí odpovídat (WCAG 2.4.3);
  // telefon to nemění (Délka pobytu je sf-ref pod Upřesnit)
  assert.ok(html.indexOf('id="whenField"') < html.indexOf('id="lenField"'));
  // přístupnost okna: skupiny se jménem, živý souhrn, neaktivní dny a Hotovo aria-disabled (fokus nezmizí)
  assert.match(dp, /role="group" aria-label="Okolní dny"/);
  assert.match(dp, /role="group" aria-label="Termín"/);
  assert.match(dp, /class="kdy-sum" aria-live="polite"/);
  assert.match(dp, /b\.setAttribute\('aria-disabled', String\(s\.off\)\)/);
  assert.match(dp, /\$r\('\.kdy-done'\)\.setAttribute\('aria-disabled'/);
  assert.match(dp, /e\.key !== 'Escape'/);
});

test('Změnit délku: noci ve Flexibilně jsou z Délky pobytu – tlačítko u nich (jen Lety), výběr uloží, otevře Upřesnit a zaměří délku', () => {
  const dp = src('js/datepick.js'), fl = src('js/flights.js'), html = src('index.html');
  // hned za souhrnem (ne v něm – živá oblast by ho předčítala), před Hotovo
  assert.match(dp, /<div class="kdy-sum" aria-live="polite"><b><\/b><span><\/span><\/div>\s*<button type="button" class="linkbtn kdy-len" data-len="1" hidden>Změnit délku<\/button>\s*<button type="button" class="btn primary kdy-done">Hotovo<\/button>/);
  // jen s onLen (Lety, ne hlavička Přehledu), Flexibilně, tam i zpět a s vybraným termínem (souhrn ukazuje noci) – u přesných
  // dat noci dávají data, jen tam žádné nejsou
  assert.match(dp, /\$r\('\.kdy-len'\)\.hidden = !\(len && st\.tab === 'flex' && !st\.sel\.oneway && result\(st, today\)\);/);
  const sel = (o) => ({ ...D.initial({ dateMode: 'exact', trip: 'return', xOut: '2026-12-12', xBack: '2026-12-19' }, T), ...o });
  assert.equal(D.result(sel({ tab: 'flex' }), T), null, 'z přesných dat bez volby ve Flexibilně: tlačítko ne');
  assert.match(D.summary(sel({ tab: 'flex', flex: '2027-02' }), T, { trip: 'return', nMin: 5, nMax: 9 })[1], /5–9 nocí$/, 's volbou noci v souhrnu');
  assert.match(dp, /else if \(ds\.len\) \{ len\(result\(st, today\)\); return; \}/);
  // list i panel: zavřít, úplný výběr uložit jako Hotovo, pak k délce (panel bez návratu fokusu na pole Kdy)
  assert.match(dp, /onLen && \(r => \{ modalClose\(\); if \(r\) onDone\(r\); onLen\(\); \}\)\);/);
  assert.match(dp, /onLen && \(w => \{ close\(\); if \(w\) onDone\(w\); onLen\(\); \}\)\);/);
  assert.match(dp, /function open\(\{ when, anchor, today, onDone, tripFlex = false, back = false, onLen = null \}\)/);
  assert.doesNotMatch(src('js/app.js') + fl.replace(/onLen: lenFocus/, ''), /onLen:/, 'hlavička Přehledu tlačítko nemá');
  // lenFocus: Upřesnit otevřené, fokus na vybranou délku (ne pole nocí – klávesnice na telefonu)
  const f = fl.slice(fl.indexOf('  function lenFocus() {'), fl.indexOf('  // Hotovo: jen pole termínu'));
  const calls = [], btn = { scrollIntoView: (o) => calls.push(['scroll', o.block]), focus: (o) => calls.push(['focus', o.preventScroll]) };
  const st = new Function('$', 'refineUi', `let refineOpen = false; ${f}; lenFocus(); return refineOpen;`)((s) => (s === '#lenPreset .on' ? btn : null), (m) => calls.push(['refineUi', m]));
  assert.equal(st, true, 'Upřesnit otevřené');
  assert.deepEqual(calls, [['refineUi', false], ['scroll', 'center'], ['focus', true]]);
  // vybraná délka je tmavá – výchozí obrys fokusu prohlížeče na ní splývá, proto vlastní
  assert.match(src('css/atlas.css'), /\n\.seg button:focus-visible\{outline:2px solid var\(--text\);outline-offset:2px\}/);
  // ruční počet nocí hned do souhrnu Kdy a Upřesnit; pod poli hranice 45 nocí a kudy dál
  assert.match(fl, /\['#nMin', '#nMax'\]\.forEach\(s => \$\(s\)\.addEventListener\('change', \(\) => \{ syncFormUI\(\); if \(carMode\(\)\) refreshOrigins\(\); \}\)\);/);
  assert.match(html, /<small class="faint nights-hint" id="nightsHint">nejvýš 45 nocí – na delší pobyt zvol Jen tam<\/small>/);
  assert.equal((html.match(/aria-describedby="nightsHint"/g) || []).length, 2, 'obě pole nocí');
  assert.equal(D.MAX_NIGHTS, 45);
});

test('Celý měsíc a Recs.monthRange: konec nikdy za hranicí hledání (dnes + 359) – každý den přestupného i nepřestupného roku', () => {
  // v prvních 5 dnech měsíce (přes 29. 2. šesti) končil měsíc za 11 měsíců za hranicí: Hotovo a Najít lety pak skončily
  // toastem „Konec rozsahu je příliš daleko“ (flights.js) – výběr nabízel volbu, kterou hledání vzápětí odmítlo
  const R = c.window.Recs;
  for (let t = '2027-01-01'; t <= '2028-12-31'; t = H.addDays(t, 1)) {
    const max = H.addDays(t, 359), ms = D.months(t);
    assert.ok(ms.length >= 11 && ms.length <= 12, t);
    for (const k of ms) {
      const r = H.heroWhen(k, t);
      assert.ok(r.dFrom <= r.dTo && r.dTo <= max && r.dTo.slice(0, 7) === k, `${t} ${k} ${r.dTo}`);
      // pole i hlavička termín poznají (zbytek měsíce se může krýt s Příští 2 týdny – pak se jmenuje tak, rozsah je týž)
      assert.deepEqual(plain(H.heroWhen(D.flexOf(form(r), t), t)), plain(r), `${t} ${k}`);
    }
    for (let m = 1; m <= 12; m++) { const r = R.monthRange(m, t); if (r) assert.ok(r.dTo <= max, `${t} ${m}`); }
  }
  assert.deepEqual(plain(H.heroWhen('2027-11', T)), { dateMode: 'flex', dFrom: '2027-11-01', dTo: '2027-11-29' });
  assert.equal(D.label(form(H.heroWhen('2027-11', T)), T).txt, 'Listopad 2027');
});

test('panel na počítači: klik do prázdna ho nezavře, fokus jinam a Escape, aria-expanded, štítek pole, Tab po listování', () => {
  const dp = src('js/datepick.js'), css = src('css/desktop-flights.css');
  // klik mimo tlačítko (a v Safari / Firefoxu na Macu i na tlačítko) dá fokus nejbližšímu zaměřitelnému předkovi – panelu,
  // ne <main>: fokus zůstane v panelu (Tab dál po něm, Escape vrátí fokus poli)
  assert.match(dp, /el\.className = 'kdy-pop';[^\n]*\n(?:\s*\/\/[^\n]*\n)*\s*el\.tabIndex = -1;/);
  // fokus jinam zavře panel na dokumentu (focusin), ne focusout panelu: Shift+Tab z panelu skončí na poli, kde panel zůstane,
  // a další Shift+Tab z pole už focusout panelu nedá – panel by zakryl zaměřený prvek pod sebou (WCAG 2.4.11). Jen prvek
  // v pořadí Tab: klik na štítek pole / text stránky dá fokus poli nebo <main tabindex="-1"> – to ne
  assert.match(dp, /const fin = e => \{ const t = e\.target; if \(!el\.contains\(t\) && t !== anchor && t\.tabIndex >= 0\) \{ keep\(\);/);
  assert.match(dp, /document\.addEventListener\('focusin', fin, true\);/);
  assert.match(dp, /document\.removeEventListener\('focusin', fin, true\)/);
  assert.doesNotMatch(dp, /addEventListener\('focusout'/);
  assert.match(css, /@media \(min-width:1024px\)\{[\s\S]*\.kdy-pop:focus\{outline:none\}/);
  // klik vedle, fokus jinam i druhý klik na pole úplný výběr uloží jako Hotovo (result → onDone): uživatel vybere data a hned
  // klikne na Najít lety – hledalo se dřív výchozí Příští 2 měsíce. Rozdělaný výběr (result null) zahodí. Klik vedle uloží
  // až při click (zachycení, před obsluhou cíle): Lety po uložení přestaví formulář a Najít lety by ujelo pod myší
  assert.match(dp, /const keep = later => \{\s*const r = result\(st, today\);\s*close\(\);\s*if \(!r\) return;\s*if \(!later\) return onDone\(r\);/);
  assert.match(dp, /const go = \(\) => \{ if \(todo\) \{ todo = false; onDone\(r\); \} \};\s*document\.addEventListener\('click', go, \{ capture: true, once: true \}\);/);
  assert.match(dp, /const outside = e => \{ if \(!el\.contains\(e\.target\)[^\n]*\) keep\(true\); \};/);
  assert.match(dp, /if \(pop\) \{ const same = pop\.anchor === anchor; pop\.keep\(\); if \(same\) return; \}/);
  assert.match(dp, /pop = \{ el, anchor, keep, off:/);
  // Escape na dokumentu jen po dobu otevření: s fokusem v panelu nebo na poli zavře a vrátí fokus poli (a dál ho nepustí);
  // s fokusem jinde panel zavře potichu a Escape nechá tomu, komu patří (našeptávač Kam, okno Cestující)
  assert.match(dp, /const esc = e => \{ if \(e\.key !== 'Escape'\) return; const a = document\.activeElement; if \(el\.contains\(a\) \|\| a === anchor\) \{ e\.stopPropagation\(\); close\(true\); \} else close\(\); \};/);
  assert.match(dp, /document\.addEventListener\('keydown', esc, true\);/);
  assert.match(dp, /document\.removeEventListener\('keydown', esc, true\)/);
  // okno zúžené pod 1024 px panel zavře (jeho styly platí jen od 1024 px); přepnutí sekce taky (app.js go)
  assert.match(dp, /mq\.addEventListener\('change', narrow\);/);
  assert.match(dp, /mq\.removeEventListener\('change', narrow\)/);
  assert.match(dp, /window\.DatePick = \{[^}]*\bclose \};/);
  assert.match(src('js/app.js'), /function go\(v, opts = \{\}\) \{[^]*?window\.DatePick\?\.close\(\);[^]*?activeView = v;/);
  // nízké okno: stránka se posune nejvýš tak, aby pole zůstalo pod lepicí lištou (scroll-padding-top), ne celý panel nahoru
  assert.doesNotMatch(dp, /el\.scrollIntoView\(/);
  assert.match(dp, /scrollBy\(0, Math\.min\(over, el\.parentElement\.getBoundingClientRect\(\)\.top - \(parseFloat\(getComputedStyle\(document\.documentElement\)\.scrollPaddingTop\) \|\| 0\)\)\)/);
  assert.match(dp, /anchor\.setAttribute\('aria-expanded', 'true'\)/);
  assert.match(dp, /p\.anchor\.setAttribute\('aria-expanded', 'false'\)/);
  // klik na <label for> pole: ne zavřít a hned znovu otevřít (bez rozdělaného výběru)
  assert.match(dp, /!\[\.\.\.anchor\.labels\]\.some\(l => l\.contains\(e\.target\)\)/);
  // šipky ‹ ›: den v pořadí Tab musí zůstat ve viditelném měsíci, šipky v HTML před dny
  assert.match(dp, /if \(mi !== st\.view && mi !== st\.view \+ 1\) focusD = /);
  assert.ok(dp.indexOf('data-nav="-1"') < dp.indexOf('<div class="kdy-ms">'));
  // kořen data-mode (data-tab mají tlačítka záložek)
  assert.match(dp, /root\.dataset\.mode = st\.tab;/);
  // Tab z panelu na prvek, který uložení skryje (Délka pobytu u přesných dat) – fokus zůstane na poli, ne na <body>
  assert.match(dp, /keep\(\); if \(!t\.getClientRects\(\)\.length\) anchor\.focus\(\);/);
  assert.doesNotMatch(src('css/flights.css'), /\.kdy\[data-tab=/);
});

test('list na telefonu: Okolní dny jen u přesných dat, telefon na šířku roluje celý list, vysvětlivka svátků', () => {
  const css = src('css/flights.css');
  // Flexibilně Okolní dny nečte (result) – skrývací pravidlo nesmí přebít pozdější pravidlo se stejnou váhou bez [data-mode]
  assert.match(css, /\.kdy\[data-mode="flex"\] :is\(\.kdy-cal,\.kdy-near\)[^{]*\{display:none\}/);
  for (const m of css.matchAll(/([^{}]*\.kdy-near)\{([^}]*)\}/g)) {
    if (/display:(?!none)/.test(m[2])) assert.match(m[1], /\[data-mode="exact"\]/, m[1].trim());
  }
  // na šířku (~370 px vysoký list) kalendáři mezi hlavičkou a patičkou nezbylo místo – roluje celý list, Hotovo zůstane dole
  assert.match(css, /@media \(max-height:500px\)\{\s*\.modal:has\(>\.kdy\)\{overflow-y:auto\}\s*\.modal>\.kdy\{flex:none\}\s*\.modal>\.kdy :is\(\.kdy-cal,\.kdy-flex\)\{flex:none;overflow:visible\}\s*\.modal>\.kdy \.kdy-foot\{position:sticky;bottom:0;z-index:4\}/);
  // vysvětlivka teček svátků čtečce nic nepřidá (jméno skupiny měsíce je nadpis přes aria-labelledby, svátek má den sám);
  // v listu jen v nadpisu prvního měsíce (místo navíc nezabere), ta pod měsíci je pro panel na počítači
  const js = src('js/datepick.js');
  assert.match(js, /const LEG = '<span class="kdy-leg" aria-hidden="true">svátek<\/span>';/);
  assert.match(js, /id="kdyM\$\{i\}">\$\{g\.name\}\$\{i \? '' : LEG\}<\/div>/);
  assert.match(css, /\.kdy-cal>\.kdy-leg\{display:none\}/);
});
