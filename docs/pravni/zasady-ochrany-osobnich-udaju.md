# Zásady ochrany osobních údajů – Letsi (návrh pro advokáta)

> **Návrh, ne platný text.** Sepsáno podle skutečného chování kódu ke dni 16. 11. 2026 (podmínka spuštění č. 3
> z plánu 1.2). Každé tvrzení o zpracování má v poznámce pod oddílem odkaz do kódu, kde se dá ověřit. Údaje
> v hranatých závorkách doplní provozovatel – repozitář je veřejný, proto v něm skutečné osobní údaje nejsou.
> Poznámky „Kde v kódu“ a oddíl Otázky pro advokáta do zveřejněné verze nepatří.

## 1. Kdo údaje zpracovává

Správcem osobních údajů je provozovatel aplikace Letsi (web https://letsi.cz a aplikace na plochu
z něj nainstalovaná):

- [jméno a příjmení]
- IČO: [IČO]
- adresa: [adresa]
- e-mail: [e-mail]

Pověřence pro ochranu osobních údajů nemáme jmenovaného (není povinný). [ověřit – viz Otázky]

## 2. Krátce

- Letsi nemá účty, registraci ani přihlášení. **Nepoužívá cookies a nesleduje jednotlivce** – kromě záznamu návštěvy
  podle bodu 3.7, pokud ho sám zapneš. Server si sám počítá jen souhrnné denní počty – kolikrát se otevřela
  aplikace a kolik proběhlo hledání (bod 3.6); bez tvého souhlasu k tomu aplikace z tvého zařízení nic neposílá.
- Tvoje cesty, hlídané ceny, oblíbená místa a nastavení jsou **jen v tvém prohlížeči** na tvém zařízení. Na server se
  neposílají.
- Server Letsi dostane jen to, co potřebuje k odpovědi (např. odkud a kam hledáš let), a tvou IP adresu, kterou
  krátce drží v paměti kvůli ochraně proti přetížení.
- Na serveru se trvale ukládá jen cesta, kterou **sám sdílíš krátkým odkazem** – na 400 dní – a souhrnné denní počty
  bez osobních údajů.
- Letenky ani ubytování neprodáváme. Když klepneš na odkaz k rezervaci, přejdeš na web prodejce a platí jeho zásady.

## 3. Co přijímá server Letsi a jak dlouho to drží

### 3.1 IP adresa – ochrana proti přetížení

Server u většiny dotazů (hledání letů, ubytování, fotky, počasí, mapy, sdílení, hlášení chyb, souhrnné počítání) počítá, kolik požadavků
přišlo z jedné adresy, a nad limitem další na chvíli odmítne. K tomu si pamatuje IP adresu (u IPv6 jen síť /64,
tedy prvních 64 bitů) a časy posledních požadavků z ní.

- **Kde:** jen v operační paměti serveru, nikam se nezapisuje (žádný soubor ani databáze).
- **Jak dlouho:** započítávají se požadavky za posledních 10 minut (u hlášení chyb, u vytváření krátkých odkazů,
  u nových záznamů návštěvy se souhlasem podle bodu 3.7 a u špatného klíče ke statistikám za posledních 60 minut). U souhrnného počítání (bod 3.6) se navíc počítá, kolikrát
  přišla z jedné adresy stejná událost (nejvýš 30 za 10 minut); adresa se k tomu drží jen v paměti limitu spolu
  s názvem události, k počtům se neukládá. Starší časy se už nepoužívají; záznam adresy server z paměti sám smaže
  nejpozději po uplynutí okna od posledního započteného požadavku z ní (tedy do 10, resp. 60 minut; úklid běží každých
  30 sekund), dřív při úklidu po překročení 5 000 adres nebo při restartu serveru. [ověřit – viz Otázky, bod 1]
- **Účel a právní základ:** ochrana služby a zdrojů dat před zahlcením a zneužitím – oprávněný zájem (čl. 6 odst. 1
  písm. f) GDPR).

> Kde v kódu: `server/lib/ratelimit.js` (třída `RateLimiter`, okno 10 min, strop 5 000 adres, `prune`, `sweep` každých
> `sweepMs` = 30 s – smaže adresy, jejichž poslední požadavek vypadne z okna),
> `server/index.js` funkce `rateLimited()` a seznam limitů (`clientErrs`, `shareHits`, `traceIds` a `statsFails` s oknem 60 min,
> `countPairs` s klíčem adresa|událost),
> `server/lib/security.js` funkce `clientIp()` a `ipKey()` (IPv6 → /64, adresa z hlavičky `CF-Connecting-IP`),
> `render.yaml` (`plan: 0.5c-512mb`, server neusíná – paměť se maže při restartu nebo nasazení). Zápis na disk server nemá (`writeFile`/`appendFile` se v `server/`
> nepoužívá).

### 3.2 Obsah dotazů

Aby Letsi mohlo odpovědět, posílá prohlížeč serveru údaje o hledání: odkud a kam, termín, počet cestujících (dospělí,
děti, miminka), zavazadla, způsob cesty na letiště a výchozí místo (domov), u ubytování místo, termín a počet hostů,
v Objevuj místo a volby programu. **Polohu zařízení** prohlížeč zjistí a použije jen tehdy, když sám klepneš na
📍 Moje poloha nebo Moje okolí (prohlížeč se tě nejdřív zeptá na povolení). Ven ji pošle jen zaokrouhlenou:
domov z 📍 Moje poloha na 2 desetinná místa (asi 1 km – tak se i uloží a posílá při dalších otevřeních), Objevuj → Tady
na 3 desetinná místa (asi 100 m).

Server odpovědi drží chvíli v mezipaměti v operační paměti (podle dotazu, ne podle uživatele – IP adresa ani jiný
identifikátor v ní není), aby stejný dotaz nemusel znovu ke zdrojům dat.

- **Právní základ:** poskytnutí služby, o kterou žádáš (čl. 6 odst. 1 písm. b) GDPR).

