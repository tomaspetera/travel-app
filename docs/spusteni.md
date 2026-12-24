# Spuštění Letsi – čistý režim od 30. 11. 2026 (den D)

Kontrolní seznam pro majitele: co se ke dni D přepnulo (30. 11. 2026, původně plánováno na 12. 1. 2027), kde na
Renderu a jak to ověřit. Tajné hodnoty sem nepatří – jen názvy proměnných. Kontrola produkce jen přes `/api/health`, `/healthz`, `/api/places` a stránky webu, **nikdy
`/api/search` ani `/api/diag`** (ostré dotazy na aerolinky).

## Co je „čistý režim“

Veřejná verze bere jen zdroje, jejichž podmínky komerční provoz dovolují:

| Oblast | Testovací provoz (do 29. 11. 2026) | Čistý režim (od 30. 11. 2026) |
|---|---|---|
| Ceny letů | Ryanair a Wizz Air živě, Kiwi.com, Aviasales | jen orientační ceny z mezipaměti Aviasales (Travelpayouts, ~48 h) |
| Nákup letenky | u aerolinky, Kiwi.com nebo na Aviasales | odkaz na Aviasales (partnerský, s větou „Partnerský odkaz – …“ pod tlačítkem) |
| Ověření ceny živě | tlačítko „⚡ Ověřit cenu živě“ (Kiwi.com) | není – tlačítko se samo schová |
| Ubytování | orientační ceny z TripAdvisoru (Xotelo) | bez cen: odkazy na Booking.com, Airbnb… a ubytování z OpenStreetMap |
| Vlak a bus | odhad a odkazy (živé spoje RegioJetu jen s `REGIOJET_LIVE=1`) | odhad a odkazy; živě až po smlouvě s RegioJetem |

Žádný přepínač „režim“ v kódu není – čistý režim je **kombinace proměnných prostředí** (`server/config.js`). Aplikace
ho pozná sama z `/api/health` (`providers[].enabled`): když je ze zdrojů letů zapnutý jen `travelpayouts`, texty přepne
na „orientační ceny z Aviasales, k nákupu tě pošlu tam“ (`public/js/about.js` `buyLine()`, `public/js/flights.js`
`liveOn()`, `liveFoot()`, `radarEmptyTxt()`, `public/js/trip.js` `liveOn()`, `stayPricesOn()`). DEMO (`npm run demo`)
proměnné čistého režimu ignoruje – pořád ukazuje vymyšlené zdroje Demo Air a Demo Jet.

## Render → služba → Environment

Na Renderu: **Dashboard → služba (atlas-letenky) → Environment → Edit**, změnit, pak **Save, rebuild, and deploy**.
Restart smaže mezipaměť v RAM (první hledání a Objevuj pak chvíli čekají) – přepnout ráno, ne ve špičce.

### Čistý režim (přepnuto 30. 11. 2026)

Zapnuto 30. 11. 2026 a ověřeno přes `/api/health`: `ryanair`, `wizzair`, `kiwi` a `xotelo` vypnuté. První čtyři
proměnné jsou i v `render.yaml`, aby je synchronizace Blueprintu nevrátila.

| Proměnná | Hodnota | Proč |
|---|---|---|
| `RYANAIR_ENABLED` | `0` | vypne neveřejné API Ryanairu |
| `WIZZ_ENABLED` | `0` | vypne neveřejné API Wizz Air |
| `KIWI_ENABLED` | `0` | vypne Kiwi.com (hledání i „Ověřit cenu živě“) |
| `XOTELO` | `off` | vypne ceny hotelů z TripAdvisoru přes Xotelo |
| `LITEAPI_KEY` | smazat (nebo nechat testovací `sand_…` / `sandbox_…`) | testovací klíč nic neukazuje; ostrý klíč (`prod_…`) by spolu s `LITEAPI_WHITELABEL` zapnul ceny hotelů, které v čistém režimu nemají být (bez white-labelu se nepoužije – README, Ceny hotelů) |
| `REGIOJET_LIVE` | nenastavovat (výchozí = vypnuto) | živé spoje RegioJetu jsou od 28. 11. 2026 ve výchozím stavu vypnuté; zapnout `1` až po smlouvě v partnerském programu RegioJetu a po napojení jeho oficiálního API (dnešní kód volá neveřejné rozhraní webu). Stav ukazuje `/api/health` (`regiojet`) a O aplikaci (živě, nebo „jen jako odkazy“) |
| `ROUTE_PRICES` | nenastavovat (výchozí = vypnuto) | nejnižší cena z mezipaměti Aviasales na stránkách tras `/letenky/praha-<cíl>`; nastavit `1` až poté, co cenu (texty pruhu, stáří ceny, zavazadla) schválí právník. Od 23. 10. 2027 se cena neukáže ani s `1` (nařízení EU 2026/2202). Stav ukazuje `/api/health` (`routePrices`) |

