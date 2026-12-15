// Data uživatele: návod „Letsi na plochu“ na iPhonu (pwa.js iosSteps), otevření sdílené cesty s vlastní rozpracovanou
// (trip.js importFromHash), plné úložiště (app.js save) a poškozený uložený stav (app.js fixState).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const APP = read('public/js/app.js');
const grab = (start, end) => { const a = APP.indexOf(start); assert.ok(a >= 0, start); return APP.slice(a, APP.indexOf(end, a)); };
const plain = (x) => JSON.parse(JSON.stringify(x));

test('iPhone „Letsi na plochu“: neslibuje uložené cesty (aplikace na ploše má vlastní úložiště), s daty nabídne přenos', () => {
  const ctx = { window: {}, URL, console, setTimeout, clearTimeout, AbortController, AbortSignal };
  vm.createContext(ctx);
  vm.runInContext(read('public/js/pwa.js'), ctx, { filename: 'pwa.js' });
  const { iosSteps } = ctx.window.Pwa;
  const empty = iosSteps('[ikona]', false), full = iosSteps('[ikona]', true);
  assert.doesNotMatch(read('public/js/pwa.js'), /uložené cesty a plány uvidíš/);
  assert.match(empty, /Sdílet<\/b> \[ikona\]/);
  assert.match(empty, /cesty, které si v ní uložíš, uvidíš i bez internetu/);
  assert.equal((empty.match(/<li>/g) || []).length, 3, 'prázdné zařízení: není co přenášet');
  assert.doesNotMatch(empty, /pwaXfer/);
  assert.equal((full.match(/<li>/g) || []).length, 4);
  assert.match(full, /nepřenesou samy – má vlastní úložiště/);
  assert.match(full, /Mám odkaz z jiného zařízení/);
  assert.match(full, /id="pwaXfer"/);
  // tlačítko otevře přenos (transfer.js), krok s přenosem jen s modulem přenosu
  assert.match(read('public/js/pwa.js'), /x\.onclick = \(\) => \{ modalClose\(\); Transfer\.open\(\); \}/);
  assert.match(read('public/js/pwa.js'), /const data = Boolean\(window\.Transfer\) && \(!window\.Backup \|\| !Backup\.isEmpty\(Backup\.countsNow\(\)\)\)/);
});

