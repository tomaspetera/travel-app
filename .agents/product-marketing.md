# Kontext produktu Letsi (Product Marketing Context)

**Verze dokumentu:** v1
**Naposledy upraveno:** 2026-12-04

Společný podklad pro marketingové texty a pro marketingové skills (podle skillu `product-marketing` ze sbírky
marketingskills, licence MIT). Kdo píše cokoliv o Letsi – příspěvek, reklamu, e-mail, stránku –, začne tady.
Repozitář je veřejný: dokument nesmí obsahovat osobní údaje provozovatele ani interní čísla provizí.

Značení: **[ověřeno]** = zdroj je uvedený a otevřený 4. 12. 2026. **[z repa]** = podle kódu a dokumentace
v tomto repozitáři. **[z rešerše 11/2026]** = převzato z dřívější rešerše trhu (12. 11. 2026), dnes znovu
neověřeno. **[odhad]** = úsudek, ne fakt. **[neověřeno]** = nepodařilo se doložit.

Nadpisy jsou česky, v závorce název oddílu podle skillu, aby je našly i anglické skills.

---

## Přehled produktu (Product Overview)

**Jedna věta:** Letsi najde levné letenky ze všech letišť v okolí najednou, přičte k nim cestu na letiště
a k letu poskládá celou cestu – zdarma a bez registrace.

**Co dělá:** Napíšeš město, obec, zemi nebo použiješ polohu. Letsi vezme všechna letiště v okolí, i za hranicemi
(z Jihlavy třeba Pardubice, Brno, Prahu, Vídeň, Bratislavu, Linec), a seřadí lety i s cenou cesty na letiště –
vlakem a busem, nebo autem s palivem a parkováním. K vybranému letu pak průvodce Cestou poskládá trasu, ubytování,
auto, program po dnech a shrnutí s odkazy k rezervaci. [z repa: `README.md`, `server/brand.js`]

**Police (jak nás lidé hledají):** „levné letenky“, „letenky z Vídně / z Katovic“, „kam levně letět“, „kdy letět
do …“. Druhá police je „plánovač cesty“. Nestavíme se na polici „další web s akčními letenkami“.

**Typ produktu:** bezplatná webová aplikace v češtině (PWA – jde přidat na plochu telefonu, uložené cesty fungují
i bez internetu), hlavně na telefon, druhotně na počítač. K ní obsahové stránky pro vyhledávače: rozcestník zemí
`/zeme` (42 zemí), 12 stránek „Kam v …“ a 41 tras `/letenky/praha-…`; sitemap má 99 adres. [ověřeno:
https://letsi.cz/sitemap.xml, 4. 12. 2026]

**Odkud jsou ceny (od 30. 11. 2026, „čistý režim“):** ceny letenek jsou **orientační** – co za posledních ~48 h
našli jiní lidé na Aviasales (Travelpayouts). K nákupu Letsi posílá na Aviasales. Živé ceny aerolinek ani tlačítko
„Ověřit cenu“ v čistém režimu nejsou. Ubytování bez cen, jen odkazy (Booking.com, Airbnb, Trip.com…) a penziony
z OpenStreetMap. Vlak a bus jen jako odhad a odkazy. [z repa: `docs/spusteni.md`, `public/js/about.js` `buyLine()`]

**Obchodní model:**
- Hledání a plánování zdarma, bez účtu, bez reklamních bannerů, bez placených pozic ve výsledcích. [z repa: `about.js`]
- Partnerské odkazy s provizí, vždy označené „partnerský odkaz“: letenky (Aviasales), půjčovny aut (Localrent,
  Economybookings), odvoz z letiště (Kiwitaxi, GetTransfer), datové eSIM pro země bez roamingu jako doma (Airalo,
  Yesim), vstupenky a výlety (Tiqets, Klook), náhrada za zpožděný let (AirHelp, Compensair). Booking.com
  a DiscoverCars zatím vedou bez provize. Cenu ani pořadí výsledků provize nemění. [z repa: `server/lib/links.js`,
  `docs/spusteni.md`]
- Dobrovolný příspěvek – tlačítko se ukáže, jen když je na serveru nastavené. [z repa]
- **Letsi Plus** je zatím jen chystané (na jaro): sešit cesty k tisku a do telefonu, šablony balení, „naplánuj
  podobnou“, celá cesta do navigace. Aplikace se ptá na zájem a na cenu; orientačně uvádí „kolem 399 Kč na rok
  (nebo 149 Kč na měsíc)“. Nic se zatím neprodává. [z repa: `public/js/plus.js`]

**Stav:** veřejná testovací verze na https://letsi.cz, dřív se jmenovala ATLAS. Sbírá testery (karta „Chceš být
tester Letsi?“ v aplikaci, nábor přes osobní Instagram zakladatele). [z repa: `public/js/otazky.js`] [Server na
bezplatném plánu po 15 minutách bez návštěvy usne a první načtení trvá asi minutu (aplikace ukáže „Probouzím se…“).
z repa: `render.yaml` `plan: free`, `docs/spusteni.md`; po přechodu na placený plán větu smaž.]