> Kde v kódu: `public/js/about.js` (oddíl „Co se na server posílá“, hlídá ho `test/about.test.js`),
> `server/lib/cache.js` (mezipaměť v paměti), poloha jen na klepnutí `public/js/flights.js` a `public/js/places.js`
> (`navigator.geolocation.getCurrentPosition`; zaokrouhlení `SearchHelp.myPlace` v `public/js/searchhelp.js`, `exGeo`
> v `public/js/places.js`, pojistka `poiCoord` v `server/index.js`).

### 3.3 Hlášení chyb z prohlížeče

Když v aplikaci nastane chyba v kódu, prohlížeč ji automaticky nahlásí serveru, abychom ji mohli opravit. Hlášení
obsahuje jen:

- text chyby (e-maily a dlouhá čísla – telefon, kód rezervace, číslo karty – nahradí `[e-mail]` a `[číslo]`),
- soubor a řádek v kódu aplikace (adresy bez části za `?` a `#`, kde bývá hledání nebo sdílená cesta),
- verzi aplikace a zkrácený název prohlížeče a systému (např. „Chrome 130 · Android 14“).

IP adresa ani nic z tvých cest součástí hlášení není (IP adresa se jen započítá do limitu podle bodu 3.1). Prohlížeč
pošle nejvýš 1 hlášení za 10 sekund a 20 za návštěvu; chyby z rozšíření prohlížeče se neposílají.

- **Kde a jak dlouho:** server hlášení znovu očistí a zapíše jako jeden řádek do provozního logu hostingu (nejvýš
  120 řádků za hodinu) – v logu zůstane 7 dní (tak dlouho drží logy Render v našem tarifu). V paměti serveru je
  posledních 50 hlášení, při restartu se smažou. Veřejně (`/api/health`) je jen jejich počet, ne obsah.
- **Právní základ:** oprávněný zájem na funkční a bezpečné aplikaci (čl. 6 odst. 1 písm. f) GDPR).

> Kde v kódu: `public/js/errlog.js` (`scrub`, `cleanUrl`, `shortUa`, `limiter`: 10 s, 20 za relaci, 2 KB),
> `server/lib/clienterr.js` (`cleanReport`, `stripUrl`, `scrubPersonal`, `KEEP = 50`, `LOG_PER_HOUR = 120`, `recordClientError` →
> `console.warn`), `server/index.js` obsluha `/api/client-error` (limit 30 za hodinu z adresy) a `/api/health`
> (`clientErrors: clientErrorCount()`). Funkce `recentClientErrors()` se nikde nevolá – 50 hlášení ven nejde.

### 3.4 Krátké odkazy na sdílenou cestu (`/c/…`)

Když klepneš na **Poslat kamarádům** nebo **Sdílet plán**, aplikace nejdřív zkusí vytvořit krátký odkaz
(např. `…/c/Ab3kQ9xZ`). Server k tomu uloží:

- obsah cesty nebo plánu, jak ho nese dlouhý odkaz – cíl, termín, let, ubytování, cestující (počty), program po dnech,
  seznam „Co zařídit a co sbalit“ (zkomprimovaný),
- náhled odkazu: název (cíl a termín), krátký popis a adresu fotky cíle,
- čas vytvoření.

Neukládá se tvoje IP adresa, jméno ani nic, co by odkaz spojilo s tebou. Z cesty se před sdílením vynechá odškrtnutí
rezervací, čas založení, 🔖 kódy rezervací a kód jízdenky. Sdílí se ale vlastní název cesty a poznámky, které napíšeš.
[ověřit – viz Otázky, bod 3]

- **Kde:** databáze Upstash Redis (Upstash, Inc.) v regionu AWS eu-central-1 (Frankfurt, EU); kopii nejvýš 300 nedávno otevřených
  odkazů drží server Letsi v paměti do restartu. Prohlížeč a síť doručení obsahu mohou otevřenou cestu
  (`/api/share/<id>`) držet v mezipaměti 1 den.
- **Jak dlouho:** 400 dní od vytvoření, pak ji Upstash sám smaže. Dřív ji smažeme na požádání e-mailem (pošli adresu
  odkazu, bod 7). [ověřit – viz Otázky, bod 4]
- **Kdo k ní má přístup:** kdokoli, kdo má odkaz (8 náhodných znaků; zkoušení náhodných odkazů brzdí limit).
- **Právní základ:** poskytnutí služby, o kterou žádáš (čl. 6 odst. 1 písm. b) GDPR).

Bez krátkého odkazu (když úložiště není zapnuté nebo nedostupné) a u odkazu **📲 Přenést do jiného zařízení** nese
data jen část adresy za `#`, kterou prohlížeč na server neposílá – nic se neukládá. Stejně u pozvánky
„Jede někdo se mnou?“ (`/j/…`): cíl, měsíc a místo odletu jsou přímo v adrese, server z nich jen vytvoří náhled
a nic neukládá.

> Kde v kódu: `server/lib/shortlinks.js` (`createShare` – záznam `{ k, z, m: { title, desc, img, il }, t }` – `il` = licence fotky z Commons, `TTL_DAYS = 400`,
> `newId`, `upstashStore` s `SET … EX … NX`, `cachedStore` max 300, `inviteMeta` bez úložiště), `server/index.js`
> obsluha `/api/share`, `/api/share/<id>` (`Cache-Control: public, max-age=86400`) a `shareStore` (Upstash jen
> s `UPSTASH_REDIS_REST_URL` a `_TOKEN`), `public/js/trip.js` `shareJson()` a `linkJson()` (co se z cesty vynechá).

### 3.5 Logy hostingu

Server běží u **Render** (Render Services, Inc., USA; region Frankfurt, EU). Před serverem je síť
**Cloudflare**, kterou používá Render. Jako u každého webu vidí a zaznamenávají tyto služby technické údaje
o požadavcích – IP adresu, čas, adresu stránky (včetně části za `?`, např. hledaný text v našeptávači, ne však části
za `#`) a identifikaci prohlížeče. Do logu hostingu zapisuje i server Letsi: provozní hlášky a hlášení chyb podle
bodu 3.3, **IP adresy ani obsah hledání sám nezapisuje**.

