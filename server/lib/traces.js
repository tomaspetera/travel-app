// Záznam průchodu návštěvou – jen u lidí, kteří v aplikaci sami zapnou „Pomáhat se zlepšováním“ (public/js/count.js →
// POST /api/trace; čtení GET /api/traces za STATS_KEY, stránka Statistiky → Cesty návštěv). Záznam je pořadí obrazovek
// a hlavních akcí z pevného seznamu (EVENTS bez nabídky Plus, průzkumu ceny a odpovědí na otázky) se sekundami od
// začátku a náhodné ID návštěvy, které existuje jen v paměti otevřené stránky. Žádný text, místo, cena, IP adresa ani
// údaj o prohlížeči – nic z toho sem nedorazí, cleanTrace() pustí jen čísla a názvy ze seznamu.
// Úložiště jako počty (counts.js): Upstash hash tr:<den UTC> (pole = ID návštěvy, hodnota = JSON kroků), doba života
// 30 dní od posledního zápisu dne – smaže se tak nejpozději do 31 dnů. Nejvýš CAP návštěv za den. Do Upstash se píše
// jednou za 30 minut (HLEN + HSET + EXPIRE = 3 příkazy), ať záznam neubírá ze stropu krátkých odkazů. Bez Upstash paměť
// procesu (demo, testy – po restartu prázdné).
import { request } from './http.js';
import { EVENTS, SERVER_EVENTS, SERVER_BASIC, FLUSH_MS } from './counts.js';

export const CAP = 300; // návštěv za den – strop přežije restart serveru (HLEN před zápisem)
export const HOUR_CAP = 25; // nových návštěv za hodinu (dvojnásobek průměru dne – špička projde)
export const MAX_STEPS = 120;
export const MAX_BODY = 4096;
export const TTL_SEC = 30 * 86400;
const KEY = 'tr:';
const DAY_MS = 86400e3;
// odvolání neznámých ID (jiná instance, po restartu, zkoušení) smí mazání v jednom flush() rozšířit nejvýš na tolik
// dní (HDEL): dnes a včera, které se maže vždy, a 8 dní navíc
export const DEL_DAYS = 10;
const dayOf = (ms) => new Date(ms).toISOString().slice(0, 10);

// Do záznamu nesmí ochota platit a odpovědi na otázky (zásady 3.7): spojené s chováním jedné návštěvy by řekly víc,
// než slibuje karta souhlasu. Serverové počty „kde to drhne“ prohlížeč neposílá, tak nemají co dělat ani tady. Hledání
// (search_done, search_anywhere) je dál krokem návštěvy, i když počet dělá server. app_open nová aplikace neposílá;
// zůstává kvůli starší v mezipaměti, jejíž záznam ho má – cleanTrace by jinak zahodil celou návštěvu.
// 📒 Sešit cesty je taky nabídka Plus (plus.js), proto i sesit_*.
export const traceExcluded = (e) => /^(price_|plus_|limit_|sesit_|mq_)/.test(e) || e === 'look_letsi' || (SERVER_EVENTS.includes(e) && !SERVER_BASIC.includes(e));
export const TRACE_EVENTS = EVENTS.filter((e) => !traceExcluded(e));

/**
 * Tělo z prohlížeče → { id, steps } (kroky [[sekund, název], …]), { id, del: true } (odvolání souhlasu) nebo null.
 * Cokoli mimo pravidla se zahodí celé: id 8 znaků [a-z0-9], 1–120 kroků, sekundy celé, neklesající, 0–86 400, názvy
 * jen z TRACE_EVENTS – text, místo ani cena se tak do záznamu dostat nemůže.
 */
export function cleanTrace(b) {
  if (!b || typeof b !== 'object' || typeof b.id !== 'string' || !/^[a-z0-9]{8}$/.test(b.id)) return null;
  // a = sekund od začátku návštěvy v prohlížeči (count.js): podle něj se pozná, ve kterých dnech může být zapsaná;
  // starší aplikace ho neposílá
  // a jen do doby života záznamů (+2 dny): dál nic uloženého není a obří a by dalo neplatné datum (RangeError → 500)
  if (b.del === 1) return Number.isInteger(b.a) && b.a >= 0 && b.a <= TTL_SEC + 2 * 86400 ? { id: b.id, del: true, age: b.a } : { id: b.id, del: true };
  const s = b.s;
  if (!Array.isArray(s) || !s.length || s.length > MAX_STEPS) return null;
  let prev = 0;
  for (const x of s) {
    if (!Array.isArray(x) || x.length !== 2) return null;
    const [t, e] = x;
    if (!Number.isInteger(t) || t < prev || t > 86400 || !TRACE_EVENTS.includes(e)) return null;
    prev = t;
  }
  return { id: b.id, steps: s.map(([t, e]) => [t, e]) };
}