test('web na telefonu – list instalace na iPhonu: s uloženými věcmi upozornění a Přenést (schránka, ruční kopírování, soubor), bez nich jen návod', async () => {
  const src = read('public/js/pwa.js');
  const part = src.slice(src.indexOf('  const I = (n) =>'), src.indexOf('  api.sheet = sheet;'));
  const movable = /^ {2}function movable\(c, txt\) \{[\s\S]*?^ {2}\}$/m.exec(src)[0];
  const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
  const st = { html: '', els: {}, counts: {}, copied: true, link: true, downloads: 0, toasts: [], focus: 0 };
  const ctx = {
    navigator: { userAgent: IPHONE, platform: 'iPhone', maxTouchPoints: 5 },
    location: { host: 'letsi.cz', origin: 'https://letsi.cz', pathname: '/', protocol: 'https:', href: 'https://letsi.cz/' },
    modalOpen: (h) => { st.html = h; st.els = {}; },
    modalClose: () => {},
    toast: (t) => st.toasts.push(t),
    // querySelector: otevřené okno (xfer) i nadpis bloku, na který po Přenést přejde fokus
    document: { getElementById: (id) => (st.html.includes(`id="${id}"`) ? (st.els[id] ||= {}) : null), querySelector: () => ({ focus: () => { st.focus++; } }) },
    esc: (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`),
    Backup: {
      countsNow: () => ({ trips: 0, watch: 0, pins: 0, fav: 0, mute: 0, visited: 0, home: true, own: 0, ...st.counts }),
      countsTxt: (c) => [c.trips ? `${c.trips} cesty` : '', c.watch ? `${c.watch} hlídané ceny` : '', c.home ? 'domov (odkud létáš)' : ''].filter(Boolean).join(' · '),
      snapshot: () => '{"trips":[1,2]}', download: () => { st.downloads++; },
    },
    Transfer: { KIND: 'sync', fit: () => ({ link: st.link }) },
    ShareLink: { prepare: () => ({ url: null }), copy: async (k, json) => { assert.equal(k, 'sync'); assert.equal(json, '{"trips":[1,2]}'); return { url: 'https://letsi.cz/#sync=zABC', copied: st.copied }; } },
  };
  ctx.window = ctx;
  vm.createContext(ctx);
  vm.runInContext(`${movable}\n${part}\nthis.sheet = sheet;`, ctx, { filename: 'pwa.js' });
  const click = async (id) => { assert.ok(st.els[id] && st.els[id].onclick, id); await st.els[id].onclick(); };
  const steps = () => (st.html.match(/<li>/g) || []).length;

  // nic uloženého: žádné upozornění, kroky a Teď ne
  ctx.sheet('ios');
  assert.match(st.html, /<h2>Letsi na plochu iPhonu<\/h2><p>Zdarma, bez App Store\.<\/p>/);
  assert.doesNotMatch(st.html, /ins-pozor|insXfer/);
  assert.equal(steps(), 3);
  assert.match(st.html, /Když ho nevidíš, je pod ⋯\./, 'opatrně: Sdílet v novějším Safari pod ⋯');
  assert.match(st.html, /Hledej rovnou v aplikaci/);
  assert.match(st.html, /<b>Máš Letsi už na ploše\?<\/b> Otevři Letsi z plochy\./, 'bez „otevři ji“ – shoda rodu s názvem');
  assert.match(st.html, /id="insLater">Teď ne/);

  // uložené věci: výrazné upozornění se skutečným počtem (bez domova), Přenést a Nepřenášet
  st.counts = { trips: 2, watch: 3 };
  ctx.sheet('ios');
  assert.match(st.html, /<div class="ins-pozor" role="note">/);
  assert.match(st.html, /Co máš uložené tady v\u00a0Safari, se do aplikace samo nepřenese\./);
  assert.match(st.html, /Aplikace začne prázdná\. Uloženo tady: <b>2\u00a0cesty · 3\u00a0hlídané ceny<\/b> – nic z\u00a0toho nezmizí\./);
  assert.match(st.html, /id="insXfer"><span class="ico i-sdilet" aria-hidden="true"><\/span> Přenést do aplikace<\/button>/);
  assert.match(st.html, /id="insSkip">Nepřenášet, začnu znovu/);
  assert.doesNotMatch(st.html, /Teď ne|Hledej rovnou/);
  assert.doesNotMatch(st.html, /<h2>[^<]*\p{Extended_Pictographic}/u, 'nadpis bez emoji');
  await click('insSkip');
  assert.doesNotMatch(st.html, /ins-pozor/, 'nepřenášet: upozornění zmizí, zůstane návod');
  assert.match(st.html, /Hledej rovnou v aplikaci/);

  // Přenést: odkaz ve schránce → krok 4 s vložením v aplikaci
  ctx.sheet('ios');
  await click('insXfer');
  assert.match(st.html, /Odkaz s\u00a0tvými věcmi mám zkopírovaný\./);
  assert.equal(steps(), 4);
  assert.match(st.html, /<b>Další → Přenést do jiného zařízení<\/b>\. Vlož odkaz, klepni na <b>Načíst<\/b> a pak <b>Přenést sem<\/b>/);
  assert.match(st.html, /id="insXfer">Zkopírovat znovu/);
  assert.equal(st.focus, 1, 'čtečka: fokus na nadpis nového bloku, ne na okno');
  assert.match(st.html, /<ol class="ins-kroky" role="list"/, 'Safari s VoiceOverem: seznam i bez odrážek');
  // schránka odmítla: odkaz k ručnímu zkopírování
  st.copied = false;
  await click('insXfer');
  assert.match(st.html, /Odkaz se nepodařilo zkopírovat samo\./);
  assert.match(st.html, /<input class="ins-ruc" id="insUrl" type="text" readonly value="https:\/\/letsi\.cz\/#sync=zABC"/);
  assert.equal(steps(), 4);
  // odkaz v poli escapovaný (dnes ho skládá ShareLink, pojistka pro jiný tvar)
  st.html = '';
  ctx.sheet('ios', 'hand', 'https://letsi.cz/"><b>#sync=z');
  assert.match(st.html, /value="https:\/\/letsi\.cz\/&#34;&#62;&#60;b&#62;#sync=z"/);
  // na odkaz moc: soubor zálohy a obnova v aplikaci
  st.link = false;
  ctx.sheet('ios');
  await click('insXfer');
  assert.match(st.html, /Tvých věcí je na odkaz moc\./);
  assert.match(st.html, /<b>Další → Záloha do souboru → Obnovit ze zálohy<\/b>/);
  await click('insFile');
  assert.equal(st.downloads, 1);

  // iPad: Sdílet nahoře se záložní větou; krok 4 i bez Další – na šířku je Přenést vlevo dole v panelu
  st.link = true;
  ctx.navigator.userAgent = IPHONE.replace('iPhone; CPU iPhone OS', 'iPad; CPU OS');
  ctx.sheet('ios');
  assert.match(st.html, /<h2>Letsi na plochu iPadu<\/h2>/);
  assert.match(st.html, /Klepni na <b>Sdílet<\/b> nahoře vpravo vedle adresy\.<small>Když ho nevidíš, je pod ⋯\.<\/small>/);
  await click('insXfer');
  assert.match(st.html, /klepni na <b>Přenést do jiného zařízení<\/b> \(v\u00a0<b>Další<\/b> vpravo dole, nebo vlevo dole v\u00a0panelu\)\. Vlož odkaz/);
  assert.doesNotMatch(st.html, /vpravo dole klepni na <b>Další/);
  st.link = false;
  ctx.sheet('ios');
  await click('insXfer');
  assert.match(st.html, /vlevo dole v\u00a0panelu\) → <b>Obnovit ze souboru zálohy → Obnovit ze zálohy<\/b>\. Vyber stažený soubor/);
  ctx.navigator.userAgent = IPHONE;

  // Chrome na iPhonu: Sdílet v adresním řádku, „Nejde to? Otevři v Safari“ s Kopírovat odkaz; „v tomhle prohlížeči“
  st.link = true;
  ctx.navigator.userAgent = IPHONE.replace('Version/18.0', 'CriOS/131.0.6778.73');
  ctx.sheet('ios');
  assert.match(st.html, /Klepni na <b>Sdílet<\/b> vpravo v adresním řádku\./);
  assert.match(st.html, /Co máš uložené tady v\u00a0tomhle prohlížeči,/);
  assert.match(st.html, /<b>Nejde to\?<\/b> Otevři letsi\.cz v Safari\. <button type="button" class="ins-lnk" id="insAddr">Zkopírovat odkaz<\/button>/);

  // Instagram: otevřít v prohlížeči, s přenosem do prohlížeče, hledat jde i tady
  ctx.navigator.userAgent = `${IPHONE} Instagram 300.0`;
  st.counts = { trips: 1 };
  ctx.sheet('inapp');
  assert.match(st.html, /<h2>Otevři Letsi v prohlížeči<\/h2><p>V\u00a0Instagramu se Letsi nainstalovat nedá\.<\/p>/);
  assert.match(st.html, /Co máš uložené tady v\u00a0Instagramu, v prohlížeči nebude\./);
  assert.match(st.html, /Přenést do prohlížeče/);
  assert.match(st.html, /Vyber <b>Otevřít v Safari<\/b>/);
  assert.match(st.html, /id="insAddr">Zkopírovat adresu stránky/);
  assert.match(st.html, /Hledat můžeš i tady, jen instalace chce prohlížeč\./);
  assert.doesNotMatch(st.html, /intent:/, 'Otevřít v Chromu jen na Androidu');
  ctx.navigator.userAgent = 'Mozilla/5.0 (Linux; Android 14; K; wv) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36 Instagram 300.0';
  ctx.sheet('inapp');
  // Android: ⋮ svisle; Otevřít v Chromu věci nenese – dokud nejsou přenesené, je bílé (nejsilnější je Přenést)
  assert.match(st.html, /Klepni na <b>⋮<\/b> vpravo nahoře\.<\/span><span class="ins-tile" aria-hidden="true"><svg [^>]*><circle cx="12" cy="5"/);
  assert.match(st.html, /<a class="ins-wide ins-bila" href="intent:\/\/letsi\.cz\/#Intent;scheme=https;package=com\.android\.chrome;S\.browser_fallback_url=https%3A%2F%2Fletsi\.cz%2F;end">Otevřít v Chromu<\/a>/);
  st.counts = {};
  ctx.sheet('inapp');
  assert.match(st.html, /<a class="ins-wide" href="intent:/, 'bez uložených věcí je Otevřít v Chromu hlavní tlačítko');

  // Android bez dialogu: 2 kroky přes menu, data se přenášet nemusí; Edge má menu dole a Přidat do telefonu
  ctx.navigator.userAgent = 'Mozilla/5.0 (Linux; Android 14; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
  ctx.sheet('android');
  assert.equal(steps(), 2);
  assert.match(st.html, /Klepni na <b>⋮<\/b> vpravo nahoře v prohlížeči\.<small>Když máš adresní řádek dole, je ⋮ vpravo dole\.<\/small><\/span><span class="ins-tile" aria-hidden="true"><svg [^>]*><circle cx="12" cy="5"/);
  // Custom Tabs (odkaz z Gmailu, WhatsAppu) mají UA Chromu, v jejich ⋮ instalace není – jen Otevřít v Chromu
  assert.match(st.html, /<b>Nevidíš to\?<\/b> V menu vyber Otevřít v Chromu a zkus to tam\./);
  assert.match(st.html, /Na Androidu se nic přenášet nemusí\./);
  assert.doesNotMatch(st.html, /ins-pozor/);
  ctx.navigator.userAgent += ' EdgA/131.0.0.0';
  ctx.sheet('android');
  assert.match(st.html, /Vyber <b>Přidat do telefonu<\/b>/);
  assert.doesNotMatch(st.html, /Otevřít v Chromu/, 'Edge je samostatný prohlížeč');

  // install(): listy jen na webu v telefonu, jinak dnešní návod pro iPhone (iosHint); s dialogem prohlížeče rovnou dialog
  assert.match(src, /const m = mode\(\);\n\s*if \(m && webm\(\)\) sheet\(m\);\n\s*else if \(m === 'ios'\) iosHint\(\);/);
});

test('poškozený uložený stav: pole, která nejsou seznamem, jsou prázdný seznam, v Mých cestách jen objekty; ostatní data zůstanou', () => {
  const ctx = vm.createContext({});
  vm.runInContext(`${grab('function fixState(s)', '// Ceny letů jsou od pv 2')}\nthis.fixState = fixState;`, ctx);
  const fix = (s) => plain(ctx.fixState(s));
  assert.deepEqual(fix({ trips: null, home: 'PRG' }), { trips: [], visited: [], watch: [], recent: [], fav: [], mute: [], pins: [], viewed: [], home: 'PRG' });
  assert.deepEqual(fix({ trips: {} }).trips, []);
  assert.deepEqual(fix({ trips: [], watch: null }).watch, []);
  assert.deepEqual(fix({ trips: [null, { name: 'Řím' }, 5, 'x', [1]] }).trips, [{ name: 'Řím', days: {}, checklist: [] }]);
  const ok = { visited: ['PT'], trips: [{ name: 'Lisabon', days: {}, checklist: [] }], watch: [{ id: 1 }], recent: [], fav: [], mute: [], pins: [], viewed: [] };
  assert.deepEqual(fix(plain(ok)), ok, 'zdravý stav beze změny');
  // load() opraví stav, ještě než se z něj cokoli čte
  assert.match(APP, /migratePrices\(fixState\(Object\.assign\(defState\(\), d\)\), d\.pv\)/);
});

test('plné nebo zablokované úložiště: save() vrátí false a řekne to jednou za návštěvu (ne při každém uložení), s nabídkou zálohy', () => {
  const toasts = [];
  let opened = 0;
  const ctx = vm.createContext({
    S: { visited: ['PT'] }, LS: 'atlas_v1', JSON,
    localStorage: { setItem() { throw Object.assign(new Error('quota'), { name: 'QuotaExceededError' }); }, removeItem() {} },
    toast: (...a) => toasts.push(a), window: { Backup: { open: () => opened++ } },
  });
  ctx.Backup = ctx.window.Backup;
  vm.runInContext(`${grab('let saveWarned = false;', 'let curIso = null;')}\nthis.save = save;`, ctx);
  assert.equal(ctx.save(), false);
  assert.equal(ctx.save(), false);
  assert.equal(toasts.length, 1, 'jen jednou');
  const [msg, kind, ms, act] = toasts[0];
  assert.match(msg, /^Prohlížeč teď nic neukládá – změny po zavření zmizí/);
  assert.match(msg, /zálohu/);
  assert.deepEqual([kind, ms >= 6000, act.label], ['err', true, 'Záloha']);
  act.run();
  assert.equal(opened, 1);
  // uložení se povede → true, bez hlášky
  ctx.localStorage.setItem = () => {};
  assert.equal(ctx.save(), true);
  assert.equal(toasts.length, 1);
});

/* ---------- otevření sdílené cesty (trip.js importFromHash) ---------- */
const leg = (from, to, date) => ({ from, to, date, dep: `${date}T10:00:00`, arr: `${date}T14:00:00`, hasTime: true });
const tripOf = (label, to, created, over = {}) => ({ v: 1, created, adults: 2, bags: 'none', booked: {}, step: 'summary', ground: {}, flight: { out: leg('PRG', to, '2099-03-12'), back: leg(to, 'PRG', '2099-03-19'), flightCzk: 5000 }, dest: { label, cc: 'IT', lat: 41.9, lon: 12.5 }, stay: { mode: 'manual', name: `Hotel ${label}`, totalCzk: 8000 }, car: null, plan: null, ...over });
const hashOf = (t) => '#trip=' + Buffer.from(JSON.stringify(t)).toString('base64url');

/** Průvodce cestou v node:vm s odkazem v adrese: zachycené hlášky, otázky a přechody. */
function wizard(mine, link) {
  const ctx = { window: {}, URLSearchParams, TextEncoder, TextDecoder, btoa, atob, console, URL, Intl, setTimeout, clearTimeout, CompressionStream, DecompressionStream };
  vm.createContext(ctx);
  vm.runInContext(read('public/js/sharelink.js'), ctx, { filename: 'sharelink.js' });
  const helpers = APP.match(/^const (esc|safeUrl|pad|fmtYMD|fmtDate|czk) = .*$/gm);
  vm.runInContext(`var ShareLink = window.ShareLink;\n${helpers.join('\n')}\nvar byIso = { IT: { iso2: 'IT', cs: 'Itálie' }, ES: { iso2: 'ES', cs: 'Španělsko' } }; var S = {}; var flag = (iso) => iso; var PACK = ['Pas / OP'];
    var $ = () => ({ innerHTML: '', value: '' }); var $$ = () => []; var save = () => true; var toasts = []; var gone = [];
    var toast = (...a) => toasts.push(a); var go = (...a) => gone.push(a);`, ctx);
  vm.runInContext(read('public/js/trip.js'), ctx, { filename: 'trip.js' });
  ctx.location = { origin: 'https://letsi.example', pathname: '/', hash: hashOf(link) };
  ctx.history = { replaceState: (s, title, h) => { ctx.location.hash = h; } };
  ctx.asked = [];
  ctx.answer = false;
  ctx.confirm = (m) => { ctx.asked.push(m); return ctx.answer; };
  ctx.S.trips = [];
  ctx.S.trip = plain(mine);
  return ctx;
}
const friend = tripOf('Řím', 'FCO', 11, { dest: { label: 'Řím', cc: 'IT', lat: 41.9, lon: 12.5 } });

test('sdílená cesta s vlastní rozpracovanou: vlastní se uloží do Mých cest a zůstane tam – bez strašení otázkou', async () => {
  const c = wizard(tripOf('Madrid', 'MAD', 77, { dest: { label: 'Madrid', cc: 'ES', lat: 40.4, lon: -3.7 } }), friend);
  assert.equal(await c.window.Trip.importFromHash(), true);
  assert.deepEqual(c.asked, [], 'bez otázky');
  assert.equal(c.S.trip.dest.label, 'Řím');
  assert.ok(c.S.trip.shared, 'cesta z odkazu je sdílená');
  assert.deepEqual(c.S.trips.map((x) => [x.tripId, Boolean(x.auto)]), [[77, false]], 'Madrid v Mých cestách (natrvalo, ne jen sám uložený)');
  assert.equal(c.toasts.at(-1)[0], 'Sdílená cesta je načtená – Madrid zůstává v Mých cestách');
});

test('sdílená cesta přes jinou neuloženou sdílenou: srozumitelná otázka, po Zrušit hláška s nabídkou „Uložit svou a otevřít“', async () => {
  const mine = tripOf('Lisabon', 'LIS', 55, { dest: { label: 'Lisabon', cc: 'ES', lat: 38.7, lon: -9.1 }, shared: { on: null } }); // sdílená = sama se neukládá
  const c = wizard(mine, friend);
  assert.equal(await c.window.Trip.importFromHash(), false);
  assert.equal(c.asked.length, 1);
  assert.equal(c.asked[0], 'Otevíráš sdílenou cestu (Řím). Tvoje rozpracovaná cesta (Lisabon) není uložená v Mých cestách – nahradit ji?');
  assert.deepEqual([c.S.trip.dest.label, c.location.hash, c.S.trips.length], ['Lisabon', '#trip', 0], 'nic se nezměnilo');
  const [msg, kind, , act] = c.toasts.at(-1);
  assert.deepEqual([msg, kind, act.label], ['Sdílenou cestu neotevírám – tvoje zůstala, jak byla', 'info', 'Uložit svou a otevřít']);
  // později: uloží Lisabon do Mých cest a otevře Řím (už bez otázky)
  act.run();
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(c.asked.length, 1, 'podruhé se neptá');
  assert.equal(c.S.trip.dest.label, 'Řím');
  assert.deepEqual(c.S.trips.map((x) => x.tripId), [55]);
  assert.deepEqual(plain(c.gone.at(-1)), ['trip', { noHash: true }]);
  assert.equal(c.toasts.at(-1)[0], 'Sdílená cesta je načtená – Lisabon zůstává v Mých cestách');
});