### Musí být nastavené (už dnes zkontrolovat)

| Proměnná | Stav 27. 11. 2026 (`/api/health`) | K čemu |
|---|---|---|
| `TRAVELPAYOUTS_TOKEN` | nastaveno (`travelpayouts` zapnutý) | v čistém režimu **jediný zdroj letů** – bez něj aplikace nemá žádné ceny |
| `TRAVELPAYOUTS_MARKER`, `TRAVELPAYOUTS_TRS` | nastaveno (`affiliate: true`, ověřeno 24. 12. 2026) | partnerské odkazy na Aviasales (provize) a označení „partnerský odkaz“; obě jen číslice (`server/lib/links.js` `affiliateOn()`) |
| `TRAVELPAYOUTS_MARKET` | výchozí `cz` | trh Aviasales, z něhož jsou ceny |
| `FEEDBACK_EMAIL` | nastaveno | 💬 Napsat nám, kontakt v zásadách a na `/soukromi` |
| `OPERATOR` | nastaveno, 30. 11. 2026 doplněno o zápis v živnostenském rejstříku | správce údajů v O aplikaci a na `/soukromi`, `/podminky` |
| `TRAVELPAYOUTS_PROGRAMS` | 30. 11. 2026 rozšířeno o `economybookings,localrent,kiwitaxi,gettransfer,airalo,yesim,tiqets,klook,airhelp,compensair` | schválené partnerské programy Travelpayouts; kód je zná všechny (`server/lib/links.js` `TP_BRANDS`, zapojeno 30. 11. 2026, #553) |
| `STATS_KEY` | z `/api/health` nejde poznat | bez něj jsou souhrnné počty veřejné; ověřit: `statistiky.html` se musí zeptat na klíč |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | nastaveno (`shortLinks: "upstash"`) | krátké odkazy, počty, záznamy návštěv |
| `PUBLIC_URL` | `https://letsi.cz` (`render.yaml`) | kanonická adresa, náhled odkazu, `sitemap.xml` |
| `SUPPORT_URL` | nenastaveno | volitelné (💛 Podpořit); bez něj tlačítko chybí |
| `PORT` | nenastavovat | dodá Render |

Limity a fronta hledání (`SEARCH_RATE_LIMIT`, `SEARCH_CONCURRENCY`, `SEARCH_QUEUE`, `CACHE_SOFT_MB`) nechat výchozí:
v čistém režimu jde hledání jen na Aviasales (4 dotazy naráz, mezipaměť 1 h – `server/providers/travelpayouts.js`), je
lehčí než v testovacím provozu. Server běží od 4. 12. 2026 na placeném plánu Starter (7 $/měsíc, 0,5 CPU, 512 MB –
rozhodnutí majitele): neusíná, takže noví návštěvníci nevidí načítací stránku Renderu. Větší plán jen podle
`docs/skalovani.md`, ne preventivně. Hobby workspace má 5 GB odchozích dat měsíčně, nad ně 0,15 $/GB (s kartou se
služba nevypne) – sledovat Render → Usage.

## Před dnem D

- [x] **Právní texty** (`docs/pravni/*.md`): doplněno 30. 11. 2026 – region Upstash (AWS eu-central-1, Frankfurt),
      logy Renderu 7 dní, e-maily 2 roky, Stripe (dnes neběží), Gmail, autorská práva a licence MIT, změny podmínek;
      účinné od 1. 12. 2026. Výčet zdrojů (podmínky odd. 2, 4 a 5, zásady 5.1–5.3) platí pro čistý režim (Ryanair,
      Wizz Air, Kiwi.com a Xotelo jen „pokud jsou zapnuté“).
- [ ] **Advokát**: oddíly Otázky pro advokáta v obou dokumentech.
- [x] **Testovací verze**: značka „Testovací verze“ v okně Další a v postranním panelu a nadpis „Testovací verze –
      krátká otázka“ (`public/js/otazky.js`) zůstávají i po D, dokud majitel neřekne jinak (rozhodnutí 28. 11. 2026).
      Pak je odebrat v kódu (PR) i se zmínkami v O aplikaci a v zásadách (`atlas_ask`).
- [x] Novinka „Řekni mi, co ti vadí“ („Letsi je zatím testovací verze…“) ve `WHATS_NEW` zmizí sama po 14 dnech
      (`WN_DAYS`) – nic nedělat. K D případně nová novinka s vyšším `WN_ID` jen u skutečně nové funkce.
- [ ] Booking.com a DiscoverCars: Travelpayouts je zatím neschválil (málo návštěvnosti) – zažádat znovu po 3 měsících,
      nejdřív koncem února 2027 (projekt Letsi, sekce programů). Po schválení přidat na Renderu `booking,discovercars`
      do `TRAVELPAYOUTS_PROGRAMS`. Do té doby vedou jejich odkazy přímo (bez provize) – neschválený program by na
      `tp.media` vrátil 403.
- [x] Další programy Travelpayouts (auta, transfery, eSIM, výlety, zpoždění letu): na Renderu jsou od 30. 11. 2026
      v `TRAVELPAYOUTS_PROGRAMS` (tabulka výš), kód je zapojil v #553. Na produkci ověřeno 24. 12. 2026:
      `/api/partners?cc=TR&city=Istanbul` vrací odkazy přes `tp.media` se `sponsored: true`.
- [x] Partnerské odkazy: `TRAVELPAYOUTS_MARKER` a `TRAVELPAYOUTS_TRS` (app.travelpayouts.com → Profile → Sources)
      jsou nastavené, `/api/health` hlásí `affiliate: true` (ověřeno 24. 12. 2026).
- [x] RegioJet: živé spoje vypnuté (výchozí stav v kódu, rozhodnutí 28. 11. 2026).
- [ ] **RegioJet – přihláška do partnerského programu** (majitel): e-mail na partners@regiojet.cz (Letsi, letsi.cz,
      chceme nabízet spoje a jízdenky RegioJetu za provizi přes jejich API). Napojení podle RegioJetu trvá asi 3–4 týdny.
      **Odesláno 18. 12. 2026**, čeká se na odpověď.
      Po smlouvě Claude napojí oficiální API a na Renderu se nastaví `REGIOJET_LIVE=1`; zároveň upravit vysvětlivku
      panelu spojů (`gp-note` v `public/js/ground.js`), která dnes říká, že RegioJet je jen odkaz.
- [ ] **LiteAPI – před ostrým klíčem** (tak to Letsi popsalo v dotazu na podporu LiteAPI, prosinec 2026): cena hotelu
      = vyšší z `offerRetailRate` a `suggestedSellingPrice` (`cheapestRate()` v `server/providers/stays/liteapi.js`
      dnes bere `offerRetailRate`, bez něj součet `retailRate.total` po pokojích, `suggestedSellingPrice` nikde –
      spodní hranice SSP musí platit v obou větvích) a odkaz na white-label podle odpovědi LiteAPI (s `offerId` z `/hotels/rates`,
      `whiteLabelUrl()`), obojí s testem. Dokud to kód nedělá, ostrý `LITEAPI_KEY` ani `LITEAPI_WHITELABEL` nenastavovat
      – dnešní kód by s nimi ceny hned zapnul (`liteapiLive()`). Podpora LiteAPI odpovídá jen na tiket z dashboardu
      (Request Assistance); e-mail support@liteapi.travel nikdo nečte (automatická odpověď 18. 12. 2026). Tiket odeslán
      18. 12. 2026 (priorita medium). Odpověď je v dashboardu (connect.nuitee.com) a upozorní na ni e-mail: 23. 12. 2026
      napsali jen, že kvůli svátkům odpoví později.
- Zkouška nanečisto odpadla – čistý režim je zapnutý naostro od 30. 11. 2026.

## Den D (30. 11. 2026)

1. Render → Environment: proměnné z tabulky „Čistý režim“ → Save, rebuild, and deploy – **hotovo 30. 11. 2026**.
2. Po nasazení (zelené v Events) ověřit – 30. 11. 2026 ověřeno: `ryanair`, `wizzair`, `kiwi`, `xotelo` vypnuto,
   `travelpayouts` zapnuto. Stejná kontrola i po každé změně proměnných:

```bash
curl -s https://letsi.cz/api/health | node -e '
let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{const h=JSON.parse(s);
console.log("demo", h.demo, "| affiliate", h.affiliate, "| shortLinks", h.shortLinks,
  "| feedback", !!h.feedback, "| operator", !!h.operator);
for (const p of h.providers) console.log(p.id.padEnd(14), p.enabled ? "zapnuto" : "vypnuto", p.blocked ? "(blokováno)" : "")})'
```

   Správně: `demo false`, `affiliate true`, `shortLinks upstash`, `feedback true`, `operator true`;
   `ryanair`, `wizzair`, `kiwi`, `xotelo`, `liteapi` **vypnuto**, `travelpayouts` a `osm` **zapnuto**;
   `regiojet` **vypnuto** (do smlouvy s RegioJetem).
3. `https://letsi.cz/healthz` → `ok`; `https://letsi.cz/api/places?q=praha` → seznam míst.
4. Na telefonu (bez hledání na produkci z tohoto návodu – hledání spustí běžný uživatel, ne kontrola):
   - O aplikaci: „Ceny letenek jsou orientační – co za posledních 48 h našli jiní na Aviasales. K nákupu tě pošlu
     tam.“, Letenky jen Travelpayouts / Aviasales, Ubytování bez TripAdvisoru, Vlak a bus podle `REGIOJET_LIVE`,
     správce a e-mail vyplněné;
   - Zdroje cen (počítač, levý panel): „Ceny orientačně · 1 zdroj“ (Aviasales; OpenStreetMap je bez cen
     a RegioJet se mezi zdroje cen nepočítá);
   - `/soukromi` a `/podminky` bez „doplníme“, s datem účinnosti.
5. `https://letsi.cz/robots.txt`, `/sitemap.xml` (99 adres: aplikace, 2 právní texty, `/zeme`, 42 zemí, 12 měsíců,
   41 tras) a náhled odkazu (`og:image`) – dnes v pořádku, jen
   kontrola.
6. Log Renderu (Logs): po startu `Zdroje dat: Ubytování (OpenStreetMap), Letenky (Aviasales)` (s `, RegioJet`, když
   je zapnutý) a **žádné** `⚠️  STATS_KEY není nastavený`; s prvním požadavkem jednou řádek
   „Limity: adresa klienta z CF-Connecting-IP (Cloudflare)“.

## Po dnu D

- První týden denně `/api/health`: `providers[travelpayouts].blocked` (429 od Aviasales), `searches.queued`
  a `cache.trims`, `clientErrors`. V logu 503 „hledám pro hodně lidí“ → `docs/skalovani.md`, Další kroky.
- Statistiky (`statistiky.html`): počty jsou po dnech a drží se 400 dní – testovací listopad je
  v období 30 a 90 dní ještě vidět, srovnávat dny od 30. 11. 2026.
- **Příruční zavazadlo od 23. 10. 2027** (nařízení (EU) 2026/2202, čl. 11a nařízení 261/2004 –
  https://eur-lex.europa.eu/eli/reg/2026/2202/oj/ces): výchozí cena letenky před rezervací musí zahrnovat kabinový
  kufr, týká se i metavyhledávačů. Do září 2027 přepnout výchozí zavazadlo z „Jen malé pod sedadlo“ na kabinový kufr
  (`public/js/flights.js` `defaultForm()`, tlačítko v `public/index.html`, `server/lib/search.js` `normalizeQuery()`,
  test `test/baggage.test.js`), stejně radar, hlídání a sdílené odkazy; staré uložené hledání bez `bags` nesmí
  ukázat falešné „zdražení“. Volba „bez kufru“ může zůstat jako dobrovolná.
  Rozhodnutí majitele 28. 11. 2026: příplatek za kufr se k ceně přičte (odhad z tabulky aerolinek, označený jako
  odhad). Do té doby aplikace upozorňuje u volby zavazadel (`public/index.html` `.bags-eu`) a v O aplikaci
  (`public/js/about.js`) – po přepnutí obě upozornění odebrat nebo převést na „cena je včetně kabinového kufru“.

## Obsahové stránky ve vyhledávačích (země, měsíce, trasy)

Spouští je `server/lib/obsah.js` `LIVE` (rozcestník `/zeme`, 42 zemí, 12 měsíců `/kam-v-…`) a `TRASY_LIVE` (41 tras
`/letenky/praha-…`): `true` = bez `noindex` a v `sitemap.xml`.

- **Sitemap je v Google Search Console odeslaná** (29. 11. 2026, https://search.google.com/search-console): služba
  typu **Doména** `letsi.cz`, ověřená záznamem TXT `google-site-verification=…` v DNS. DNS domény spravuje
  **WEDOS** (jmenné servery ns.wedos.*, ne Cloudflare): záznam TXT je v zákaznické administraci WEDOS u domény
  letsi.cz – **nemazat**, jinak služba přestane být ověřená. Sitemap zadaná celou adresou
  `https://letsi.cz/sitemap.xml` (u doménové služby se adresa webu nepředvyplní), stav „Úspěšné“, **99** stránek.
  Indexování trvá dny až týdny (Indexování → Stránky); opakovaně odesílat netřeba, Google si mapu webu čte sám.
- **Kontrola na produkci** (nikdy `/api/search`): `curl -s https://letsi.cz/sitemap.xml | grep -c '<loc>'` → 99;
  `/zeme/portugalsko`, `/kam-v-breznu`, `/letenky/praha-barcelona` a `/letenky/praha-lisabon` vrací 200 a bez
  `noindex` (`curl -s … | grep -c noindex` → 0); `/api/health`.
- **Návrat:** `LIVE = false` nebo `TRASY_LIVE = false` → PR, sloučit. Stránky dostanou `noindex` a zmizí ze sitemap;
  odkazy v patičce webu fungují dál (stránky zůstanou dostupné). Z výsledků Googlu zmizí až po dalším procházení
  (dny až týdny); hned je skryje Search Console → **Odstranění** → Nová žádost → „Odstranit všechny adresy URL
  s touto předponou“ (`https://letsi.cz/zeme`, `https://letsi.cz/kam-v-`, `https://letsi.cz/letenky/`) – platí
  zhruba 6 měsíců.

## Data testerů

- V prohlížeči (cesty, hlídané ceny, nastavení) zůstávají – letsi.cz je stejná adresa, nic se nemaže.
- Na serveru (Upstash): krátké odkazy na sdílené cesty platí 400 dní od sdílení, souhrnné denní počty 400 dní,
  záznamy návštěv (jen se souhlasem) se mažou do 31 dnů. Nic z toho není potřeba ručně mazat; zásady to popisují.
- Mezipaměť cen je jen v RAM – nasazení na D ji smaže, staré živé ceny Ryanairu a Wizz Air po přepnutí nikde nezůstanou.

## Návrat zpět

Kdyby čistý režim nefungoval (Aviasales blokuje, žádné ceny): `RYANAIR_ENABLED`, `WIZZ_ENABLED`, `KIWI_ENABLED`
a `XOTELO` jsou v `render.yaml` – odebrat je odtud (PR, sloučit) a na Renderu smazat (výchozí = zapnuto) → Save,
rebuild, and deploy. Jen na Renderu nestačí: synchronizace Blueprintu by hodnoty z `render.yaml` vrátila. Jen
dočasně – podmínky zdrojů se tím nemění.
