#!/usr/bin/env node
// Reel na Instagram v podobě série Letsi (1080 × 1920, 30 snímků/s): plné barvy, nahoře kukátko a štítek, titulek
// s fixem, prvky aplikace bez telefonu, řezy na taktech hudby a závěr otevřený oknem letadla. Scény jsou HTML, Chromium
// je vyfotí snímek po snímku a ffmpeg je složí. Teď je tu 7. díl „Kolik tě bude stát celá cesta?“.
//
//   node scripts/reel.mjs <složka> [zvuk]      video a obálka do složky (na 4 jádrech asi minuta)
//   node scripts/reel.mjs <složka> 2.6 9.5 …   jen zkušební snímky v těchto sekundách
//
// Nový díl: přepiš oddíl TENTO DÍL (starý zůstane v gitu), zbytek je společný vzhled série. Texty a ceny podle skillu
// social-cz. Obsah drž jako celá série mezi 96 a 990 px zleva a 220 a 1500 px shora, okolo leží ovládání Instagramu.
// Zvuk: hudba série je z Epidemic Sound a do repozitáře nepatří – vezmi ji z hotového dílu (stopa AAC se jen
// překopíruje, tenhle díl sedí na hudbu 4. dílu). Bez zvuku vznikne němé video.
// Písma, ikony a logo čte z public/vendor, síť ani server nepotřebuje. Playwright není závislost projektu, vezme ho
// z globální instalace jako build-og-image.mjs; navíc potřebuje ffmpeg. V CI neběží.
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { playwright } from './build-og-image.mjs';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const FPS = 30;

// ── STAVEBNICE SÉRIE ─────────────────────────────────────────────────────────────────────────────────────────────
const svg = (f) => readFileSync(path.join(root, 'public/vendor/letsi', f), 'utf8');
// kukátko: tělo s okénky (výřezy), pod ním bělmo, zorničky a víčko na mrknutí
const KUK = `<svg class="kuk" viewBox="-120 -87 240 174"><rect x="-90" y="-60" width="190" height="118" fill="#F3F4F0"/>
  <g class="zor"><circle cx="-43.27" cy="-1.3" r="20" fill="#14161F"/><circle cx="52.73" cy="-1.3" r="20" fill="#14161F"/></g>
  <g class="vicko"><rect x="-90" y="-60" width="190" height="118" fill="#F3F4F0"/><rect x="-90" y="-5" width="190" height="9" fill="#14161F"/></g>
  <path d="${svg('letsi-znak-mono.svg').match(/ d="([^"]+)"/)[1]}" fill="#14161F" fill-rule="evenodd"/></svg>`;
const ico = (n, cls = '') => `<i class="ico${cls}" style="--i:url(/vendor/letsi/ikony/${n}.svg)"></i>`;
const kc = (n) => `${String(Math.round(n)).replace(/\B(?=(\d{3})+$)/g, '\u00A0')}\u00A0Kč`;
const slova = (s) => s.split(' ').map((w) => `<span class="w">${w}</span>`).join(' ');
/** Řádek titulku; *část v hvězdičkách* dostane fix. */
const radek = (r) => `<div class="r">${r.split(/(\*[^*]+\*)/).filter((x) => x.trim()).map((x) => (x.startsWith('*')
  ? `<span class="fix"><span class="z">${slova(x.slice(1, -1))}</span><span class="o">${x.slice(1, -1)}</span></span>` : slova(x.trim()))).join(' ')}</div>`;

// ── TENTO DÍL ────────────────────────────────────────────────────────────────────────────────────────────────────
const NAZEV = 'letsi-serie-7-kolik-stoji-cesta', DELKA = 28.2, OBALKA = 2.6; // sekundy

const POLOZKY = [['let', 'Letenky', '2 osoby', 1032], ['vlak', 'Doprava na letiště', 'a zpět, odhad', 120], ['autobus', 'Doprava do města', 'a zpět, odhad', 200], ['ubytovani', 'Ubytování', '7 nocí', 8330]];
const CELKEM = POLOZKY.reduce((a, p) => a + p[3], 0);
const cena = (c, ceny) => `<span class="cena"><span class="nic">? Kč</span>${ceny ? `<b class="cis" data-c="${c}">${kc(c)}</b>` : ''}</span>`;
const uctenka = (ceny) => `<div class="uct${ceny ? '' : ' q'}">${POLOZKY.map(([i, n, m, c]) => `<div class="pol">${ico(i)}<div class="pn">${n}<small>${m}</small></div>${cena(c, ceny)}</div>`).join('')}
  <div class="cel"><span class="fx"></span><span>Celkem</span>${cena(CELKEM, ceny)}</div>${ceny ? `<div class="oso"><span>na osobu</span><b>${kc(CELKEM / 2)}</b></div>` : ''}</div>`;