- **Jak dlouho:** logy u Renderu (záznamy požadavků i výstup serveru) 7 dní – tolik je Render v našem tarifu
  drží, pak je sám smaže. [ověřit – viz Otázky, bod 5]
- **Právní základ:** oprávněný zájem na provozu a zabezpečení služby (čl. 6 odst. 1 písm. f) GDPR).

> Kde v kódu: `render.yaml` (`region: frankfurt`), `server/lib/security.js` (komentář u `clientIp()`: na Renderu
> Cloudflare a hlavička `CF-Connecting-IP`), výpisy `console.*` v `server/index.js` – žádný neobsahuje IP adresu.

### 3.6 Souhrnné denní počty

Abychom věděli, jak se aplikace používá a kde lidé narážejí, počítá **server sám** z dotazů, které ke své práci
stejně dostává, **kolikrát za den** se něco stalo: otevření aplikace (aplikace se při startu ptá serveru na jeho stav),
proběhlé hledání letů (z toho kolik „kamkoliv“) a kde aplikace narazila: hledání bez výsledku, hledání odmítnuté
kvůli limitu nebo plnému serveru, hledání, které skončilo chybou, ubytování bez nabídek, otevření sdíleného odkazu
a odkaz, který neexistuje nebo vypršel, a přijaté hlášení chyby aplikace (bod 3.3).

**Bez tvého souhlasu aplikace z tvého zařízení žádný počet neposílá** – jen odpověď, kterou sám odklepneš na otázku:
krátkou otázku (níže), otázku, kolik by ti stálo Letsi Plus, a anketu, co by ti z Plus ušetřilo nejvíc času. Ostatní
počty z aplikace – otevření sekce (Přehled, Lety, Cesty, Objevuj, Svět), klepnutí na ověření ceny nebo na odkaz
k prodejci, založení a uložení cesty, sdílení, export do kalendáře a zobrazení a klepnutí u nabídky placené verze –
posílá aplikace jen se souhlasem podle bodu 3.7.

- **Co se posílá:** pro počty serveru nic navíc – server přičte 1, když odpovídá na dotaz, který by dostal i bez
  počítání. Odpověď na otázku (a se souhlasem i ostatní počty) je jen název události z pevného seznamu (např.
  `mq_price_same`). Neposílá se, co jsi hledal nebo napsal, kam jedeš, ceny ani nic o tobě.
- **Co se ukládá:** jedno číslo na den a událost (např. „12. 1. 2027 – hledání: 148“). Neukládá se IP adresa, údaje
  o prohlížeči ani zařízení, čas jednotlivé události ani žádný identifikátor. Události nejde spojit mezi sebou ani
  s tebou – nejde zjistit, kdo co dělal, ani že dvě události udělal tentýž člověk.
- **V tvém zařízení:** nic. Počítání nepoužívá cookies, úložiště prohlížeče ani jiný identifikátor a bez připojení
  se nepočítá.
- **IP adresa** poslouží jen ochraně proti přetížení podle bodu 3.1 (nejvýš 120 událostí za 10 minut z jedné adresy,
  z toho nejvýš 30 stejných); k počtům se neukládá.
- **Kde a jak dlouho:** databáze Upstash Redis ve Frankfurtu (jako krátké odkazy), 400 dní, pak je Upstash sám smaže; počty
  z posledních nejvýš 30 minut čekají na zápis v paměti serveru. Součty vidí jen provozovatel – stránka statistik
  a `/api/stats` jsou za klíčem. [ověřit – klíč `STATS_KEY` musí být na serveru nastavený před spuštěním, bez něj
  jsou součty veřejné]
- **Krátké otázky:** na pár místech se aplikace zeptá jednou krátkou otázkou. Odpověď je dobrovolná a pošle se, jen
  když sám klepneš na některou možnost; ✕ otázku zavře a nic se nepošle. Počítá se jen zvolená možnost (jako jiné
  události výš) a v zařízení se nic neukládá – jen nabídka Letsi Plus si pamatuje den, kdy se naposledy zeptala na
  cenu (`atlas_price_q`, bod 4) a na to, co by ušetřilo nejvíc času (`atlas_time_q`, bod 4), aby se znovu zeptala
  nejdřív za 30 dní. Krátké otázky testovací verze na Přehledu (nejvýš jedna denně) dostane jen ten, kdo souhlasí být
  tester (karta „Chceš být tester Letsi?“ nebo přepínač Být tester v Další nebo v O aplikaci a soukromí, kde ho
  kdykoli zapneš i vypneš); kdo řekne Ne, nedostane ani ostatní krátké otázky a znovu se aplikace zeptá nejdřív
  za 7 dní, po třetím Ne už nikdy. Do zařízení (`atlas_ask`, bod 4) se zapíše až tvoje volba: tvoje rozhodnutí
  o testerovi (po Ne kolikrát a kdy naposledy), den a karta ukázaná naposledy a v kolika dnech se ukázala; počet dní
  s návštěvou a které otázky už padly si zařízení pamatuje jen u testera. Samotnou odpověď nikdy. Dokud se
  nerozhodneš, neukládá se nic (návštěvy se počítají jen v otevřené stránce). Volný text („Jiné – napiš“) se na server neposílá – jen se nabídne
  e-mail podle bodu 5.5.
- **Právní základ:** souhrnné počty nejsou osobní údaje – nevztahují se k určené ani určitelné osobě. Do tvého
  zařízení se kvůli nim bez souhlasu nesahá (§ 89 odst. 3 zákona č. 127/2005 Sb.): počty serveru vznikají z dotazů,
  které aplikace posílá kvůli své funkci, a odpověď na otázku aplikace odešle, až když na ni sám klepneš. Ostatní
  počty z aplikace jen se souhlasem (bod 3.7). Samotné přijetí požadavku (IP adresa) viz bod 3.1. [ověřit – viz
  Otázky, bod 13]

