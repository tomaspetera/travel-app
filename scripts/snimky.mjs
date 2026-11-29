#!/usr/bin/env node
// Snímkový test rozvržení (spouští se ručně, v CI ne – CI nemá prohlížeč a projekt nemá závislosti):
//
//   node scripts/snimky.mjs http://localhost:3101 <složka>        vyfotí sadu obrazovek
//   node scripts/snimky.mjs --porovnat <složka-před> <složka-po>  srovná pixel po pixelu, rozdíly do diff-*.png
//   node scripts/snimky.mjs http://localhost:3101 <složka> '^pc-'  jen snímky, jejichž jméno odpovídá výrazu
//
// Sady (každá ve světlém motivu, tel, telapp, pc a app i v tmavém):
//   tel-*     412 × 915, UA iPhonu – web v prohlížeči telefonu. Bez UA telefonu vrátí installMode() v pwa.js null
//             a tlačítko instalace by se na žádném snímku neukázalo.
//   telapp-*  totéž jako nainstalovaná aplikace na telefonu (napodobení níže) – dnešní aplikace, pixel po pixelu
//   tel360-*  360 × 780, iPhone – vejde se hlavička na úzký telefon?
//   tab-*     834 × 1194, iPad na výšku – pod 861 px, tedy telefonní rozvržení v šířce tabletu
//   tel932-*  932 × 430, iPhone na šířku – pásmo 861–1023 px (levý panel, bez spodní lišty)
//   pc-*      1440 × 900 a pc1024-* 1024 × 768 – web na počítači, prohlédnou se očima
//   app-*     1440 × 900 jako nainstalovaná aplikace na počítači
//   mweb-*    web na telefonu s náhledem ?novyweb=1 (příznak v localStorage, css/mobile-web.css zapnutý): 412 × 915,
//             mweb360-* 360 × 780, mweb320-* 320 × 640 (iPhone SE se zvětšeným zobrazením), mwebtab-* iPad 834 × 1194,
//             mweb932-* iPhone na šířku 932 × 430 – očima proti maketě
//             obrazovky install-* (listy instalace z pwa.js, maketa 04c–07) jen v těchto sadách
//   mwebapp-* nainstalovaná aplikace na telefonu s příznakem náhledu v úložišti (na Androidu ho Chrome s aplikací sdílí):
//             musí být stejná jako bez něj, tedy jako telapp-* základu
// Srovnání skončí kódem 1, když se liší kterýkoli snímek podle STRICT: nainstalovaná aplikace (telapp-*, app-*,
// mwebapp-*) se webovým rozvržením (css/desktop-web.css, css/mobile-web.css) změnit nesmí. tel-* do spuštění webu na telefonu také –
// bez příznaku se telefon v prohlížeči chová jako dřív; se spuštěním (příznak pryč) z STRICT vypadne. Ostatní sady
// se prohlédnou očima.
// Obě sady musí být z tohoto skriptu: se sadou staršího skriptu skončí srovnání vždy kódem 1 (chybí v ní telapp-*,
// toast a nova-verze a tel-*-more bez UA iPhonu nemá „Přidat Letsi na plochu“).
// Základ a větev foť jeden po druhém, ne souběžně: při souběhu dvou serverů vyšly falešné rozdíly (app-light-trip,
// tel-light-countries-scroll). pc1024-light-toast je nestabilní sám od sebe (rámeček tlačítka Další se liší i mezi dvěma
// snímky téhož kódu) – rozdíl na něm sám o sobě nic neznamená.
//
// Server pouští uživatel s vymyšlenými cenami: PORT=3101 SEARCH_RATE_LIMIT=100000 node server/index.js --demo
// (sada hledá asi stokrát, výchozí limit 40 za 10 minut by ji zastavil). Jiný než místní server skript odmítne –
// Přehled hledá lety (/api/search) a na produkci je to drahé (CLAUDE.md).
// Playwright není závislost projektu: jako scripts/build-og-image.mjs ho vezme z globální instalace (npm root -g).
//
// Nainstalovanou aplikaci Chromium přes media napodobit neumí (display-mode zůstává browser), proto: prázdné
// css/desktop-web.css a css/mobile-web.css (soubor, který stránka neodkazuje, se prostě nevyžádá) a matchMedia, který
// odpovídá jako aplikace. Rovnocenné je to jen proto, že všechna pravidla webu jsou v *-web.css (hlídá
// test/desktop-web.test.js) a JS pozná web jen přes matchMedia, viditelnost prvků z CSS webu nebo installMode()
// (v napodobené aplikaci standalone → null, stejně jako na ploše). navigator.standalone (v aplikaci na iPhonu true)
// napodobení nenastavuje: JS ho čte jen jako „matchMedia(…) || navigator.standalone === true“ (pwa.js, launchDone
// v app.js), rozhoduje tedy matchMedia. Mimo napodobení zůstává jediné pravidlo jen pro aplikaci, @media (display-mode…)
// úvodní obrazovky #launch přímo v index.html: Chromium ji nikdy neukáže, snímky ji tedy nehlídají (na snímku by
// stejně nebyla, launchDone ji do 3,5 s odstraní).
import { execFileSync } from 'node:child_process';
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