// Letiště do 200 km od Brna podle skutečné polohy (poloměr kruhu 370 px = 200 km); písmeno = kam od bodu jde jmenovka
const BRNO = [49.1952, 16.608], KRUH = { x: 528, y: 1012, r: 370 }, KM = 111.2;
const LETISTE = [['BRQ', 'Brno', 49.1513, 16.6944, 'p'], ['PRG', 'Praha', 50.1008, 14.26, 'n'], ['PED', 'Pardubice', 50.0134, 15.7386, 'd'], ['VIE', 'Vídeň', 48.1103, 16.5697, 'l'],
  ['BTS', 'Bratislava', 48.1702, 17.2127, 'e'], ['OSR', 'Ostrava', 49.6963, 18.1111, 'n'], ['JCL', 'Č. Budějovice', 48.9464, 14.4275, 'd'], ['SLD', 'Sliač', 48.6378, 19.1341, 's']].map(([k, n, lat, lon, kam]) => {
  let dx = (lon - BRNO[1]) * KM * Math.cos((lat + BRNO[0]) / 2 * Math.PI / 180), dy = (BRNO[0] - lat) * KM;
  const km = Math.hypot(dx, dy);
  if (km > 200) throw new Error(`${k} je ${km.toFixed(0)} km daleko`);
  if (k === 'BRQ') { dx = 30; dy = 32; } // 8 km od středu, bez odsunutí by se kryl s domovem
  return { k, n, kam, km, x: KRUH.x + dx * KRUH.r / 200, y: KRUH.y + dy * KRUH.r / 200 };
});

const LETENKY = [['BRQ', 'Brno', 516], ['PRG', 'Praha', 540], ['PED', 'Pardubice', 909]]; // z ukázkového hledání, od nejlevnější
const sirka = (c) => `${(c / LETENKY.at(-1)[2] * 100).toFixed(1)}%`;
const KROKY = [['let', 'Let', 158], ['mapa', 'Trasa', 292], ['ubytovani', 'Ubytování', 448], ['auto', 'Auto', 602], ['program', 'Program', 748], ['hotovo', 'Shrnutí', 895]];

// od = začátek scény v sekundách na taktu hudby (takt 1,714 s), rez = jak scéna přijede (prava, spodek; závěr oknem),
// bg = noc, vap, nebo pis. Čísla jsou ukázková, proto štítek „Ilustrační…“ v každé scéně.
const SCENY = [
  { od: 0, bg: 'noc', titulek: ['Kolik tě bude stát', '*celá cesta?*'], stitek: 'Ilustrační ukázka', obsah: uctenka(false) },
  { od: 3.43, bg: 'vap', rez: 'prava', titulek: ['Porovná letiště', '*v okolí*'], pod: 'V Česku i za hranicemi', stitek: 'Ilustrační ukázka',
    obsah: `<div class="kruh" style="left:${KRUH.x - KRUH.r}px;top:${KRUH.y - KRUH.r}px;width:${2 * KRUH.r}px;height:${2 * KRUH.r}px"></div>
      <svg class="car" viewBox="0 0 1080 1920"><circle cx="${KRUH.x}" cy="${KRUH.y}" r="${KRUH.r / 2}" fill="none" stroke="#14161F" stroke-opacity=".38" stroke-width="3" stroke-dasharray="13 13"/></svg>
      ${LETISTE.map((l) => `<i class="bod" data-km="${l.km}" style="left:${l.x}px;top:${l.y}px"></i><span class="jm ${l.kam}" data-km="${l.km}" style="left:${l.x}px;top:${l.y}px"><b>${l.k}</b> ${l.n}</span>`).join('')}
      <i class="stred" style="left:${KRUH.x}px;top:${KRUH.y}px"></i><span class="jm doma" style="left:${KRUH.x}px;top:${KRUH.y}px">Brno</span><div class="poc"><span>${LETISTE.length} letišť do 200 km</span></div>` },
  { od: 8.57, bg: 'pis', rez: 'prava', titulek: ['Odkud se to', '*vyplatí*'], pod: 'Letenka do Štětína za osobu', stitek: 'Ilustrační ceny',
    obsah: `<div class="pruhy">${LETENKY.map(([k, n, c], i) => `<div class="pr${i ? ' jiny' : ''}"><div class="kde"><b>${k}</b> ${n}</div><div class="bar"><i style="width:${sirka(c)}"></i><b>${kc(c)}</b>${i ? '' : `<span class="vyh" style="left:calc(${sirka(c)} + 22px)">Vyhrává</span>`}</div></div>`).join('')}</div>` },
  { od: 13.71, bg: 'vap', rez: 'spodek', titulek: ['Zbytek poskládá', '*na jedno klepnutí*'], pod: 'Dopravu, ubytování i program', stitek: 'Ilustrační ukázka',
    obsah: `<div class="karta"><span class="vlj">🇵🇱</span><b>Štětín</b><small>Polsko · 3.2.–10.2. · 7 nocí · 2 os.</small></div>
      <div class="kroky">${KROKY.slice(1).map(([, , x], i) => ['', ' plna'].map((c) => `<i class="cr${c}" style="left:${KROKY[i][2] - 59}px;width:${x - KROKY[i][2] - 84}px"></i>`).join('')).join('')}
        ${KROKY.map(([i, n, x], k) => `<span class="kr" style="left:${x - 101}px"><i class="kol"></i><i class="kol on"></i><i class="obr"></i>${ico(i)}${k < 5 ? ico('hotovo', ' fajf') : ''}<em>${n}</em></span>`).join('')}</div>
      <div class="tla">Poskládej celou cestu za mě</div><i class="tuk"></i>
      <div class="vzk v1"><svg class="toc" viewBox="0 0 40 40"><circle cx="20" cy="20" r="15" fill="none" stroke="#14161F" stroke-opacity=".18" stroke-width="5"/><path d="M20 5a15 15 0 0 1 15 15" fill="none" stroke="#14161F" stroke-width="5"/></svg><span>Skládám celou cestu – vybírám ubytování…</span></div>
      <div class="vzk v2">${ico('hotovo')}<span>Poskládáno automaticky – kterýkoli krok můžeš upravit.</span></div>` },
  { od: 18.86, bg: 'noc', rez: 'prava', titulek: ['Celá cesta,', '*jedna cena*'], pod: 'Letenky, doprava i ubytování', stitek: 'Ilustrační ceny', obsah: uctenka(true) },
];
const ZAVER = { od: 24, text: 'Cena za celou cestu' };