> Kde v kódu: `public/js/count.js` (`hit()` – bez souhlasu jen odpovědi `mq_*`, `price_*` a `plus_q_*`, tělo `{ e }`,
> žádné úložiště prohlížeče), `server/lib/counts.js` (`EVENTS`, `SERVER_EVENTS` – počty, které dělá jen server
> a z prohlížeče se nepřijmou; `makeCounter()` – klíč `cnt:<den UTC>:<událost>`, `TTL_DAYS = 400`, zápis jednou za
> `FLUSH_MS` = 30 min; `hit()` dostane jen název události), `server/index.js` obsluha `/api/count` (limity
> `countHits` a `countPairs`, tělo nejvýš 256 bajtů), `/api/stats` (klíč `STATS_KEY`, `statsKeyOk()`) a serverové
> počty v `/api/health` (`app_open`, jen dotaz ze stránky Letsi), `handleSearch()`, `streamSearch()` (`countSearch()`
> – hledání v Letech, bez radaru a kontrol hlídaných cen; `searchEvent()`), `/api/stays`, `/api/share/<id>`
> a `/api/client-error`, `test/pocitadla.test.js`.

### 3.7 Záznam průchodu návštěvou (jen se souhlasem)

Když v Další zapneš **Pomáhat se zlepšováním** (nebo na kartě na Přehledu klepneš na Zapnout), aplikace při každé
návštěvě posílá pořadí obrazovek a hlavních akcí z bodu 3.6 (bez nabídky placené verze, průzkumu ceny a odpovědí na
otázky) a opakované klepnutí na totéž místo, když něco nereaguje (jen sekce aplikace, ne co bylo pod prstem), se
sekundami od začátku a náhodným číslem návštěvy, které existuje jen v paměti otevřené stránky a po 30 minutách
nečinnosti se mění. Neposílá se text, místa, ceny, údaje cestujících, IP adresa ani údaje o prohlížeči. Jde
o pseudonymní údaje. Se souhlasem aplikace zároveň posílá souhrnné počty z bodu 3.6 (otevření sekcí, klepnutí,
cesty, nabídka placené verze) i podrobnější počty; bez něj se neposílají.

- **Účel:** zlepšování aplikace (kde návštěvy končí, co lidé dělali před odchodem). Vyhodnocuje se jen souhrnně,
  žádné profilování ani přizpůsobování obsahu; jednotlivé návštěvy se neprohlížejí.
- **Základ:** souhlas (čl. 6 odst. 1 písm. a) GDPR). Ve výchozím stavu je vypnuto. Zapnutím potvrzuješ, že ti je
  aspoň 15 let (§ 7 zákona č. 110/2019 Sb.).
- **Zpracovatelé:** Upstash (databáze v regionu AWS eu-central-1, Frankfurt, EU), Render (server ve Frankfurtu, EU),
  Cloudflare; přístup společností z USA viz bod 6.
- **Uložení:** nejvýš 300 návštěv denně; záznamy jednoho dne se smažou 30 dní po posledním zápisu toho dne, tedy
  nejpozději do 31 dnů. Záznam čeká na zápis nejvýš 30 minut v paměti serveru. Číst je může jen provozovatel
  (stránka statistik za klíčem).
- **Odvolání:** souhlas můžeš kdykoli odvolat vypnutím v Další (nebo v O aplikaci), aniž by to ovlivnilo dřívější
  zpracování (čl. 7 odst. 3). Záznam právě probíhající návštěvy se tím smaže. Dřívější záznamy k tobě nedokážu
  přiřadit (čl. 11), proto nejdou smazat jednotlivě a vyprší samy.
- **Stížnost:** u ÚOOÚ (bod 7). [ověřit – Otázky, bod 14]

> Kde v kódu: `public/js/count.js` (`consent()`, `deep()`, `rageTap()`, záznam jen v paměti, odeslání přes
> `sendBeacon` na `/api/trace` při odchodu ze stránky), `server/lib/traces.js` (`cleanTrace()` – jen ID a názvy
> z pevného seznamu, `makeTraces()` – strop `CAP` = 300, `TTL_SEC` = 30 dní, odvolání HDEL), `server/index.js`
> obsluha `/api/trace` (limit 30 za 10 minut z adresy, tělo nejvýš 4 KB) a `/api/traces` (jen s klíčem `STATS_KEY`),
> karta a přepínač v `public/js/app.js` (`helpCard()`, `helpSwitch()`), `test/traces.test.js`.

## 4. Co zůstává jen ve tvém zařízení

Letsi ukládá data v úložišti prohlížeče (localStorage) na tvém zařízení. Provozovatel k nim nemá přístup a na server
se neposílají (kromě případů v bodě 3, kdy je sám odešleš). **Nejsou to cookies** a nic z toho neslouží ke sledování.

| Klíč | Co obsahuje |
|---|---|
| `atlas_v1` | hlavní stav: uložené cesty (i 🔖 kódy rezervací, které si zapíšeš), hlídané ceny, odložené nabídky, domov, navštívené země, oblíbená a skrytá místa, naposledy prohlížené, poslední hledání, motiv, čas poslední zálohy, uložené kurzy a počasí |
| `atlas_last` | výsledky posledního hledání letů |
| `atlas_draft` | rozepsané hledání |
| `atlas_prices_v…` | kontrola hlídaných cen (poslední zjištěné ceny) |
| `atlas_explore_v…` | stav Objevuj (místo, plán) |
| `atlas_pretrip_v…` | „Co zařídit a co sbalit“ (odškrtnutí) |
| `atlas_budget`, `atlas_plancard` | rozpočet a karta plánu v průvodci Cestou |
| `atlas_ph…` | mezipaměť adres fotek měst (starší verze klíče aplikace sama smaže) |
| `atlas_nowwx` | předpověď pro kartu Dnes na cestě (i bez signálu) |
| `atlas_wn`, `atlas_wn_top`, `atlas_since`, `atlas_tip`, `atlas_flags` | co už jsi viděl v Novinkách a tipech, technické příznaky zobrazení |
| `atlas_price_q` | den, kdy se nabídka Letsi Plus naposledy zeptala na cenu (za 30 dní se zeptá znovu) |
| `atlas_time_q` | den, kdy se nabídka Letsi Plus naposledy zeptala, co by ti ušetřilo nejvíc času (za 30 dní se zeptá znovu) |
| `atlas_sesit_card` | karty Sešitu, které jsi skryl |
| `atlas_ask` | krátké otázky testovací verze – zapíše se až po tvé volbě u karty „Chceš být tester Letsi?“ nebo přepínače Být tester: zda chceš být tester (po „Ne“ kolikrát a den posledního, kvůli dalšímu dotazu za 7 dní), den a karta ukázaná naposledy a v kolika dnech se ukázala; jen u testera i počet dní s návštěvou a které otázky už jsi zodpověděl (ne co) |
| `atlas_look` | volba vzhledu (`atlas` po otevření adresy s `?vzhled=atlas`, `?vzhled=letsi` ji smaže) |
| `atlas_app` | že sis z tohoto prohlížeče nainstaloval aplikaci Letsi (`1`) – tlačítko Nainstalovat se pak nenabízí; smaže se, když prohlížeč instalaci nabídne znovu |
| `atlas_help` | tvoje volba u Pomáhat se zlepšováním (`1` zapnuto, `0` vypnuto) – zapíše se až po klepnutí, nic dalšího (číslo návštěvy ne) |