/** Playwright z projektu, jinak z globální instalace (npm root -g) – stejně jako build-og-image.mjs. */
async function playwright() {
  try {
    return await import('playwright');
  } catch {
    const g = execFileSync('npm', ['root', '-g'], { encoding: 'utf8', shell: process.platform === 'win32' }).trim();
    return import(pathToFileURL(path.join(g, 'playwright', 'index.mjs')).href);
  }
}

// Domov Praha s okruhem 200 km v tvaru, jaký aplikace uloží po klepnutí na čip Praha (SearchHelp.homeOf)
const HOME = { from: [{ id: 'geo:50.0880,14.4208|Praha', type: 'city', label: 'Praha', flag: '🇨🇿', cc: 'CZ', lat: 50.088, lon: 14.4208 }], radius: 200, adults: 2 };
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
// starší podoba UA iPadu: Playwright nemění navigator.platform, „Mac s dotykem“ by installMode nepoznal
const IPAD = IPHONE.replace('iPhone; CPU iPhone OS', 'iPad; CPU OS');
const PHONE = { isMobile: true, hasTouch: true, userAgent: IPHONE };
// Chrome na Androidu – jen pro listy instalace (obrazovky install-*), sady mají UA iPhonu
const ANDROID = 'Mozilla/5.0 (Linux; Android 14; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
const SETS = [
  { name: 'tel', viewport: { width: 412, height: 915 }, ...PHONE, themes: ['light', 'dark'] },
  { name: 'telapp', viewport: { width: 412, height: 915 }, ...PHONE, app: true, themes: ['light', 'dark'] },
  { name: 'tel360', viewport: { width: 360, height: 780 }, ...PHONE, themes: ['light'] },
  { name: 'tab', viewport: { width: 834, height: 1194 }, ...PHONE, userAgent: IPAD, themes: ['light'] },
  { name: 'tel932', viewport: { width: 932, height: 430 }, ...PHONE, themes: ['light'] },
  { name: 'pc', viewport: { width: 1440, height: 900 }, themes: ['light', 'dark'] },
  { name: 'pc1024', viewport: { width: 1024, height: 768 }, themes: ['light'] },
  { name: 'app', viewport: { width: 1440, height: 900 }, app: true, themes: ['light', 'dark'] },
  // web na telefonu s příznakem náhledu (do spuštění); bez něj je telefon v prohlížeči tel-*
  { name: 'mweb', viewport: { width: 412, height: 915 }, ...PHONE, mweb: true, themes: ['light', 'dark'] },
  { name: 'mweb360', viewport: { width: 360, height: 780 }, ...PHONE, mweb: true, themes: ['light'] },
  { name: 'mweb320', viewport: { width: 320, height: 640 }, ...PHONE, mweb: true, themes: ['light'] },
  { name: 'mwebtab', viewport: { width: 834, height: 1194 }, ...PHONE, userAgent: IPAD, mweb: true, themes: ['light'] },
  { name: 'mweb932', viewport: { width: 932, height: 430 }, ...PHONE, mweb: true, themes: ['light'] },
  // aplikace s příznakem v úložišti – přísně: JS ani CSS webu na telefonu ji nesmí změnit
  { name: 'mwebapp', viewport: { width: 412, height: 915 }, ...PHONE, app: true, mweb: true, themes: ['light'] },
];
// přísně hlídané snímky (viz hlavička); se spuštěním webu na telefonu jen /^(telapp|app|mwebapp)-/
const STRICT = /^(tel|telapp|app|mwebapp)-/;
// [jméno, hash, celá stránka, co udělat po načtení]; -scroll = posunuté okno (přilepené prvky pod lištou)
const SCREENS = [
  ['dashboard', 'dashboard', true],
  ['flights', 'flights', true],
  ['trip', 'trip', true],
  ['explore', 'explore', true],
  ['countries', 'countries', true],
  ['countries-scroll', 'countries', false, (p) => scrollTo(p, 700)],
  ['map', 'map', true],
  ['recommend', 'recommend', true],
  ['more', 'dashboard', false, openMoreBtn],
  ['navod-ios', 'dashboard', false, iosHint],
  ['anywhere', 'dashboard', true, anywhere],
  ['anywhere-scroll', 'dashboard', false, async (p) => { await anywhere(p); await scrollTo(p, 900); }],
  ['trip-wizard-scroll', 'dashboard', false, async (p) => { await anywhere(p); await planTrip(p); await scrollTo(p, 600); }],
  ['toast', 'dashboard', false, async (p) => { await p.evaluate(() => toast('Zkopírováno', '', 60000)); await settle(p); }],
  ['nova-verze', 'dashboard', false, newVersion],
  // listy instalace (pwa.js sheet, maketa 04c–07) – jen web na telefonu s náhledem; dialog prohlížeče (04) napodobit nejde
  ['install-android', 'dashboard', false, (p) => installSheet(p, 'android', { ua: ANDROID })],
  ['install-edge', 'dashboard', false, (p) => installSheet(p, 'android', { ua: `${ANDROID} EdgA/131.0.0.0` })],
  ['install-hotovo', 'dashboard', false, installedToast],
  ['install-ios', 'dashboard', false, (p) => installSheet(p, 'ios')],
  ['install-ios-data', 'dashboard', false, (p) => installSheet(p, 'ios', { counts: { trips: 2, watch: 3 } })],
  ['install-ios-ok', 'dashboard', false, (p) => installSheet(p, 'ios', { counts: { trips: 2, watch: 3 }, click: 'ok' })],
  ['install-ios-rucne', 'dashboard', false, (p) => installSheet(p, 'ios', { counts: { trips: 2, watch: 3 }, click: 'hand' })],
  ['install-ios-soubor', 'dashboard', false, (p) => installSheet(p, 'ios', { counts: { trips: 2, watch: 3 }, click: 'file' })],
  ['install-ios-chrome', 'dashboard', false, (p) => installSheet(p, 'ios', { ua: IPHONE.replace('Version/18.0', 'CriOS/131.0.6778.73') })],
  ['install-inapp', 'dashboard', false, (p) => installSheet(p, 'inapp', { ua: `${IPHONE} Instagram 300.0`, counts: { trips: 1 } })],
];