// Kam koukají zorničky [čas, x, y] – za tím, co se ve scéně zrovna děje – a kdy kukátko mrkne
const OCI = [[0, 0, 18], [1.71, 9, 24], [2.9, 0, 0], [3.75, 8, -4], [4.4, 2, 22], [6.2, 8, 22], [7.6, -8, 22], [8.9, 8, -4], [9.6, -6, 20], [11.1, 3, 22], [14.1, 8, -4], [14.7, 0, 24],
  [15.3, 9, 24], [16, -8, 20], [16.5, 2, 20], [17, 9, 20], [17.8, 0, 0], [19.2, 8, -4], [19.8, 0, 20], [21.2, 9, 26], [23, 0, 0], [24.7, 0, 8], [26.6, 0, 0]];
const MRK = [1.4, 3.05, 5.6, 8.2, 10.6, 13.3, 15.9, 18.3, 20.9, 23.4, 25.4, 27.3];

const STYL = `
.uct{position:absolute;left:96px;width:864px;top:606px;background:#fff;color:#14161F;border-radius:44px;padding:16px 40px 22px}
.pol{display:flex;align-items:center;gap:28px;height:128px;border-bottom:2px solid #E3E5DE}.pol .ico{font-size:58px}
.pn{flex:1;font:600 42px/1.15 Onest}.pn small{display:block;font:500 31px/1.3 Onest;color:#5C616B}
.pol .cis{font:700 44px Onest}.nic{font:700 42px/64px Onest;background:#E3E5DE;border-radius:18px;padding:0 24px}
.cena{position:relative;display:block;text-align:right}.cena .nic{display:inline-block}
.cena .cis{position:absolute;right:0;top:50%;margin-top:-.7em;line-height:1.4;white-space:nowrap}
.cel{position:relative;display:flex;justify-content:space-between;align-items:center;height:132px;font:700 54px Letsi;letter-spacing:-.02em;isolation:isolate}
.cel .nic{font:700 50px/76px Letsi;background:none}
.fx{position:absolute;z-index:-1;left:-22px;right:-22px;top:20px;bottom:20px;border-radius:20px;background:#D6DE82}.q .fx{left:auto;width:214px}
.oso{display:flex;justify-content:space-between;font:500 38px/64px Onest;color:#5C616B}.oso b{font-weight:600}
.kruh{position:absolute;border-radius:50%;background:#D6DE82}.car{position:absolute;inset:0}
.bod,.stred{position:absolute;width:36px;height:36px;margin:-18px;border-radius:50%;background:#14161F;border:5px solid #F3F4F0}
.stred{width:50px;height:50px;margin:-25px;background:#F3F4F0;border:8px solid #14161F}
.jm{position:absolute;height:62px;margin-top:-31px;padding:0 24px;border-radius:99px;background:#fff;font:500 35px/62px Onest;white-space:nowrap}
.jm b{font-weight:700;margin-right:4px}.doma{background:#14161F;color:#F3F4F0;font-weight:700}
.poc{position:absolute;left:0;top:1412px;width:1056px;text-align:center}
.poc span{display:inline-block;height:82px;padding:0 40px;border-radius:99px;background:#14161F;color:#F3F4F0;font:700 44px/82px Onest}
.pruhy{position:absolute;left:96px;width:864px;top:628px}.pr{height:272px}.kde{font:600 48px/70px Onest}.kde b{font:700 46px Letsi;margin-right:8px}
.bar{position:relative;height:128px;margin-top:6px}.bar i{position:absolute;left:0;top:0;bottom:0;border-radius:30px;background:#14161F;transform-origin:left}
.bar>b{position:absolute;left:34px;top:0;font:700 60px/126px Letsi;letter-spacing:-.02em;color:#D6DE82}
.vyh{position:absolute;top:26px;height:76px;padding:0 32px;border-radius:99px;background:#fff;font:700 42px/76px Onest}
.karta{position:absolute;left:110px;top:600px;width:836px;height:396px;border-radius:56px;background:#14161F;color:#fff}
.karta b{position:absolute;left:36px;top:198px;font:700 58px/70px Letsi;letter-spacing:-.02em}
.karta small{position:absolute;left:36px;top:284px;font:600 33px/46px Onest;opacity:.86}
.vlj{position:absolute;left:31px;top:31px;width:97px;height:97px;border-radius:50%;background:#F3F4F0;font-size:60px;line-height:100px;text-align:center}
.kroky{position:absolute;left:101px;top:1022px;width:854px;height:161px;border-radius:48px;background:#E3E5DE}
.kr{position:absolute;top:61px;width:0;height:0}.kr>*{position:absolute}
.kol{width:75px;height:75px;left:-37px;top:-37px;border-radius:50%;background:#ECEED6}.kol.on{background:#D6DE82}
.obr{width:92px;height:92px;left:-46px;top:-46px;border-radius:50%;border:4px solid #14161F}
.kr .ico{font-size:40px;left:-20px;top:-20px}.kr em{font:700 23px/30px Onest;width:200px;left:-100px;top:48px;text-align:center}
.cr{position:absolute;top:59px;height:4px;border-radius:2px;background:#C9CCC2}.cr.plna{background:#14161F;transform-origin:left}
.tla{position:absolute;left:97px;top:1213px;width:862px;height:132px;border-radius:44px;background:#14161F;color:#F3F4F0;font:700 46px/132px Onest;text-align:center}
.tuk{position:absolute;left:640px;top:1279px;width:130px;height:130px;margin:-65px;border-radius:50%;background:rgba(214,222,130,.45);border:5px solid #D6DE82}
.vzk{position:absolute;left:97px;top:1213px;width:862px;min-height:120px;border-radius:40px;background:#EBEDD2;font:500 35px/51px Onest;padding:36px 40px 36px 106px}
.vzk>.ico,.toc{position:absolute;left:42px;top:40px;width:38px;height:38px;font-size:38px}`;