Pro práci bez internetu si aplikace (service worker) ukládá v mezipaměti prohlížeče **soubory aplikace** a čas
posledního spojení se serverem – žádné osobní údaje ani odpovědi na hledání.

Data smažeš vymazáním dat webu v nastavení prohlížeče nebo odinstalováním aplikace. Přenést je můžeš sám:
**💾 Záloha** (soubor ve tvém zařízení) nebo **📲 Přenést do jiného zařízení** (odkaz s QR kódem, data jsou v části
adresy za `#` a obsahují i kódy rezervací – posílej ho jen sobě).

- **Právní základ:** ukládání je nezbytné k funkcím, které sám používáš (§ 89 odst. 3 zákona č. 127/2005 Sb.,
  o elektronických komunikacích). [ověřit – viz Otázky, bod 6]

> Kde v kódu: `public/js/app.js` (`LS = 'atlas_v1'`, `defState()`, `save()`), klíče `atlas_*` v `public/js/*.js`
> (`flights.js`, `pricecheck.js`, `places.js`, `pretrip.js`, `trip.js`, `since.js`, `flags.js`, `plus.js`),
> `public/index.html` (`atlas_look`), `public/js/pwa.js` (`atlas_app`),
> `public/js/backup.js`, `public/js/transfer.js`, `public/sw.js` (do `/api/*` a cizích webů se nemíchá).
> `document.cookie` ani `indexedDB` aplikace nepoužívá.

## 5. Komu se údaje dostanou

### 5.1 Služby, kam se ptá přímo tvůj prohlížeč

Tyto služby dostanou tvou **IP adresu** a identifikaci prohlížeče, jako u každého obsahu načteného z cizího webu:

| Služba | Proč | Kdy |
|---|---|---|
| **OpenFreeMap** | podklad map | když otevřeš mapu |
| **Wikimedia Commons**, **Unsplash**, **Pexels** | fotky měst a míst | na kartách cílů a v programu |
| weby hotelů a jejich obrázkové servery (přes LiteAPI, TripAdvisor) | fotky ubytování | v nabídce ubytování, jen pokud jsou zapnuté ceny ubytování (testovací provoz) |

- **Právní základ:** oprávněný zájem na zobrazení map a fotek cílů (čl. 6 odst. 1 písm. f) GDPR); Unsplash podle
  svých pravidel vyžaduje, aby se jeho fotky načítaly přímo z jeho serveru. Unsplash i Wikimedia jsou z USA – viz
  bod 6.

Mapy.com (turistická mapa, návrhy míst, trasy), předpověď počasí a směnné kurzy (ExchangeRate-API) jdou **přes server
Letsi** – tyto služby tvou IP adresu nevidí; i logo Mapy.com je uložené na serveru Letsi. Písma (Onest a Unbounded vzhledu Letsi, Caveat na kartě ke sdílení, Inter a Sora staršího vzhledu) jsou na serveru Letsi, Google Fonts se nepoužívá.

> Kde v kódu: `public/css/atlas.css` (písma z `public/vendor/fonts`), `public/js/app.js` (kurzy z `/api/fx`, zdroje
> fotek), `public/js/places.js` (`tiles.openfreemap.org`; logo Mapy.com `MAPY_LOGO` z `public/vendor/mapy-logo.svg`), `server/lib/photos.js` (Wikimedia, Pexels, Unsplash – fotky se vkládají přímo z jejich serverů),
> `server/lib/security.js` (CSP: `connect-src`, `font-src`, `img-src https:`).

### 5.2 Služby, kterých se ptá jen server Letsi

Server se jich ptá **bez tvé IP adresy a bez čehokoli, co by tě identifikovalo** – dostanou jen obsah dotazu
(např. trasu a datum letu, místo a termín ubytování, souřadnice místa):

- ceny letů: **Travelpayouts / Aviasales**; pokud jsou zapnuté živé zdroje (testovací provoz), také **Ryanair**,
  **Wizz Air** a **Kiwi.com**,
- ubytování: OpenStreetMap (Nominatim); pokud jsou zapnuté ceny ubytování (testovací provoz), také **Xotelo** (data
  TripAdvisoru) nebo **LiteAPI**,
- vlak a bus: **RegioJet** (je-li zapnutý),
- počasí: **MET Norway** (souřadnice zaokrouhlené na 2 desetinná místa),
- mapy, místa a trasy: **Mapy.com** (Seznam.cz, a.s.), BRouter, Overpass (OpenStreetMap), Wikidata, Wikipedie
  (místa v okolí dostanou souřadnice zaokrouhlené nejvýš na 3 desetinná místa, asi 100 m),
- fotky: Wikimedia, Pexels, Unsplash; kurzy a palivo: ECB, ČSÚ, Evropská komise.