const settle = async (p, ms = 400) => {
  await p.evaluate(() => document.fonts.ready);
  await p.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {});
  await p.waitForTimeout(ms);
};
// posun dvakrát: po prvním se stránka ještě doskládá (obrázky, výšky karet) a poloha vyšla někdy o zlomek pixelu jinde,
// takže tentýž kód dával dvě podoby snímku (app-dark-countries-scroll); druhý posun po usazení ji srovná
async function scrollTo(p, y) {
  for (let i = 0; i < 2; i++) { await p.evaluate((top) => window.scrollTo(0, Math.round(top)), y); await settle(p); }
}
// ⋯ Další tlačítkem, které uživatel vidí (lišta telefonu, Další na webu); kde žádné není (panel), snímek se vynechá
async function openMoreBtn(p) {
  const b = p.locator('#moreNav:visible, #menuBtn:visible').first();
  if (!(await b.count())) return 'vynechat';
  await b.click();
  await settle(p);
}
// dnešní návod pro iPhone (pwa.js iosHint) z Další → Přidat Letsi na plochu: v tel-* přísně hlídá, že bez náhledu
// zůstal; s náhledem je to list install-ios, bez položky v Další (aplikace, počítač, panel) se vynechá
async function iosHint(p) {
  if (await p.evaluate(() => typeof WEBM_MQ === 'string' && matchMedia(WEBM_MQ).matches)) return 'vynechat';
  if ((await openMoreBtn(p)) === 'vynechat') return 'vynechat';
  const b = p.locator('.pwa-menu-item:visible').first();
  if (!(await b.count())) return 'vynechat';
  await b.click();
  await settle(p);
}
// Kamkoliv z domova (stejná cesta jako odkaz v liště a tip na Přehledu) – hledání u vymyšlených cen místního serveru
async function anywhere(p) {
  await p.evaluate(() => Flights.searchTo([]));
  await p.waitForFunction(() => !Flights.busy() && document.querySelector('#results .dest'), null, { timeout: 60000 });
  await settle(p, 800);
  await scrollTo(p, 0); // hledání posouvá k průběhu – přilepený panel by na snímku celé stránky stál pokaždé jinde
}
// lišta nové verze: kopie značek z showUpdate v pwa.js (je uvnitř modulu a čeká na novou verzi na serveru), snímek
// hlídá jen polohu nad spodní lištou; .wn-pop stojí na stejném místě, zvlášť se nefotí
async function newVersion(p) {
  await p.evaluate(() => {
    const b = document.createElement('div');
    b.className = 'pwa-update';
    b.setAttribute('role', 'status');
    b.innerHTML = '<span>Je k dispozici nová verze Letsi</span><button type="button" class="btn sm primary">Obnovit</button><button type="button" class="pwa-x" aria-label="Zavřít" title="Později">×</button>';
    document.body.append(b);
  });
  await settle(p);
}
// list instalace (Pwa.sheet) jen na webu v telefonu (WEBM_MQ z app.js), jinde – a se starším pwa.js bez listů – se
// vynechá. ua = jiný prohlížeč než sada (Android, Chrome na iPhonu, Instagram), counts = uložené věci (Backup.countsNow),
// click = stav po Přenést: 'ok' odkaz ve schránce, 'hand' schránka odmítla, 'file' věcí je na odkaz moc
async function installSheet(p, m, { ua, counts, click } = {}) {
  const ok = await p.evaluate(({ m, ua, counts, click }) => {
    if (!(window.Pwa && Pwa.sheet && matchMedia(WEBM_MQ).matches)) return false;
    if (ua) Object.defineProperty(navigator, 'userAgent', { get: () => ua });
    if (counts) Backup.countsNow = () => ({ trips: 0, watch: 0, pins: 0, fav: 0, mute: 0, visited: 0, home: true, own: 0, ...counts });
    if (click === 'file') Transfer.fit = () => ({ qr: null, link: false });
    if (click) ShareLink.copy = async () => ({ url: `${location.origin}/#sync=z1eJzVVE1v2zAM_SuGzm0Q2d6S5bh2GwYMa7AWuwzDoMhMqlUWDUluFxT576P8kaRdsg7Y`, copied: click === 'ok' });
    Pwa.sheet(m);
    return true;
  }, { m, ua, counts, click });
  if (!ok) return 'vynechat';
  await settle(p);
  if (click) { await p.click('#insXfer'); await settle(p); }
}
// po instalaci na Androidu (appinstalled): hláška a Nainstalovat z lišty zmizí (maketa 04b)
async function installedToast(p) {
  const ok = await p.evaluate((ua) => {
    if (!(window.Pwa && Pwa.sheet && matchMedia(WEBM_MQ).matches)) return false;
    Object.defineProperty(navigator, 'userAgent', { get: () => ua });
    dispatchEvent(new Event('appinstalled'));
    return true;
  }, ANDROID);
  if (!ok) return 'vynechat';
  await settle(p);
}
// průvodce cestou z prvního cíle výsledků (Naplánovat celou cestu →)
async function planTrip(p) {
  await p.click('#results .dest');
  await p.click('.view.active button:has-text("Naplánovat celou cestu")');
  await p.waitForSelector('#tripRoot .stepbar', { timeout: 20000 });
  await settle(p, 800);
}