/** Pohyb prvků tohoto dílu; běží ve stránce, z okolí vidí jen to, co dostane (nástroje popisuje ozivit()). */
function pohyb({ $, A, up, pop, cislo, T }) {
  // 0: účtenka s otazníky
  pop('#s0 .pol .nic', .15, .26);
  A('#s0 .cel .nic', [[0, { opacity: 0 }], [1.3, { opacity: 0 }], [1.45, { opacity: 1 }]]);
  A('#s0 .fx', [[1.71, { clipPath: 'inset(0 100% 0 0 round 20px)' }, 'io'], [2.1, { clipPath: 'inset(0 0% 0 0 round 20px)' }]]);
  { // 1: kruh roste a letiště naskakují podle vzdálenosti
    const c = T[1], vedle = 'translate(calc(-100% - 30px),0)';
    A('.kruh', [[c + .5, { opacity: 0, transform: 'scale(.08)' }], [c + .7, { opacity: 1, transform: 'scale(.24)' }, 'io'], [c + 2.5, { opacity: 1, transform: 'none' }]]);
    A('.car', [[c + 1.3, { opacity: 0 }], [c + 1.8, { opacity: 1 }]]);
    pop('.stred', c + .45);
    A('.doma', [[c + .5, { opacity: 0, transform: `${vedle} scale(.6)` }, 'back'], [c + .9, { opacity: 1, transform: `${vedle} scale(1)` }]]);
    const KAM = { p: 'translate(24px,0)', l: 'translate(calc(-100% - 24px),0)', n: 'translate(-50%,-54px)', d: 'translate(-42%,54px)', s: 'translate(-62%,54px)', e: 'translate(-20%,54px)' };
    $('.bod').forEach((el) => pop(el, c + .75 + 1.5 * el.dataset.km / 200));
    $('.jm:not(.doma)').forEach((el) => pop(el, c + .82 + 1.5 * el.dataset.km / 200, 0, KAM[el.classList[1]]));
    pop('.poc span', c + 2.75);
  }
  { // 2: pruhy cen, nejlevnější zůstane svítit
    const c = T[2];
    A('.pr', [[c + .75, { opacity: 0, transform: 'translateX(-40px)' }], [c + 1.2, { opacity: 1, transform: 'none' }]], .36);
    A('.bar i', [[c + .85, { transform: 'scaleX(0)' }, 'io'], [c + 1.45, { transform: 'scaleX(1)' }]], .36);
    A('.bar>b', [[c + 1.05, { opacity: 0 }], [c + 1.3, { opacity: 1 }]], .36);
    A('.jiny>*', [[c + 2.55, { opacity: 1 }], [c + 2.95, { opacity: .5 }]]);
    pop('.vyh', c + 2.55);
  }
  { // 3: klepnutí (k) a kroky, které se odškrtávají
    const c = T[3], k = c + 1.55;
    up('.karta', c + .65);
    up('.kroky', c + .77);
    A('.tuk', [[k - .3, { opacity: 0, transform: 'scale(1.5)' }], [k - .02, { opacity: 1, transform: 'scale(.8)' }], [k + .35, { opacity: 0, transform: 'scale(1.5)' }]]);
    $('.kr').forEach((el, i) => {
      const t = i ? k + .25 + i * .29 : c + .77, hotovo = k + .25 + (i + 1) * .29, zhasne = Math.max(hotovo, t + .19);
      const obr = [[t, { opacity: 0, transform: 'scale(.7)' }]];
      A($('.on', el), [[t, { opacity: 0, transform: 'scale(.5)' }, 'back'], [t + .25, { opacity: 1, transform: 'none' }]]);
      if (i < 5) {
        obr.push([t + .18, { opacity: 1, transform: 'none' }, 'lin'], [zhasne, { opacity: 1, transform: 'none' }], [zhasne + .12, { opacity: 0, transform: 'none' }]);
        A($('.ico:not(.fajf)', el), [[hotovo, { opacity: 1 }], [hotovo + .1, { opacity: 0 }]]);
        A($('.fajf', el), [[hotovo, { opacity: 0, transform: 'scale(.4)' }, 'back'], [hotovo + .24, { opacity: 1, transform: 'none' }]]);
      } else obr.push([t + .25, { opacity: 1, transform: 'none' }]);
      A($('.obr', el), obr);
      if (i) A($('em', el), [[t, { opacity: .6 }], [t + .15, { opacity: 1 }]]);
    });
    $('.plna').forEach((el, i) => A(el, [[k + .1 + (i + 1) * .29, { transform: 'scaleX(0)' }, 'io'], [k + .1 + (i + 1) * .29 + .22, { transform: 'scaleX(1)' }]]));
    A('.tla', [[c + .89, { opacity: 0, transform: 'translateY(36px) scale(1)' }], [c + 1.44, { opacity: 1, transform: 'translateY(0) scale(1)' }, 'lin'], [k + .02, { opacity: 1, transform: 'translateY(0) scale(1)' }],
      [k + .1, { opacity: 1, transform: 'translateY(0) scale(.97)' }], [k + .3, { opacity: 0, transform: 'translateY(0) scale(.97)' }]]);
    A('.v1', [[k + .2, { opacity: 0 }], [k + .4, { opacity: 1 }, 'lin'], [k + 2.05, { opacity: 1 }], [k + 2.2, { opacity: 0 }]]);
    A('.toc', [[k, { transform: 'rotate(0)' }, 'lin'], [k + 2.4, { transform: 'rotate(900deg)' }]]);
    A('.v2', [[k + 1.95, { opacity: 0 }], [k + 2.15, { opacity: 1 }]]);
  }
  { // 4: otazníky se po dobách promění v ceny, celkem přijde nakonec
    const c = T[4], doba = T[1] / 8, konec = c + doba * 6;
    A('#s4 .uct', [[c + .3, { opacity: 0, transform: 'translateY(70px)' }], [c + .42, { opacity: 1, transform: 'translateY(46px)' }], [c + .85, { opacity: 1, transform: 'none' }]]);
    $('#s4 .cena').forEach((el, i) => {
      const t = c + doba * (2 + i);
      A($('.nic', el), [[t - .13, { opacity: 1, transform: 'none' }, 'in'], [t - .01, { opacity: 0, transform: 'scale(.6)' }]]);
      A($('.cis', el), [[t, { opacity: 0, transform: 'translateY(16px)' }], [t + .3, { opacity: 1, transform: 'none' }]]);
      cislo($('.cis', el)[0], t);
    });
    A('#s4 .fx', [[konec, { clipPath: 'inset(0 100% 0 0 round 20px)' }, 'io'], [konec + .42, { clipPath: 'inset(0 0% 0 0 round 20px)' }]]);
    A('#s4 .oso', [[konec + .45, { opacity: 0 }], [konec + .8, { opacity: 1 }]]);
  }
}