> Kde v kódu: `server/providers/` (`ryanair.js`, `wizzair.js`, `kiwi.js`, `travelpayouts.js`, `stays/`; které běží,
> hlásí `providerStatus()` v `/api/health`), `server/config.js` (vypínače `RYANAIR_ENABLED`, `WIZZ_ENABLED`, `KIWI_ENABLED`,
> `XOTELO`), `server/lib/ground.js` (RegioJet, vypínač `REGIOJET_LIVE`),
> `server/lib/weather.js`, `server/lib/mapy.js` (dlaždice, návrhy a trasy přes server, neukládají se),
> `server/lib/brouter.js`, `server/lib/poi.js`, `server/lib/photos.js`, `server/lib/fx.js`, `server/lib/fuel.js`;
> `server/lib/http.js` `request()` – požadavky ven mají vlastní hlavičky serveru, hlavičky ani IP klienta se nepředávají.

### 5.3 Partnerské odkazy a rezervace

Letsi letenky, ubytování, auta ani jiné služby neprodává. Tlačítka **Koupit** a odkazy k rezervaci tě pošlou na web
prodejce (Aviasales, aerolinka, Booking.com, Airbnb, Trip.com, Agoda, Hostelworld, půjčovny aut, odvoz z letiště, eSIM,
vstupenky…) s předvyplněným hledáním (místo, termín, počet osob). Tam už platí zásady prodejce. Některé odkazy (jejich
výčet je v podmínkách užívání, bod 6) jsou **partnerské** – vedou přes zprostředkovatele Travelpayouts (`tp.media`)
a jsou v aplikaci označené
jako „partnerský odkaz“. Při nákupu přes ně může provozovatel dostat provizi; partner se dozví, že jsi přišel z Letsi.
Provozovatel od partnera nedostává údaje o tobě, jen souhrnné údaje o provizích. [ověřit – viz Otázky, bod 7]

> Kde v kódu: `server/lib/links.js` (`tp.media`, jen s `TRAVELPAYOUTS_MARKER` a `TRAVELPAYOUTS_TRS`),
> `public/js/trip.js`, `public/js/app.js` a `public/js/flights.js` (štítek `ad-tag` „partnerský odkaz“, věta `affNote`,
> `rel="sponsored"`), `public/js/about.js`.
> Hlavička `Referrer-Policy: strict-origin-when-cross-origin` – partner dostane jen adresu webu Letsi, ne stránku
> (`server/lib/security.js`).

### 5.4 Příspěvek přes Stripe (💛 Podpořit Letsi)

**Dnes příspěvky nepřijímáme** – tlačítko Podpořit Letsi se v aplikaci neukazuje. Tento bod platí až od chvíle, kdy
příspěvky zapneme (tlačítko se pak objeví v okně O aplikaci a soukromí).

Dobrovolný příspěvek se platí na platební stránce **Stripe** (Stripe Payments Europe, Ltd., Irsko), kam tě tlačítko
pošle. Údaje o kartě zpracovává jen Stripe; aplikace ani server Letsi je nedostanou. Provozovatel ve Stripe vidí
údaje k přijaté platbě (jméno, e-mail, částku a poslední 4 číslice karty) a doklady k ní uchovává po dobu, kterou
ukládají předpisy o účetnictví a daních (podle toho, které se na provozovatele vztahují): účetní doklady 5 let od
konce účetního období, kterého se týkají (§ 31 odst. 2 písm. b) zákona č. 563/1991 Sb., o účetnictví), daňové
doklady 10 let od konce zdaňovacího období, ve kterém se plnění uskutečnilo (§ 35 odst. 2 zákona č. 235/2004 Sb.,
o dani z přidané hodnoty).

- **Právní základ:** plnění smlouvy a právní povinnost (čl. 6 odst. 1 písm. b) a c) GDPR).

> Kde v kódu: `server/config.js` (`cleanPayUrl` – jen `https://buy.stripe.com/…`), `public/js/about.js` (`okPay`),
> proměnná `SUPPORT_URL`; bez ní se tlačítko neukáže. K 30. 11. 2026 na Renderu nastavená není (`docs/spusteni.md`).

### 5.5 Zpětná vazba e-mailem (💬 Napsat nám)

Tlačítko (i odkaz „Napiš, co ti vadí“ u značky Testovací verze a „Jiné – napiš“ u krátké otázky) otevře tvůj
e-mailový program se zprávou na adresu provozovatele (předmět obsahuje verzi aplikace a obrazovku, u krátké otázky
je v textu zprávy předvyplněná otázka a tvoje odpověď). Odeslání je jen na tobě. Provozovatel uvidí tvou e-mailovou adresu a obsah zprávy a použije je jen k odpovědi. Zprávy uchovává
2 roky od poslední komunikace, pak je smaže.

- **Příjemce:** e-mailová schránka provozovatele je bezplatný **Gmail**, který v EU poskytuje **Google Ireland
  Limited** (Irsko). Zprávy jsou uložené u Googlu, který s nimi zachází podle svých podmínek a zásad ochrany
  soukromí – smlouvu o zpracování (DPA) s ním provozovatel nemá, Google není jeho zpracovatelem. Google může údaje
  předávat Google LLC (USA) podle EU-US Data Privacy Framework (bod 6).

- **Právní základ:** oprávněný zájem odpovědět na tvůj dotaz (čl. 6 odst. 1 písm. f) GDPR).

> Kde v kódu: `public/js/about.js` (`mailto`, `subject`), `public/js/otazky.js` (`addToMenu`, `render`), `server/config.js` (`cleanEmail`), proměnná `FEEDBACK_EMAIL`
> (adresa v kódu není).

## 6. Předávání mimo EU

Server Letsi (Render) i databáze Upstash běží ve Frankfurtu (EU). Některé služby, které Letsi používá, ale provozují
společnosti z USA, takže se k údajům mohou dostat i mimo EU (např. přístup jejich podpory nebo síť Cloudflare).

Zpracovatelé provozovatele – přístup a předání podle jejich smlouvy o zpracování (DPA) se standardními smluvními
doložkami EU, případně podle EU-US Data Privacy Framework, je-li společnost certifikovaná: [ověřit – viz Otázky, bod 5]

