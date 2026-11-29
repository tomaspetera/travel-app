#!/usr/bin/env node
// Fotky zemí na obsahových stránkách (public/obsah/foto/<slug>.webp, 236 × 368, do 30 kB) znovu z miniatur na Wikimedia
// Commons podle data/obsah-foto.json: src = miniatura, crop = [střed x, střed y, zvětšení] ořezu na výšku. Ořez a WebP
// dělá Chromium (canvas.toBlob) přes Playwright – ten není závislost projektu (žádný npm install), skript ho vezme
// z globální instalace (npm i -g playwright && npx playwright install chromium), stejně jako build-og-image.mjs.
// Nikdy v CI ani při startu serveru: hotové soubory jsou v gitu, skript je jen pro novou fotku nebo jiný ořez.
//
//   NODE_USE_ENV_PROXY=1 node scripts/build-obsah-foto.mjs [ISO2 …]   (bez kódů všechny země; proxy jen kde je potřeba)
//
// Licenci a autora skript neověřuje ani nemění: novou fotku (jen CC0, volné dílo, CC BY, CC BY-SA – pravidlo LIC_OK
// a commonsCredit() v server/lib/photos.js) zapiš do data/obsah-foto.json ručně i s datem checked; hlídá test/obsah.test.js.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const FOTO = JSON.parse(readFileSync(path.join(root, 'data/obsah-foto.json'), 'utf8')).zeme;
const W = 236, H = 368, LIMIT = 30000; // test pustí 35 kB, rezerva na jiný kodér
// Commons chce popisný User-Agent a při rychlých dotazech vrací 429 – proto pauza mezi soubory
const UA = 'Letsi/2.0 (+https://letsi.cz; travel planner)';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Playwright z projektu, jinak z globální instalace (npm root -g). */
async function playwright() {
  try {
    return await import('playwright');
  } catch {
    const g = execFileSync('npm', ['root', '-g'], { encoding: 'utf8', shell: process.platform === 'win32' }).trim();
    return import(pathToFileURL(path.join(g, 'playwright', 'index.mjs')).href);
  }
}

const want = process.argv.slice(2).map((s) => s.toUpperCase());
const todo = Object.entries(FOTO).filter(([cc]) => !want.length || want.includes(cc));
if (!todo.length) throw new Error(`neznámá země: ${want.join(' ')} (klíče data/obsah-foto.json)`);

const { chromium } = await playwright();
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  for (const [i, [cc, f]] of todo.entries()) {
    if (i) await sleep(2000);
    let res = await fetch(f.src, { headers: { 'User-Agent': UA } });
    // 429: jednou počkat, jak dlouho Commons řekne (Retry-After v sekundách, jinak 30 s), a zkusit znovu
    if (res.status === 429) { await sleep(1000 * (Number(res.headers.get('retry-after')) || 30)); res = await fetch(f.src, { headers: { 'User-Agent': UA } }); }
    if (!res.ok) throw new Error(`${cc}: ${res.status} ${f.src}`);
    const dataUrl = `data:${res.headers.get('content-type') || 'image/jpeg'};base64,${Buffer.from(await res.arrayBuffer()).toString('base64')}`;
    // stejný výpočet ořezu jako při výběru: výřez W:H kolem středu, zvětšení z, nikdy přes okraj fotky
    const out = await page.evaluate(async ({ dataUrl, crop: [fx, fy, z], W, H, LIMIT }) => {
      const img = new Image();
      img.src = dataUrl;
      await img.decode();
      const iw = img.naturalWidth, ih = img.naturalHeight;
      let ch = ih / z, cw = (ch * W) / H;
      if (cw > iw) { cw = iw; ch = (cw * H) / W; }
      const cx = Math.min(Math.max(fx * iw, cw / 2), iw - cw / 2), cy = Math.min(Math.max(fy * ih, ch / 2), ih - ch / 2);
      const c = Object.assign(document.createElement('canvas'), { width: W, height: H }), g = c.getContext('2d');
      g.imageSmoothingQuality = 'high';
      g.drawImage(img, cx - cw / 2, cy - ch / 2, cw, ch, 0, 0, W, H);
      for (let q = 0.84; q > 0.4; q -= 0.04) {
        const b = await new Promise((r) => c.toBlob(r, 'image/webp', q));
        if (b.size <= LIMIT) return { q: +q.toFixed(2), bytes: [...new Uint8Array(await b.arrayBuffer())] };
      }
      return null;
    }, { dataUrl, crop: f.crop || [0.5, 0.5, 1], W, H, LIMIT });
    if (!out) throw new Error(`${cc}: ani při nízké kvalitě se nevejde do ${LIMIT} B`);
    writeFileSync(path.join(root, 'public/obsah/foto', f.file), Buffer.from(out.bytes));
    console.log(`${cc} public/obsah/foto/${f.file}: ${(out.bytes.length / 1000).toFixed(1)} kB, kvalita ${out.q}`);
  }
} finally {
  await browser.close();
}