// ── SPOLEČNÝ VZHLED A POHYB SÉRIE ────────────────────────────────────────────────────────────────────────────────
const STYL_SERIE = `
${[500, 600, 700].map((w) => `@font-face{font-family:Onest;font-weight:${w};src:url(/vendor/fonts/letsi/onest-${w}.woff2)}`).join('')}
@font-face{font-family:Letsi;font-weight:700;src:url(/vendor/fonts/letsi/unbounded-700.woff2)}
*{margin:0;padding:0;box-sizing:border-box}html,body{width:1080px;height:1920px;overflow:hidden}body{font-family:Onest;color:#14161F;-webkit-font-smoothing:antialiased}
.sc{position:absolute;inset:0;overflow:hidden;background:var(--bg);color:var(--ink)}
.noc{--bg:#14161F;--ink:#F3F4F0;--fix:#D6DE82;--fink:#14161F;--st:#3A3B44}
.vap{--bg:#F3F4F0;--ink:#14161F;--fix:#D6DE82;--fink:#14161F;--st:#E3E5DE}
.pis{--bg:#D6DE82;--ink:#14161F;--fix:#14161F;--fink:#D6DE82;--st:#C5CD6F}
.ico{display:block;flex:none;width:1em;height:1em;background:currentColor;-webkit-mask:var(--i) center/contain no-repeat;mask:var(--i) center/contain no-repeat}
.hl .kuk{position:absolute;left:96px;top:229px;width:96px}
.st{position:absolute;right:120px;top:232px;height:64px;padding:0 31px;border-radius:99px;background:var(--st);font:500 40px/64px Onest}
.tit{position:absolute;left:97px;top:317px;font:700 82px/90px Letsi;letter-spacing:-.02em;white-space:nowrap}
#s0 .tit{font-size:81px;line-height:98px;top:324px}
.r{clip-path:inset(-3px -40px -9px -40px)}.w{display:inline-block}
.fix{position:relative;display:inline-block}
.fix .o{position:absolute;left:-14px;top:3px;bottom:-5px;padding:0 14px;margin:0;border-radius:18px;background:var(--fix);color:var(--fink);line-height:84px}
#s0 .fix .o{line-height:90px;top:4px;bottom:0}
.pod{position:absolute;left:97px;top:510px;font:600 44px/60px Onest;letter-spacing:-.005em;white-space:nowrap}
.zk{position:absolute;left:0;top:0;width:196px;transform-origin:0 0}.zk svg{display:block}
.slovo{position:absolute;left:220px;top:470px;width:640px}.slovo svg{display:block;width:640px}
.slovo path[fill="#F3F4F0"]{fill:#14161F}.slovo path:nth-of-type(1),.slovo path:nth-of-type(2){display:none}
.zav p{position:absolute;left:0;right:0;text-align:center;white-space:nowrap}
.z1{top:662px;font:700 58px/80px Onest}.z2{top:764px;font:700 126px/160px Letsi;letter-spacing:-.03em}.z3{top:956px;font:600 48px/64px Onest;color:#4A5021}
.z4{top:1080px}.z4 span{display:inline-block;height:112px;padding:0 54px;border-radius:99px;background:#14161F;color:#F3F4F0;font:700 50px/112px Onest}`;