async function shoot(base, dir, only = null) {
  const origin = new URL(base).origin;
  if (!['localhost', '127.0.0.1'].includes(new URL(base).hostname)) {
    console.error(`${base}: jen místní server (localhost, 127.0.0.1) – Přehled hledá lety a na produkci je to drahé`);
    process.exit(2);
  }
  // WN_ID testované verze: uvítání ani Co je nového nevyskočí
  const wn = (/const WN_ID = '([^']+)'/.exec(await (await fetch(`${origin}/js/app.js`)).text()) || [])[1];
  if (!wn) throw new Error('WN_ID v app.js nenalezeno');
  const noon = new Date(new Date().setHours(12, 0, 0, 0));
  mkdirSync(dir, { recursive: true });
  const { chromium } = await playwright();
  // vykreslení bez vláken kompozitoru: jinak se okraje kapslí a ikon pod rozmazaným pozadím (spodní lišta, okno)
  // občas vyhladí o odstín jinak a stejný kód by dal „rozdíl“
  const browser = await chromium.launch({ args: ['--disable-threaded-scrolling', '--disable-threaded-animation', '--disable-checker-imaging', '--disable-partial-raster', '--run-all-compositor-stages-before-draw'] });
  let failed = 0;
  const t0 = Date.now();
  try {
    for (const set of SETS) {
      for (const theme of set.themes) {
        for (const [screen, hash, fullPage, act] of SCREENS) {
          const file = path.join(dir, `${set.name}-${theme}-${screen}.png`);
          if (only && !only.test(path.basename(file))) continue;
          // listy instalace jsou jen na webu v telefonu: jinde by se stránka dvakrát načetla zbytečně
          if (screen.startsWith('install-') && (!set.mweb || set.app)) continue;
          // každá obrazovka v čistém kontextu: stav (radar, počty otevření sekcí) se mezi snímky nesčítá
          const ctx = await browser.newContext({
            viewport: set.viewport, deviceScaleFactor: 1, isMobile: Boolean(set.isMobile), hasTouch: Boolean(set.hasTouch), userAgent: set.userAgent,
            colorScheme: theme, reducedMotion: 'reduce', serviceWorkers: 'block', locale: 'cs-CZ', timezoneId: 'Europe/Prague',
          });
          try {
            // mimo vlastní server nic (počasí, dlaždice map) a fotky měst přes server (/api/photos) taky ne – mění se
            await ctx.route('**/*', (r) => {
              const u = new URL(r.request().url());
              if (u.origin !== origin || u.pathname === '/api/photos') return r.abort();
              if (set.app && /^\/css\/(desktop|mobile)-web\.css$/.test(u.pathname)) return r.fulfill({ contentType: 'text/css', body: '' });
              return r.continue();
            });
            // hodiny stojí v poledne dnešního dne: „hledáno 14:05“ a „před chvílí“ jsou v obou sadách stejné (časovače běží)
            await ctx.clock.setFixedTime(noon);
            await ctx.addInitScript(({ home, theme, wn, app, mweb }) => {
              try {
                if (!localStorage.getItem('atlas_v1')) {
                  localStorage.setItem('atlas_v1', JSON.stringify({ home, theme }));
                  localStorage.setItem('atlas_wn', wn);
                }
                // náhled webu na telefonu – totéž, co uloží odkaz ?novyweb=1 (app.js WEBM_MQ)
                if (mweb) localStorage.setItem('letsi_novyweb', '1');
              } catch { /* about:blank */ }
              // náhoda (mrkání kukátka, rozptyl opakování) pevně: obě sady se pak liší jen kódem
              let seed = 42;
              Math.random = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
              if (app) {
                const mm = window.matchMedia.bind(window);
                window.matchMedia = (q) => mm(String(q).replace(/\(display-mode:\s*browser\)/g, '(max-width:0px)').replace(/\(display-mode:\s*(standalone|fullscreen|minimal-ui)\)/g, '(min-width:0px)'));
              }
            }, { home: HOME, theme, wn, app: Boolean(set.app), mweb: Boolean(set.mweb) });
            const p = await ctx.newPage();
            // dvakrát: při prvním načtení závisí tipy na Přehledu na tom, co dorazí dřív (radar, nebo podnebí);
            // podruhé je radar uložený a pořadí je vždy stejné
            for (const url of [`${base}/#${hash}`, 'about:blank', `${base}/#${hash}`]) {
              await p.goto(url, { waitUntil: 'load' });
              if (url !== 'about:blank') await settle(p);
            }
            if (act && (await act(p)) === 'vynechat') continue;
            // snímek, až jsou dva po sobě stejné (dokreslování ikon, fotek, výšky karet); délka hledání a čas radaru zakryté
            const shot = () => p.screenshot({ fullPage, caret: 'hide', animations: 'disabled', mask: [p.locator(':has(> [data-rago]), .progress-card.done > summary')] });
            let png = await shot();
            for (let i = 0, prev = null; i < 5 && !(prev && prev.equals(png)); i++) { prev = png; await p.waitForTimeout(300); png = await shot(); }
            writeFileSync(file, png);
            process.stdout.write('.');
          } catch (e) {
            failed++;
            console.error(`\n${path.basename(file)}: ${e.message.split('\n')[0]}`);
          } finally {
            await ctx.close();
          }
        }
      }
    }
  } finally {
    await browser.close();
  }
  console.log(`\n${dir}: ${readdirSync(dir).filter((f) => f.endsWith('.png')).length} snímků za ${Math.round((Date.now() - t0) / 1000)} s${failed ? `, ${failed} selhalo` : ''}`);
  if (failed) process.exit(1);
}