- **Render** (hosting): Render Services, Inc., USA; server v regionu Frankfurt (EU).
- **Cloudflare** (síť doručení obsahu před Renderem, kterou používá Render): Cloudflare, Inc., USA.
- **Upstash** (krátké odkazy, souhrnné počty a se souhlasem i pseudonymní záznamy návštěv podle bodu 3.7; tarif Free):
  Upstash, Inc., USA. Data jsou uložená v EU (region AWS eu-central-1, Frankfurt) a do USA se neukládají; případný
  přístup Upstash z USA (např. jeho podpory) se řídí smlouvou o zpracování se standardními smluvními doložkami.

E-mailová schránka provozovatele (není zpracovatel, bod 5.5):

- **Google** (bezplatný Gmail pro zprávy podle bodu 5.5): poskytovatelem je Google Ireland Limited (Irsko); předání
  Google LLC (USA) podle EU-US Data Privacy Framework, v němž je Google LLC certifikovaná.

Služby, ze kterých fotky načítá přímo tvůj prohlížeč (bod 5.1) – dostanou tvou IP adresu a údaje o prohlížeči jako
u každého webu a zpracovávají je jako samostatní správci podle svých zásad:

- **Unsplash** (fotky měst): Unsplash Inc., USA.
- **Wikimedia Foundation** (fotky z Wikimedia Commons): Wikimedia Foundation, Inc., USA.
- Ostatní služby fotek a map v bodě 5.1 mohou mít servery i mimo EU.

## 7. Tvoje práva

Máš právo na přístup k osobním údajům, jejich opravu, výmaz, omezení zpracování, přenositelnost a právo vznést
námitku proti zpracování na základě oprávněného zájmu (čl. 15–21 GDPR). Napiš na [e-mail].

Upozorňujeme, že u většiny údajů tě nedokážeme identifikovat: nemáme účty a IP adresu držíme jen v paměti po dobu
podle bodu 3.1. Data v tvém zařízení (bod 4) smažeš sám. U krátkého odkazu nám pro výmaz pošli odkaz (`…/c/…`).
Souhlas se záznamem návštěvy (bod 3.7) odvoláš vypnutím Pomáhat se zlepšováním v Další – smaže se tím i záznam
právě probíhající návštěvy; starší záznamy k tobě nedokážeme přiřadit (čl. 11 GDPR) a vyprší samy do 31 dnů.

Máš právo podat stížnost u **Úřadu pro ochranu osobních údajů**, Pplk. Sochora 27, 170 00 Praha 7, www.uoou.gov.cz.

Nepoužíváme automatizované rozhodování ani profilování (záznamy návštěv podle bodu 3.7 se vyhodnocují jen souhrnně). Poskytnutí údajů není povinné; bez údajů o hledání ti ale
Letsi nemůže najít spoje.

## 8. Změny zásad

Zásady můžeme upravit, když se změní aplikace nebo předpisy. Aktuální znění je vždy v aplikaci
(⋯ Další → ℹ️ O aplikaci a soukromí) a na adrese https://letsi.cz/soukromi, s datem účinnosti.

Účinné od: 18. 12. 2026

---

## Otázky pro advokáta

1. **Doba uchování IP adresy.** V kódu vyřešeno: úklid (`RateLimiter.sweep` v `server/lib/ratelimit.js`, každých
   30 s) smaže adresu nejpozději po uplynutí okna od posledního požadavku – 10 minut, u hlášení chyb, nových krátkých
   odkazů, nových záznamů návštěvy (bod 3.7) a špatného klíče ke statistikám 60 minut. Okno „O aplikaci a soukromí“ říká „nejdéle hodinu od posledního
   požadavku (u hledání 10 minut)“. Stačí to takto?
2. **Hlášení chyb bez souhlasu.** Skript se načte hned se stránkou (`errlog.js` v `<head>`), aby zachytil i chybu při
   startu; hlášení ale odchází jen při nezachycené chybě (nejvýš 1 za 10 s a 20 za návštěvu). Obsah je očištěný,
   ale požadavek nese IP adresu a v logu Renderu se dá spojit s řádkem hlášení podle času. Stačí oprávněný zájem
   a informace v zásadách, nebo je třeba hlášení vypnout do souhlasu? Text chyby se čistí jen od e-mailů a čísel –
   jména nebo jiné texty, které uživatel napsal, by v chybové zprávě teoreticky zůstat mohly.
3. **Co přesně obsahuje sdílená cesta.** Kódy rezervací a kód jízdenky `shareJson()` v `public/js/trip.js` dnes
   výslovně vynechává (`refs`, `rides`, `kod`); kód jízdenky z plánovače jde jen do vlastní zálohy
   (`public/js/planshare.js`). Jde ale o seznam *vynechaných* polí, ne povolených – pole nové funkce se do odkazu
   dostane, dokud ho někdo nevynechá. Sdílená cesta nese i vlastní název cesty a poznámky, které uživatel napsal
   (může tam být jméno). Stačí na to upozornit v bodě 3.4?
4. **Smazání krátkého odkazu.** Aplikace nemá žádný způsob, jak uložený odkaz smazat před uplynutím 400 dní (Upstash
   umí jen `SET` a `GET`, `server/lib/shortlinks.js`). Výmaz na žádost by provozovatel musel udělat ručně v konzoli
   Upstash. Je to přijatelné, nebo je třeba tlačítko „Zrušit odkaz“? Je 400 dní přiměřená doba? Odpověď
   `/api/share/<id>` je navíc veřejně cacheovatelná 1 den – po smazání může kopie chvíli přežít.
