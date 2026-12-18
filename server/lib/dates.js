// Práce s daty ve formátu YYYY-MM-DD (počítáno v UTC, aby nevadilo časové pásmo serveru).

const pad = (n) => String(n).padStart(2, '0');

export function ymd(d) {
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

// Den → půlnoc UTC v ms a zpět, s pamětí: skládání cest volá addDays / daysBetween / weekday pro každý let tam × noci ×
// návraty (statisíce volání nad pár stovkami různých dnů) – rozebírat řetězec a vytvářet Date pokaždé znovu bralo
// ~15 % procesoru celého hledání. Paměť je malá (nejvýš 4096 dnů, pak se smaže celá) a výsledky jsou stejné jako dřív.
const msMemo = new Map();
const ymdMemo = new Map();
const DAY = 864e5;
function dayMs(s) {
  const k = typeof s === 'string' && s.length === 10 ? s : String(s).slice(0, 10);
  let v = msMemo.get(k);
  if (v === undefined) {
    const [y, m, d] = k.split('-').map(Number);
    v = Date.UTC(y, m - 1, d);
    if (msMemo.size >= 4096) msMemo.clear();
    msMemo.set(k, v);
  }
  return v;
}
function ymdOfMs(ms) {
  let v = ymdMemo.get(ms);
  if (v === undefined) {
    v = ymd(new Date(ms));
    if (ymdMemo.size >= 4096) ymdMemo.clear();
    ymdMemo.set(ms, v);
  }
  return v;
}

export function parseYmd(s) {
  return new Date(dayMs(s));
}

// Neexistující den (30. 2., 29. 2. mimo přestupný rok, 13. měsíc) Date.UTC přetočí do dalšího měsíce – platný je jen
// den, který po převodu tam a zpět vyjde stejně (jinak by k aerolinkám šel neplatný termín, viz normalizeQuery).
export function isYmd(s) {
  return /^\d{4}-\d{2}-\d{2}$/.test(String(s || '')) && !Number.isNaN(parseYmd(s).getTime()) && ymd(parseYmd(s)) === s;
}

/**
 * Dnešek v UTC – jako na Renderu, ať nezáleží na časovém pásmu počítače (TZ), na kterém server běží. Dnešek
 * v Česku je stejný nebo o den dál, takže pražské „dnes“ se nikdy neodmítne jako minulost.
 */
export function todayYmd() {
  return ymd(new Date());
}

export function addDays(s, n) {
  // celé dny: v UTC bez letního času je to přesně n × 24 h; cokoli jiného (řetězec, zlomek) postaru přes Date
  if (Number.isInteger(n)) return ymdOfMs(dayMs(s) + n * DAY);
  const d = parseYmd(s);
  d.setUTCDate(d.getUTCDate() + n);
  return ymd(d);
}

export function daysBetween(a, b) {
  return Math.round((dayMs(b) - dayMs(a)) / DAY);
}

/** 0 = neděle … 6 = sobota */
export function weekday(s) {
  const ms = dayMs(s);
  // 1. 1. 1970 byl čtvrtek (4); neplatné datum → NaN jako dřív getUTCDay()
  return Number.isNaN(ms) ? NaN : (((Math.floor(ms / DAY) + 4) % 7) + 7) % 7;
}

export function lastDayOfMonth(s) {
  const d = parseYmd(s);
  return ymd(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)));
}

/** První dny všech měsíců, které zasahují do intervalu [from, to]. */
export function monthsInRange(from, to) {
  const out = [];
  const d = parseYmd(from);
  d.setUTCDate(1);
  const end = parseYmd(to);
  while (d <= end) {
    out.push(ymd(d));
    d.setUTCMonth(d.getUTCMonth() + 1);
  }
  return out;
}

/** Rozdělí interval na okna o max. délce maxDays dní. */
export function chunkRange(from, to, maxDays) {
  const out = [];
  let a = from;
  while (daysBetween(a, to) >= 0) {
    const b = daysBetween(a, to) + 1 > maxDays ? addDays(a, maxDays - 1) : to;
    out.push([a, b]);
    a = addDays(b, 1);
  }
  return out;
}

export function clampRange(from, to) {
  const t = todayYmd();
  const maxTo = addDays(t, 360);
  // začátek za hranicí by po oříznutí konce vyšel po něm (obrácený rozsah) – ořízne se na stejnou hranici
  const f = !isYmd(from) || from < t ? t : from > maxTo ? maxTo : from;
  let e = !isYmd(to) ? addDays(f, 30) : to;
  if (e < f) e = f;
  if (e > maxTo) e = maxTo;
  return [f, e];
}

// --- časová pásma (délka letu z lokálních časů odletu a příletu) ---

// Formátovač na zónu jen jednou – vytvoření Intl.DateTimeFormat je drahé a makeLeg ho volá u každého letu.
const tzFmts = new Map();
/** Posun zóny tz proti UTC v minutách v okamžiku utcMs (Lisabon v lednu 0, Praha v červenci 120). */
export function tzOffsetMin(tz, utcMs) {
  let dtf = tzFmts.get(tz);
  if (!dtf) {
    dtf = new Intl.DateTimeFormat('en-US', {
      timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit',
    });
    tzFmts.set(tz, dtf);
  }
  const t = Math.floor(utcMs / 1000) * 1000;
  const p = Object.fromEntries(dtf.formatToParts(new Date(t)).map((x) => [x.type, x.value]));
  const asUtc = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour % 24, +p.minute, +p.second);
  return Math.round((asUtc - t) / 60000);
}

/**
 * Místní čas v zóně tz → UTC milisekundy. Posun se nesmí brát v okamžiku „místní čas jako by byl UTC“: v noci změny
 * času leží ten okamžik na druhé straně změny (přílet do Prahy 25. 10. 2026 v 1:30 letního času by vyšel o hodinu
 * vedle a let o hodinu delší). Proto posun před změnou a po ní (±1 den) a platí ten, se kterým místní čas sedí – jako
 * Ics.localToUtc v prohlížeči: dvakrát nastalý čas (podzim) je ten první, neexistující (jaro) s posunem před změnou.
 */
export function localToUtcMs(localIso, tz) {
  const wall = Date.parse(String(localIso).slice(0, 19) + 'Z');
  if (Number.isNaN(wall)) return null;
  if (!tz) return wall;
  try {
    const before = tzOffsetMin(tz, wall - 864e5);
    const after = tzOffsetMin(tz, wall + 864e5);
    const hits = [before, after].filter((off) => tzOffsetMin(tz, wall - off * 60000) === off).map((off) => wall - off * 60000);
    return hits.length ? Math.min(...hits) : wall - before * 60000;
  } catch {
    return wall;
  }
}

/** UTC milisekundy → místní čas v časové zóně tz jako 'YYYY-MM-DDTHH:MM:00'. */
export function utcToLocalIso(utcMs, tz) {
  let off = 0;
  try {
    off = tz ? tzOffsetMin(tz, utcMs) : 0;
  } catch { /* neznámá zóna → UTC */ }
  return new Date(utcMs + off * 60000).toISOString().slice(0, 16) + ':00';
}

export function flightMinutes(depLocal, depTz, arrLocal, arrTz) {
  if (!depLocal || !arrLocal) return null;
  const a = localToUtcMs(depLocal, depTz);
  const b = localToUtcMs(arrLocal, arrTz);
  if (a == null || b == null) return null;
  const m = Math.round((b - a) / 60000);
  return m > 0 && m < 48 * 60 ? m : null;
}
