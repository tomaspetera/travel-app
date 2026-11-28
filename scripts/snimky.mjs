#!/usr/bin/env node
// Snímkový test rozvržení (spouští se ručně, v CI ne – CI nemá prohlížeč a projekt nemá závislosti):
//
//   node scripts/snimky.mjs http://localhost:3101 <složka>        vyfotí sadu obrazovek
//   node scripts/snimky.mjs --porovnat <složka-před> <složka-po>  srovná pixel po pixelu, rozdíly do diff-*.png
//   node scripts/snimky.mjs http://localhost:3101 <složka> '^pc-'  jen snímky, jejichž jméno odpovídá výrazu
//
// Sada: tel-* (412 × 915, dotyk), pc-* (1440 × 900), pc1024-* (1024 × 768) a app-* (1440 × 900 jako nainstalovaná
// aplikace), světlý a tmavý motiv. Srovnání skončí kódem 1, když se liší kterýkoli tel-* nebo app-* – telefon
// a nainstalovaná aplikace se webovým rozvržením (css/desktop-web.css) změnit nesmějí; pc-* se prohlédnou očima.
//
// Server pouští uživatel s vymyšlenými cenami: PORT=3101 SEARCH_RATE_LIMIT=100000 node server/index.js --demo
// (sada hledá asi stokrát, výchozí limit 40 za 10 minut by ji zastavil). Jiný než místní server skript odmítne –
// Přehled hledá lety (/api/search) a na produkci je to drahé (CLAUDE.md).
// Playwright není závislost projektu: jako scripts/build-og-image.mjs ho vezme z globální instalace (npm root -g).
//
// Nainstalovanou aplikaci Chromium přes media napodobit neumí (display-mode zůstává browser), proto: prázdný
// desktop-web.css a matchMedia, který odpovídá jako aplikace. Rovnocenné je to jen proto, že všechna pravidla webu
// jsou v desktop-web.css (hlídá test/desktop-web.test.js).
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
const SETS = [
  { name: 'tel', viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true, themes: ['light', 'dark'] },
  { name: 'pc', viewport: { width: 1440, height: 900 }, themes: ['light', 'dark'] },
  { name: 'pc1024', viewport: { width: 1024, height: 768 }, themes: ['light'] },
  { name: 'app', viewport: { width: 1440, height: 900 }, app: true, themes: ['light', 'dark'] },
];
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
  ['anywhere', 'dashboard', true, anywhere],
  ['anywhere-scroll', 'dashboard', false, async (p) => { await anywhere(p); await scrollTo(p, 900); }],
  ['trip-wizard-scroll', 'dashboard', false, async (p) => { await anywhere(p); await planTrip(p); await scrollTo(p, 600); }],
];

const settle = async (p, ms = 400) => {
  await p.evaluate(() => document.fonts.ready);
  await p.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {});
  await p.waitForTimeout(ms);
};
async function scrollTo(p, y) { await p.evaluate((top) => window.scrollTo(0, top), y); await settle(p); }
// ⋯ Další tlačítkem, které uživatel vidí (lišta telefonu, Další na webu); kde žádné není (panel), snímek se vynechá
async function openMoreBtn(p) {
  const b = p.locator('#moreNav:visible, #menuBtn:visible').first();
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
          // každá obrazovka v čistém kontextu: stav (radar, počty otevření sekcí) se mezi snímky nesčítá
          const ctx = await browser.newContext({
            viewport: set.viewport, deviceScaleFactor: 1, isMobile: Boolean(set.isMobile), hasTouch: Boolean(set.hasTouch),
            colorScheme: theme, reducedMotion: 'reduce', serviceWorkers: 'block', locale: 'cs-CZ', timezoneId: 'Europe/Prague',
          });
          try {
            // mimo vlastní server nic (počasí, dlaždice map) a fotky měst přes server (/api/photos) taky ne – mění se
            await ctx.route('**/*', (r) => {
              const u = new URL(r.request().url());
              if (u.origin !== origin || u.pathname === '/api/photos') return r.abort();
              if (set.app && u.pathname === '/css/desktop-web.css') return r.fulfill({ contentType: 'text/css', body: '' });
              return r.continue();
            });
            // hodiny stojí v poledne dnešního dne: „hledáno 14:05“ a „před chvílí“ jsou v obou sadách stejné (časovače běží)
            await ctx.clock.setFixedTime(noon);
            await ctx.addInitScript(({ home, theme, wn, app }) => {
              try {
                if (!localStorage.getItem('atlas_v1')) {
                  localStorage.setItem('atlas_v1', JSON.stringify({ home, theme }));
                  localStorage.setItem('atlas_wn', wn);
                }
              } catch { /* about:blank */ }
              // náhoda (mrkání kukátka, rozptyl opakování) pevně: obě sady se pak liší jen kódem
              let seed = 42;
              Math.random = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
              if (app) {
                const mm = window.matchMedia.bind(window);
                window.matchMedia = (q) => mm(String(q).replace(/\(display-mode:\s*browser\)/g, '(max-width:0px)').replace(/\(display-mode:\s*(standalone|fullscreen|minimal-ui)\)/g, '(min-width:0px)'));
              }
            }, { home: HOME, theme, wn, app: Boolean(set.app) });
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
        if (/^(tel|app)-/.test(f)) bad.push(f);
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
      if (r.n && /^(tel|app)-/.test(f)) bad.push(f);
    }
  } finally {
    await browser.close();
  }
  const tel = names.filter((f) => /^(tel|app)-/.test(f));
  console.log(`\ntel-* a app-*: ${tel.length - bad.length} z ${tel.length} beze změny${bad.length ? ` – liší se ${bad.join(', ')}` : ''}`);
  if (bad.length) process.exit(1);
}

const args = process.argv.slice(2);
if (args[0] === '--porovnat' && args.length === 3) await compare(args[1], args[2]);
else if ((args.length === 2 || args.length === 3) && /^https?:\/\//.test(args[0])) await shoot(args[0].replace(/\/$/, ''), args[1], args[2] ? new RegExp(args[2]) : null);
else {
  console.error('použití: node scripts/snimky.mjs http://localhost:PORT <složka> [výraz] | --porovnat <před> <po>');
  process.exit(2);
}