/** Upstash Redis přes REST (jako counts.js upstashCounts): příkazy po pipeline. */
export function upstashTraces(url, token, req = request) {
  const pipe = (cmds, retries = 1) => req(url + '/pipeline', { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: cmds, timeoutMs: 6000, retries })
    .then((r) => { if (!Array.isArray(r)) throw new Error('Upstash: nečekaná odpověď'); return r.map((x) => x && x.result); });
  return {
    kind: 'upstash',
    hlen: (key) => pipe([['HLEN', key]]).then(([n]) => Number(n) || 0),
    write: (key, pairs, ttl) => pipe([['HSET', key, ...pairs.flat()], ['EXPIRE', key, String(ttl)]]),
    // HGETALL vrací [pole, hodnota, pole, hodnota, …]
    read: (keys) => pipe(keys.map((k) => ['HGETALL', k])).then((r) => r.map((a) => {
      const m = new Map();
      for (let i = 0; Array.isArray(a) && i + 1 < a.length; i += 2) m.set(a[i], a[i + 1]);
      return m;
    })),
    // [[klíč, [id, …]], …] → jedno HDEL na den se všemi odvolanými návštěvami
    del: (byKey) => pipe(byKey.map(([k, ids]) => ['HDEL', k, ...ids])),
  };
}

/** Úložiště v paměti: doba života se nehlídá (po restartu je stejně prázdné), čtení bere jen dny, na které se ptá. */
export function memoryTraces() {
  const m = new Map(); // klíč → Map(id → JSON)
  const h = (k) => { if (!m.has(k)) m.set(k, new Map()); return m.get(k); };
  return {
    kind: 'memory',
    hlen: async (key) => (m.get(key) || new Map()).size,
    write: async (key, pairs) => { for (const [id, v] of pairs) h(key).set(id, v); },
    read: async (keys) => keys.map((k) => new Map(m.get(k) || [])),
    del: async (byKey) => { for (const [k, ids] of byKey) if (m.has(k)) for (const id of ids) m.get(k).delete(id); },
  };
}

/**
 * Záznamy nad úložištěm. add(záznam z cleanTrace) → true / false (nad stropem). Kroky se drží v paměti a ve flush()
 * odejdou najednou; když zápis selže, dávka se zahodí (stejně jako počty – nic se nezdvojí, nejvýš se ztratí).
 * traces(dní) → { visits: [[kroky], …] } bez ID a bez dne – stránka z nich počítá jen souhrny.
 * Nových návštěv nejvýš hourCap za hodinu: strop dne (CAP) by jinak kdokoli zaplnil vymyšlenými ID za pár minut
 * a do půlnoci by se nezapsala žádná skutečná.
 */