/** Běží ve stránce: nástroje pro pohyb(), pohyb společný celé sérii a window.render(t), které stránku nastaví do času t. */
function ozivit(pohyb, kc, { T, REZY, OCI, MRK }) {
  const NABEH = { out: 'cubic-bezier(.16,1,.3,1)', io: 'cubic-bezier(.45,0,.55,1)', in: 'cubic-bezier(.6,0,.9,.4)', back: 'cubic-bezier(.34,1.45,.64,1)', lin: 'linear' };
  const animace = [], cisla = [], konec = T.at(-1);
  const $ = (q, r = document) => [...r.querySelectorAll(q)];
  // A(prvky, [[čas, vlastnosti, náběh do dalšího času], …], rozestup mezi prvky). Stav před a po drží (fill both), takže
  // jednu vlastnost prvku smí řídit jen jedna animace – jinak vyhraje ta později založená.
  const A = (sel, body, st = 0) => (typeof sel === 'string' ? $(sel) : [].concat(sel)).forEach((el, i) => {
    const od = body[0][0], d = Math.max(body.at(-1)[0] - od, .001);
    const a = el.animate(body.map(([t, p, e = 'out']) => ({ ...p, offset: (t - od) / d, easing: NABEH[e] })), { duration: d * 1000, delay: (od + i * st) * 1000, fill: 'both' });
    a.pause();
    animace.push(a);
  });
  const up = (s, t) => A(s, [[t, { opacity: 0, transform: 'translateY(36px)' }], [t + .55, { opacity: 1, transform: 'none' }]]);
  const pop = (s, t, st = 0, posun = '') => A(s, [[t, { opacity: 0, transform: `${posun} scale(.3)` }, 'back'], [t + .38, { opacity: 1, transform: `${posun} scale(1)` }]], st);
  const cislo = (el, t) => cisla.push([el, t]); // cena v data-c se od času t půl sekundy načítá od nuly

  // řezy: nová scéna přejede starou zprava, zespodu, nebo se otevře jako okénko letadla
  T.forEach((c, i) => {
    const el = $(`#s${i}`)[0];
    if (REZY[i] === 'prava') A(el, [[c - .24, { clipPath: 'inset(0 0 0 100%)' }, 'io'], [c + .24, { clipPath: 'inset(0 0 0 0%)' }]]);
    if (REZY[i] === 'spodek') A(el, [[c - .17, { clipPath: 'inset(100% 0 0 0)' }, 'io'], [c + .2, { clipPath: 'inset(0% 0 0 0)' }]]);
    if (REZY[i] === 'okno') A(el, [[c - .17, { clipPath: 'inset(990px 540px 930px 540px round 60px)' }, 'io'], [c + .12, { clipPath: 'inset(60px 0px 0px 0px round 420px)' }, 'lin'], [c + .24, { clipPath: 'inset(-300px -300px -300px -300px round 420px)' }]]);
  });
  // titulky: slova vyjedou zpod linky, přes klíčové slovo přejede fix; před řezem se fix stáhne a slova odjedou nahoru
  T.slice(0, -1).forEach((c, i) => {
    const s = $(`#s${i}`)[0], k = T[i + 1], f = i ? c + .5 : .45, fix = (vpravo) => ({ clipPath: `inset(0 ${vpravo}% 0 0 round 18px)` });
    $('.w', s).forEach((el, j) => A(el, [
      ...(i ? [[c + .1 + j * .05, { transform: 'translate(14px,112%)' }], [c + .62 + j * .05, { transform: 'none' }, 'lin']] : [[0, { transform: 'none' }, 'lin']]), // první snímek má titulek celý
      [k - .3 + j * .02, { transform: 'none' }, 'in'], [k - .02 + j * .02, { transform: 'translateY(-118%)' }]]));
    A($('.fix .o', s), [[f, fix(100), 'io'], [f + .42, fix(0), 'lin'], [k - .46, fix(0), 'io'], [k - .2, fix(100)]]);
    A($('.pod', s), [[c + .55, { opacity: 0, transform: 'translateY(22px)' }], [c + 1.05, { opacity: 1, transform: 'none' }, 'lin'], [k - .3, { opacity: 1, transform: 'none' }], [k - .08, { opacity: 0, transform: 'none' }]]);
  });
  pohyb({ $, A, up, pop, cislo, T });
  // závěr: kukátko sjede z hlavičky do loga, pod ním naskáčou řádky
  A('.zk', [[konec - .2, { transform: 'translate(96px,229px) scale(.4898)' }, 'lin'], [konec + .02, { transform: 'translate(96px,229px) scale(.4898)' }, 'io'], [konec + .6, { transform: 'translate(220px,470px) scale(1)' }]]);
  A('.slovo', [[konec + .5, { clipPath: 'inset(-10px 100% -10px 30%)' }], [konec + 1.05, { clipPath: 'inset(-10px -2% -10px 30%)' }]]);
  up('.z1', konec + .45);
  up('.z2', konec + .72);
  up('.z3', konec + 1);
  A('.z4', [[konec + 1.25, { opacity: 0, transform: 'scale(.85)' }, 'back'], [konec + 1.65, { opacity: 1, transform: 'none' }]]);
  // oči: pohled drží a do dalšího místa přeskočí za 0,16 s
  const oci = OCI.map(([t, x, y]) => [t, { transform: `translate(${x}px,${y}px)` }]);
  A('.zor', oci.flatMap(([t, p], i) => (i ? [[t, oci[i - 1][1], 'out'], [t + .16, p, 'lin']] : [[t, p, 'lin']])));

  window.render = (t) => {
    T.forEach((c, i) => { $(`#s${i}`)[0].style.display = t >= c - .25 && t < (T[i + 1] ?? 99) + .26 ? '' : 'none'; });
    for (const a of animace) a.currentTime = t * 1000;
    const mrka = MRK.some((x) => t >= x && t < x + .12);
    $('.vicko').forEach((el) => { el.style.display = mrka ? '' : 'none'; });
    for (const [el, od] of cisla) el.textContent = kc(el.dataset.c * (1 - (1 - Math.min(1, Math.max(0, (t - od) / .5))) ** 3));
  };
}