/** Pixel po pixelu v Chromiu přes canvas (bez závislostí): počet rozdílných pixelů a obrázek rozdílu (červeně). */
async function compare(a, b) {
  const names = [...new Set([...readdirSync(a), ...readdirSync(b)])].filter((f) => f.endsWith('.png') && !f.startsWith('diff-')).sort();
  const { chromium } = await playwright();
  const browser = await chromium.launch();
  const page = await browser.newPage();
  const bad = [];
  try {
    for (const f of names) {
      let A, B;
      try { A = readFileSync(path.join(a, f)).toString('base64'); B = readFileSync(path.join(b, f)).toString('base64'); } catch {
        console.log(`${f}: chybí v jedné sadě`);
        if (STRICT.test(f)) bad.push(f);
        continue;
      }
      const r = await page.evaluate(async ({ A, B }) => {
        const img = (s) => new Promise((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = ko; i.src = 'data:image/png;base64,' + s; });
        const [ia, ib] = await Promise.all([img(A), img(B)]);
        const w = Math.max(ia.width, ib.width), h = Math.max(ia.height, ib.height);
        const data = (i) => { const c = new OffscreenCanvas(w, h), x = c.getContext('2d'); x.drawImage(i, 0, 0); return x.getImageData(0, 0, w, h).data; };
        const da = data(ia), db = data(ib);
        const c = new OffscreenCanvas(w, h), x = c.getContext('2d'), out = x.createImageData(w, h);
        let n = 0;
        for (let k = 0; k < da.length; k += 4) {
          const same = da[k] === db[k] && da[k + 1] === db[k + 1] && da[k + 2] === db[k + 2] && da[k + 3] === db[k + 3];
          if (!same) n++;
          // rozdíl červeně, zbytek vybledlý snímek „po“ pro orientaci
          const g = (db[k] + db[k + 1] + db[k + 2]) / 3;
          out.data.set(same ? [g, g, g, 60] : [230, 0, 0, 255], k);
        }
        if (!n) return { n, w, h, sa: `${ia.width}×${ia.height}`, sb: `${ib.width}×${ib.height}` };
        x.putImageData(out, 0, 0);
        const blob = await c.convertToBlob({ type: 'image/png' });
        const buf = new Uint8Array(await blob.arrayBuffer());
        let s = ''; for (let k = 0; k < buf.length; k += 0x8000) s += String.fromCharCode(...buf.subarray(k, k + 0x8000));
        return { n, w, h, sa: `${ia.width}×${ia.height}`, sb: `${ib.width}×${ib.height}`, png: btoa(s) };
      }, { A, B });
      if (r.png) writeFileSync(path.join(b, `diff-${f}`), Buffer.from(r.png, 'base64'));
      console.log(`${f}: ${r.n} rozdílných pixelů${r.sa !== r.sb ? ` (velikost ${r.sa} → ${r.sb})` : ''}`);
      if (r.n && STRICT.test(f)) bad.push(f);
    }
  } finally {
    await browser.close();
  }
  const strict = names.filter((f) => STRICT.test(f));
  console.log(`\npřísně hlídané ${STRICT}: ${strict.length - bad.length} z ${strict.length} beze změny${bad.length ? ` – liší se ${bad.join(', ')}` : ''}`);
  if (bad.length) process.exit(1);
}

const args = process.argv.slice(2);
if (args[0] === '--porovnat' && args.length === 3) await compare(args[1], args[2]);
else if ((args.length === 2 || args.length === 3) && /^https?:\/\//.test(args[0])) await shoot(args[0].replace(/\/$/, ''), args[1], args[2] ? new RegExp(args[2]) : null);
else {
  console.error('použití: node scripts/snimky.mjs http://localhost:PORT <složka> [výraz] | --porovnat <před> <po>');
  process.exit(2);
}