export function makeTraces(store, { cap = CAP, hourCap = HOUR_CAP, flushMs = FLUSH_MS, now = Date.now, cacheMs = 10 * 60e3 } = {}) {
  let pend = new Map(); // id → { day, steps }
  // Odvolání souhlasu čeká na flush(): dřív šlo každé hned do Upstash (HDEL) a zkoušení náhodných ID s del:1 tak
  // vyčerpalo měsíční strop příkazů zdarma (i krátkým odkazům). Klíč dne → ID; dny podle času odvolání, ne flush() –
  // flush po půlnoci by jinak minul den, kdy návštěva začala.
  let dels = new Map();
  let delIds = new Set(); // všechna odvolaná ID (strop paměti)
  let fresh = []; // časy nových ID za poslední hodinu (hourCap)
  let timer = null;
  let cached = null; // { at, maps } – 30 dní najednou: jiné ?days= není další dotaz do Upstash
  // počet zápisů a mazání (jako writes v counts.js): čtení, které flush() předběhl, se neuloží – 10 minut by v něm
  // zůstala návštěva s odvolaným souhlasem nebo chyběla zapsaná dávka
  let changes = 0;
  // den → ID už zapsaná ten den: pozdější kroky téže návštěvy se do stropu nepočítají znovu a jdou do hashe dne, kdy
  // návštěva začala – po půlnoci by jinak byla podruhé v novém dni a v prvním useknutá (falešný odchod). Stačí poslední
  // dva dny: návštěva trvá nejvýš den (cleanTrace).
  const seen = new Map();
  const seenDay = (id) => { for (const [d, ids] of seen) if (ids.has(id)) return d; return null; };
  const has = (id) => pend.has(id) || seenDay(id) !== null;
  const arm = () => {
    if (timer || (!pend.size && !delIds.size)) return;
    timer = setTimeout(flush, flushMs);
    timer.unref();
  };
  async function flush() {
    clearTimeout(timer);
    timer = null;
    const batch = [...pend];
    pend = new Map();
    const gone = [...dels].map(([k, ids]) => [k, [...ids]]);
    dels = new Map();
    delIds = new Set();
    if (gone.length) {
      try {
        await store.del(gone);
      } catch (e) { /* jako zápis: nepovedené mazání se zahodí – záznam stejně do 31 dnů zmizí */ }
      // i po chybě: HDEL mohl proběhnout a ztratit se jen odpověď – mezipaměť by smazanou návštěvu ukazovala 10 minut
      cached = null;
      changes++;
    }
    const byDay = new Map();
    for (const [id, x] of batch) { if (!byDay.has(x.day)) byDay.set(x.day, []); byDay.get(x.day).push([id, JSON.stringify(x.steps)]); }
    for (const [day, pairs] of byDay) {
      try {
        const known = seen.get(day) || new Set();
        let room = cap - (await store.hlen(KEY + day));
        const ok = pairs.filter(([id]) => known.has(id) || room-- > 0);
        if (!ok.length) continue;
        await store.write(KEY + day, ok, TTL_SEC);
        for (const [id] of ok) known.add(id);
        seen.set(day, known);
        for (const d of [...seen.keys()].sort().slice(0, -2)) seen.delete(d);
        cached = null;
        changes++;
      } catch (e) { /* dávku zahodit (viz výše) */ }
    }
  }
  return {
    kind: store.kind,
    add(t) {
      if (!t || !t.id) return false;
      if (t.del) {
        // odvolání souhlasu: hned pryč z paměti, z úložiště při flush(). Návštěva je v hashi dne, kdy ji server poprvé
        // dostal. Vždy se maže dnes a včera (jako u starší aplikace bez age) a den, který si server pamatuje (seen) – i
        // nad stropem, jinak by pár vymyšlených odvolání zablokovalo skutečné. Se začátkem návštěvy (age) i dny od něj
        // do dne po něm (kroky do 86 400 s, 10 minut rezerva na zpoždění): aplikace mohla být otevřená přes dvě půlnoci.
        // Dny po době života (TTL) se nemažou. Neznámých ID (jiná instance, po restartu) jen do stropu (cap) a jejich
        // dny navíc jen do DEL_DAYS – jinak by zkoušení zabralo paměť a vymyšlený začátek by stál HDEL za každý den.
        const mine = has(t.id);
        const known = seenDay(t.id);
        pend.delete(t.id);
        for (const ids of seen.values()) ids.delete(t.id);
        if (!mine && delIds.size >= cap) return true;
        delIds.add(t.id);
        const put = (day) => {
          if (!dels.has(KEY + day)) dels.set(KEY + day, new Set());
          dels.get(KEY + day).add(t.id);
        };
        const d = now();
        for (const day of [dayOf(d), dayOf(d - DAY_MS), known]) if (day) put(day);
        if (t.age !== undefined) {
          const start = d - t.age * 1000;
          const oldest = dayOf(d - TTL_SEC * 1000 - 2 * DAY_MS);
          const to = dayOf(Math.min(d, start + DAY_MS + 10 * 60e3));
          for (let x = start - 10 * 60e3; dayOf(x) <= to; x += DAY_MS) {
            const day = dayOf(x);
            // den, ve kterém se už maže, nic nestojí
            if (day >= oldest && (mine || dels.has(KEY + day) || dels.size < DEL_DAYS)) put(day);
          }
        }
        arm();
        return true;
      }
      if (!pend.has(t.id) && pend.size >= cap) return false; // víc za 30 minut nezapíše ani strop dne
      if (!has(t.id)) {
        const t0 = now() - 3600e3;
        fresh = fresh.filter((x) => x > t0);
        if (fresh.length >= hourCap) return false;
        fresh.push(now());
      }
      pend.set(t.id, { day: (pend.get(t.id) || {}).day || seenDay(t.id) || dayOf(now()), steps: t.steps });
      arm();
      return true;
    },
    flush,
    /** ID návštěvy, o které server ví (čeká na zápis nebo zapsaná dnes či včera) – další kroky nejsou nová návštěva. */
    has,
    async traces(days = 30) {
      const t = now();
      let maps = cached && t - cached.at <= cacheMs ? cached.maps : null;
      if (!maps) {
        const c = changes;
        const keys = Array.from({ length: 30 }, (_, i) => KEY + dayOf(t - i * DAY_MS));
        maps = await store.read(keys);
        if (c === changes) cached = { at: t, maps };
      }
      const n = Math.min(30, Math.max(7, Math.trunc(Number(days)) || 30));
      const visits = [];
      for (const m of maps.slice(0, n)) {
        for (const [id, v] of m) {
          if (delIds.has(id)) continue; // odvolaný souhlas čeká na smazání (flush za 30 minut) – už neukazovat
          try { const s = JSON.parse(v); if (Array.isArray(s)) visits.push(s); } catch (e) { /* poškozené přeskočit */ }
        }
      }
      return { days: n, visits };
    },
  };
}