---

## Cílová skupina (Target Audience)

Letsi je pro jednotlivce, ne pro firmy (B2C). „Ideální zákazník“ je člověk, ne firma.

**Kdo:** lidé z Česka, kteří si cestu skládají sami (ne zájezd s cestovkou), chtějí letět levně a klidně kvůli tomu
pojedou na letiště za hranice. Nejsilnější hodnotu má Letsi pro ty, kdo mají v dosahu víc letišť: Morava a Slezsko
(Vídeň, Bratislava, Katovice, Krakov, Brno, Ostrava), jih (Linec, Vídeň, Mnichov), sever (Drážďany, Berlín, Praha).
[odhad, opora níž]

**Kdo rozhoduje:** ten, kdo cestu plánuje – v rodině nebo partě obvykle jeden člověk, který pak posílá odkaz
ostatním (Letsi má sdílení cesty odkazem). [odhad]

**Hlavní použití:** „Kam a odkud mi to vyjde nejlevněji – i s cestou na letiště?“

**Úkoly, kvůli kterým si Letsi „najmou“ (jobs to be done):**
- Zjistit, odkud letět: Praha, Vídeň, Katovice, nebo Brno – a kolik stojí dostat se tam.
- Najít, kam se dá letět levně v termínu, který mám (prodloužený víkend, prázdniny, „za teplem“).
- Z letenky udělat celou dovolenou bez dvaceti otevřených záložek: trasa, ubytování, auto, program.

**Konkrétní situace:**
- Rodina z Brna srovnává Vídeň, Bratislavu a Prahu na letní prázdniny.
- Pár z Ostravy hledá na prodloužený víkend „kamkoliv do 3 000 Kč“ z Katovic nebo Krakova.
- Někdo má letenku z akčního webu a potřebuje k ní zbytek cesty („Letenku už máš?“ na Přehledu).
- V zimě: „kam za teplem tenhle měsíc“.