5. **Role Renderu, Cloudflare a Upstash, předávání do USA.** Je potřeba se zpracovateli uzavřít smlouvu (DPA)
   a ověřit, zda jsou certifikováni v EU-US Data Privacy Framework. Upstash: region AWS eu-central-1
   (Frankfurt), tarif Free. Render: od 4. 12. 2026 placená instance, logy 7 dní. Platí smlouva o zpracování (DPA)
   Upstash i na bezplatném tarifu a jak je to u Renderu? Jak dlouho drží údaje o požadavcích Cloudflare (přes Render), zjištěno není.
   Zprávy ze zpětné vazby chodí do bezplatné schránky @gmail.com (ne Google Workspace, bez DPA) – Google je tu
   v zásadách jako samostatný poskytovatel schránky, ne zpracovatel. Stačí to, nebo použít schránku se smlouvou
   o zpracování?
6. **localStorage a § 89 odst. 3 ZEK.** Ukládání považujeme za nezbytné pro funkce, o které uživatel požádal. Platí to
   i pro mezipaměť fotek, „Novinky“ a tipy (`atlas_ph`, `atlas_wn`, `atlas_tip`)? Lišta souhlasu dnes není žádná.
   Zvlášť `atlas_ask`: počet dní s návštěvou a den poslední návštěvy kvůli načasování krátkých otázek testovací verze
   (a volba být tester – otázky samotné dostane jen ten, kdo souhlasí).
   Dnes se zapisuje až po volbě (Ano, Ne, přepínač Být tester); počet dní s návštěvou jen u testera, nerozhodnutému
   nic (`public/js/otazky.js` `render()`). Stačí to takto?
7. **Partnerské odkazy.** Zprostředkovatel Travelpayouts a partneři mohou na svém webu nastavit vlastní cookies
   a sledovat konverzi – Letsi to neovlivní. Je třeba to výslovně uvést? Stačí místo slova „reklama“ označení
   „partnerský odkaz“ s vysvětlením (provize, cenu ani pořadí to nemění) – zákon o ochraně spotřebitele (příloha č. 1:
   skrytá reklama, placené umístění), § 2976 občanského zákoníku, DSA, zákon č. 480/2004 Sb. o obchodních sděleních?
   Stačí věta pod tlačítkem koupě (mimo odkaz, 12 px) a štítek 9 px malými písmeny u cen webů a na úzké kartě hotelu?
8. **Čistý režim:** písma jsou z vlastního serveru (#420), kurzy jdou přes server (`/api/fx`) a záložní dlaždice
   tile.openstreetmap.org aplikace už nebere – prohlížeč se přímo ptá jen OpenFreeMap a zdrojů fotek.
9. **Údaje v adrese (`?…`) v logu hostingu.** Některé dotazy jsou GET s parametry (např. našeptávač míst `?q=…`,
   souřadnice u počasí a míst, pozvánka `/j/<data>` s cílem a místem odletu v cestě adresy). Ty se mohou objevit
   v logu Renderu a Cloudflare spolu s IP adresou. Stačí to uvést v zásadách?
10. **Oslovení.** Aplikace uživateli tyká; zásady jsou psané stejně. Je to v pořádku, nebo vykat?
11. **Pověřenec a záznamy o činnostech zpracování** (čl. 30 GDPR) – jsou u fyzické osoby podnikatele s tímto rozsahem
    potřeba?
12. **Stripe** – je provozovatel vůči Stripe samostatným správcem, nebo Stripe zpracovatelem? Který subjekt Stripe
    (Irsko / USA) je smluvní stranou podle účtu provozovatele?
13. **Souhrnné denní počty bez souhlasu** (bod 3.6). Server počítá jen denní součty událostí bez IP adresy,
    identifikátoru a bez čehokoli uloženého v zařízení (žádné cookies ani localStorage). Stačí to k závěru, že nejde
    o osobní údaje ani o přístup do koncového zařízení podle § 89 odst. 3 ZEK, takže souhlas není potřeba? Součty
    nově vidí jen provozovatel (`/api/stats` za klíčem `STATS_KEY`) – stačí to, nebo vadí i to, že jemné denní součty
    vidí on?
    - **Klientské počty – rozhodnuto opatrněji.** Klientský JavaScript, který sám pošle název události, pod § 89
      odst. 3 ZEK ve výkladu EDPB 2/2023 (bod 33) spadat může. Provozovatel proto zvolil záložní cestu: klientské
      počty (sekce, klepnutí, cesty, nabídky Plus včetně zobrazení odvozených z localStorage) posílá aplikace jen se
      souhlasem Pomáhat se zlepšováním. Bez souhlasu počítá jen server ze svých dotazů: otevření aplikace podle dotazu
      na stav serveru (`/api/health`), který aplikace při startu posílá kvůli zdrojům cen a kurzu, a hledání v Letech
      podle dotazu na hledání. Je to tak v pořádku?
    - **Odpovědi na otázky bez souhlasu:** krátké otázky, otázka na cenu Plus a anketa po Chci Plus – odpověď pošle
      člověk sám klepnutím na možnost (✕ otázku zavře bez odeslání), považujeme ji za službu výslovně vyžádanou
      uživatelem. Stačí to?
14. **Záznam průchodu návštěvou se souhlasem** (bod 3.7, karta na Přehledu a přepínač Pomáhat se zlepšováním).
    Prosím o přečtení textu karty a bodu 3.7. Dále: souhlas dětí pod 15 let (čl. 8 GDPR, § 7 zák. 110/2019 Sb.);
    stačí čl. 11 pro minulé návštěvy (ID existuje jen v paměti stránky); je potřeba DPIA nebo záznam podle čl. 30
    („monitorování chování“ na seznamu ÚOOÚ; rozsah je malý – nejvýš 300 návštěv denně); po jaké době souhlas
    obnovit (dnes platí do vypnutí); smlouva o zpracování s Upstash, jeho certifikace v EU-US Data Privacy Framework
    a region databáze (doplněno: AWS eu-central-1, Frankfurt – data v EU). Všechny klientské počty kromě odpovědí na
    otázky (sekce, klepnutí, cesty, nabídky Plus, podrobné počty a opakované klepnutí) se rozhodnutím provozovatele
    posílají jen s tímto souhlasem – stačí pro ně text karty, nebo je vyjmenovat?
    Ukázku jednotlivých návštěv na stránce statistik zatím nestavím – je přípustná?