// ── VYKRESLENÍ ───────────────────────────────────────────────────────────────────────────────────────────────────
const VSE = [...SCENY, { ...ZAVER, bg: 'pis', rez: 'okno' }];
const HTML = `<!doctype html><meta charset="utf-8"><style>${STYL_SERIE}${STYL}</style>
${SCENY.map((s, i) => `<div class="sc ${s.bg}" id="s${i}"><div class="hl">${KUK}<span class="st">${s.stitek}</span></div>
  <div class="tit">${s.titulek.map(radek).join('')}</div>${s.pod ? `<p class="pod">${s.pod}</p>` : ''}${s.obsah}</div>`).join('')}
<div class="sc pis" id="s${SCENY.length}"><div class="zav"><div class="zk">${KUK}</div><div class="slovo">${svg('letsi-logo-negativ.svg')}</div><p class="z1">${ZAVER.text}</p><p class="z2">letsi.cz</p><p class="z3">Zdarma, bez registrace</p><p class="z4"><span>Hledám testery – vyzkoušej to</span></p></div></div>
<script>(${ozivit})(${pohyb},${kc},${JSON.stringify({ T: VSE.map((s) => s.od), REZY: VSE.map((s) => s.rez), OCI, MRK })})</script>`;

const [slozka, ...dal] = process.argv.slice(2);
if (!slozka) { console.error('node scripts/reel.mjs <složka> [zvuk]   nebo   node scripts/reel.mjs <složka> <sekunda> …'); process.exit(1); }
const zkouska = dal.length > 0 && dal.every((x) => Number.isFinite(Number(x))), zvuk = zkouska ? null : dal[0];
mkdirSync(slozka, { recursive: true });
// chybějící ffmpeg nebo zvuk ať se pozná hned, ne až po vyfocení
if (!zkouska) execFileSync('ffmpeg', zvuk ? ['-v', 'error', '-i', zvuk, '-map', '0:a', '-f', 'null', '-'] : ['-version'], { stdio: ['ignore', 'ignore', 'inherit'] });