**Opora v datech:**
- Češi v roce 2025 vyjeli letadlem na 3,34 mil. zahraničních cest s přespáním (Eurostat, tabulka tour_dem_tttr).
  [z rešerše 11/2026: https://ec.europa.eu/eurostat/databrowser/view/tour_dem_tttr/default/table]
- Lidé skutečně srovnávají víc letišť: „Srovnáváme nabídky z Prahy, Vídně, Varšavy, Drážďan a Katovic.“
  (Ekonomický deník, 1. 5. 2025) [ověřeno: https://ekonomickydenik.cz/proc-cesi-letaji-z-vidne-a-varsavy-prazske-letiste-ztezka-dotahuje-zahranicni-konkurenty/]
- Síť levných letů se mění: Wizz Air zrušil vídeňskou základnu (k 15. 3. 2026), zůstalo jen pár linek létaných
  letadly z jiných základen. [ověřeno: https://www.cestujlevne.com/blog/wizz-air-zavre-bazi-ve-vidni, článek
  z 10. 9. 2025]
- Na Google „letiště Vídeň“ nejvíc hledají lidé z Jihomoravského, Zlínského a Olomouckého kraje.
  [z rešerše 11/2026, Google Trends]

---

## Persony (Personas)

Skill počítá persony hlavně pro firemní nákup. U Letsi jde o typy lidí, kteří aplikaci používají.

| Persona | Na čem jí záleží | Co ji trápí | Co jí Letsi slibuje |
|---|---|---|---|
| **Moravák mezi letišti** (25–45, Brno, Zlín, Olomouc, Ostrava) | Celková cena, pohodlný čas odletu | Neví, jestli letět z Vídně, Bratislavy, Katovic, Brna nebo Prahy; každá sezóna je jiná | Jedno hledání přes všechna letiště i s cenou vlaku nebo auta a parkování |
| **Rodina s dětmi** (30–45, celá ČR) | Cena za všechny, prázdniny, zavazadla, parkování | Cena se násobí; úspora z ciziny se rozpustí v cestě na letiště | Celková cena pro celou rodinu včetně cesty, plán s dětmi (ZOO, lehčí túry) |
| **Víkendový lovec** (20–35, Praha a krajská města) | Kam levně na víkend, šetřit dny dovolené | Akční weby ukazují akce, které neplatí pro jeho termín ani letiště | „Kam letět levně“ z jeho domova, prodloužené víkendy, kolik dní dovolené to stojí |
| **Plánovač celé dovolené** (35–60, dosud jezdil(a) se zájezdem) | Jistota, přehled, nic nezapomenout | Skládat let, dopravu, ubytování a program z deseti webů | Průvodce Cestou krok za krokem, doklad a varování MZV, kalendář, offline |

Zdroj person: rešerše trhu 11/2026 a funkce v repu. [odhad – zatím neověřeno rozhovory s uživateli]

---

## Problém a bolesti (Problems & Pain Points)

**Hlavní problém:** Nejlevnější letenka není vždycky nejlevnější cesta. Člověk z Brna nebo Ostravy má pět letišť
do tří hodin jízdy, ale vyhledávače mu ukážou cenu letenky bez ceny cesty na letiště a weby s akcemi ukážou akci,
která pro jeho letiště a termín neplatí.

**Proč dnešní řešení nestačí:**
- Velké vyhledávače (Google Flights, Skyscanner) umějí víc letišť najednou, ale cenu cesty na letiště do pořadí
  nezapočítají. [ověřeno – viz oddíl Konkurence; že cestu nezapočítávají, je podle veřejných popisů funkcí]
- Weby a aplikace s akčními letenkami jsou pasivní: redakce vybere akci, čtenář si musí ověřit, jestli platí pro
  jeho termín a letiště. Uživatel FlyAway: „každou nabídku si musím rozkřiknout [sic], abych se dozvěděl jestli je
  to v termínu, který mi vyhovuje nebo ne“. [ověřeno: recenze v českém App Store, 11. 10. 2025; „rozkřiknout“ je
  v originále, myšleno „rozkliknout“]
- Plán pobytu (trasa, ubytování, program) je jinde než hledání letenek.

**Co to stojí:** hodiny proklikávání a peníze, které se ztratí v cestě na letiště. Příklad z tisku: rodina ušetří
na letence z Berlína 10 tisíc Kč, ale „bez dodatečných nákladů ve výši šest až sedm tisíc“ (parkování, palivo).
[ověřeno: Ekonomický deník, 1. 5. 2025, odkaz výš]

**Emoce:** nejistota („nekupuju zbytečně draho?“), únava z dvaceti záložek, strach z háčků (zavazadla, poplatky,
zdražení těsně před zaplacením – časté stížnosti u prodejců letenek). [ověřeno: recenze Kiwi.com v českém App Store,
např. „Konstantně zdražují ceny letenky těsně předtím než mam platit.“, 26. 8. 2025]

---

## Konkurence (Competitive Landscape)

Podrobná tabulka se zdroji je v podkladech pro majitele (mimo repozitář). Tady jen to podstatné pro texty.

**Přímí konkurenti – vyhledávače letenek:**
- **Google Flights** – zdarma, víc letišť najednou (oddělené čárkou) a tlačítko pro letiště v okolí
  (https://support.google.com/faqs/answer/2736492?hl=en). Chybí: cena cesty na letiště v pořadí, plán pobytu,
  český kontext. Od 11/2025 AI hledání „Flight Deals“ ve 200+ zemích; zda funguje česky, je [neověřeno].
- **Skyscanner** – „Všude“, přidání letišť v okolí, hlídání cen, aplikace (v českém App Store 4,8 ze 14 926
  hodnocení). Chybí totéž co u Googlu.
- **Kiwi.com** (Brno) – vyhledává i prodává, Kiwi.com Guarantee, kombinace aerolinek. Prodejce, ne nezávislé
  srovnání; v recenzích stížnosti na zdražení během rezervace a na podporu.
- **Azair** – low-cost hledání z víc letišť a „Take me anywhere“, starší web; zájem ve vyhledávání klesá
  [z rešerše 11/2026].
- **Aviasales** – zdroj cen Letsi a místo nákupu; pro uživatele zároveň alternativa, kam může jít napřímo.

**Prodejci letenek a zájezdů:** **Pelikán** (letenky, zájezdy; aplikace Pelipecky), **Letenky.cz** (provozuje
STUDENT AGENCY, ne Invia), **Invia** (zájezdy a hotely, „největší cestovní agentura v ČR“ podle vlastních slov).
Prodávají; nesrovnávají letiště z pohledu tvého domova.

**Sekundární – weby a aplikace s akčními letenkami:** Cestujlevně.com, Honzovy letenky, Akční letenky,
Levnocestování, Zaleťsi.cz, FlyAway (placené předplatné, hlídač s upozorněními, plánovač itineráře). Mají věrné
publikum a důvěru, ale jsou pasivní. Pro Letsi zároveň konkurence o pozornost i možný doplněk („viděl jsem akci –
kolik mě bude stát ode mě?“). [odhad]

**Nepřímí:** zájezd s cestovní kanceláří, auto k moři, AI asistenti (ChatGPT, Google), kamarád nebo skupina na
Facebooku, která poradí.

---

## Čím se lišíme (Differentiation)

**Hlavní rozdíly (poctivě – jednotlivé kusy má i konkurence, unikátní je spojení):**
1. **Cena celé cesty z domova.** K letence přičte cestu na letiště – vlakem a busem, nebo autem s palivem
   a parkováním – a podle toho řadí. Tohle podle veřejných popisů nedělá žádný z konkurentů výš. [z repa; srovnání
   v podkladech]
2. **Všechna letiště v okolí z jednoho místa**, i přes hranice, z obce, kraje, země nebo polohy.
3. **Celá cesta, ne jen letenka:** let → trasa → ubytování → auto → program → shrnutí; Objevuj (co vidět, výlety,
   okruhy), túry a kolo, počasí, export do kalendáře, sdílení odkazem, offline.
4. **Český kontext:** doklad pro občany ČR (občanka nebo pas), varování MZV, roaming, kartička pojišťovny, kurz ČNB,
   prodloužené víkendy a „kolik dní dovolené to stojí“.
5. **Klid a poctivost:** zdarma, bez účtu, bez upozornění v telefonu, bez placených pozic, stáří ceny u každé ceny,
   partnerské odkazy označené.

**Proč je to lepší:** člověk vidí, co ho cesta opravdu bude stát, a nemusí skládat dovolenou z deseti webů.

**Proč si Letsi vyberou:** „Vyjde mi to i s vlakem do Vídně levněji?“ – na to jinde jednou obrazovkou odpověď
nedostanou. [odhad – ověřit na testerech]

**Co rozdíl NENÍ (nepoužívat jako slib):** živé nebo aktuální ceny, „nejlevnější“ jako záruka, „u více aerolinek
najednou“ (v čistém režimu je zdroj cen jeden), rychlejší upozornění než konkurence (na telefonu Letsi žádná
neposílá, na počítači jen volitelně v prohlížeči, když je Letsi otevřené). [z repa: `public/js/flights.js` notifCtor]

---

## Námitky (Objections)

| Námitka | Odpověď |
|---|---|
| „Proč ne rovnou Google Flights nebo Skyscanner?“ | Klidně je používej. Letsi k ceně letenky přičte cestu na letiště a z letu poskládá celou cestu – to tam nenajdeš. |
| „Ceny nejsou živé.“ | Ano, jsou orientační: co za posledních ~48 h našli jiní na Aviasales. U každé ceny je, jak je stará. Na co se máš podívat, ukáže Letsi; přesnou cenu uvidíš u prodejce před zaplacením. |
| „Proč bych letěl z Vídně, když bydlím v Praze?“ | Nemusíš. Letsi to spočítá i s vlakem nebo autem a parkováním – když se cizina nevyplatí, uvidíš to. |
| „Co z toho máte, když je to zdarma?“ | Z některých partnerských odkazů provizi, jsou označené. Cenu ani pořadí to nemění, placené pozice nejsou. |
| „Testovací verze – bude to fungovat?“ | Je to testovací verze, a proto hledáme testery. [Po delší pauze se server minutu probouzí. – smaž po přechodu na placený plán] Co vadí, se dá napsat přímo z aplikace. |
| „Musím se registrovat? Budou mi chodit e-maily?“ | Ne. Bez účtu, bez e-mailů a na telefonu bez upozornění. Všechno zůstává v zařízení. |
| „Proč mi to nepošle upozornění, když cena klesne?“ | Na telefonu záměrně ne – hlídanou cenu uvidíš na Přehledu, až aplikaci otevřeš. Na počítači si můžeš zapnout upozornění v prohlížeči (jen když je Letsi otevřené). |

**Pro koho Letsi není (anti-persona):**
- kdo chce zájezd all inclusive od cestovky;
- kdo honí chybové tarify a chce upozornění do pár minut;
- kdo chce koupit letenku přímo v aplikaci (Letsi neprodává, posílá k prodejci);
- kdo potřebuje přesnou živou cenu a místa v letadle bez prokliku k prodejci;
- firemní cestující s vlastní agenturou.

---

## Přechod od zvyku (Switching Dynamics)

- **Co je tlačí pryč (push):** hodiny srovnávání po webech, akce, které pro ně neplatí, placené aplikace s akcemi
  („Bez premioveho uctu nic nezmuzete.“ – recenze FlyAway, 29. 1. 2026), zdražení před zaplacením u prodejců.
- **Co je táhne k Letsi (pull):** jedno hledání přes všechna letiště, cena i s cestou na letiště, celá cesta
  na jednom místě, zdarma a bez účtu.
- **Co je drží u starého (habit):** Google Flights a Skyscanner znají, newsletter akčního webu chodí sám,
  jezdí stále ze stejného letiště.
- **Čeho se bojí (anxiety):** „jsou ceny pravdivé?“, „není to další appka, co chce peníze?“, „nezmizí to?“,
  pomalé první načtení.

---

## Jazyk zákazníků (Customer Language)

Letsi zatím nemá veřejné recenze. Doslovné věty níž jsou od lidí, kteří řeší totéž u konkurence – slovník kategorie.

**Jak popisují problém (doslovně):**
- „Srovnáváme nabídky z Prahy, Vídně, Varšavy, Drážďan a Katovic.“ – cestovatelka, Ekonomický deník 1. 5. 2025
- „Téměř vždy vychází zahraniční letiště levněji než to pražské“ – tamtéž
- „Pro mne výborné letenky bývají z Katowic a Blavy. Tahle apka je bohužel dlouhodobě ignoruje, musím proto hledat
  jinde..“ – recenze Zaleťsi, App Store CZ, 1. 11. 2018
- „Hledal jsem něco, co mi ušetří hodiny proklikávání vyhledávačů“ – recenze FlyAway, App Store CZ, 11. 5. 2026
- „každou nabídku si musím rozkřiknout [sic], abych se dozvěděl jestli je to v termínu, který mi vyhovuje nebo ne“
  – recenze FlyAway, App Store CZ, 11. 10. 2025 (myšleno „rozkliknout“)
- „Konstantně zdražují ceny letenky těsně předtím než mam platit.“ – recenze Kiwi.com, App Store CZ, 26. 8. 2025

**Jak popisují dobré řešení (doslovně, o konkurenci):**
- „Nemusím trávit hodiny porovnáváním, všechno mám na jednom místě.“ – recenze FlyAway, 31. 8. 2025
- „přímo přesměruje na dopravce“ – recenze FlyAway, 13. 9. 2025
- „Začínám s cestováním na vlastní pěst“ – recenze FlyAway, 17. 2. 2025

Zdroj recenzí: veřejný kanál recenzí českého App Store (FlyAway id1494159054, Zaleťsi id1117981323, Kiwi.com
id657843853), staženo 4. 12. 2026.

**Slova, která používáme:** levné letenky, letiště v okolí, cesta na letiště, celá cesta, tam i zpět, odkud,
kamkoliv, prodloužený víkend, za teplem, orientační cena, cena z … (datum), odhad, zdarma, bez účtu, Leť si.

**Slova, kterým se vyhýbáme:** akce, AKCE, super cena, deal, hot deal, „jen za“, „už od pouhých“, nejlevnější
(jako slib), aktuální / živá / garantovaná cena, ušetři až XX %, „neváhej“, „poslední místa“, notifikace,
upozornění, přihlas se, registruj se, rezervuj u nás, destinace, trip, revoluční, chytrá aplikace, vysněná
dovolená. Podrobně v `docs/identita/ton-hlasu.md`, kapitola 7.

**Slovníček:**

| Výraz | Význam |
|---|---|
| Letsi | název, česky „Leť si!“, anglicky „let's see“; nesklonné, v textu s velkým L |
| kukátko | znak v logu – dvě okénka letadla se zorničkami; „hledá“ s uživatelem |
| Kamkoliv | hledání bez cíle (s velkým K jako název funkce) |
| Kam letět levně | oddíl na Přehledu s tipy z domova uživatele |
| průvodce Cestou | let → trasa → ubytování → auto → program → shrnutí |
| Objevuj | místa, výlety a program v cíli |
| Přehled | úvodní obrazovka |
| hlídání ceny | sledování letu; změnu ukáže Přehled, na telefonu se nic neposílá (na počítači volitelně upozornění v prohlížeči) |
| domov | odkud obvykle letíš |
| orientační cena | cena z mezipaměti Aviasales, s uvedeným stářím |
| partnerský odkaz | odkaz, ze kterého může Letsi dostat provizi; vždy označený |

---

## Tón značky (Brand Voice) – identita Letsi 2.1

Plný průvodce: `docs/identita/ton-hlasu.md` (osobnost, pravidla psaní, banka claimů, skloňování, slovník).
Tady výtah a místa, kde je průvodce zastaralý.

**Kdo mluví:** kamarád, který se v letenkách vyzná. Neprodává, řekne, kde je háček. V aplikaci mluví Letsi v první
osobě („Najdu je v aplikaci“), v marketingu ve třetí osobě („Letsi ti najde…“) nebo rozkazem („Leť si“). Tyká
všude. Za Letsi mluví kukátko – jen když hledá nebo najde.

| Vlastnost | Znamená | Neznamená | Skutečná věta z Letsi |
|---|---|---|---|
| Vlídný kamarád, který se vyzná | tyká, krátce, řekne proč a co dál | „kámo“, vtipkování za každou cenu, poučování | „Ceny letenek tu neukazuju – rychle stárnou. Najdu je v aplikaci, až klepneš na Najít lety.“ (stránky tras) |
| Důvěryhodný v penězích | ceny s datem, odhad označený, co v ceně je a není | slibovat nejnižší cenu, schovávat poplatky, strašit zdražením | „Ceny letenek jsou orientační – co za posledních 48 h našli jiní na Aviasales. K nákupu tě pošlu tam.“ (O aplikaci) |
| Svěží, ne křiklavý | krátké věty, sloveso napřed, radost z cestování | verzálky, vykřičníky, odpočítávání, ohňostroj emoji | „Kam to bude?“ (úvod na webu, s kukátkem) |
| Klid a soukromí | na telefonu nic neposílá, nic nechce | „pošleme ti upozornění“, „přihlas se“ | „Letsi je zatím zdarma a pořadí výsledků si nikdo nekoupí.“ (Letsi Plus) |

**Tón podle situace:**
- **Podpora (e-mail):** klidně, odpověď v první větě, přiznat chybu, říct, co se udělá, podpis jménem člověka.
- **Novinka v aplikaci (Co je nového):** co přibylo a kde to najdu, jedna věta („Letenku už máš? – na Přehledu
  doplníš zbytek cesty“). Jen u skutečně nové funkce.
- **Chyby:** co se stalo, co platí dál, další krok. Bez „Jejda“, bez kódů chyb.
- **Prodej (Plus, partneři):** fakta, žádný nátlak; u partnerů vždy „partnerský odkaz“.
- **Sítě (Instagram):** o stupeň hlasitější, 1–3 věty, konkrétní místo a cena jen s datem nalezení a dovětkem,
  že se může změnit. Max. 3 hashtagy, česky.

**Výrazy, které jsou naše:** „Leť si“ a obměny „… si“ (projeď si, vyber si – pevné je jen „si“ se sluncem nad i),
„Kam to bude?“, „Kam poletíme?“, „Odkudkoliv kamkoliv“, „cena i s cestou na letiště“, „Nejlevnější letenka není
vždycky nejlevnější cesta“, kukátko.

**Nikdy (a proč):**
- „Zaleť si“ – Zaleťsi.cz je jiná česká služba na levné letenky (od roku 2011); hrozí záměna.
- „aktuální“, „živá“, „garantovaná“ cena – ceny jsou orientační z mezipaměti.
- „nejlevnější“ jako slib – nemůžeme zaručit.
- „pošleme ti upozornění“, „dáme vědět“ – na telefonu Letsi nic neposílá, e-maily ani účet nemá; na počítači je
  jen volitelné upozornění v prohlížeči, které si člověk zapne sám.
- jakákoliv cena FlixBusu – Letsi ji nenačítá, jen odkazuje.
- komolení názvu („Letsi go“, „Let's sea“, „LETSI“, „Lets“).

**Kde je `docs/identita/ton-hlasu.md` zastaralý (psáno před čistým režimem):** příklady jako „Ryanair už
odpověděl“, „Wizz Air teď neodpovídá“, tlačítko „Ověřit cenu“ nebo aerolinky v popisu značky dnes neplatí –
v čistém režimu je jeden zdroj cen a živé ověření není. Pravidlo „jedno emoji na řádek jako značka“ přebíjí
`CLAUDE.md`: v nadpisech a tlačítkách žádné emoji, jen ikony Letsi (vlajky zemí smí).

**Vizuál (pro grafiku):** barvy Vápno `#F3F4F0`, Noc `#14161F`, Pistácie `#D6DE82` (Pistácie vždy s Nocí), Rajče
jen pro slunce; písma Onest (text) a Unbounded (značka), z vlastního serveru. Žádné barevné přechody ani sklo.
[z repa: `public/css/letsi.css`]

---

## Důkazy (Proof Points)

**Čísla:** veřejná ověřená čísla o uživatelích zatím nejsou – žádná nevymýšlet. Statistiky jsou v aplikaci
za klíčem; doplní je majitel, až je bude chtít zveřejnit.

**Zákazníci a loga:** zatím žádné.

**Citáty uživatelů:** zatím žádné. Sbírat od testerů – jen se svolením a s křestním jménem nebo bez jména.

**Co lze doložit hned:**

| Téma | Důkaz |
|---|---|
| Cena celé cesty | Stránky tras počítají cestu z centra do centra: „Na letiště a z letiště připočítám asi 230 Kč na osobu a směr.“ s datem ověření jízdného a kurzem ČNB (https://letsi.cz/letenky/praha-barcelona) |
| Český kontext | 42 zemí, z toho do 27 stačí občanka; doklad ověřený u MZV ČR s datem (https://letsi.cz/zeme) |
| Poctivost | O aplikaci: odkud jsou ceny, z čeho Letsi žije, „Žádná aerolinka ani partner si za lepší pozici neplatí.“ |
| Soukromí | bez účtu a cookies; data v zařízení; měření jen se souhlasem (`public/js/about.js`) |
| Otevřenost | kód je veřejný na GitHubu (odkaz v O aplikaci) |
| Data z ověřených zdrojů | počasí MET Norway, podnebí NOAA, místa Wikidata a Wikivoyage, vstup MZV ČR, kurzy ČNB a ECB |

---

## Cíle (Goals)

**Obchodní cíl teď (zima 2026/27):** získat testery a zpětnou vazbu před jarem (Letsi Plus) a růst bez placené
reklamy – mapa obsahových stránek (sitemap) je od 29. 11. 2026 odeslaná do Google Search Console, indexování trvá
dny až týdny. [z repa: `docs/spusteni.md`]

**Hlavní akce, kterou chceme:**
1. otevřít Letsi a udělat první hledání ze svého domova;
2. říct „Ano, jsem pro“ na kartě „Chceš být tester Letsi?“;
3. vedlejší: proklik na partnerský odkaz (příjem), přidání na plochu, sdílení cesty.

**Současná čísla:** nejsou v tomto dokumentu – doplní majitel.

---

## Placená reklama (Paid Ads)

Nevede se. Pravidlo projektu „nic placeného“ (`CLAUDE.md`). Oddíl doplnit, až by se to změnilo.

---

## Poznatky a rozhodnutí (Learnings)

*Rozhodnutí a ověřené poznatky. Nejnovější nahoře. Nejvýš asi 20 aktivních.*

| Datum | Poznatek / rozhodnutí | Doklad | Platí pro | Stav |
|---|---|---|---|---|
| 2026-11-30 | Ceny letenek jsou jen orientační (Aviasales, ~48 h) – v textech nikdy „živé“, „aktuální“, „ověř cenu“ | `docs/spusteni.md`, čistý režim | všechny texty, reklama, sítě | active |
| 2026-11 | Na obsahových stránkách (země, trasy) ceny letenek neukazujeme – rychle stárnou | stránky `/letenky/…`, `server/lib/obsah.js` | SEO, stránky webu | active |
| 2026-11 | „Zaleť si“ nepoužívat – jiná česká služba na letenky | `docs/identita/ton-hlasu.md`, kap. 3 | claimy, kampaně | active |
| trvale | Žádná upozornění v telefonu, žádný účet, žádné placené pozice | `CLAUDE.md`, `public/js/about.js` | sliby v textech | active |
| trvale | FlixBus jen odkazem, nikdy cena | `CLAUDE.md` | texty o dopravě | active |

---

## Historie změn (Changelog)

*Nejnovější nahoře. Jeden řádek na verzi: co se změnilo a proč.*
- v1 (2026-12-04) – První verze: návrh z repozitáře (README, `public/index.html`, `public/js/about.js`,
  `WHATS_NEW` v `public/js/app.js`, `public/js/plus.js`, `docs/spusteni.md`, `docs/mapa.md`, `docs/identita/`,
  stránky `/zeme` a `/letenky`) a rešerše českého trhu k 4. 12. 2026.