const { chromium } = await playwright();
/** Otevře díl ve vlastním prohlížeči; foto(snímek, soubor) ho vyfotí. */
async function otevri() {
  const browser = await chromium.launch(), page = await browser.newPage({ viewport: { width: 1080, height: 1920 } });
  page.on('pageerror', (e) => { throw e; });
  await page.route('**/*', (r) => {
    const { pathname } = new URL(r.request().url());
    return r.fulfill(pathname === '/' ? { contentType: 'text/html', body: HTML } : { path: path.join(root, 'public', pathname) });
  });
  await page.goto('http://letsi.test/'); // do prvního render() jsou vidět všechny scény, ikony se tak načtou s načtením stránky
  const pretekly = await page.evaluate(async () => {
    await Promise.all(['700 82px Letsi', '500 40px Onest', '600 40px Onest', '700 40px Onest'].map((f) => document.fonts.load(f, 'ěščřžýáíé')));
    return [...document.querySelectorAll('.tit,.pod')].filter((el) => el.getBoundingClientRect().right > 990).map((el) => el.textContent);
  });
  if (pretekly.length) throw new Error(`titulek je moc dlouhý: ${pretekly.join(' | ')}`);
  const cdp = await page.context().newCDPSession(page);
  const foto = async (snimek, soubor) => {
    await page.evaluate((t) => window.render(t), snimek / FPS);
    const { data } = await cdp.send('Page.captureScreenshot', soubor.endsWith('.png') ? { format: 'png' } : { format: 'jpeg', quality: 95 });
    writeFileSync(soubor, Buffer.from(data, 'base64'));
  };
  return { browser, foto };
}

if (zkouska) {
  const { browser, foto } = await otevri();
  for (const t of dal) await foto(Math.round(t * FPS), path.join(slozka, `${t}.jpg`));
  await browser.close();
} else {
  const video = path.join(slozka, NAZEV), snimky = mkdtempSync(path.join(slozka, 'snimky-')), celkem = Math.round(DELKA * FPS), dilu = Math.min(4, os.availableParallelism());
  await Promise.all(Array.from({ length: dilu }, async (_, i) => {
    const { browser, foto } = await otevri();
    for (let n = i; n < celkem; n += dilu) await foto(n, path.join(snimky, `${String(n).padStart(5, '0')}.jpg`));
    if (!i) await foto(Math.round(OBALKA * FPS), `${video}-obalka.png`);
    await browser.close();
  }));
  // JPG má plný rozsah barev a matici BT.601, video omezený rozsah a BT.709: bez převodu jsou barvy o 2–3 odstíny tmavší
  execFileSync('ffmpeg', ['-y', '-v', 'error', '-framerate', String(FPS), '-i', path.join(snimky, '%05d.jpg'), ...(zvuk ? ['-i', zvuk, '-map', '0:v', '-map', '1:a', '-c:a', 'copy'] : []),
    '-c:v', 'libx264', '-crf', '17', '-preset', 'medium', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709',
    '-vf', 'scale=in_range=pc:in_color_matrix=bt601:out_color_matrix=bt709:out_range=tv:flags=bicubic+accurate_rnd+full_chroma_int+full_chroma_inp,format=yuv420p',
    '-movflags', '+faststart', `${video}.mp4`], { stdio: 'inherit' });
  rmSync(snimky, { recursive: true });
  console.log(`${video}.mp4 a ${NAZEV}-obalka.png: ${celkem} snímků, ${DELKA} s${zvuk ? '' : ', bez zvuku'}`);
}
