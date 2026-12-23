# Letsi – levné letenky ze všech letišť v okolí i s cestou na letiště

Cestovní aplikace na levné letenky a celou cestu: napíšeš „Brno“, „Vídeň“, „Česko“, „Jihlava“ nebo použiješ polohu,
Letsi najde všechna letiště v okolí, projde je najednou a ukáže levné lety **kamkoliv na světě** (nebo do konkrétního
cíle) – včetně ceny cesty na letiště. Na letsi.cz běží od 30. 11. 2026 [čistý režim](#čistý-režim-veřejné-spuštění):
ceny letenek jsou **orientační** z mezipaměti Aviasales (Travelpayouts), tedy co jiní cestující našli zhruba
za posledních 48 h, a před nákupem je potřeba je ověřit u prodejce. Přímé dotazy na aerolinky (Ryanair, Wizz Air)
i na Kiwi.com v kódu zůstaly (`server/providers/`) a lokálně jsou ve výchozím stavu zapnuté; na letsi.cz je vypíná
`render.yaml` (`RYANAIR_ENABLED=0`, `WIZZ_ENABLED=0`, `KIWI_ENABLED=0`).

Z vybraného letu pak průvodce **Cesta** poskládá celou dovolenou: **let → trasa → ubytování → auto → program → shrnutí**
s celkovou cenou, seznamem, co v jakém pořadí zarezervovat, a časovou osou (prázdná Cesta má nahoře pole
*Kam chceš jet?* – město, „kamkoliv“ nebo celá věta – a rovnou hledá lety). Sekce **Objevuj** funguje i samostatně:
zadáš místo a Letsi najde, co tam stojí za vidění, a rozplánuje to do dnů – jako pěší program ve městě,
**jednodenní výlety** (ráno ven, večer zpět) nebo **vícedenní okruh** s přespáním po cestě (u oblasti jako Toskánsko,
Apulie, Istrie i se slovinským pobřežím, Algarve, Normandie, Provence, Skotsko nebo Laponsko jen uvnitř její hranice), autem i vlakem
a autobusem (čas cesty je odhad, skutečné spoje ukáže odkaz do Google Map u každého úseku). U výletů si zvolíš,
co tě láká – města, památky (hrady, zámky, kláštery), poznávací, přírodu (národní parky, hory, vodopády, jeskyně,
skály), lázně nebo výlety s dětmi. Program ve městě počítá s délkou návštěvy podle významu místa (Bazilika sv. Petra
hodina, kostelík za rohem půl hodiny, Forum Romanum hodina jako naleziště) a se zájmem „s dětmi“ přidá ZOO a parky
(ZOO a zábavní park nejvýš jednou za pobyt). **Okruh** 3–20 km je město a jeho okolí; **50 a 100 km** přidá k místům
ve městě (do 20 km – program dne dál vede jen po nich) nejzajímavější místa v okolí do zvoleného okruhu (města, hrady,
příroda – stejné cíle jako jednodenní výlety, s odhadem doby jízdy autem a tlačítkem **🎒 Výlet sem**, které naplánuje
jednodenní výlety s tím místem) a **🌍 Celá země** ukáže to nejlepší v zemi: města a další cíle, které vybral cestovní
průvodce Wikivoyage, památky UNESCO a národní parky (Wikidata) s mapou, vzdáleností od místa a **🔎 Prozkoumat**
(Objevuj toho místa). Čipy **Co hledáš?** (Vše · 🏙️ Města · 🏛️ Památky a UNESCO · 🏞️ Příroda a národní parky ·
⛰️ Hory · 🏖️ Pláže a pobřeží · 🏝️ Ostrovy · 💧 Jezera a vodopády · 🏰 Hrady a zámky · ✨ Zajímavá místa) filtrují
seznam i mapu a volba se pamatuje; hory, pláže a další se načtou až po výběru (nejznámější místa té země z Wikidat,
k nim cíle Wikivoyage stejného druhu, poprvé obvykle 3–15 s). Názvy jsou česky, kde to jde („Údolí Loiry“, ne „Loire
Valley“). Zemi jde vybrat i bez místa: napsat ji do hledání („Francie“, „ve Francii“, „Česká republika“ –
návrh „🇫🇷 Francie – celá země“ je nad městy), nebo zvolit 🌍 Celá země a vybrat ji z dlaždic (oblíbené nahoře, pak
všechny A–Ž s hledáním); vzdálenosti jsou pak od hlavního města, **🌍 Jiná země** vrátí výběr a v okně země (Země) je
**🌍 Objevuj celou zemi**. Věta se zemí a dny („Itálie na týden“) dál plánuje jako dřív. Režim **Na kole** naplánuje okruh zvolené délky (15–130 km) pro silniční,
trekové, gravel nebo horské kolo – městem (přes památky), smíšeně nebo přírodou (lesy, řeky, mimo silnice), po rovině
nebo do kopců. Ukáže délku, stoupání, odhad času, podíl nezpevněných cest a cyklostezek, výškový profil, trasu
v mapě, stáhne GPX a otevře trasu v Mapy.com (turistická mapa) nebo Google Mapách. Varianta **🚆 Vlakem tam, na kole
zpět** najde nádraží ve vzdálenosti podle zvolené délky a naplánuje jízdu domů (spojení vlakem přes IDOS / Google).
Režim **🥾 Pěšky** naplánuje pěší okruh 5–30 km (značené trasy, čas chůze podle DIN 33466), nebo **🗓️ Túru na každý den**:
v horách a přírodě (Krkonoše, Šumava, Tatry, Dolomity – „Krkonoše na 3 dny“ i krok Program průvodce Cestou, když místo
pobytu leží v oblasti hor) na každý den jiný cíl tam a zpět – hlavní vrchol, voda / skály / vyhlídka / chata, lehčí den –
z ubytování nebo ze startu u cíle (parkoviště, nádraží, obec z Wikidat), s délkou, převýšením, časem chůze, obtížností,
chatami po cestě (OpenStreetMap), kratší variantou do deště, s dětmi lehčími cíli a kratší túrou v den příjezdu a odjezdu.
Bez trasy z BRouteru zůstane odhad vzdušnou čarou a odkaz do Mapy.com. U každého dne výletu i u trasy
je **předpověď počasí** (MET Norway) a když má pršet, Letsi navrhne lepší den; na termíny za víc než 9 dní ukáže
dlouhodobý průměr. Mapa je zdarma a bez klíče (MapLibre + OpenFreeMap; při jeho výpadku u tras pěšky a na kole turistická mapa Mapy.com, jinak poznámka „Mapa se nenačetla“ s odkazem do Google Map) a odkazy do Google Map
hledají místo podle názvu. S volitelným bezplatným klíčem [Mapy.com](#mapycom-volitelně-zdarma) je pod trasou pěšky a na
kole turistická mapa se značenými trasami a hledání v Objevuj najde i malé vesnice, hrady a rozhledny. Plán jde **exportovat do kalendáře** (.ics, Google Kalendář) a **sdílet odkazem**.

K tomu zůstalo vše z původní verze aplikace: mapa navštívených zemí, přehled všech 197 zemí s cenovou hladinou, nejlepšími
měsíci, průměrnými teplotami a aktuálními varováními MZV ČR, doporučení podle měsíce a 🧳 Moje cesty v záložce Cesty (dřív Plánovač a Cesta). Nově u každé
země i **vstupní podmínky pro občany ČR** (vízum, ESTA a podobné registrace, občanský průkaz, očkování – viz níže).

## Celá cesta krok za krokem

1. **Let** – v hledání klikneš u letu na *Naplánovat celou cestu*. Let ukáže i přestupy a štítek ceny s odkazem
   *Je to dobrá cena?*. Pod cenou letenek (i v řádku *Letenky* ve Shrnutí) je i její stáří – *hledáno 3. 10. 14:12
   (před 8 dny)* podle času výsledků hledání (u letu z průběžných výsledků podle toho, kdy přišly). Na letsi.cz
   (čistý režim) je cena orientační z mezipaměti Aviasales a živé ověření tam není – pod cenou je místo něj věta
   *Aktuální cenu a volná místa uvidíš až u prodejce.* Jen se zapnutým Kiwi.com (lokálně výchozí stav, na letsi.cz
   `KIWI_ENABLED=0`) přibude tlačítko *Ověřit živou cenu*: dotáže se Kiwi.com na přesnou cenu a nabídne i jiné
   aerolinky na stejný termín (low-cost i klasické, přestupy, kombinace). Stáří ceny se pak po *Použít* u živé nabídky
   počítá od té chvíle a u nezakoupeného letu, který ještě neodletěl, s cenou starší než den přibude *↻ Ověř cenu*
   (totéž ruční ověření – samo se nic neověřuje a cena letu se nepřepíše).
   U blízkého cíle můžeš místo letu zvolit *🚆 Pojedu vlakem / busem* (viz [Vlak nebo bus místo letadla](#vlak-nebo-bus-místo-letadla)).
2. **Trasa** – celý pobyt na jednom místě, nebo trasa přes 2–4 zajímavá města: Letsi je navrhne v okolí (autem nebo
   veřejnou dopravou) a rozdělí noci; místa přidáš, odebereš nebo přesuneš a noci upravíš. U každého přejezdu je
   vzdálenost a čas **autem podle skutečné trasy** (s provozem, zácpami ve velkých městech a hraniční kontrolou)
   i **veřejnou dopravou** – vlakem jen tam, kde se mezi městy vlakem jezdí, jinde *autobusem / minibusem* – a přechod
   hranice s odkazem na vstupní podmínky (viz [Přejezdy mezi místy](#přejezdy-mezi-místy)). Trasa začíná u letiště
   příletu (u vlaku/busu ve městě příjezdu) a končí u letiště odletu, i jiného (open-jaw); cesta z posledního místa
   na letiště nebo zpět k vlaku/busu je v časové ose. Ubytování a program pak vybíráš pro každé místo zvlášť – nebo jedním klepnutím **✨ Vyber za mě** (hotel s nejlepším poměrem ceny a hodnocení v každém místě – blízko centra: do 3 km od
   středu, není-li žádný, do 8 km; hotely z okolí do 10 km od nejbližšího; volno se u něj ověří
   stejně jako u ručního Vybrat – vyprodaný se přeskočí a vezme se další, nejvýš 3 ověření na místo).
3. **Ubytování** – nabídky na tvoje data seřazené podle **nejlepšího poměru cena / hodnocení** (hodnocení je očištěné
   o malý počet recenzí, takže 10/10 ze 2 recenzí nepřebije 8,9 z 2 000). Přepneš na nejlevnější, nejlépe hodnocené
   nebo nejblíž centru, filtruješ 7+/8+/9+, typ a max. cenu za noc. U každého místa trasy (i přidaného ručně) jsou
   navíc odkazy na partnery: **Booking.com** (dvakrát – hodnocení 8+ od nejlevnějšího a nejlepší poměr), **Airbnb**,
   **Trip.com**, **Hotels.com**, **Kayak**, **Google Hotels**, **Agoda** a **Hostelworld** předvyplněné na místo, tvoje
   data a počet hostů. U Trip.com, Agody a Hostelworldu k tomu server jednou dohledá jejich vlastní ID místa (v mezipaměti
   30 dní); kde ho partner nemá, zůstane odkaz bez něj – Trip.com vyplní místo a data do formuláře (označeno „potvrď
   Hledat“), Agoda otevře úvodní stránku, Hostelworld stránku města (data zadáš na webu – označeno „zadej data“); místo,
   kde Hostelworld hostely nemá (stránka města chybí nebo hlásí „0 Hostels“ – Lagos, Porto-Novo, Mikulov), dostane
   stránku země s poznámkou „v místě hostely nemá – zkus jinde v zemi“ a až na konci seznamu. Kayak se otevře česky
   a v Kč (cz.kayak.com). Ceny a hodnocení hotelů dává bez klíče **TripAdvisor přes Xotelo** (orientační ceny
   u Booking.com, Agody, Trip.com… – viz [Ceny hotelů](#ceny-hotelů)), s ostrým klíčem **LiteAPI** a white-labelem
   to LiteAPI; bez obou (`XOTELO=off`, čistý režim) jsou odkazy na partnery nahoře a rozbalené (cena na tvoje dny
   na jedno klepnutí), pod nimi ubytování v místě z OpenStreetMap bez ceny s odkazem na Booking.com s termínem a cenu
   zapíšeš ručně.
4. **Auto** (nepovinné) – vyzvednutí na letišti 45 min po příletu, vrácení 2 h před odletem, předvyplněné srovnávače.
5. **Program** – místa k vidění kolem ubytování rozdělená do dnů podle polohy (den příletu a odletu je kratší),
   každý den jako pěší trasa s odkazem do Google Map; volíš zájmy a tempo, místa můžeš vyřadit nebo přidat. Je-li hotel
   dál než 3 km od středu místa (Avignon → hotel v Sorgues), program začíná v centru s poznámkou „🏨 Ubytování je ~8 km
   od centra…“, ne kolem hotelu. Ze stejně dlouhých dnů dostane nejdřív ten s nejvýznamnějším místem (Papežský palác
   první celý den, ne poslední).
6. **Shrnutí** – cena celkem a na osobu, co zarezervovat a v jakém pořadí, **🛂 Před cestou** (doklady, registrace
   nebo vízum, očkování pro každou zemi cesty), časová osa, odkaz na sdílení; cesta se do Mých cest ukládá sama.

### Je to umělá inteligence?

Ne. Ceny letenek jsou **skutečná data z API**, ne odhad umělé inteligence: na letsi.cz (čistý režim) orientační ceny
z mezipaměti Aviasales (Travelpayouts) – co jiní cestující našli zhruba za posledních 48 h, před nákupem je ověř
u prodejce. Dotazy přímo na Ryanair, Wizz Air a Kiwi.com jsou v kódu, ale v čistém režimu vypnuté. Kombinace letů,
pořadí hotelů i program dnů počítají **deterministické algoritmy** (optimalizátor kombinací, bayesovské hodnocení,
shlukování míst k-means + trasa nejbližší soused / 2-opt). Místa k vidění a jejich popisy jsou z Wikidat a Wikipedie.
Stejný dotaz nad stejnými daty tedy dá stejný výsledek a nic si nevymýšlí.

## 🔎 Co tam je – náhled cíle

Nejlevnější lety často vedou do měst, která neznáš (Trapani, Kutaisi, Řešov, Tirana, Memmingen). **🔎 Co tam je**
v hlavičce každé karty cíle (i v rozbaleném řádku *Kamkoliv*) a malé **ⓘ** u názvu na kartě radaru otevře náhled – na
telefonu list zespodu, na počítači okno. Hned ukáže zemi s vlajkou, vstupní podmínky, cenovou hladinu, cestu z letiště
do města z výsledku (*Z letiště WAW do Varšavy 4,40 zł (~20 Kč) · 30 min*; při návratu z jiného letiště i cestu z města
na něj – *Zpět na letiště WMI*, pod tím *vlak KM + autobus KM*), počasí (do 15 dní předpověď na dny cesty,
jinak dlouhodobý průměr měsíce) a u blízkých cílů vlak/bus. Pak dočte **Co vidět**: 6 nejvýznamnějších míst ve městě
s fotkou, druhem a jednou větou z Wikipedie (napřed místa s fotkou) a kolik dalších míst a výletů najdeš v Objevuj.
Místa hledá kolem města, kam vede cesta z letiště započtená v ceně (*Memmingen (Mnichov)* → Mnichov, *Mallorca* →
Palma; u odhadu cesty dohledá střed města jako průvodce cestou), a to stejným dotazem jako Objevuj (`/api/poi`, okruh
10 km i s výlety) – **🗺️ Naplánovat víkend v Objevuj** (víkend = nejvýš 4 dny přes sobotu s nedělí nebo od pátku,
jinak *pobyt*, takže st–so ani čt–so víkend nejsou) tak otevře Objevuj na tom městě
s programem od dne příletu na dny cesty a s už načtenými místy, bez druhého pomalého dotazu na Wikidata. Místa se
načítají až po otevření náhledu; když nedorazí do 12 s nebo dotaz selže, náhled napíše *Místa se nepodařilo načíst –
zkus Objevuj* (pozdě doběhlá místa ještě doplní). **Vybrat let a pokračovat** spustí průvodce s nejlepší nabídkou
karty, v radaru **Hledat lety sem** hledá do cíle jako klepnutí na kartu. Náhled zavře ✕, Escape, klepnutí vedle
i Zpět (tlačítko nebo gesto) a nové výsledky hledání, které mezitím dorazí, ho nezavřou.

## 📍 Dnes na cestě

Od 2 dnů před odjezdem do konce uložené cesty začíná **Přehled** kartou s tím, co tě dnes čeká – bez listování celým
plánem a hledání v e-mailu, i bez signálu (vše je v telefonu, žádný dotaz na server ani partnery – jen předpověď
počasí z MET Norway přes server, a ta se uloží):

- **Před odjezdem** „🧳 Za 2 dny odlet · Lisabon“ a řádky po dnech až do dne odjezdu (online check-in, kdy nejpozději
  vyrazit z domu, cesta na letiště, let s časem, dopravcem a číslem, z letiště do města, ubytování) a kolik položek
  „Sbaleno“ zbývá zařídit a sbalit (odkaz do plánu). „Odlet“ jen u cesty s letem, jinak (autem, vlakem, z Objevuj)
  „odjezd“. Výlet z Objevuj bez letu a přespání (pěšky, na kole, vlakem tam a kolem zpět, výlety na den) má v plánovači
  krátký seznam na den venku (boty, voda, pláštěnka…; na kole helma, duše, světla…) místo pasu a adaptéru, bez tlačítek
  *Hledat lety* a *Ubytování* a jednodenní jedno datum (*19. 10.*, ne *19. 10.–19. 10.*).
- **Na cestě** „📍 Dnes na cestě · den 3 z 6 · Lisabon“: dnešní řádky (program s trasou pěšky do Google Map a Mapy.com,
  přejezd, kdy vyrazit z ubytování na letiště, let zpět) a první řádek zítřka; ubytování toho dne s odkazem
  **navigovat** (Google Maps odtud, kde právě jsi – až po příletu a jen do odletu zpět), místní čas a posun proti Praze, odpočet do odletu či odjezdu
  (posledních 24 h, jen u spoje s časem – u „čas ověř“ si karta čas nevymýšlí) a u letu Ryanairu či Wizz Air, do kdy je
  otevřený online check-in („online check-in do zítra 4:25“ – řádek 📲 je jen v den otevření). U trasy přes víc míst je
  to místo, kde ten den spíš, v den přejezdu „Lisabon → **Porto**“. 🚗 Waze u hotelu jen ve dny s půjčeným autem (ne před
  vyzvednutím ani po vrácení – auto vrácené ráno v Lisabonu před vlakem do Porta je v průběhu cesty první řádek dne,
  ne až po příjezdu). **📋 Celý plán →** otevře okno cesty.
- Řádky jsou tytéž jako v časové ose shrnutí průvodce (`Trip.timeline` – karta a shrnutí se nerozejdou); u cesty jen
  z plánovače z jejích letů či vlaku a aktivit dnů, u cesty z průvodce i s aktivitami přidanými v plánovači – a bez
  těch, které jsi v Itineráři smazal nebo přejmenoval (karta ukáže totéž co plán, trasa pěšky jen k tomu, co zbylo).
- „Dnes“ je den v místě, kde cesta právě je – před odletem doma (i v letadle), po přistání v cíli, po návratu zase
  doma (zóny letišť a měst ze spojů, i přes změnu času); spoj bez času přepne až o půlnoci po dni odjezdu. Let zpět
  s přistáním po půlnoci drží kartu do konce dne příletu. Cesta bez časů spojů bere den v telefonu.
- **Víc cest najednou**: přednost má cesta, jejíž spoj právě letí či jede nebo odjíždí do 24 h (ráno odletu i večer
  před dalším odletem); jinak probíhající – cesta se spoji nebo z průvodce před výletem z plánovače či z Objevuj, pak
  naposledy začatá; pak nejbližší odjezd. Cesta, ze které ses už vrátil (let zpět přistál), drží kartu do půlnoci, jen
  když není nic jiného – s nadpisem **🏠 Zpátky doma · Lisabon** a bez místního času v cíli. Ostatní probíhající cesty karta ukáže řádkem **📌 Také dnes** (program dne a odkaz na plán)
  a jejich 🔖 rezervace pod rezervacemi cesty. Poslední let cesty přes víc měst je „zpět“ (🛬, po programu dne), jen
  když končí tam, kde cesta začala (nebo aspoň ve stejné časové zóně) – PRG → FCO → BCN je ✈️ před programem.
- **Náhled před cestou**: ve Shrnutí průvodce pod Průběhem cesty je u věty o kartě tlačítko **Ukázat náhled** (jen
  u vlastní cesty do dne před odjezdem – ne v den odjezdu ani během cesty, u proběhlé, cizí sdílené ani na papíře). Ukáže
  kartu tak, jak bude na Přehledu na začátku 1. dne cesty (o půlnoci v místě odjezdu): tentýž kód jako skutečná karta
  (`nowPreview()` v app.js → `tripNow` / `nowParts` / `nowCard` nad záznamem v Mých cestách – ještě neuloženou nebo
  právě upravenou cestu nejdřív uloží), jen bez předpovědi počasí, bez id karty a s neaktivními tlačítky, čárkovaně
  orámovaná a s popiskem **Náhled**. **Skrýt náhled** ji zase schová.

**🚆 Vlak a bus s časem**: průvodce u přejezdu mezi místy trasy (Lisabon → Porto vlakem) zná jen odhad délky, ne
spoj. V Itineráři plánovače má každý vlak a bus (přejezd vlakem / busem z průvodce, vlak či bus z plánovače) v dni
odjezdu kompaktní pole **Odjezd**, **Nástupiště**, **Vůz / místo** a **Kód jízdenky** – ukládají se hned při změně
(`t.rides`, úsek = den + odkud + kam; u vlaku místo letu je výchozí čas ten z plánu). Karta pak odpočítává jako u letu:
„🚆 Vlak do Porta v 10:42 – za 1 h 20 min · nástupiště 4 · vůz 3, místo 45“ (večer předem „zítra v 10:42“; „do Porta“
jen u jmen s jistou koncovkou, jinak „Porto → Lisabon“) s odkazem **🚉 nádraží** do Google Map (zastávka z plánu, jinak
nádraží ve městě odjezdu). V průběhu cesty „Přejezd Lisabon 10:42 → Porto ~13:32“ (příjezd odhadem – po něm se řádek
ztlumí). Čas, nástupiště a místo jdou i do odkazu na plán a do kalendáře (.ics), **kód jízdenky jen do 💾 zálohy**
(jako 🔖 rezervace). Znovu uložená cesta z průvodce je nechá u vlaků, které trasa pořád má.

**🌤️ Počasí na kartě**: místo, kde dnes jsi (v den přejezdu obě), a zítřejší další místo trasy; večer před odjezdem
cíl na den odjezdu – ikona, max / min °C a pravděpodobnost srážek (MET Norway přes `Weather.forecast`, jeden dotaz
na všechna místa, nejvýš jednou za 2 h). Předpověď se uloží v telefonu (`atlas_nowwx`), takže je vidět i bez signálu –
pak, nebo když je starší než 2 h, s „předpověď z 9:22“. Mimo cestu (a u cesty jen z plánovače bez poloh míst) žádný dotaz.

**Okno cesty během cesty**: dokud cesta probíhá (jako karta – ne po návratu domů), začíná okno v plánovači částí
**📍 Dnes na cestě** s dnešním dnem (vlak, program, přidání aktivity) a 🔖 rezervacemi; doprava, *Hledat lety*,
🛂 Před cestou a celý Itinerář (dnešek v něm jen odkazem nahoru) jsou až pod nimi. Před cestou a po ní obvyklé pořadí.

**🔖 Rezervace**: v okně cesty v plánovači si k cestě zapíšeš až 6 kódů – co (let tam, hotel…), kód (PNR, číslo
potvrzení) a poznámku; Enter v poli „Co“ (a v prázdném kódu) jen přejde na další pole, uloží až s kódem nebo
z poznámky. Karta je ukáže s tlačítkem **Kopírovat**. Kódy zůstanou **jen v tomto zařízení** a v **💾 záloze**
(obnova je k cestě doplní, nic nesmaže) – do odkazů na cestu a plán (`#trip=`, `#plan=`) ani do kalendáře (.ics) nejdou.

**Zkratka „Na cestě“**: nainstalovaná aplikace má v nabídce ikony (dlouhý stisk na Androidu, pravé tlačítko na počítači)
vedle *Lety* a *Moje cesty* (`/#planner`) i **Na cestě** (`/#now`) – otevře Přehled rovnou s kartou; když žádná cesta neprobíhá, řekne
to a ukáže nejbližší naplánovanou.

## Vstupní podmínky pro občany ČR

U všech 197 zemí Letsi ukazuje, co je potřeba k cestě s českým pasem nebo občankou (turistická cesta):

- **Karta země** má malý štítek: 🪪 stačí OP · bez víza · 🛂 ESTA / eTA / ETA (registrace předem) · 🛂 e-vízum ·
  🛂 vízum na hranici · 📄 vízum předem. Seznam zemí jde filtrovat (*Vstup: stačí OP / bez víza a registrace*) a ukazuje se po
  stránkách (na telefonu 24 zemí, pak *Zobrazit další země*).
- **Detail země** (🛂 Vstup pro občany ČR): režim srozumitelně česky, max. délka pobytu, jestli stačí OP, požadovaná
  platnost pasu, název a cena registrace / e-víza v € i Kč s odkazem **jen na oficiální web** (žádní zprostředkovatelé),
  povinná a doporučená očkování, poznámky a odkaz na zdroj.
- **Výsledky letů**: štítek jen tam, kde je něco potřeba vyřídit (např. „🛂 ESTA 36 €“, podrobnosti v bublině).
  U cesty přes víc měst je štítek u letu do země a – když další let odlétá z jiné země (tam do Turecka, zpět
  z Egypta) – i u letu z ní.
  Když spoj **přestupuje v USA nebo Kanadě**, upozorní „✈︎ přestup v USA – i tranzit vyžaduje ESTA“; při přestupu
  **ve Velké Británii** „s pasovou kontrolou nutná ETA“ (podle MZV stačí bez ETA jen tranzit bez opuštění tranzitního
  prostoru – u samostatných letenek se ale obvykle prochází kontrolou). Země přestupu se bere z databáze letišť
  (Portoriko a další území USA platí jako USA); jiné země takové pravidlo v datech nemají.
- **Průvodce cestou a plánovač**: seznam 🛂 Před cestou pro každou zemi cesty (i cesty přes víc měst nebo míst)
  a pro země, kde jen přestupuješ a registrace platí i pro tranzit („jen přestup“) – doklady s datem, do kdy musí
  pas platit (počítáno od návratu, např. „pas platný aspoň do 14. 6. 2027“; když zdroj lhůtu jen doporučuje, píše
  „doporučená platnost“, a u „po dobu pobytu“ datum nepočítá), registrace či vízum s odkazem a předstihem, očkování.
  Poplatky (ESTA atd. × počet cestujících, i za přestup v USA) jsou ve shrnutí jako zvláštní řádek pod součtem
  („Celkem i se vstupními poplatky“). Export do kalendáře (.ics) přidá připomínku „🛂 Vyřídit ESTA (USA)“ 14 dní
  před odletem (u víza 30 dní, déle, když data uvádějí delší vyřízení). Sdílené odkazy nesou jen kódy zemí
  (a zemí přestupu), podmínky se dopočítají z dat.
- **📝 Povinné online formuláře k příletu** (i bez víza): příletové karty, celní a podobné formuláře, které je
  potřeba vyplnit online předem (a zdarma) – Thajsko TDAC, Filipíny eTravel, Malajsie MDAC,
  Singapur SG Arrival Card, Jižní Korea e-Arrival Card, Tchaj-wan TWAC, Indonésie All Indonesia, Kambodža e-Arrival,
  Maledivy IMUGA, Indie e-Arrival Card, Brunej E-Arrival Card, Nový Zéland NZTD, Papua Nová Guinea PNGDAC, Nigérie
  Landing Card, Mauricius All in One Travel Form, Jihoafrická republika SARS Traveller Declaration, Barbados,
  Dominika, Trinidad a Tobago a v Kosovu registrace cizinců do 3 dnů po příjezdu. U letu bez víza štítek
  „📝 TDAC předem“ (u země s vízem jen v bublině – druhý štítek by se na telefon nevešel; klepnutí na štítek 📝, 🛂
  nebo ✈︎ ETA při přestupu otevře zemi u vstupních podmínek – na telefonu bublina není), v detailu země a v Před
  cestou zvýrazněný řádek s odkazem jen na oficiální web a kdy formulář vyplnit (*nejdříve 72 h před příletem*),
  v *Co zařídit* důležitý úkol, v seznamu věcí „Potvrzení: TDAC (QR kód v mobilu)“ a v kalendáři připomínka 2 dny
  před odletem (u 24h okna v den odletu). Ověřeno 10/2026 na oficiálních webech a v oznámeních úřadů; vynechané, kde
  povinnost nebo oficiální web nešlo ověřit (Antigua, Belize, Jamajka, Grenada, Svatá Lucie, Guatemala, Honduras…).
- **Neověřené záznamy** (3 země) mají u štítku „?“ a v detailu i seznamu upozornění, ať je bereš jen orientačně.
- **Dočasné režimy** (Jižní Korea bez K-ETA, Bělorusko a Mongolsko bez víza – zatím do 31. 12. 2026; Vietnam bez víza
  do 14. 8. 2028): když cesta
  vychází později, ukáže let štítek „⏳ ověř vstup“ a seznam Před cestou upozornění.

**Zdroj a stav:** MZV ČR – Informace pro cestovatele (Encyklopedie států, „Víza a vstupní režim“), u registrací
a e-víz oficiální weby cílových zemí, u očkování seznamy WHO a CDC; ověřeno **10/2026** (194 ze 197 zemí přímo na
oficiální stránce, neověřené jsou označené). **Je to informativní přehled** – pravidla se mění a Letsi za ně neručí;
před cestou si podmínky vždy ověř na [webu MZV ČR](https://www.mzv.gov.cz/jnp/cz/cestujeme/index.html) a u úřadů
cílové země.

**Aktualizace dat:** nahraď `data/entry.json` (stejná pole: `iso2`, `visa` = `none | eu | eta | evisa | voa | visa`,
`idCard`, `maxStayDays`, `etaName`, `etaCostEur`, `etaUrl`, volitelně `transitEta` (`true` = registrace i pro
letištní tranzit, `"landside"` = jen při přestupu s pasovou kontrolou), `passportValidity`,
`vaccinesRequired`, `vaccinesRecommended`, `notes`, volitelně `validUntil` (do kdy dočasný režim platí, YYYY-MM-DD)
a `arrivalForm` (povinný online formulář: `name`, volitelně `full`, `url` jen oficiální https web, `hours` = nejdříve
kolik hodin před příletem, `fromDeparture: true` = před odletem, `afterDays` = do kolika dnů po příjezdu, `free`),
`source`, `verified`; nahoře `checked` = měsíc ověření) a spusť
`npm test`. Test `test/entry.test.js` zkontroluje, že jsou všechny země z `data/countries.json`, hodnoty, https odkazy,
délku poznámek, žádné HTML a že odkazy na registrace nevedou na zprostředkovatele (nový nevládní web je potřeba
ručně ověřit a doplnit do seznamu v testu). Prohlížeč si soubor načítá zvlášť (`/data/entry.json`, gzip, cache 1 h)
až po startu, takže nezdržuje první vykreslení.

## Před cestou: co zařídit a co sbalit

Ve shrnutí průvodce cestou je pod „🛂 Před cestou“ karta **🧭 Co zařídit a co sbalit** – praktický checklist
a seznam věcí na míru cestě (země, termín, doprava, zavazadla z hledání, auto, program):

- **🛡️ Cestovní pojištění** – vždy (MZV: bez pojištění léčebných výloh nedoporučuje vůbec vycestovat). Mimo EU, EHP,
  Švýcarsko a Velkou Británii s důrazem: ošetření se platí na místě a česká zdravotní pojišťovna proplatí jen
  neodkladnou péči, nejvýš do výše českých cen; pojištění kryje i převoz domů a asistenční službu. V EU kvůli
  spoluúčasti, převozu a asistenci, které EHIC nekryje. Když vstupní podmínky pojištění vyžadují (Bělorusko
  min. 10 000 EUR, Gruzie, Tanzanie, Kuba, Rusko, Chile…), ukáže příslušnou větu z dat „🛂 Před cestou“; u turistiky
  a hor připomene ověřit krytí sportovních úrazů. Žádné odkazy na pojišťovny.
- **💳 EHIC** (Evropský průkaz zdravotního pojištění) – země EU, EHP, Švýcarsko a Velká Británie: lékařsky nezbytná
  péče za stejných podmínek jako místní (se spoluúčastí), nekryje převoz domů a cestovní pojištění nenahrazuje.
  Smluvní státy jen nutná a neodkladná péče: Srbsko a Černá Hora (s EHIC na pobočku místního fondu, formulář INO-1),
  Severní Makedonie (EHIC přímo u lékaře), Turecko, Albánie a Tunisko (formulář CZ/TR 111, CZ/AL 111, CZ/TN 111 od
  pojišťovny), Bosna a Hercegovina (doklad ověř u pojišťovny).
- **📝 Povinný online formulář k příletu** (TDAC, eTravel, MDAC…; viz Vstupní podmínky) – důležitý úkol hned za
  pojištěním: co vyplnit, kdy (*nejdříve 72 h před příletem*), že je zdarma a jen na oficiálním webu (placené weby jsou
  zprostředkovatelé); u víc zemí jeden úkol se všemi formuláři. Země jen přestupu ne.
- **📝 DROZD** – dobrovolná registrace u MZV pro cesty mimo EU/Schengen a do zemí s bezpečností ≤ 3 (hodnota
  `safety` z `data/countries.json`); u bezpečnosti 1–2 jako důležité s odkazem na upozornění MZV. Text uvádí, k čemu
  registrace je (varování e-mailem/SMS, pomoc při mimořádné události, výmaz 30 dní po návratu, i v aplikaci Portál
  občana) a nouzovou linku MZV +420 222 420 222.
- **🚗 Řidičský průkaz** – jen když cesta počítá s autem na místě (vybrané auto, nebo trasa autem přes víc míst).
  V EU a EHP stačí český ŘP; jinde podle tabulky níže (MŘP = mezinárodní řidičský průkaz, vzor 1949 podle Ženevské,
  vzor 1968 podle Vídeňské úmluvy). Když země v tabulce není, napíše „neověřeno – ověř na webu MZV (Doklady)“ a podle
  seznamů OSN doplní, které úmluvě je země stranou (tedy jaký vzor MŘP by měla uznávat), nebo že není stranou žádné.
  Z dokladů spočítá, jaký vzor vyřídit (USA + Vietnam = oba vzory, dva průkazy) a jak: obecní úřad obce s rozšířenou
  působností, na počkání, 200 Kč, řidičák, doklad totožnosti a fotka 3,5 × 4,5 cm; vzor 1949 platí 1 rok, 1968 3 roky.
- **🔌 Zásuvky a napětí** pro 195 zemí: typy zásuvek, napětí a frekvence a jestli pasují české zástrčky (typ E/F),
  jen ploché dvoukolíkové „europlug“ (typ C), nebo je potřeba adaptér (USA a Japonsko = jeden adaptér A/B);
  u 100–127 V upozornění, že fungují jen spotřebiče se štítkem 100–240 V.
- **💶 Měna** – česky podle kódu měny země (Intl). Jestli se dá platit kartou, Letsi neuvádí – na to není spolehlivý
  souhrnný zdroj.
- **💉 Očkování** – připomene poradit se s lékařem, když vstupní podmínky uvádějí povinná nebo doporučená očkování.
- **🎒 Co sbalit** – skupiny *Doklady a peníze*, *Zdraví a hygiena*, *Oblečení*, *Na výlety, pláž a hory*,
  *Elektronika*. Podle **podnebí v měsících cesty** u každého místa trasy (meteostanice u letiště, jinak NASA POWER; průměrná denní maxima a minima,
  srážky: horko → lehké oblečení, pokrývka hlavy, opalovací krém; chlad a mráz → bunda, čepice, termoprádlo; období
  dešťů → nepromokavá bunda, jinak deštník; v mrazu bez deštníku), **délky cesty** (prádlo nejvýš na 7 dní, déle
  praní), **dopravy a zavazadel** z hledání (jen pod sedadlo / kabinový kufr / kufr k odbavení: tekutiny do 100 ml,
  powerbanka jen do kabiny; s malým zavazadlem na delší cestu „bal na vrstvy“ jen v chladu, při velkém rozdílu dne
  a noci, na horách nebo na sněhu – ve stálém horku ne; vlak/bus jízdenky), **dokladů** (občanský průkaz, nebo pas
  s datem platnosti; potvrzení ESTA, eTA, e-víza), **zdraví** (repelent a antimalarika jen podle doporučených očkování
  a v teple, očkovací průkaz u žluté zimnice), **auta** (řidičák, MŘP), **dětí** z hledání letů (vlastní doklad pro
  dítě – zápis v pasu rodiče neplatí; EHIC pro každého; skupina *Pro děti*: k autu dětská autosedačka – v EU povinná
  do 135–150 cm podle země, směrnice 2003/20/ES –, zábava na cestu, u miminka plenky a výživa, kterou smíš vzít na
  palubu i nad 100 ml) a **aktivit**: 🏖️ pláž, 🥾 turistika, 🏙️ města,
  ⛷️ sníh – výchozí výběr podle programu (kategorie míst), štítků země a podnebí, přepíná se čipy; u kostelů a chrámů
  v programu oblečení zakrývající ramena a kolena.
- **Vlastní položky** – pole „Přidat vlastní položku…“ pod seznamem věcí. Položky (nejvýš 30 po 80 znacích, bez HTML)
  jsou součástí cesty (`pretrip.custom`), dají se smazat (✕) a tisknou se se seznamem.
- **Odškrtávání** se ukládá v prohlížeči, pro každou cestu zvlášť (`localStorage` `atlas_pretrip_v1`, posledních
  30 cest; zakázané úložiště nevadí). Sdílený odkaz `#trip=` nese zvolené aktivity, vlastní položky i odškrtnutí
  (`pretrip.acts`, `pretrip.custom`, `pretrip.done`); po otevření se odškrtnutí uloží k nové cestě příjemce (jeho
  ostatní cesty zůstanou beze změny). Z odkazu projdou jen známé aktivity, pročištěné položky a id ve známém tvaru
  (nejvýš 200); starší odkazy bez těchto polí fungují dál. **💾 Uložit do plánovače** převezme úkoly a věci (i
  s odškrtnutím a vlastními položkami) do seznamu „Sbaleno“ místo obecného seznamu – a tím i do sdíleného plánu
  `#plan=`: odškrtnutí nese volitelné pole `done` (bitová maska šestnáctkově, 80 položek = nejvýš 20 znaků); verze
  formátu zůstává 1 a starší odkazy fungují dál (vše neodškrtnuté).
- **🖨️ Vytisknout** vytiskne jen tuto kartu (seznam věcí ve dvou sloupcích se zaškrtávátky); tisk celé stránky skryje
  navigaci a tlačítka.
- **📅 Do kalendáře** (.ics) přidá připomínky „🛡️ Sjednat cestovní pojištění“ (14 dní před odjezdem), „🚘 Vyřídit
  mezinárodní řidičský průkaz“ (21 dní, jen když je nutný) a „📝 Registrace v systému DROZD“ (3 dny, když se
  doporučuje); připomínka, která by vyšla do minulosti, se posune na dnešek.

**Řidičský průkaz podle MZV (stránky zemí „Doklady“ a „Specifika“, 71 zemí):**

| Co platí | Země |
| --- | --- |
| stačí český ŘP | EU a EHP, Švýcarsko, Velká Británie (do 12 měsíců, gov.uk), Argentina, Bělorusko, Bosna a Hercegovina, Grónsko, Izrael, Kosovo, Maroko, Mauricius, Monako, Omán, Paraguay |
| MŘP doporučen | vzor 1949: Alžírsko, Dominikánská republika, Guatemala, Chile, Jamajka, Kanada, Venezuela · vzor 1968: Arménie, Saúdská Arábie, Turkmenistán · kterýkoli: Albánie, Černá Hora, Thajsko (MZV: motorku bez MŘP nepůjčovat), Zimbabwe · vzor neuveden: Bolívie, Jemen |
| nutný MŘP (s českým ŘP) | vzor 1949: Bangladéš, Botswana, **Japonsko** (vzor 1968 neplatí), Jižní Korea, Jordánsko, Lesotho, Libanon, Madagaskar, Malawi, Namibie, Singapur, **USA** (jen vzor 1949) · vzor 1968: Brazílie, Írán, Katar, Kuvajt, Maledivy, Nepál, Tádžikistán, Uruguay, **Vietnam** · kterýkoli: Bahrajn, **Egypt**, Jihoafrická republika, **SAE**, Uzbekistán · vzor neuveden: Angola, Eswatini, Kolumbie, **Mexiko** (půjčovny), Mosambik, Zambie |
| český ŘP s úředním překladem, nebo MŘP | Austrálie, Nový Zéland (vzor 1949), Gruzie, Kyrgyzstán, Kazachstán |
| nutné místní povolení | Čína, Etiopie, Kambodža (český ani MŘP neplatí), Srí Lanka (MŘP 1949 + „Recognition Permit“), Grenada (dočasné povolení na základě MŘP) |
| neověřeno → „ověř“ | ostatní, mj. Turecko, Indonésie, Indie, Peru, Srbsko, Ukrajina, Tunisko (s nápovědou podle úmluv OSN) |

**Zdroje a stav (ověřeno 10/2026):**

- DROZD: [drozd.mzv.gov.cz](https://drozd.mzv.gov.cz/) a [MZV – DROZD](https://mzv.gov.cz/jnp/cz/cestujeme/drozd/index.html);
  pojištění, kopie dokladů, léky, kontaktní osoba a nouzová linka: [MZV – Desatero na cesty](https://mzv.gov.cz/jnp/cz/cestujeme/uzitecne_informace_pri_cestach/desatero_na_cesty.html)
  (aktualizováno 9. 10. 2025); [MZV – upozornění na cesty](https://mzv.gov.cz/jnp/cz/cestujeme/aktualni_doporuceni_a_varovani/index.html).
- EHIC a smluvní státy: Kancelář zdravotního pojištění – [Pobyt mimo ČR (turisté)](https://kancelarzp.cz/pobyt-mimo-cr-turiste-studenti/),
  [Na jakou péči mám nárok](https://kancelarzp.cz/zdr-pojisteni-a-pece-v-eu-a-smluvnich-statech/na-jakou-peci-mam-narok/),
  [Cestovní pojištění](https://kancelarzp.cz/zdr-pojisteni-a-pece-v-eu-a-smluvnich-statech/cestovni-pojisteni/) a
  [podmínky v jednotlivých státech](https://www.kancelarzp.cz/app/); [VZP – Evropský průkaz zdravotního pojištění](https://www.vzp.cz/pojistenci/cestovani-a-pobyt-v-zahranici/evropsky-prukaz-zdravotniho-pojisteni);
  [MZd – nárok na péči v zahraničí](https://mzd.gov.cz/narok-na-cerpani-zdravotnich-sluzeb-ceskymi-pojistenci-v-zahranici/).
- Mezinárodní řidičský průkaz: [Portál veřejné správy – Vydání MŘP](https://portal.gov.cz/sluzby-vs/vydani-mezinarodniho-ridicskeho-prukazu-S94)
  (vzory, platnost, poplatek, kde); požadavky jednotlivých zemí ze stránek MZV *Encyklopedie států → Cestování →
  Doklady / Specifika* (odkaz u každé země v kartě); Velká Británie [gov.uk](https://www.gov.uk/driving-nongb-licence);
  smluvní strany úmluv: OSN – [Ženevská úmluva 1949](https://treaties.un.org/Pages/ViewDetailsV.aspx?src=TREATY&mtdsg_no=XI-B-1&chapter=11&lang=en)
  a [Vídeňská úmluva 1968](https://treaties.un.org/Pages/ViewDetailsIII.aspx?src=TREATY&mtdsg_no=XI-B-19&chapter=11&Temp=mtdsg3&clang=_en)
  (jen ratifikace nebo přístup, pouhý podpis se nepočítá).
- Zásuvky a napětí: [Mains electricity by country](https://en.wikipedia.org/wiki/Mains_electricity_by_country)
  (Wikipedie, CC BY-SA 4.0; vychází z přehledu IEC World Plugs, který IEC mezitím ze svého webu stáhla); u 29 zemí,
  kde napětí nebo zásuvky zmiňuje MZV (např. Japonsko 100 V, USA 110–120 V, Keňa a Tanzanie britský typ), porovnáno
  s texty MZV – sedí kromě Ekvádoru (MZV píše 220 V, ponecháno 120 V). Jižní Súdán a Marshallovy ostrovy v přehledu
  nejsou („ověř“).
- Podnebí: `data/climate.json` (meteostanice u letišť, jinak NASA POWER – viz níže), vstupní podmínky a očkování: `data/entry.json`.

**Je to informativní přehled** – pravidla se mění, Letsi za ně neručí; karta vždy odkazuje na oficiální zdroj.
**Aktualizace dat:** `public/data/pretrip.json` (statický soubor, prohlížeč ho načte až u shrnutí): `checked`,
`sources`, `phones`, `health.ehic` (země EHIC), `health.contract` (smluvní státy: text), `eea`, `driving`
(`n` = `ok | rec | req | transl | local`, volitelně `f` = `1949 | 1968 | any`, `t` = poznámka, `s` = zdroj),
`conv` (strany úmluv: `1949 | 1968 | both`), `plugs` (`t` typy, volitelně `m` hlavní typ pro adaptér, `v` napětí,
`hz`). `npm test` (`test/pretrip.test.js`) zkontroluje kódy zemí, hodnoty, https zdroje (u řidičáků jen MZV nebo
gov.uk), že v textech není HTML, a pravidla (Japonsko + auto → MŘP 1949, Itálie → stačí český ŘP, Bělorusko →
pojištění jako podmínka vstupu, EU → EHIC, mimo EU → DROZD, zima → teplé oblečení, pláž v horku → plavky a opalovací
krém…).

## V čem je lepší než Skyscanner

| | Letsi |
|---|---|
| **Lišta podle tebe (telefon)** | Dole je *Přehled* a 3 sekce, které otevíráš nejčastěji (bez historie Lety, Cesta, Objevuj; Svět, Plánovač a Doporučení se do lišty dostanou, když je používáš víc). Pořadí se počítá jen při spuštění, takže se lišta pod rukou nemění, a má pořád 5 míst – nerozjede se ani na úzkém telefonu. Zbytek je pod *⋯ Další* jako dlaždice s popisem, pod nimi 📲 Přenést do jiného zařízení, Přenos a záloha, Světlý/Tmavý režim a Přidat na plochu (dřív menu ☰ nahoře). |
| **Výsledky na telefonu** | U hledání do konkrétního cíle je nejlevnější kombinace rozbalená celá, ostatní jsou krátké řádky (termín, noci, letiště, cena, 🔥/💚) – klepnutí rozbalí celou kartu s koupí a *Naplánovat celou cestu*. Když chybí *Odkud* (nový uživatel napíše jen „Barcelona v listopadu“), pole se zvýrazní s nápovědou a po výběru místa hledání proběhne samo. |
| **Odlet odkudkoliv** | Zadáš město, obec, zemi nebo polohu → prohledá *všechna* letiště v okruhu (např. z Jihlavy PED, BRQ, PRG, VIE, BTS, LNZ…). Letiště lze ručně vyřadit. |
| **Cena včetně cesty na letiště** | Ke každé letence přičte odhad cesty na letiště a zpět – 🚌 veřejnou dopravou (vlak/bus do města letiště za běžnou cenu + MHD na letiště; kde cestu znáš líp, 🏠 vlastní cena), nebo 🚗 autem (nafta, benzín nebo nabíjení elektroauta za aktuální ceny, parkování podle délky cesty, dálniční známky). Let z Vídně za 600 Kč tak férově porovná s letem z Brna za 900 Kč. Viz [Doprava na letiště](#doprava-na-letiště). |
| **Kamkoliv z více letišť** | Jedno hledání = všechny destinace ze všech letišť v okolí, seskupené podle města (Londýn = STN + LTN + LGW…). |
| **🆕 Jen nové země** | Když máš na mapě navštívených zemí označené aspoň 3 země, dostanou cíle v zemích, kde jsi ještě nebyl, štítek 🆕 (ve výsledcích „kamkoliv“ i na kartách radaru) a ve výsledcích je přepínač *🆕 jen nové země*, který jedním klepnutím schová země, kde už jsi byl. Platí do dalšího hledání (jako *🔥 jen výhodné*), přepínač se ukáže, jen když by opravdu něco schoval. |
| **⭐ Moje cíle a 🙈 Nezajímá mě** | Města, která tě každý týden otravují nahoře (Eindhoven, Memmingen, Charleroi…), a ta, kam opravdu chceš (Porto, Tbilisi…). Tlačítko **⋯** na kartě radaru, v řádku *Kamkoliv* i na kartě cíle nabídne *⭐ Chci tam* a *🙈 Nezajímá mě* (klepnutím, i na telefonu). 🙈 město zmizí z radaru a na jeho místo se posune další karta (hláška má *↩ Vrátit*, kdyby to byl omyl) – radar si z hledání drží 20 nejlevnějších cílů mimo 🙈 a ukazuje 12, takže se nic znovu nehledá (starší uložený radar má do obnovení o kartu méně); 🙈 cíle si nechá na jejich místě, takže město vrácené z 🙈 se hned zase ukáže, a značky *nové* a *↓* porovnává jen s kartami, které minule ukazoval; v *Kamkoliv* a hledání do země či světadílu se schová za čip *🙈 skryto 3 · ukázat*. Hledání přímo do města ho ukáže vždy. ⭐ města mají štítek ⭐ a ve výsledcích přepínač *⭐ jen moje cíle*. Na Přehledu je pod radarem pruh **⭐ Moje cíle**: u každého města nejlevnější zpáteční letenka, kterou Letsi v tomhle zařízení už vidělo (paměť cen z *Je to dobrá cena?* – jen letenka, i kombinace dvou aerolinek z *Kamkoliv*, takže nikdy dražší než na kartě radaru; odlet od tohoto měsíce, např. *letenka od 1 890 Kč · z VIE · listopad · před 3 dny*, jinak *zatím neviděno*; telefon a počítač mají každý svou paměť). Klepnutí na město hledá sem, **🔎 Hledat moje cíle** jedno hledání do prvních 5 (víc pole Kam nepojme) v termínech a pro počet lidí radaru; totéž je v *Rychlém hledání*. Samo Letsi kvůli seznamům nic nehledá. Každý seznam pojme 30 měst, město může být jen v jednom; *Upravit →* je ukáže, přesune mezi seznamy, odebere a ⬆ posune město mezi prvních 5. Seznamy jsou jen v zařízení a v 💾 záloze, do sdílených odkazů nejdou. |
| **📌 Odložené nabídky** | Nabídky z různých hledání si odložíš a porovnáš vedle sebe – bez screenshotů a bez nového hledání. **📌 Odložit** je na konci řádku *Ověřit:* u každé nabídky a v nabídce **⋯** u řádku *Kamkoliv*, karty cíle i karty radaru (nejvýš 12 nabídek). Nad výsledky a na Přehledu je *📌 Odložené (3)* → **Porovnat**: na telefonu karty vedle sebe (posouváš prstem), na počítači v mřížce – cena na osobu i celkem s rozpisem (letenky, zavazadla, cesta na letiště, z letiště do města), úroveň ceny, termín, noci a dny dovolené, časy, přestupy, aerolinky a kdy cena byla (*ceny z 14:32 (před 3 h)*, starší než 24 h varovně). Když jsou nabídky spočítané pro jiný počet lidí, zavazadla nebo dopravu na letiště, okno to řekne. *Naplánovat celou cestu* otevře průvodce cestou stejně jako ve výsledcích (i s časem ceny), *Koupit* vede k prodejci. **⚡ Ověřit ceny** ověří přes Kiwi.com nejvýš 3 nejstarší ceny (stejné ověření i limit jako *⚡ Ověřit cenu živě*; Kiwi.com prodává i letenky Ryanairu a Wizz Air, často dráž – přesnou cenu ukáže rezervace). **📤 Poslat k výběru** pošle seznam jako text (sdílení telefonu – WhatsApp, e-mail…, jinak do schránky) s cenami, termíny a odkazem; druhý nic instalovat nemusí a na server se nic neukládá. Najde-li pozdější hledání se stejným nastavením stejnou nabídku, převezme její novou cenu, úroveň ceny i čas (*↑ o 210 Kč od odložení*); nabídka odložená z průběžných výsledků se doplní z konečného výsledku téhož hledání. Z karty radaru se odloží jen to, co karta zná (cena celkem, trasa, termín, odkaz) – *🔎 Najít tento termín* ji dohledá celou. Nabídky s odletem v minulosti zmizí samy, cesty přes víc měst se neodkládají. Odložené nabídky jsou jen v zařízení a v 💾 záloze. |
| **Dálkové lety** | Cílem může být i světadíl (Asie, Afrika, Blízký východ, Amerika, Oceánie). Do vzdálených zemí se hledá i z velkých přestupních letišť v okolí (Vídeň, Mnichov, Berlín…) – cena cesty na ně je započtená. |
| **Kombinace, které jinde nenajdeš** | Tam s Ryanairem, zpět s Wizz Air. Odlet z Vídně, návrat do Bratislavy. Přílet do Bergama, odlet z Malpensy. Optimalizátor skládá i takové cesty – u konkrétního cíle i v *Kamkoliv*, tam z letů tam a zpět, které hledání už stáhlo (bez dotazů navíc). Ve výpisu mají štítek *🔀 2 aerolinky* nebo *↩ návrat do BTS* (v řádku cíle hned za letišti *🔀* a *↩ BTS*, na kartě radaru *VIE → STN ↩ LTN → BTS*) a každý let se kupuje zvlášť svým tlačítkem. Autem se vracíš na letiště, kde stojí auto; bez *návrat i na jiné letiště v okolí* jen stejná letiště tam i zpět. |
| **Víc měst v jedné cestě** | *🗺️ Víc měst*: 2–4 lety jedním směrem (třeba Praha → Řím, Neapol → Praha), každý na přesné datum ± 0–3 dny; rychlá volba *↩ Návrat z jiného města*. Každý let se hledá zvlášť a Letsi skládá jen lety, které na sebe navazují: na stejném letišti aspoň 3 h, z jiného letiště téhož města 5 h, z jiného města nejdřív další den a aspoň 8 h po příletu. Ve výsledku vybíráš let po krocích (nenavazující lety zešednou s důvodem), vidíš nejlevnější kombinace a ke každému letu tlačítko Koupit – jsou to samostatné letenky. Dva lety tam a zpět domů pokračují do průvodce cestou. Delší cesta s návratem domů a aspoň jednou nocí v každém městě jde také do průvodce: *🗺️ Trasa podle letů* (města = cíle letů, noci podle dat letů, noc v letadle do žádného města nepatří), ke každému městu ubytování a program, mezi městy let (s cestou na letiště a z letiště do města, kdy nejpozději vyrazit), ve shrnutí, kalendáři i plánovači všechny letenky. Když další let odlétá z jiného města (přílet do Říma, odlet z Neapole), spočítá vlak / bus z místa na to letiště (čas, jízdné, odkaz na spoje) a započte ho i do „kdy vyrazit“. Cesta, která nekončí doma (Praha → Řím → Barcelona), jde do průvodce taky – počet nocí v posledním městě se zadá v kroku Trasa. Cesta s městem bez noci se uloží do plánovače i s lety v kalendáři (.ics). |
| **Kalendář celých cest** | V režimu konkrétního cíle ukáže pro každý den nejlevnější *celou cestu tam a zpět* (se zadaným počtem nocí), ne jen jednosměrný let. U flexibilního termínu s rozsahem nocí je pod ním *🗓️ Mřížka termínů* – dny odletu × počet nocí s nejlevnější celou cestou v každé buňce (tučně nejlevnější v řádku, orámovaná nejlevnější celkem, souhrn „Nejlevněji: odlet st 18. 11., 4 noci“), klepnutí na buňku nechá ve výpisu jen kombinace s tímto odletem a počtem nocí (server ji posílá v `calendar.grid` jako `[den, noci, Kč/os.]`, nejvýš 60 dnů × 10 nocí; nejlevnější kombinaci buňky, kterou `top` nemá, přidá kompaktně do `grid.trips` – řádek hodnot v pořadí `grid.keys`, každý let jednou v `grid.legs`, id, noci, cenu celkem a „Je to dobrá cena?“ dopočítá prohlížeč – a prohlížeč ji doplní do výpisu, takže nabídky, `top` ani „Je to dobrá cena?“ se mřížkou nemění; „Odkud se vyplatí letět“ s ní počítá). S max. cenou hledání kalendář ani mřížka dražší dny a buňky neukazují; s filtry výpisu (letiště, aerolinky, posuvník ceny, 🔥 jen výhodné) i času a přestupů jsou z načtených kombinací, které jimi projdou (✕ = žádná). Uložené poslední hledání se při zkrácení vejde s nejlevnější cestou každého dne i buňky (jinak bez mřížky). |
| **📅 Kalendář i u Kamkoliv a země** | Pohled *📅 Kalendář* je i u hledání „kamkoliv“, do země a do světadílu (ne u cesty přes víc měst). Server kalendář posílá jen u jednoho cíle, tady ho skládá prohlížeč z načtených nabídek cílů, které výpis ukazuje (`SearchHelp.dayCal`; u každého cíle pár nejlevnějších termínů, jiné dny můžou mít let taky): v každém dni odletu nejlevnější cíl s vlajkou a cenou na osobu (popisek: cíl, letiště, den návratu, kolik cílů ten den odlétá), u zpátečních pod ním sbalený kalendář *🛬 Podle dne návratu*. Měsíce jen od týdne prvního do týdne posledního dne s nabídkou, na počítači vedle sebe. Klepnutí na den nechá pod kalendářem jen *Cíle s odletem* v ten den (posune na ně, znovu nebo *✕ zrušit den* = všechny; jako čip filtru „odlet …“ platí i v Přehledu a Kartách). S filtry výpisu nebo času a přestupů dny, kde žádná nabídka neprošla, mají ✕. |
| **Přesná data i flexibilně** | *📅 Přesná data*: zadáš den odletu a návratu a hledá se jen v tyto dny (volitelně ±1–3 dny). Pohled *✈︎ Lety* ukáže jako Google Flights všechny nalezené lety tam a zpět zvlášť (čas, aerolinka, přímý / s přestupem, cena celé cesty, další odlety dne bez ceny), pruh *📅 Nejbližší dny* ceny ±3 dny kolem data a jedním kliknutím hledá jiný den. *🔀 Flexibilně*: rozsah dat odletu + počet nocí, víkendy (čt/pá/so → ne/po), prodloužené víkendy, vlastní dny v týdnu. |
| **Čas a přestupy** | Filtr *🕐 Čas a přestupy* ve výsledcích filtruje hned, bez nového hledání: čas odletu tam i zpět (ráno 5–12, odpoledne 12–18, večer 18–24, v noci 0–5 h, víc najednou), přílet nejpozději do 18 / 20 / 22 h nebo před půlnocí (přílet v noci 0–5 h se počítá jako pozdní, ráno dalšího dne ne), jen přímé lety nebo max. 1 přestup, max. délka cesty jedním směrem a nejdelší přestup (posuvníky podle nalezených letů), s veřejnou dopravou na letiště i *🏠 Jen dostupné z domova* (viz [Kdy vyrazit](#-kdy-vyrazit)). Časy jsou místní časy letišť. Platí v seznamu, na mapě, v kombinacích, v kalendáři i ve sloupcích ✈︎ Lety – tam jen pro svůj směr (když chceš návrat ráno, zůstanou všechny lety tam a každý se spáruje s nejlevnějším ranním návratem jako dvě samostatné letenky). U přesných dat se takhle skládají i filtry pro oba směry (*Jen přímé*, přílet, délka, přestup): když server poslal jen nejlevnější dvojice s přestupem jedním směrem, Letsi spáruje přímé lety tam a zpět sám – ve sloupcích, v kombinacích i v kalendáři, s poznámkou, že jde o dvě samostatné letenky. Aktivní filtry jsou čipy s počtem skrytých nabídek a ✕, chytrá nápověda je nabídne zrušit. Lety bez známého času, délky nebo časů přestupů se neskrývají. U letů s přestupem je vidět, kde a jak dlouho se čeká („1× přestup (MUC 1 h 35 min)“). Když je nejlevnější nabídka do konkrétního cíle s přestupem, ale mezi nalezenými je i let přímo tam i zpět, nad výpisem je *✈️ Bez přestupu od 7 262 Kč/os. (o 2 773 Kč víc · z BER)* s tlačítkem **Jen přímé**. Ve sloupcích ✈︎ Lety (přesná data): když je nejlevnější let s přestupem a přímý stojí nejvýš o 300 Kč / 15 % víc, je nad sloupcem *✈️ Přímý let jen o 91 Kč dráž · 10:20 PRG → STN · 2 h místo 8 h 35 min* – klepnutí ho vybere. |
| **Chytrá nápověda** | Když je výsledků málo nebo žádné, nabídne konkrétní úpravy jedním kliknutím (± dny, přestupní letiště – ne v zemi cíle ani hned vedle něj, celá země / světadíl, jen tam, celý měsíc, zrušit filtr) a průvodce *💡 Jak hledat chytře* pro dálkové lety. Aktivní filtry jsou vidět jako čipy s ✕, výpadek Kiwi.com hlásí s tlačítkem *Zkusit znovu*. Když selže celé hledání (server neodpovídá, výpadek spojení), hláška je česky, s *↻ Zkusit znovu* a na telefonu se k ní stránka posune (je pod rozbaleným formulářem). |
| **Skóre výhodnosti** | 🔥 Super cena / 👍 Výhodné podle vzdálenosti a ostatních výsledků, ↓ zlevnění (Ryanair posílá předchozí cenu), 📅 ideální sezóna z dat Letsi (u cest do 15 dní ji nahradí předpověď počasí). |
| **Je to dobrá cena?** | U každé nabídky štítek 💚 Dobrá cena / Běžná cena / 🔺 Dráž než obvykle a panel s vysvětlením: srovnání s ostatními nabídkami do stejného cíle v tomto hledání, s průměrnou cenou na vzdálenost a s tím, co Letsi na trase vidělo dřív (trend ↓ / → / ↑), plus opatrná rada, jestli koupit, nebo cenu hlídat – viz [Je to dobrá cena?](#je-to-dobrá-cena). |
| **📅 Termín v kalendáři** | U každé nabídky (karta ve výpisu i náhled cíle *🔎 Co tam je*) tlačítko *📅 V kalendáři*: měsíc s dnem odletu (✈︎ a čas), pásem nocí na místě a dnem návratu, víkendy, svátky ČR (i mimo termín, šedě), dnešek a přílet až další den u nočních letů; nad ním „út 17. 11. → út 24. 11. · 7 nocí · 🏖️ 5 dní dovolené“, pod ním lety s časy. Cesta přes konec měsíce = dva měsíce, delší než dva měsíce jen první a poslední. *📥 Přidat do kalendáře (.ics)* stáhne oba lety s místními časy (a online check-in u Ryanairu a Wizz Air), *Google Kalendář ↗* přidá celou cestu jako celodenní událost. Otevřený kalendář zůstane otevřený i po změně filtrů a řazení. Logika: `SearchHelp.spanCal` (`test/spancal.test.js`). |
| **Vlak nebo bus místo letadla** | U blízkých cílů v Evropě odhad cesty vlakem/busem, srovnání s letadlem od dveří ke dveřím a na vyžádání skutečné spoje RegioJetu s cenami; FlixBus, IDOS a Google Mapy jako odkazy. |
| **Mapa výsledků** | Všechny destinace na mapě obarvené podle ceny. |
| **✨ Chytré hledání** | Do pole *Kam* (na Přehledu i v Letech) jde napsat celou větu česky, i bez diakritiky: „k moři v květnu do 5000 na týden“, „Řím na víkend ve dvou“, „z Vídně do Barcelony 12. 11. – 16. 11.“, „za teplem v prosinci“, „exotika na 2 týdny v únoru“, „na hory v únoru“, „Kanáry na 5 nocí s kabinovým kufrem“. Nahoře v nabídce je ✨ řádek s tím, jak větě rozumím (místa, termín, délka, cena, lidé, přímé lety, zavazadla, jen tam) – klepnutí nastaví formulář a hledá. Rozumí měsícům, ročním obdobím, svátkům (Vánoce, Silvestr, prodloužené víkendy; s delším pobytem „na Silvestra na týden“ = odlet kolem svátku na týden), „tento / příští víkend“, „příští měsíc“, „co nejdřív“, konkrétním dnům i rozsahům. „K moři“ vybere oblasti u moře podle měsíce (v zimě Kanáry, Rudé moře, Madeira; v létě Chorvatsko, Kréta, Baleáry, Turecko), „exotika“ dálkové cíle, „na hory“ letiště u Alp, „polární záře“ Tromsø, Laponsko a Island, „za teplem“ zapne filtr teploty. Místa s koncovkami („do Říma“, „z Vídně“, „do Řecka“, i víceslovná „do Velké Británie“, „do Nového Zélandu“, „do Spojených států“, „z Kutné Hory“, „do Českého Krumlova“ – geokódování pak dostane 1. pád) dohledá našeptávač, i s překlepem („Barcleona“, „Lodnýn“, „Egpyt“ → nabídka „🔤 Překlep? Asi myslíš:“ – jeden překlep, od 9 písmen dva; skutečné místo toho jména má přednost). Nabídka se ukáže hned z vlastních dat a geokódování (vlastní seznam míst z GeoNames, viz [Hledání míst](#hledání-míst-geonames)) ji doplní. Prázdné pole nabídne tipy podle chování: poslední hledání, 👀 cíle, které sis ve výsledcích hledání víc cílů rozbalil nebo otevřel v náhledu (posledních 21 dní, bez ⭐ a 🙈; klepnutí = lety jen tam v termínu posledního hledání), ⭐ moje cíle, k moři / za teplem příští měsíc v délce pobytu, jakou nejčastěji hledáš, nejbližší prodloužený víkend. Rozumí i „za týden“, „za 14 dní“, „na jih“, dnům slovy („20. listopadu“, „od 3. do 7. prosince“), části měsíce („koncem listopadu“ = od 20.), konkrétnímu dni („zítra“, „pozítří“, „příští pátek“, „tuto sobotu“ – čip ukáže i dopočtený návrat), dni odletu („v pátek“; „od pátku do neděle“, „čt–ne“ = dny odletu i návratu a počet nocí), šipce i pomlčce („Vídeň → Nice“, „Praha - Londýn“; i „Praha Londýn“ bez ničeho, když to jako jedno místo neexistuje; víc šipek „Praha → Řím → Barcelona → Praha 10. 11. – 17. 11.“ = hledání **Víc měst** s termíny rozdělenými mezi místa), svátkům slovy („o Velikonocích“, „na státní svátek“, „jarní / podzimní prázdniny“, „na Valentýna“), místním názvům („Roma“, „Wien“, „Lisboa“, „Toscana“) a dětem („2 dospělí a 2 děti“ = 4 cestující; „s dětmi“ připomene upravit počet osob – v nabídce i nad výsledky s tlačítkem *uprav počet osob*); délce ve dnech a týdnech přibližně jako „na 2 týdny“ („na 10 dní“ = 7–11 nocí, „na 3 týdny“ = 18–24, do 5 dní přesně; „na 5 nocí“ vždy přesně); „na vánoční trhy“ = advent, „mezi svátky“ = 26.–30. 12., „do Říma a zpět z Neapole“ = **Víc měst** se 2 lety (tam do Říma, zpět z Neapole; přejezd mezi městy po zemi), „Egypt Hurghada“ nebo „Řecko Kréta“ = místo v té zemi, u přesného data je v čipu vidět i dopočtený návrat, účel cesty („na svatbu“, „na koncert“, „romantický víkend“) a „za babku“ místo neurčují; rozpočet i jako „mám 5000“, „za 2 litry“ (= 2 000 Kč) nebo v eurech („do 80 €“ – kurzem ze serveru); „letenky Praha Barcelona“ = z Prahy do Barcelony. Napsaný text, který nikdo nevybral z nabídky, tlačítko **Najít lety** použije (věta jako ✨ řádek, název jako první návrh; neznámé slovo = hláška místo hledání „kamkoliv“). V **Objevuj** stejně: „Lisabon na 3 dny“, „Porto na víkend“ (od soboty nejbližšího víkendu, prodloužený od pátku, „příští víkend“ o týden dál), „výlety z Brna“, „Krakov pěšky 10 km“, „okruh po Toskánsku na týden“, „Řím s dětmi od 15. 5.“ – najde místo (i z tvaru „z Brna“, „v Brně“, „po Toskánsku“ a s překlepem „Krakv“), nastaví druh plánu, dny, délku trasy, začátek a zájmy a plán rovnou sestaví (oblast na víc dní bez druhu plánu – „Toskánsko na 4 dny“ – je okruh po oblasti, ne program jen v jejím městě); v Inspiraci jsou nahoře místa rozpracované cesty (🧳) a města, kam jsi nedávno hledal letenky (🔁). Bez umělé inteligence a bez placených služeb – jen slovník v aplikaci (`public/js/smart.js`). |
| **Bez připojení** | Když server nebo síť nejsou dostupné, hledání míst (Lety, Objevuj, ✨ věty) řekne, že jde o připojení – ne že místo nezná. |
| **↺ Začít znovu** | Co si aplikace pamatuje, jde jedním klepnutím vyprázdnit: v Letech pod tlačítkem hledání (formulář na výchozí – odkud a okruh z domova, doprava na letiště jako minule – a uložené výsledky pryč; nedávná hledání a hlídání zůstanou), v Objevuj u místa nebo ✕ v poli hledání (místo, plány a vybraná místa pryč, okruh, zájmy a *Naposledy* zůstanou) a v Cestě nahoře vedle vlajky (rozpracovaná cesta pryč po otázce, kopie v plánovači zůstane). |
| **Kam za teplem** | Volba 🌡️ Za teplem (≥ 20 / 25 / 30 °C) pustí jen cíle, kde je v měsíci odletu dlouhodobě aspoň tolik stupňů (meteostanice u letiště, průměr 1991–2020; kde stanice není, NASA POWER 2001–2020). U každé nabídky je štítek s teplotou a řazení „Nejtepleji“. |
| **Počasí v cíli** | U cest s odletem do 9 dní je místo dlouhodobého průměru 🌡️ předpověď MET Norway na dny cesty – u nabídky „☀️ 22° · 💧 10 %“ (ikona nejdeštivějšího dne, průměr denních maxim, nejvyšší pravděpodobnost srážek), při aspoň dvou deštivých dnech „🌧️ prší 2 dny ze 3“; v řádcích Přehledu a na kartách radaru krátce „☀️ 22°“, po najetí myší den po dni. Pozdější cesty mají dál průměr 🌡️ (předpověď dál nesahá). Prohlížeč se ptá našeho serveru (`/api/weather`, ten MET Norway – viz [Počasí](#počasí-met-norway)): jeden dotaz na výsledek hledání (nejvýš 40 cílů, v paměti hodinu – řazení ani filtry nic znovu nenačítají) a jeden na radar. Dokud předpověď nedorazí (nebo když se nenačte), zůstane vidět průměr. |
| **Cena i se zavazadly** | 🧳 Zavazadla (kabinový kufr / kufr k odbavení) přičte odhad poplatku podle dopravce (~95 aerolinek, ověřeno na jejich webech 10/2026) – nízkonákladovky se tak férově porovnají s klasickými aerolinkami. |
| **Hlídání cen + živý radar** | Ulož hledání ♡ a nastav cílovou cenu. Kontrola běží jen v otevřené a viditelné aplikaci: chvíli po otevření a pak každých 30 min se zkontrolují hledání starší než 6 h (nejvýš 4 najednou, zbylá po 5 minutách). Kreslí se vývoj ceny, zlevnění od 1 % se ukáže na Přehledu a při zlevnění o 3 % nebo pod cílovou částku přijde i hláška (na počítači s povoleným upozorněním i oznámení prohlížeče, v telefonu nikdy). Stejné hledání (stejný dotaz – nezáleží na pořadí míst) se hlídá jen jednou: uložíš-li ho znovu (♡ pod formulářem i v *Je to dobrá cena?*), jen se mu aktualizuje cena a panel ukáže *✓ Tohle hledání už hlídáš*. Když stejné hledání spustíš podruhé a ještě ho nehlídáš, nabídne ho výsledek sám: *🔁 Tohle hledáš už po 2. – ♡ Hlídat cenu*. Radar ukazuje nejlevnější zpáteční lety z tvého okolí na příštích 6 týdnů. Přepínač *🗓️ Kdykoliv / 🏙️ Víkendy / 🎉 Svátky*: Kdykoliv = 2–7 nocí, Víkendy = odlet v pátek nebo v sobotu a návrat v neděli nebo v pondělí (1–3 noci, u karet i den v týdnu), Svátky = nejbližší prodloužený víkend kolem českého svátku (aspoň 3 volné dny; svátek v úterý nebo ve čtvrtek se přemostí jedním dnem volna, středa se přeskočí – tu najde *🗓️ Kdy si vzít dovolenou*; Velikonoce podle data Velikonoc) – odlet večer předem (od 16:00 – ranní lety v pracovní den server vyřadí už při hledání) nebo první volný den, návrat poslední volný den; pod přepínačem jsou na výběr tři nejbližší takové víkendy (volba se pamatuje). Kdo hledá hlavně víkendy (aspoň 3 z posledních 5 hledání na víkend, prodloužený víkend nebo svátek), tomu radar v režimu Kdykoliv nabídne *💡 Hledáš hlavně víkendy → ukázat Víkendy* – jednou, vlastní volba režimu nabídku ukončí. Volbu si Letsi pamatuje, výsledky všech režimů drží půl hodiny (přepnutí tam a zpět nic znovu nehledá) a klik na kartu otevře vyhledávač se stejnými podmínkami – ceny radaru jsou za osobu pro počet cestujících z nastavení radaru (*změnit* u domova, výchozí 2) a klik na kartu hledá pro stejný počet, aby karta i proklik ukázaly stejnou cenu (u Svátků i s pravidlem „v předvečer jen odlety od 16:00“ – zaškrtávátko v *Další možnosti*, jde vypnout). Pod termínem každé karty radaru je, kolik dní dovolené cesta stojí. Karty s odletem do 15 dní mají štítek předpovědi počasí v cíli, ostatní dlouhodobý průměr denních maxim v měsíci odletu (*🌡️ ~8°*) (viz *Počasí v cíli*). |
| **🕘 Od minula** | Když Letsi otevřeš jiný den (aspoň 8 h od minula), nahoře na Přehledu je krátká karta s tím, co se od poslední návštěvy změnilo pro tebe – nejvýš 3 řádky, nejdůležitější první: 🎯 hlídaná cena od minula pod cílovou částkou, 📉 hlídání zlevněné od minula („o 210 Kč levněji než v pondělí“ – cena z poslední kontroly před návštěvou, nová z kontroly, kterou aplikace po otevření dělá stejně), ✈️ uložená cesta za 3–7 dní s časem otevření online check-inu (Ryanair, Wizz Air), 📡 nové cíle v radaru po jeho obnovení a 📌 odložené nabídky, které mezitím propadly (s hledáním nových termínů). Klepnutí vede na místo, ✕ řádky skryje, dokud se nezmění. Nic se neozve v telefonu a karta nestojí žádný dotaz na server navíc – jen uložená data v prohlížeči (`public/js/since.js`). Když se nic nezměnilo, karta se neukáže. |
| **🔁 Klouzavé hlídání** | Hledání, které opakuješ každý týden („Brno +200 km → kamkoliv, víkendy, příštích 8 týdnů“), ulož s *📅 Posouvat termín s časem* (zaškrtávátko vedle ♡ Hlídat cenu u flexibilního termínu aspoň na týden – kratší rozsah by se posouval mimo zvolené dny odletu; zapnuté předem, když rozsah začíná nejpozději za 7 dní). Hlídání si pak místo dat pamatuje odstup a délku rozsahu – každá kontrola, *Otevřít* i řádek *Od minula* hledají vždy od dneška (*vždy příštích 8 týdnů (teď 14. 10.–9. 12.)*, se začátkem za víc než 3 dny *vždy odlet za 30–58 dní*), takže termín nikdy neproběhne a historie, cílová cena i *od uložení* zůstanou. U *🎉 Svátky* s nejbližším víkendem se uloží *vždy nejbližší prodloužený víkend* (i s vypnutým „v předvečer jen odlety od 16:00“; na další víkend přejde stejně jako nabídka 🎉 Svátky den před jeho začátkem – v den odletu večer předem). Ceny se tak porovnávají vždy s aktuálním termínem (karta to připomíná). Přesná data, víc měst a později vybraný svátek zůstávají pevné. Na kartě jde posouvání vypnout (zůstane dnešní termín) a starší flexibilní hlídání má odkaz *📅 převést na klouzavé* – i karta *⌛ Termín proběhl*, kde se rozsah posune jako v den uložení a hned se zkontroluje. Kontroluje se stejně často (asi jednou za 6 h, nejvýš 12 hlídání), záloha posouvání přenese. |
| **🏖️ Dny dovolené** | U každé zpáteční nabídky je ve štítku nocí i počet dní dovolené: *🌙 4 noci · 🏖️ 2 dny dovolené*, nebo *· 🎉 bez dovolené* (po najetí které dny a který svátek pomáhá). Volno = víkendy a svátky ČR (státní i ostatní – dny pracovního klidu podle zákona č. 245/2000 Sb., Velikonoce výpočtem – nic se nemusí aktualizovat). Počítá se každý pracovní den od odletu do návratu včetně; odlet v pracovní den od 16:00 je po práci, let bez známého času odletu bere celý den; přílet zpět až další den od 5:00 (dálkový let) posune poslední den, noční přílet do 4:59 ne (ráno do práce). Řazení *Nejméně dovolené* (jen u zpátečních cest) dá nahoru nabídky s nejmíň dny dovolené, při shodě nejlevnější; v přehledu „kamkoliv“ je pak počet dní na začátku řádku. Odkaz *🗓️ Kdy si vzít dovolenou – nejvíc volna za nejmíň dní* pod *Délkou pobytu* ukáže nejdelší volna kolem svátků v příštích 12 měsících za nejvýš 1–5 dní dovolené (volba se pamatuje) – i se svátkem ve středu (28. 10. 2026: út večer odlet, čt + pá dovolená = st–ne 5 dní volna), ★ *nejvíc volna na den dovolené* u oken s nejlepším poměrem (dvě nejlepší a ta, co jsou s nimi stejně dobrá). *✈️ Hledat lety* vyplní termín jako 🎉 Svátky (odlet večer předem od 16:00 nebo první volný den, návrat poslední volný den) a hledá jednou – nic se nehledá, dokud na něj neklikneš. |
| **↩ Smazání jde vrátit** | Smazané hlídání i smazaná cesta v plánovači (bez systémového dotazu) jdou vrátit tlačítkem *↩ Vrátit* v hlášce – na stejné místo, s cílovou cenou, rezervacemi i poznámkami. |
| **Kam letos podle stylu** | V *Doporučení* má země, která odpovídá zvolenému stylu (hory, pláže, historie, příroda, města), čip *✓ hory* atd.; země mimo sezónu jsou níž. Nejlepší měsíce zemí jsou zkontrolované proti klimatickým normálům (19. 10. 2026). |
| **Doporučení s důvodem** | Pořadí (`public/js/recs.js`, test/recs.test.js) s pevnými body: sezóna, vzdálenost z Prahy (do 4 000 km výš), časté cíle z Česka, ceny a bezpečnost, zvolený styl; *k moři* jen tam, kde je v měsíci počasí k moři (oblast u moře – Kanáry, Rudé moře… – přes den aspoň 22 °C i v průměru s minulým měsícem, ne přes 250 mm srážek; data `api/climate?month=` z meteostanic u letišť, dlouhodobý průměr), čím tepleji, tím výš. Podle tvého hledání: aspoň 2 z 5 hledání k moři → moře výš, děti v hledání → blízké a bezpečné výš, ⭐ moje cíle výš, země s městem v 🙈 vynechá (a vypíše), radar dodá „✈️ tam i zpět od …“. Země, kam MZV ČR varuje nebo doporučuje jen nezbytné cesty, nedoporučí nikdy. Každá karta má větu proč a *✈️ Najít lety* s odletem v tom měsíci (k moři rovnou do oblasti, třeba Kanárské ostrovy); od 20. dne tipuje na příští měsíc. Pestrost: další země ze stejného světadílu o 5 % níž. |

## Odkud bere ceny

| Zdroj | Co dává | Klíč |
|---|---|---|
| **Ryanair** (Fare Finder API webu ryanair.com) | živé ceny, „kamkoliv“ jedním dotazem na letiště, ceny po dnech | není potřeba |
| **Wizz Air** (API webu wizzair.com – mapa tras + `timetableV2`) | živé ceny po dnech na trasách | není potřeba |
| **Kiwi.com** (veřejný MCP server `mcp.kiwi.com`) | živé ceny všech aerolinek (low-cost i klasické, přestupy, kombinace různých aerolinek) – do konkrétního cíle, do zemí a světadílů (dotaz na každou oblíbenou zemi), „kamkoliv“ (Evropa + dálkové země) a při ověření vybraného letu | není potřeba |
| **Travelpayouts / Aviasales Data API** | všechny ostatní aerolinky (i s přestupy, dálkové lety), ceny z vyhledávání uživatelů za posledních ~48 h; ke konkrétnímu cíli zpáteční letenky, a kde zpáteční cena chybí, cesta ze dvou jednosměrných letenek | **zdarma** token z [travelpayouts.com](https://www.travelpayouts.com/) |
| **Xotelo** (ubytování, výchozí) | hotely z TripAdvisoru s hodnocením (0–5) a orientačními cenami na zadané dny u Booking.com, Agody, Trip.com… – neoficiální API, viz [Ceny hotelů](#ceny-hotelů) | není potřeba |
| **OpenStreetMap přes Nominatim** (ubytování, záloha) | hotely, penziony, agroturistiky a hostely v okolí místa (do ~5 km) s hvězdičkami a webem – jen když TripAdvisor (Xotelo) v místě samém nic nemá (malá města jako Palazzolo Acreide nebo Alcobaça nemají ve Wikidatech ID TripAdvisoru); vedle hotelů s cenou z okolí jako „V místě (bez ceny)“. Bez ceny: *Vybrat* vybere ubytování a cenu doplníš sám, u každého odkaz na Booking.com s termínem, Google Maps a web | zdarma, bez klíče; podle pravidel Nominatim nejvýš 1 dotaz za sekundu, výsledek v mezipaměti 7 dní |
| **LiteAPI** (ubytování, volitelně – má přednost) | hotely s cenou na zadané dny, hodnocením hostů a fotkou | ostrý klíč (`prod_…`) jen s white-labelem a po rozhodnutí majitele: chce firemní údaje, kartu a souhlas s podmínkami, hledání je zdarma jen do poměru 5000:1 k rezervacím – viz [Ceny hotelů](#ceny-hotelů) |
| **Wikidata + Wikipedie** (program) | místa k vidění, typ, význam, fotky, české popisy | není potřeba |
| **ČSÚ + Weekly Oil Bulletin EU** (cesta autem na letiště) | týdenní ceny nafty a Natural 95 v Česku a sousedních zemích; elektroauto podle ceníků nabíjení – viz [Aktuální ceny paliva a nabíjení](#aktuální-ceny-paliva-a-nabíjení) | není potřeba |

> Amadeus Self-Service API bylo v červenci 2026 vypnuto a Kiwi Tequila ani Skyscanner API nepřijímají nové vývojáře
> (Kiwi.com je proto napojené přes svůj veřejný MCP server; jeho podmínky pro neagentní použití nejsou zveřejněné –
> kdyby ho Kiwi omezilo, vypne se `KIWI_ENABLED=0` a zbytek běží dál),
> proto Letsi staví na zdrojích výše. Adaptéry jsou oddělené (`server/providers/`), další zdroj se přidá jedním souborem.

Řádek po hledání ukáže vpravo i čas cen (*✓ Prohledáno 8 letišť za 12,3 s · … ceny z 14:32 · podrobnosti ▾* – i na
telefonu se tam vejde, řádek se nezvýší). Když se k výsledkům vrátíš po hodině a déle (Android drží aplikaci otevřenou),
nahradí ho poznámka *🕘 Výsledky hledání z 9:12 (před 3 h) – ceny se mezitím mohly změnit* s *↻ Hledat znovu* a výpis
se trochu ztlumí (kontrola při návratu do aplikace, přepnutí na Lety a každých 5 min); stejně stárnou i průběžné
výsledky hledání, které se nedokončilo – od chvíle, kdy přišly (*🕘 Průběžné výsledky z 9:12 (před 3 h) – hledání se
nedokončilo a ceny se mezitím mohly změnit*). U výsledků starších 3 h první klepnutí na *Koupit* jen připomene čas cen,
koupí až to další.

**Měna na webu prodejce:** Kiwi.com se ptá v Kč s českou verzí webu – odkaz vede na `kiwi.com/cz/booking/…&currency=czk`
a cena ve výsledcích je ta z české Kiwi. Ryanair a Wizz Air účtují vždy v měně země odletu (let z Prahy v Kč, zpět
z Říma v eurech, z Londýna v librách) a odkaz to změnit nemůže – proto u nabídky pod tlačítky koupě (i u odložených
a ve Shrnutí „Co zarezervovat“) je *💱 Let zpět: Wizz Air ukáže cenu v EUR – ~45,99 €/os.* (`leg.siteCur` /
`sitePrice` ze země letiště odletu). Aviasales korunovou verzi nemá (`currency=czk` ignoruje) a bez měny ukáže
dolary – odkaz proto otevře eura (`currency=eur`) a pod tlačítkem je *💱 Aviasales ukáže cenu v eurech – ~259 €/os.
(v korunách web neumí)*.

Ceny Ryanair a Wizz Air jsou živé, ale do rezervace se mohou změnit; ceny z Travelpayouts jsou označené „⏱ z cache – ověř“
(ve výpisu, ve sloupcích ✈︎ Lety i v krocích „Víc měst“) a je dobré je ověřit (u každého výsledku je odkaz na rezervaci
a na ověření v Google Flights / Skyscanneru). U letů s přestupem z cache bývá uvedená délka kratší, než je možné
(nejspíš jen čas ve vzduchu bez přestupu) – když nestačí na přímý let (+10 %) a 80 min na každý přestup, Letsi délku ani
přílet nedopočítává: ukáže „přílet ?“, filtry času je neskrývají a „Víc měst“ na takový let naváže další nejdřív 24 h po jeho odletu.

## Ceny hotelů

Krok **Ubytování** ukazuje hotely s cenou na tvoje data a hodnocením hostů z jednoho ze dvou zdrojů:

- **TripAdvisor přes Xotelo** (výchozí, zdarma, bez klíče) – [Xotelo](https://xotelo.com/) je **neoficiální** bezplatné
  API nad daty TripAdvisoru. Ke každému hotelu dá ceny jednotlivých webů (Booking.com, Agoda, Trip.com, Vio.com, web
  hotelu…) za pokoj a noc; Letsi z nich ukáže nejlevnější cenu za celý pobyt (× pokoje × noci, z EUR na Kč) a pod ní
  ceny u webů („Agoda 9 300 Kč · Booking.com 10 500 Kč…“). Hodnocení je TripAdvisoru 0–5 („4,6/5 (4 045 hodnocení)“,
  odkaz na recenze), filtr se pak přepne na 3,5+ / 4+ / 4,5+. Ceny jsou **orientační** – rezervuje se u partnera
  a tam cenu ověř. Hotel bez jediné nabídky (na tvoje dny vyprodaný) se neukáže.
  **Odkazy:** tlačítko u hotelu vede na web **nejlevnější nabídky** – Booking.com, Trip.com, Hotels.com nebo Expedia
  (hledání „hotel, místo“ na tvoje data; Trip.com vyplní formulář, hledání se potvrdí), u webů bez spolehlivého odkazu
  na konkrétní hotel (Agoda, Vio.com, web hotelu…) **porovnat ceny ↗** = Google Hotels se živými cenami hotelu u všech
  webů na tvoje data. Stejně vedou ceny u webů pod hotelem. **Booking.com ↗** (s partnerským ID, je-li nastavené – pak
  se štítkem „partnerský odkaz“ jako u ostatních partnerských odkazů) je u hotelu, jen když tam na tvoje dny nabídka je; jinak
  „Booking.com na tvoje dny nic nenabízí“ – Booking by hotel ukázal vyprodaný, i když ho jiný web ještě prodává.
  Vybraný hotel si pamatuje hlavní odkaz, takže ho „co zarezervovat“ ve shrnutí cesty otevře tam, kde pokoj je
  (dřív uložené hotely si nechají svůj odkaz).
- **LiteAPI** (volitelně, jen ostrý klíč `prod_…` v `LITEAPI_KEY` spolu s `LITEAPI_WHITELABEL`) – má přednost před
  Xotelem. Testovací klíč (`sand_…` nebo `sandbox_…`) dává smyšlené hotely, Letsi je v ostrém provozu neukazuje
  a použije Xotelo. Ostrý klíč bez white-labelu nebo klíč v jiném tvaru se nepoužije vůbec (`/api/health` u `liteapi`
  řekne proč).

**LiteAPI jen s rezervací přes LiteAPI** (podmínky ověřené 16. 12. 2026): licence LiteAPI (Nuitée) platí podle shrnutí
podmínek v dashboardu connect.nuitee.com jen „solely to deliver travel services to your end users“, tedy k rezervacím
přes LiteAPI – ceny LiteAPI s rezervací jinde (odkaz na Booking.com) do ní nepatří. Hledání je zdarma jen v souladu
s podmínkami a do poměru 5000:1 (hledání na rezervaci), nad ním ho Nuitée smí účtovat
([API pricing & usage costs](https://docs.nuitee.com/reference/api-pricing-usage-costs)). Ostrý klíč chce firemní údaje
(jméno, IČO, adresa, živý web), platební kartu (Nuitée z ní smí strhnout rezervace udělané klíčem) a souhlas
s podmínkami. Server proto ostrý klíč použije jen s white-labelem `LITEAPI_WHITELABEL` (rezervace na stránce LiteAPI)
a zapnutí je rozhodnutí majitele až po potvrzení od LiteAPI a poradě s advokátem (role zprostředkovatele prodeje
ubytování). Do té doby ostrý klíč nenastavovat.

**Provize:** z Xotela žádné nebudou (jen data, rezervace u partnerů). LiteAPI provize umožňuje (vlastní marže na cenách
při rezervaci přes white-label) – jen za podmínek výš.

**Kdyby Xotelo přestalo fungovat** (neoficiální API může kdykoli skončit nebo se změnit), hledání ubytování nespadne:
Letsi ukáže odkazy na partnery s předvyplněným termínem jako dosud, nad nimi „Ceny hotelů z TripAdvisoru teď nejdou
načíst“ s krátkým důvodem česky (výpadek, omezuje počet dotazů, odmítá dotazy…) a tlačítkem **Zkusit znovu**.
Pojistka (jako u Kiwi): po chybě seznamu hotelů nebo po 3 chybách cen za sebou (timeout, 5xx) se Xotelo na 2 min
vynechá (při opakování déle, nejvýš 10 min), po 429 na dobu z `Retry-After` (výchozí 5 min), po 401/403 na 30 min –
hledání pak hned vrátí odkazy (a co je v mezipaměti) místo čekání na timeouty a dalších dotazů na API, které už omezuje.
Zdroje cen to ukážou („teď nejde“). Neznámé místo Xotelo vrací
jako prázdný seznam (200), takže 401/403 nebo odpověď s chybou se nikdy nebere jako „místo bez hotelů“ a neukládá se.
`XOTELO=off` ho vypne úplně.

**Kde ho najde:** Xotelo potřebuje ID místa na TripAdvisoru (`g189158` = Lisabon). Letsi ho bere z Wikidat
(vlastnost P3134 *TripAdvisor ID*), od nejrychlejšího dotazu: u místa vybraného v hledání podle jeho ID GeoNames;
velká města, která ve Wikidatech ID nemají (Praha, Madrid, Barcelona, Amsterdam, Varšava, Kodaň, Stockholm, Milán… –
26 měst, `TA_CITIES` v `server/providers/stays/xotelo.js`), z tabulky; jinak podle názvu místa (anglicky i česky –
„Lisbon“, „Lisabon“; položka s ID do 25 km od místa, obec před stejnojmenným okresem) – to je případ města příletu,
které ID GeoNames nemá (Lisabon, Paříž, Řím, Vídeň, Berlín…), živě kolem 1 s. Teprve když nic z toho, pomalý dotaz
na obce v okolí bodu (živě 3–21 s, timeout 35 s): obec, ve které místo leží (nebo aspoň třetinová část; čtvrť má
v P3134 často ID atrakce), dál od místa jen větší město (vesnice → město v okolí, ne předměstí velkoměsta). Ten se
pošle i dodatečně, když nalezené místo nemá v okolí žádné hotely. Dotazy na Wikidata mají vlastní frontu (nečekají za
dlouhými dotazy Objevuj); výpadek Wikidat se pamatuje 10 min, ať další hledání nečeká na timeout znovu. Hotely dál
než 15 km od místa pobytu a bez recenzí se zahodí – špatné ID se tak projeví jen tím, že ceny chybí.

**Tabulka míst TripAdvisoru** (`TA_PLACES` v `server/providers/stays/ta-places.js`) má i 49 turistických míst, která
plánovač navrhuje a ve Wikidatech ID nemají (doplněno 10/2026: Agrigento, Ragusa, Piazza Armerina, Palazzolo Acreide,
Cefalù, Trapani, Caltagirone, Pienza, Volterra, Úbeda, Baeza, Alcobaça, Leiria, Herceg Novi…) – ID z adres stránek
TripAdvisoru, každé ověřené přes Xotelo (střed hotelů místa 0,1–1,4 km od obce). Místo **stejného jména** jako místo
pobytu platí do 15 km (`SAME_NAME_KM`; střed hotelů malého města bývá mimo město – Montalcino 11 km), jiné jen do 8 km.

**Malé místo bez hotelů na TripAdvisoru** (Pachino, Castelmezzano – další zastávky trasy přes víc míst): ceny
**z okolí** – hotely nejbližších (nejvýš 2) míst TripAdvisoru do 35 km (tabulky `TA_CITIES` / `TA_PLACES`, místa
z Wikidat, jejichž hotely jsou dál než 15 km) do 40 km od místa pobytu; Pachino → Noto 22 km a Modica 24 km,
Castelmezzano → Potenza 23 km. Karta je stejná jako u hotelu v místě (ceny u webů, *Vybrat*
ověří volno) s řádkem „📍 v okolí: Noto · 20 km od místa Pachino“; odkazy na weby hledají hotel v jeho místě
(„Hotel X, Noto“). Pod nimi ubytování **v místě bez ceny** z OpenStreetMap (viz zdroje). Vybraný hotel z okolí je
v průběhu cesty, ve shrnutí i na kartě „Dnes na cestě“ s místem („Stanze Barocche (Modica)“) a program místa se skládá
v místě samém (od centra, ne kolem hotelu 26 km daleko) s poznámkou „🏨 Spíš v okolí…“. Místo TripAdvisoru stejného
jména jako místo pobytu (Montalcino – střed jeho hotelů 11 km od středu obce) se za okolí nepočítá. Při výpadku Wikidat taky ceny
z okolí, v mezipaměti jen 5 min. Návrh trasy přes víc míst dává při podobném skóre přednost místům s hotely
na TripAdvisoru (`HOTEL_BONUS` v `server/lib/stayplan.js`, ~6 bodů ≈ 50 min přejezdu); místo bez hotelů i v okolí
(žádné místo z tabulek do 35 km – jen ubytování bez ceny) navrhne, jen když je jasně lepší (`NO_HOTELS_PENALTY`,
12 bodů ≈ 1 h 40 min přejezdu). Místa zadaná ručně se nemění. Místo, kde v okolí nic není, dostane jen odkazy. **Rychlost:** ubytování z OpenStreetMap se hledá hned, jak je jasné, že ceny budou z okolí –
souběžně s cenami, ne po nich (Nominatim ~4 s); dohledávají-li Wikidata místo mimo tabulky dlouho, seznamy hotelů
míst v okolí se po 1,5 s načtou dopředu a po 8 s (`KEYS_CAP_MS`) se nečeká – ceny z okolí hned, výsledek je neúplný
a průvodce se doptá (dohledané místo s vlastními hotely pak má přednost). Anglický název místa je z vlastního
seznamu míst (bez dotazu ven). Živě 10/2026 první odpověď u Palazzola, Alcobaçy, Castelmezzana
a Civity di Bagnoregio ~11 s místo 16–23 s. V cestě přes víc míst se další místa načtou dopředu (jedno po druhém,
až má aktuální místo nabídky) a **✨ Vyber za mě** načítá další místo, zatímco v předchozím ověřuje volno (4 malá
místa: ~62 s → ~47 s); dvě hledání naráz záměrně ne – dělila by se o frontu na Xotelo a obě by stihla méně cen.

**Kolik dotazů:** na místo a termín 1 seznam hotelů (TripAdvisor „nejlepší poměr“, 40 hotelů, timeout 10 s bez
opakování) + nejvýš **12 dotazů na ceny** (8 nejlépe hodnocených podle poměru a 4 nejlevnější podle ceníku
TripAdvisoru), každý s timeoutem 10 s a dohromady nejvýš 20 s od chvíle, kdy hledání dostane první místo ve frontě.
Na Xotelo jde naráz nejvýš 5 dotazů ze všech hledání, z jednoho hledání nejvýš 3 – souběžná hledání (noci ±, záložky
míst trasy, víc lidí) se ve frontě střídají, takže žádné nezůstane bez cen. Co nestihne, chybí: částečný výsledek je
v mezipaměti jen 5 min a prohlížeč si ho nepamatuje (návrat do kroku se zeptá znovu); **Zkusit znovu** ho přepočítá
hned a doptá se jen na chybějící ceny. Když na ceny nezbyl čas vůbec, je to „ceny nestihly přijít“, ne chyba zdroje.
Mezipaměť: ID místa 30 dní (nenalezené 1 den), seznam hotelů 24 h, ceny hotelu 1 h (podle hotelu, termínu, dospělých
a pokojů), celé hledání 45 min. Druhé hledání téhož místa a termínu tak na Xotelo nejde vůbec (ceny hotelů ani po
45 min, dokud platí jejich hodina). Ostrý test (`/api/diag`) pošle jeden malý seznam (Vídeň).

**Jak čerstvé:** TripAdvisor ceny obnovuje se zpožděním a hotel se mezitím může vyprodat. Poznámka nad hotely proto
říká, z kdy ceny jsou („Ceny z 14:05“ – nejstarší z hotelů, čas zařízení, z jiného dne i s datem), a **↻ Aktualizovat
ceny** je zjistí znovu: server pro ten dotaz vynechá mezipaměť cen (místo i seznam hotelů z ní zůstanou, jiné dotazy na
Xotelo než ceny těch nejvýš 12 hotelů nejdou) a hotely, které teď nemají nabídku, zmizí. Na jedno místo a termín nejvýš
jednou za 5 min – jinak výsledek z mezipaměti s poznámkou, za kolik to půjde; fronta i pojistka platí jako jindy, a co
se aktualizovat nepovede, zůstane z dřívějška („Část cen se teď aktualizovat nepodařilo“). Když u žádné ukázané
nabídky TripAdvisor neuvádí daně a poplatky, poznámka dodá „Cena bez místních poplatků (např. městská taxa), pokud je
web neuvádí“. LiteAPI ani ukázková data (DEMO) se to netýká.

**Ověření volna při výběru:** **Vybrat** u hotelu z TripAdvisoru se nejdřív zeptá na jeho ceny znovu (`GET
/api/stays/check?hotel=g…-d…&name=…` + stejný dotaz jako nabídky; ne z mezipaměti, timeout 14 s, vlastní limit jako
ověření ceny letu). Tlačítko mezitím ukazuje *Ověřuji volno…*. Když TripAdvisor na tvoje dny už nic nenabízí (rychlá
prázdná odpověď), hotel se **nevybere** – karta dostane *❌ na tvoje dny vyprodáno* a tlačítko *Vybrat i tak*, jde na konec
seznamu. S volnem se vybere s novou cenou a odkazem (toast *✓ Volno ověřeno teď – Booking.com 4 321 Kč (dřív …)*).
Když se ověřit nepovede (Xotelo nestihl TripAdvisor, výpadek, limit), vybere se s dřívější cenou a radou ověřit volno
na webu. Na Bookingu se tak méně často stane, že hotel z Letsi „není k dispozici“.
**Hotely bez ceny na tvoje dny** (*od ~…/noc* – běžná cena, TripAdvisor nabídku na tvoje dny nemá, často bývají
obsazené) jsou označené *volno na tvoje dny neověřené* a když je s cenou aspoň 3 jiných, ukážou se až tlačítkem
*Ukázat i N hotelů bez ceny na tvoje dny (často obsazené)*.

## Je to dobrá cena?

U každé nabídky letenky je štítek **💚 Dobrá cena**, **Běžná cena** nebo **🔺 Dráž než obvykle** (u nejlepších nabídek **🔥 Super cena**). Kliknutím na štítek nebo na odkaz „Je to dobrá cena?“ se otevře vysvětlení – u výsledků, u vybrané cesty v pohledu ✈︎ Lety i v průvodci cestou v kroku Let. Panel ukazuje:

- **Oproti ostatním nabídkám do stejného cíle v tomto hledání**: pozice ceny mezi všemi nalezenými nabídkami (ne jen zobrazenými) – nejlevnější, čtvrtina nejlevnějších, medián, rozpětí dat.
- **Oproti průměrné ceně na tuto vzdálenost**: hrubé pravidlo podle kilometrů. Výhodná je letenka zhruba od 40 % pod průměrem, dražší než obvykle od 25 % nad ním. Když je nabídek k porovnání méně než 5, řídí se odhad jen tímhle pravidlem a řekne to.
- **Co Letsi na této trase vidělo**: prohlížeč si pamatuje nejlevnější letenku z každého hledání (i kombinaci dvou aerolinek, která do srovnání s ostatními nabídkami nepatří) podle trasy (letiště → město, měsíc odletu, zpáteční / jen tam) a kdy ji viděl. Při opakovaném stejném hledání (aspoň po 6 h, třeba při hlídání ♡) ukáže trend ↓ / → / ↑. Paměť je jen v tomto prohlížeči (localStorage), drží nejvýš 300 tras a zapomíná minulé měsíce a trasy neviděné přes 120 dní.
- **Do odletu** a opatrná rada: nízká cena krátce před odletem → spíš koupit; víc než ~7 týdnů do odletu → hlídat cenu ♡ s cílovou cenou; jinak zkusit jiné dny nebo letiště. Ceny u nízkonákladovek se před odletem obvykle zvedají.

Je to odhad, ne předpověď: porovnává se cena letenek na osobu bez dopravy na letiště a zavazadel.

## Doporučené pořadí

Výchozí řazení výsledků (**Doporučené** ve *Filtrech → Řazení*) a pořadí karet radaru *Kam letět levně* dává nahoru
nabídky, které by si rozumný cestovatel opravdu vybral – ne jen nejlevnější letenku. Každá nabídka dostane
**srovnávací cenu** v Kč na osobu (`public/js/rank.js`, pevné váhy, nic se neučí ani nestahuje):

| Složka | Jak |
|---|---|
| Cena | letenka + zavazadla + odhad cesty na letiště a z letiště do města (`tripCzk`) |
| Cesta | hodiny z domova na letiště a z letiště do města tam i zpět × 150 Kč |
| Přestup | čas navíc proti přímému letu × 150 Kč/h, přestup 6 h a víc (často přes noc) +500 Kč |
| Noc | cesta z domu začne před 4:30 dne letu (i večer předem na ranní let ze vzdáleného letiště, nebo let před 4:30), cesta domů skončí po 0:30 (i ráno po celé noci v autobuse) nebo začne přistáním před 5:00 ([Kdy vyrazit](#-kdy-vyrazit)): veřejnou dopravou mimo tvoje město +700 Kč, autem a z letiště ve tvém městě +250 Kč; v cíli do města po 23:30 nebo z města před 4:30 +300 Kč |
| Pobyt | na místě přes den (8–22 h) méně než 85 % z 12 h na noc → až +80 % ceny (přílet v sobotu večer, odlet v neděli ráno) |
| Výhodnost | letenka aspoň o 15 % pod obvyklou cenou do cíle (medián nabídek hledání, „Je to dobrá cena?“ = dobrá) a hlouběji, než bývá nejlevnější nabídka cílů hledání → sleva o ten rozdíl, nejvýš 25 % ceny |

V každém cíli se vezme nabídka s nejnižší srovnávací cenou (proto může karta ukázat dražší letenku z Prahy místo
levnější z Vídně v noci); každý další cíl ze stejné země se porovná o 8 % dráž (nejvýš 3×, tj. +24 % – odhady cesty
jsou přesné asi na pětinu, o víc horší cíl pestrost nepředřadí), aby nahoře nebylo pětkrát Německo. Kde pořadí předběhne
levnější letenku, řekne proč štítek **✓** (*i s cestou na letiště nejlevnější*, *rozumné časy*, *víc času na místě*,
*o 30 % pod obvyklou cenou*, *kratší cesta na letiště*, *levnější cesta z letiště do města*, *pestřejší výběr*…) – jen
to, co platí doslova (ne *rozumné časy* u letu s nočním odjezdem nebo bez známých časů, ne *víc času na místě*, když je
hodin míň a jen méně nocí), a proti levnější letence, kterou nabídka předběhla srovnávací cenou; *pestřejší výběr* jen
tam, kde nic jiného neplatí. Po najetí myší celá věta s rozpisem srovnávací ceny, na telefonu v rozbalené kartě cíle.
Ceny na kartách zůstávají cenou letenky;
čistě podle ceny řadí *Nejlevnější letenka*. Radar u cíle, kde doporučené pořadí vybralo jinou nabídku s dražší
letenkou, neukáže falešné *↑ zdražilo*. Server k nabídkám cíle přidává i tu nejlevnější i s cestou (`groupOptions`).
Testy: `test/rank.test.js` (tabulky vymyšlených nabídek z Prahy +200 i +300 km a Brna +200 km s reálnými odhady cesty,
k moři v květnu, chybějící odhady, stabilita, výkon a demo hledání). Výkon: 150 cílů × ~6 nabídek ~4 ms (zahřáté),
první výpočet po načtení stránky ~18 ms (Node 22).

## Doprava na letiště

**Cena nabídky je jen letenka** (+ zavazadla, když je vybereš) – podle ní řadí *Nejlevnější letenka*, filtruje *Max. cena*,
počítá kalendář, mřížka termínů, pruh *📅 Nejbližší dny*, ceny radaru i hlídané ceny. Výchozí pořadí výsledků a radaru je
[doporučené](#doporučené-pořadí) – s odhadem cesty na letiště počítá, cenu nabídky nemění. Odhad cesty z domova na letiště odletu a zpět
(na osobu) je u každé nabídky **zvlášť pod cenou** – *🚆 doprava na letiště a zpět ~100 Kč/os. · 🚌 z letiště do města
a zpět ~180 Kč/os. – průměrná cena, odhad, v ceně letenky není* – aby bylo vidět, kolik zhruba stojí, ale cenu letenky
nezkresloval (odhady bývají nepřesné). Kdo chce porovnat i s cestou, zvolí ve *Filtrech → Řazení* **Nejlevnější
i s cestou na letiště (odhad)** (`tripCzk`) – řádky pak pod cenou letenky ukážou *i s cestou ~1 290 Kč* (podle toho
se řadí), stejně řádky na telefonu, rozbalená nabídka u ceny i velké karty nahoře (*🚆 Nejlevnější i s cestou*) a patička
výsledků to řekne; i řazení *Cena + délka cesty*
počítá cenu s cestou. Srovnání letadla s vlakem / busem (*🚆 Vlakem/busem*) počítá letadlo od dveří ke dveřím, tedy
i s cestou na letiště; rozpočet nové cesty v Plánovači z posledního hledání taky. Dřív se odhad do ceny přičítal
(uložený stav má verzi cen `pv`, rozhoduje verze uložená, ne výchozí): uložené hlídání si při první kontrole vezme
novou cenu jako nový základ (bez falešného „zlevnilo“, karta pak píše *od přepočtu cen*) a **cílovou cenu přepočítá ve
stejném poměru** (cíl 2 100 Kč při ceně 3 400 Kč s dopravou → při 3 100 Kč za letenku 1 910 Kč), radar se načte
znovu, „naposledy prohlížené“ ceny se zapomenou, odložené nabídky se jednou přepočítají na letenku (bez „od
odložení“; odložené karty radaru, které rozpis ceny nemají, zmizí) a poslední výsledky ani cesta přes víc měst
z doby před změnou se neobnoví. Záloha si verzi ceny hlídání (`pv`) nese – obnovené hlídání se znovu nepřepočítá.
V *Další možnosti → Doprava na letiště* zvolíš **Na letiště: 🚌 veřejnou dopravou** (výchozí)
nebo **🚗 autem**, případně odhad neukazuješ vůbec. Vždy je to odhad (`server/lib/access.js`), ne jízdní řád ani
ceník parkoviště; hledání se kvůli němu na síť neptá (jen ceny paliva se stahují jednou denně na pozadí – viz
[Aktuální ceny paliva a nabíjení](#aktuální-ceny-paliva-a-nabíjení)).

**🚌 Veřejnou dopravou** (na osobu a jeden směr, zpět totéž):

- **Letiště ve tvém městě** → jízdenka MHD (Praha: bus 59 nebo 100 + metro, PID na 90 min 50 Kč, v aplikaci 46 Kč
  → ~50 Kč; Airport Express za 200 Kč se nepočítá – pid.cz 6. 10. 2026; Brno: IDS JMK ~30 Kč).
- **Letiště jinde** → MHD z domova na nádraží **+** vlak / bus do města letiště **za běžnou cenu konkrétního spoje**
  (*běžně* = co typicky zaplatíš, když musíš jet určitý den – ne nejlevnější akční jízdenka; na letiště navíc v danou
  hodinu, proto × 1,4, viz níže) **+** cesta z města na letiště. Vlak / bus: Praha ↔ 28 měst změřeno
  (Brno 199 Kč, Pardubice 119 Kč, Vídeň 249 Kč, Berlín 379 Kč, Krakov 418 Kč, Budapešť 569 Kč…), jinde model podle
  vzdálenosti po pásmech – obojí z živých cen RegioJetu 15. 10. 2026, viz [Vlak nebo bus místo
  letadla](#vlak-nebo-bus-místo-letadla); na kratší vzdálenost regionální jízdné ~30 Kč + 1,5 Kč/km. Z města na
  letiště: tabulka ~35 letišť do ~450 km od Česka (MHD, S-Bahn, letištní bus – např. Vídeň vlak REX7 / S7 ~140 Kč, Mnichov
  S-Bahn ~350 Kč, Berlín ~120 Kč, Drážďany ~85 Kč, Budapešť bus 100E ~170 Kč; Memmingen = letištní bus z Mnichova),
  jinde jízdenka MHD země + 20–40 Kč podle velikosti letiště. Běžná cena spoje přes hranici už je cena mezinárodního
  spoje (měřilo se na nich), takže se k ní nic nepřičítá. Model je na spojích přes hranici kalibrovaný od ~115 km
  (Praha–Drážďany, Brno–Vídeň); na kratší vzdálenost (Děčín → Drážďany, Znojmo → Vídeň, Ostrava → Katovice) se
  počítá levnější z běžné ceny jako na 115 km (~190–200 Kč) a regionálního jízdného s příplatkem za mezinárodní spoj
  – nikdy ne levněji než domácí regionální jízdenka na stejnou vzdálenost.
- **Příplatek za mezinárodní spoj** (mezi Českem, Slovenskem, Polskem a Maďarskem 30 Kč, jinak 20 % jízdného, aspoň
  50 Kč) jen tam, kde je základem nejnižší cena nebo domácí tarif: k přímému busu až na letiště a k regionálnímu spoji
  přes hranici (Bratislava → Vídeň-Schwechat, Děčín → Drážďany, Ostrava → Katovice) – na letiště jedeš konkrétním
  spojem v danou hodinu, ne akční jízdenkou.
- **Přímý bus až na letiště** z Prahy do Mnichova, Vídně a Berlína a z Brna do Vídně se počítá místo cesty přes město,
  když vyjde levněji (ceny změřené 6. 10. 2026: Praha → letiště Mnichov RegioJet 1× denně 299–499 Kč, FlixBus
  449–479 Kč; Vídeň od 369 Kč, Berlín BER od 419 Kč, Brno → Vídeň od 249 Kč; Mnichov přes město a S-Bahn ~650 Kč).
  Z Prahy do Vídně a Berlína teď vychází levněji vlak do města a S-Bahn (běžně 249 + 110 Kč, 379 + 120 Kč).
  Z Ostravy na letiště Katovice jezdí přímé busy: RegioJet ze Svinova (od 13. 12. 2026 jen ve 4:05 → letiště 5:35,
  dřív 6× denně; od 199 Kč, běžně od 400 Kč; regiojet.cz a Zdopravy.cz) a FlixBus z Náměstí Republiky (podle IDOS
  v 0:30, v prosinci i ve 13:25; cenu Letsi nezjišťuje), ověřeno 14. 12. 2026. Vychází to na 260 Kč a ~1 h 50 min
  místo 350 Kč a ~2 h 25 min přes Katovice. Odhad čas odletu nezná, proto štítek „přímým busem (RegioJet, FlixBus)“
  říká, kdo jezdí, a spoj si člověk vybere sám.
- **Změřená cesta do města letiště**: Praha → Drážďany busem FlixBus 319–339 Kč, RegioJet 369 Kč (vlak ČD / DB
  623–647 Kč; 6. 10. 2026) → počítá se 340 Kč + S-Bahn ~90 Kč, bez příplatku za mezinárodní spoj (je to cena
  konkrétních spojů, ne „od“); model podle vzdálenosti tu dával jen ~240 Kč.
- **Linec a Salcburk z Prahy**: čas podle jízdního řádu 2026 (přímý EC do Lince 3 h 45 min, do Salcburku s přestupem
  v Linci ~5 h 25 min; model dával 3 h a 4 h 05 min), cena dál z modelu (FlixBus a ÖBB ~300–600 Kč).
- **Letiště ve tvém městě v noci**: před 4:30 MHD nejede – čip *🚕 z domu ve 3:35* a *Vyraž z domu* v průběhu cesty
  počítají s taxi (čas autem bez parkování, Praha → Ruzyně ~25 min) místo denní MHD (~55 min).
- **Letiště za humny** (do 50 km a blíž než jeho město) → regionální bus / vlak rovnou na letiště (Kladno → Ruzyně,
  Bratislava → Vídeň-Schwechat).
- Země výchozího místa bez kódu země (📍 poloha, město z vyhledávání) podle nejbližšího města v datech, ne podle
  nejbližšího letiště – z Ústí nad Labem nebo Děčína (nejblíž Drážďany) se do Prahy nepočítá příplatek přes hranici
  ani česká dálniční známka.
- **Jízdné ×** násobí celý odhad (0,5 = sleva 50 % pro žáky, studenty a seniory, 0 = nepočítat).
- **🏠 Kolik tě stojí cesta na letiště** (dřív *Moje cena na letiště*): u každého letiště z náhledu odhad jedním směrem
  na osobu a pod ním, z čeho je (*Praha → Pardubice vlakem / busem ~120 + MHD Pardubice ~30 · ~1 h 45 min*). Když cestu na některé letiště znáš líp (jezdíš tam s In Kartou, se slevou, někdo tě
  vozí), zadej v *Další možnosti → Doprava na letiště* (veřejnou dopravou) u letišť z náhledu **cenu tam na osobu** –
  třeba VIE 350 Kč, BTS 270 Kč; prázdné pole = odhad (ukáže se jako nápověda v poli). Vlastní cena platí místo odhadu
  pro to letiště tam i zpět (na osobu, zpět totéž), *jízdné ×* se na ni nevztahuje, čas cesty zůstává odhad. Nejvýš
  12 letišť, celé Kč 0–5 000 (0 = někdo tě odveze); pamatuje si je prohlížeč (a 💾 záloha), do hledání jdou jako
  `accessOverride` – i u ♡ hlídaných cen a radaru. Ve výsledcích a rozpisu se u nich píše *vlastní cena* místo *odhad*
  (štítek letiště *🏠 350 Kč/os. tam*). Autem ani s *jízdné × 0* se nepoužijí. Starší server pole ignoruje a počítá odhad.
  Změna vlastní ceny není zlevnění: ♡ hlídaná cena si pamatuje, s jakými vlastními cenami letišť se počítala (otisk
  `own`), a když se při kontrole liší, neohlásí 📉 ani ↑ – cena „od změny 🏠 ceny“, nejnižší cena i graf začnou od nové.
  Když po hledání změníš vlastní cenu, *jízdné ×*, veřejnou dopravu / auto nebo pohon a spotřebu, nad výsledky se
  objeví *🔄 Cesta na letiště je teď nastavená jinak* s **↻ Přepočítat** (ceny dopravy a řazení *i s cestou* ve
  výsledcích jsou ještě podle předchozího hledání); zmizí s dalším hledáním nebo když nastavení vrátíš.
  Radar podle svých letišť pozná, jestli se ho změna týká: cena u letiště mimo jeho okruh (MUC z Brna) uložený radar
  nezahodí, u jeho letiště hledá znovu (staré karty zůstanou vidět) a nové ceny neoznačí jako „↓“. Když je 12 cen
  plných, nová ustoupí nejstarší mimo náhled letišť a toast řekne kterou; obnova ze zálohy ukáže, kolik se nevešlo.

Z Prahy na osobu tam: PRG ~50 Kč, PED ~240 Kč, KLV ~320 Kč, JCL ~330 Kč, BRQ ~350 Kč, VIE ~480 Kč, MUC ~520 Kč,
DRS ~530 Kč, BER ~540 Kč, KRK ~740 Kč, KTW ~750 Kč; z Brna: BRQ ~30 Kč, BTS ~280 Kč, VIE ~330 Kč. Skládá se z **MHD
z domova na nádraží** (ve městě s nádražím RegioJetu: Praha PID 30 min ~40 Kč, jinde jízdenka MHD země), **vlaku / busu
do města letiště** a cesty z města na letiště. Na letiště se jede **konkrétním spojem v danou hodinu**, ne nejlevnějším
spojem dne, ze kterého je změřená běžná cena a model: cena × 1,4, čas × 1,1 (nejrychlejší spoj dne → běžný). Ověřeno
10/2026: Praha → Brno RegioJet 229 Kč (út) až 399 Kč (pá), ČD railjet 269–435 Kč; Praha → Pardubice ČD ~190 Kč, RegioJet
a Leo Express 150–280 Kč, vlak 58–70 min; Praha → Karlovy Vary bus 180–270 Kč; Praha → Drážďany RegioJet od 299 Kč,
plný bus 500–750 Kč (počítá se 400 Kč). Změřené spoje (Drážďany) a jízdní řád (Linec, Salcburk) se nenásobí. Čas = jízda
+ cesta z města na letiště + ~30 min z domova na nádraží, přestup a čekání na navazující spoj. Pardubice: bus 90
z hlavního nádraží jede 150 a 120 min před odletem; České Budějovice (bus 40 jen ve dny letů) a Karlovy Vary mají lety
hlavně v létě (charter červen–září) – náhled letišť to u nich řekne (*☀️ jen letní charter*). Dřív (nejlevnější spoj dne,
bez MHD z domova) vycházelo PED ~150 Kč, KLV ~210 Kč, BRQ ~230 Kč, DRS ~430 Kč.

**🚗 Autem** (za auto, pak děleno počtem cestujících):

- **Palivo tam i zpět** = silniční km (≈ 1,25 × vzdušná čára) × spotřeba / 100 × cena. Pohon zvolíš v *Další možnosti →
  Doprava na letiště → 🚗 autem*: **⛽ nafta** (výchozí, 6 l/100 km), **⛽ benzín** Natural 95 (7 l/100 km) nebo
  **⚡ elektro** (19 kWh/100 km, nabíjení). Spotřebu můžeš změnit (jednotka se přepne l/100 km ↔ kWh/100 km a pamatuje se
  pro každý pohon zvlášť); cena je aktuální (viz [Aktuální ceny paliva a nabíjení](#aktuální-ceny-paliva-a-nabíjení)),
  nebo zadáš **vlastní cenu** v Kč/l či Kč/kWh. Formulář ukáže aktuální cenu (*nafta 50,65 Kč/l · ČSÚ, týden
  28. 9.–4. 10.*) a z ní Kč/km (*≈ 3,04 Kč/km*). Praha → Vídeň-Schwechat: 335 km × 6 l/100 km × 50,65 Kč/l = 1 018 Kč
  jedním směrem (dřívějších 2,6 Kč/km dávalo 871 Kč); elektroautem 335 km × 19 kWh/100 km × 16 Kč/kWh = 1 018 Kč.
- **Parkování u letiště podle délky cesty – online předem**: N nocí = N + 1 započatých dní; cena = **základ + sazba
  za den** nejlevnějšího oficiálního dlouhodobého parkoviště s rezervací online (nebo smluvního s kyvadlovou dopravou,
  když je zjevně levnější – Vídeň, Bratislava) – krátké stání vyjde na den dráž než dlouhé. U 18 letišť ověřeno 10/2026:
  ceny na 1, 3, 7 a 14 dní proložené nejmenšími čtverci (tabulka níže); v Pardubicích se parkuje zdarma. Ostatní
  letiště jsou **odhad** (viz pod tabulkou). Počítá se u každé nabídky podle jejích nocí (optimalizátor), ne za letiště –
  na víkend může vyjít Vídeň, na dva týdny Praha.
- **Dálniční známka / mýtné** jen v cizině (domácí známku máš): Rakousko ~320 Kč (12,80 €), Slovensko ~270 Kč
  (10,80 €), Maďarsko ~430 Kč (6 900 Ft; vše 10 dní), Slovinsko ~400 Kč (16 €, 7 dní), Švýcarsko ~1 050 Kč (rok),
  Chorvatsko a Itálie mýtné za jízdu; Německo a Polsko (A1) bez poplatku. Do Budapešti přes Slovensko, do Lublaně
  a Záhřebu přes Rakousko. Když cesta trvá déle, než známka platí, počítá se druhá.
- Autem se vracíš na letiště, kde auto stojí – návrat na jiné letiště v okolí (open-jaw) se v režimu autem nenabízí
  (zaškrtávátko *návrat i na jiné letiště v okolí* je vypnuté s vysvětlením; přílet a odlet z různých letišť cílového
  města zůstává). Stejně u nejlevnější celé cesty přes víc měst.
- **Jen tam** (parkování neznámé): počítá se, že tě někdo odveze a vrátí se – palivo tam i zpět, známka, bez parkování.
  Cesta přes víc měst s návratem domů: palivo u 1. letu i u návratu, parkování na celou plánovanou cestu (nejlevnější
  kombinace se vrací na letiště, kde auto parkuje); bez návratu domů odvoz.
- **Elektroauto** platí parkování i dálniční známky stejně jako spalovací auto – výjimky a slevy pro elektroauta (kde
  existují) se nepočítají.

**Parkování na ověřených letištích** – ceny online předem zjištěné 6. 10. 2026 (Vratislav 7. 10.) pro auto přijíždějící
27. 10. (Praha, Vídeň) a 28. 10. 2026 (ostatní), přepočet 24,4 Kč/€, 5,8 Kč/zł, 0,064 Kč/Ft; model = základ + Kč za den:

| Letiště | Parkoviště, zdroj | Online 1 / 3 / 7 / 14 dní | Pro srovnání | Model (Kč) |
|---|---|---|---|---|
| Praha | booking.prg.aero PD Holiday mimo prázdniny (příjezd 12. 11., zjištěno 18. 10. 2026; 2 / 4 / 8 / 15 dní 790 / 890 / 1 090 / 1 790 Kč) | ~740 / 840 / 1 065 / 1 690 Kč | o podzimních prázdninách 27. 10. dráž (8 dní 1 730 Kč); před T3 bez rezervace 1 000 / 1 700 / 2 500 / 3 900 Kč | 580 + 80 |
| Vídeň | Mazur s kyvadlovou dopravou | 791 / 1 420 / 2 096 / 2 828 Kč | Parkplatz C online 827 / 2 196 / 3 057 / 4 071 Kč | 850 + 150 |
| Brno | ceník brno-airport.cz od 1. 1. 2025 (online voucher stejně) | 300 / 650 / 1 300 / 2 350 Kč | – | 170 + 160 |
| Ostrava | P3–P6, airport-ostrava.cz (rezervace parkum.app stejně) | 130 Kč za každý den | P1 před terminálem 360 Kč/den | 0 + 130 |
| Pardubice | P1 + P2, airport-pardubice.cz | zdarma, bez rezervace | – | zdarma |
| Karlovy Vary | P4 / P5 online, airport-k-vary.cz | 500 Kč za započatý týden (8 dní) | P4 na místě 200 / 400 / 700 / 1 300 Kč; P7 zdarma, místo nezaručené | 500 Kč za každých započatých 8 dní |
| Bratislava | Parking Airport Bratislava, parkingairport.sk (kyvadlová doprava zdarma, ceník od 1. 10. 2026) | 35 / 41 / 50 / 90 € | letiště P2 online 36 / 55 / 95 / 170 € | 670 + 100 |
| Linec | C1 Charter, linz-airport.com (ceník od 1. 1. 2026, rezervace nejde) | 16,70 / 40 / 63 / 86 € | – | 740 + 100 \* |
| Salcburk | P3 / P7, salzburg-airport.com (sezóna 24. 10.–1. 11.; online obchod nedostupný) | 27 / 59 / 65 / 90 € | mimo sezónu 25 / 57 / 61 / 82 € | 1 170 + 70 \* |
| Mnichov | Economy, parken.munich-airport.de | 33,99 / 45,99 / 63,99 / 87,99 € | na místě 34 / 66 / 107 / 160 € | 790 + 100 |
| Norimberk | P31 / P4 Standard, parking.airport-nuernberg.de (hlavní sezóna do 8. 11.) | 38 / 91 / 131 / 192 € | 18. 11. online 30 / 65 / 87 / 129 €; P3 na místě 57 / 112 / 163 / 234 € | 1 580 + 220 \* |
| Berlín | Economy, ber.apcoa.de | 34 / 64 / 80 / 109 € | P107 na místě 24 €/den, 89 €/týden | 1 260 + 100 \* |
| Drážďany | P2 Flex Plus, parken.dresden-airport.de | 27 / 37 / 57 / 92 € | Parkhaus na místě 40 / 80 / 105 / 140 € | 540 + 120 |
| Lipsko | nejlevnější volné (P6, P2, Parkhaus), parken.leipzig-halle-airport.de | 30 / 50 / 90 / 115 € | P2 na místě 60 / 75 / 95 / 130 € | 750 + 160 |
| Katovice | P4 / P5 (online −5 %), katowice-airport.com | 37 / 66 / 132 / 189 zł | na místě 39 / 69 / 139 / 199 zł | 190 + 70 |
| Krakov | KRK Parking 350 m od terminálu, krakowairportparking.pl (oficiální parkoviště) | 80 / 120 / 200 / 280 zł | P2 / P3 na místě 160 / 200 / 280 / 420 zł | 430 + 90 |
| Vratislav | Parking D dlouhodobý, rezerwacja.airport.wroclaw.pl (rezervace aspoň 4 dny i 1–3 dny předem stejně) | 79 / 139 / 199 / 269 zł | bez rezervace 99 / 189 / 319 / 389 zł; Parking A/B/C/D online 89 / 169 / 299 / 519 zł | 630 + 70 \* |
| Budapešť | Relax Parking (bus k terminálu), parkolo.bud.hu | 5 831 / 9 150 / 13 200 / 16 725 Ft | na místě 7 800 / 12 400 / 20 400 / 32 400 Ft | 400 + 50 |

Přímka přes 1–14 dní sedí do ±15 % (jeden den do ±30 %). \* Ceník po týdnech (nebo silně degresivní), kde jedna přímka
sedí špatně: proloženo jen 3–14 dní, typickou cestu (Linec, Salcburk, Norimberk, Berlín do ±7 %; Vratislav – první den
79 zł, 7–9 dní stejně 199 zł – do ±5 %, celý online ceník 3–16 dní do ±11 %; v Karlových Varech cena po 8 dnech skočí
z 500 na 1 000 Kč a přímka je místy až o třetinu vedle) – jeden den pak vyjde až 2× dráž (Vratislav 700 Kč místo 458 Kč).
Norimberk je 28. 10. ještě v hlavní sezóně, v listopadu je o třetinu levnější. **Odhad** zůstává u ostatních letišť – z
dřívější denní sazby p (týden ≈ 8 × p): velká (p ≥ 250 Kč) základ ≈ 2,9 × p + ≈ 0,55 × p za den (Frankfurt 1 450 + 280,
Štýrský Hradec, Innsbruck, Lublaň 730 + 140), menší a regionální nižší základ ≈ 1,5 × p + ≈ 0,8 × p za den (Poznaň,
Košice 230 + 120, Budějovice 120 + 60…); letiště mimo tabulku podle velikosti.

**Kde to uvidíš:** u letišť pod polem Odkud (*~220 Kč/os. tam*, autem *~750 Kč/os. vč. parkování na 8 dní* pro typickou
délku cesty z formuláře; po najetí myší rozpis – autem *palivo 335 km × 6 l/100 km × 50,65 Kč/l = 1 018 Kč, tam i zpět
~2 036 Kč + parkování online předem ~850 Kč + 150 Kč/den × 8 dní …* a odkud je cena), u ceny nabídky (*+ doprava na
letiště a zpět 450 Kč/os.*, autem *+ autem na letiště a zpět …* s rozpisem paliva a parkování), v pruhu *📅 Nejbližší
dny* (autem se řádky Tam a Zpět sečtou na cenu celé cesty: parkování na celou cestu je u Tam – den odletu dřív = den
parkování navíc –, u Zpět jen o kolik se změní proti zadanému návratu; den, kdy by auto stálo u jiného letiště, má
v ceně i rozdíl letu k autu a zpět; např. Praha → Londýn 28. 10.–2. 11. s cenami ze 7. 10. 2026: Tam 3 145 + Zpět
818 = 3 963 Kč/os., dřív Zpět 1 473 s parkováním podruhé), v patičce
výsledků a v průvodci cestou (*Autem na letiště a zpět (nafta, parkování, odhad)*, *Elektroautem na letiště PRG …*).
*Je to dobrá cena?* dál srovnává jen cenu letenek. Uložená hledání
a hlídané ceny z doby, kdy se doprava zadávala v Kč/km (1,1 Kč/km), se převedou na výchozí odhad veřejnou dopravou;
dřívější Kč/km za auto: výchozích 2,6 → nafta za aktuální cenu, jiná hodnota → vlastní cena nafty se stejnými Kč/km
(3,5 Kč/km = 58,33 Kč/l při 6 l/100 km).

**🛫 Odkud se vyplatí letět:** nad výsledky (seznam, karty i kalendář, ne mapa) je sbalená karta, jejíž souhrn odpoví
hned – *nejlevněji z VIE (Vídeň) od 1 650 Kč/os. – o 450 Kč méně než z nejbližšího BRQ, cesta o ~2 h 40 min déle (tam
i zpět)*, nebo *nejlevněji z nejbližšího BRQ … – jiná letiště nejsou levnější*. Když je doprava na vzdálenější
letiště dražší, souhrn to řekne – *…, doprava o ~320 Kč dráž – s ní se to nevyplatí* (na osobu za celou cestu:
veřejnou dopravou tam i zpět, autem palivo, parkování na typickou délku cesty hledání a známky). Rozbalená ukáže řádek
na každé prohledané letiště (i přestupní ✈︎): odhad cesty na letiště, nejlevnější letenky na osobu (se zavazadly, když
je vybereš) a rozdíl proti nejbližšímu letišti v Kč – s jinou cenou dopravy i *(s dopravou +210 Kč)* – a v čase cesty
(u zpáteční tam i zpět); klepnutí na letiště
ukáže jen lety odtud, další klepnutí zase všechna. Minimum počítá server ze **všech** nalezených nabídek po filtrech
(i z těch, které se do výpisu nevejdou), jen z cen, které už má – žádné hledání navíc; u konkrétního cíle je nejlevnější
nabídka z každého letiště vždy i ve výpisu. Zpáteční s návratem na jiné letiště (u veřejné dopravy výchozí) se
k žádnému letišti nepočítá – filtr letišť by ji schoval a čas cesty by „tam i zpět“ neplatil; když je levnější, souhrn
dodá *s návratem na jiné letiště už od 1 617 Kč* (ve výpisu je). U „kamkoliv“ má plná karta cíle řádek *z VIE od
1 650 Kč · z BRQ od 2 100 Kč* (nejvýš 4 letiště, nejlevnější celá cesta sem z každého). Cesta přes víc měst a výsledky
uložené před touto změnou kartu nemají.

Jízdné a parkování jsou orientační (ceníky dopravců 2025/26, ~25 Kč/€, ~5,8 Kč/zł, ~0,065 Kč/Ft; parkování na
18 letištích ověřené 10/2026, jinde odhad) – skutečná cena záleží na spoji, slevách, termínu, sezóně a obsazenosti
parkoviště.

### 🏠 Kdy vyrazit

Levný let v 6:00 z Vídně, Bratislavy nebo Katovic znamená vyrazit z Brna kolem druhé v noci (do Katovic už předchozí
večer), kdy veřejná doprava nejede,
a pozdní návrat končí doma po půlnoci. Letsi proto sečte čas letu s odhadem cesty na letiště (týž odhad jako u ceny,
`server/lib/access.js`) – jen počítání s hodinami, bez jízdních řádů a bez dotazů na dopravce (`SearchHelp.reach`):

- **Z domu** = odlet − 2 h na letišti (let mimo Schengen 2,5 h) − cesta na letiště; **doma** = přílet + 45 min na letišti (vystoupení, zavazadla)
  + cesta domů – stejné časy jako srovnání s vlakem/busem (`Ground.AIRPORT_BEFORE` / `AIRPORT_AFTER`, test hlídá shodu).
- **Štítek u nabídky** jen když je to v noci: z domu před 4:30 (*⏰ z domu už ve 2:40*, autem *🚗 z domu v 1:50*) nebo
  domů mezi 0:30 a 5:00 (*🏠 domů až ~1:20*, autem *🚗 domů ~1:20*). Oranžově, když jedeš veřejnou dopravou na letiště
  mimo své město; z letiště ve tvém městě počítá s taxi nebo noční linkou, autem je čas jen pro informaci. Odlet v noci,
  kvůli kterému vyrazíš předchozí večer (třeba ve 20:35), brzký není. Po najetí myší rozpis (*Odlet 06:30 − 2 h na
  letišti − ~2 h 55 min cesta na letiště VIE (vlak / bus a MHD, odhad) = vyrazit z domu ~1:35.*). Běžné časy štítek nemají.
- **Filtr 🏠 Jen dostupné z domova** v panelu *🕐 Čas a přestupy* (jen s veřejnou dopravou na letiště): skryje nabídky,
  kde bys veřejnou dopravou vyrážel z domu před 4:30 nebo se vracel po půl jedné v noci – ne z letiště ve tvém městě
  (taxi). Let s neznámým časem nebo letiště bez odhadu cesty neskrývá; platí jen pro toto hledání jako ostatní filtry času.
- **Průvodce cestou**, *🗓️ Průběh cesty*: *🚪 Vyraž z domu nejpozději ve 3:15 (~45 min na letiště PRG + 2 h před
  odletem, odhad)* a v den letu zpět *🚪 Z ubytování na letiště VIE vyraž nejpozději ve 4:00* (cesta z města na letiště
  – k jízdě z tabulky letiště ~20 min z ubytování na zastávku a čekání na spoj; u trasy přes víc míst přejezd
  z posledního místa) s radou – brzy ráno *taxi objednej předem, nebo přespi u letiště*, po 11:00
  *check-out bývá do 11:00 – zavazadla nech na recepci*. Obojí i jako události v *📅 Do kalendáře* (.ics) v časovém
  pásmu letiště, i v noci změny času. Let mimo Schengen (podle země cíle, u letu zpět podle země, odkud letíš – i Irsko
  a Kypr, které jsou v EU, ale mimo Schengen) 2,5 h před odletem – stejně u štítku nabídky i ve filtru. Jedno místo
  pobytu a let zpět z letiště jiného města (víc měst v hledání): řádek z ubytování chybí – spočítá ho trasa *Víc míst*. S autem vráceným
  na letišti dává čas vrácení auta, s vlakem/busem místo letu se nepočítá.
- Vše je **odhad**: cesta na letiště je model podle vzdálenosti, ne jízdní řád – první a poslední spoj si ověř (IDOS).
  Počítá se, že domov a letiště odletu jsou ve **stejném časovém pásmu** (platí pro letiště v okruhu hledání v Česku,
  Rakousku, na Slovensku, v Polsku, Německu a Maďarsku).

### Aktuální ceny paliva a nabíjení

Ceny nafty a benzínu bere Letsi z otevřených dat (`server/lib/fuel.js`, `GET /api/fuel`):

- **Česko:** ČSÚ – *Průměrné spotřebitelské ceny pohonných hmot – týdenní* (DataStat API, sada
  [CENPHMT](https://data.csu.gov.cz/datastat/info/SADA/CENPHMT), otevřená data
  [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), upraveno – výběr paliv a týdne): nafta a Natural 95 v Kč/l za poslední
  úplný týden, nový týden vychází v pátek ráno. Např. 40. týden 2026 (28. 9.–4. 10.): nafta 50,65 Kč/l, Natural 95
  45,87 Kč/l.
- **Ostatní země EU** (sousedé i cíle cest autem – Chorvatsko, Itálie, Francie, Španělsko…) a záloha pro Česko: Evropská komise –
  [Weekly Oil Bulletin](https://energy.ec.europa.eu/data-and-analysis/weekly-oil-bulletin_en), ceny s daněmi (EUR za 1000 l
  k pondělí; © Evropská unie, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), upraveno – výběr zemí, přepočet na
  Kč/l), na Kč aktuálním kurzem. Platí cena v zemi, odkud jedeš (z Bratislavy slovenská nafta, z Vídně rakouská,
  přejezd po Chorvatsku chorvatská; země mimo EU → česká cena). Českou cenu z bulletinu Letsi vezme, jen když ČSÚ neodpoví nebo je o víc než týden starší.
- **Obnovení:** každý zdroj nejvýš jednou za 24 hodin (po chybě znovu za 2 h, timeout 8 s). Hledání na síť nikdy
  nečeká – počítá s posledními staženými cenami a nové stáhne na pozadí. Když zdroje nejsou k dispozici, platí
  **vestavěné ceny s datem** (ČSÚ za 40. týden 2026, bulletin k 28. 9. 2026 při kurzu ECB 24,397 Kč/€) s popiskem
  *orientačně, k 28. 9. 2026*. DEMO (`ATLAS_MOCK=1`) a `FUEL_LIVE=0` = pevné ceny bez sítě.
- **⚡ Elektroauto:** na cestě po dálnici se počítá rychlonabíjení (DC), odhad **16 Kč/kWh** (běžně 13–22 Kč/kWh), popisek
  *nabíjení DC ~16 Kč/kWh (ceníky ČEZ, PRE, E.ON, IONITY, Tesla – stav 6. 10. 2026)*. Ceny nabíjení bez předplatného
  (ad hoc) podle ceníků provozovatelů k **6. 10. 2026**:

  | Provozovatel | Kč/kWh |
  |---|---|
  | ČEZ | 16,90 (AC) / 22,90 (DC) |
  | PRE | 13 (AC) / 15 (DC) |
  | E.ON | 10,50–20 |
  | IONITY | 21 (DC) |
  | Shell Recharge¹ | 15 |
  | MOL Plugee¹ | 14,50 (AC) / 15,50 (DC) |
  | Tesla Supercharger – auta jiných značek¹ | 8–14 (DC) |

  ¹ ze sekundárních zdrojů. Skutečná cena se liší podle provozovatele, výkonu nabíječky a členství či předplatného (s ním
  bývá nabíjení levnější, doma ještě levnější) – kdo nabíjí jinak, zadá *vlastní cenu*. Tabulka je v
  `server/lib/fuel.js` (`EV_DC`) a v `GET /api/fuel` (`ev`).

## Z letiště do města

„Levná“ letenka na vzdálené letiště levná být nemusí: z Paříže-Beauvais jede do Paříže autobus za 17,90 € a 1 h 15,
z Girony do Barcelony za 22 €, z Torpu do Osla za 289 NOK a přes hodinu a půl – a to každým směrem. Letsi proto
u každé nabídky ukáže, kolik stojí a jak dlouho trvá cesta z letiště příletu do města (a z města na letiště odletu),
a v *Další možnosti → Z letiště do města* (**ukázat cestu z letiště do města**, výchozí) ji pod cenou ukáže tam i zpět,
na osobu – do ceny letenky se nepřičítá.

- **Štítek u nabídky:** *🚌 z letiště BVA do Paříže 17,90 € (~440 Kč) · 1 h 15*; návrat z jiného letiště v cíli
  (open-jaw) má vlastní štítek *🚆 zpět na letiště CDG 14 € (~340 Kč) · 35 min* (nahrazuje dřívější *✈ zpět z CDG*).
  **Žlutě**, když cesta stojí přes **350 Kč/os.** jedním směrem nebo trvá **přes hodinu** – Beauvais, Charleroi,
  Hahn, Weeze, Girona, Reus, Skavsta, Västerås, Torp, Southend, Memmingen, Keflavík, Malpensa (vlak 15 €), Marseille
  (autobus 15 €), Newark (vlak 17,25 $), istanbulská letiště (autobus ~1,5 h), Tokio-Narita (vlak ~1 h 20) a Phuket
  (autobus ~1 h 15). Mez je 350 Kč, ne 300 Kč, aby se nezvýrazňovala Paříž-CDG a Orly ani Řím-Fiumicino
  (vlak / metro za 14 € ≈ 340 Kč, do 35 min) – tam je to cena běžné cesty do města, ne past. Po najetí myší rozpis:
  čím a kam, jízdné v místní měně, čas, poznámka (online předem / na místě dráž, rychlejší dražší spoj), zdroj
  a datum ověření; u odhadu z čeho vychází. U cesty přes víc měst má štítky každý let (z města na letiště odletu
  a z letiště příletu do města, doma ne). Štítek nahrazuje dřívější *📏 X km od centra*.
- **Pod cenou:** *🚌 z letiště do města a zpět ~780 Kč/os.* v šedém řádku s dopravou na letiště (průměrná cena, odhad –
  v ceně letenky není). Řazení *Nejlevnější i s cestou na letiště (odhad)* ji počítá (`tripCzk`), cena, kalendář
  a filtry ne. Vypnutá volba řádek neukazuje – štítky zůstanou.
- **Průvodce cestou:** v kroku ✈️ Let a v časové ose řádky *Z letiště BVA → Paříž · autobus Aérobus do Paris Porte
  Maillot · ~1 h 15 min · 17,90 € (~440 Kč)/os.* a *Paříž → letiště ORY · metro 14 · ~25 min · 14 € (~340 Kč)/os.*,
  ve Shrnutí položka **Doprava z letiště do města a zpět (odhad)** – jen když byla v ceně hledání. Úsek, který nahradí
  auto půjčené na letišti příletu (nebo vrácené na letišti odletu), odpadá. U trasy přes víc míst je jízdné u přejezdu
  z letiště na první místo a z posledního místa na letiště, leží-li to místo ve městě letiště (do 25 km).
- **V noci taxi s pevnou cenou:** vyráží-li se z ubytování na letiště, nebo přistává-li se, před 5:00 či od 23:00, MHD
  a letištní vlaky obvykle nejezdí. U letišť s **úřední pevnou cenou taxi** do centra (tabulka níže) průvodce ten úsek
  počítá taxíkem – cena za auto (noční jen v nočních hodinách taxi – Atény 0–5 h, Florencie 22–6 h –, jinak denní;
  u rozpětí podle části města horní) děleno počtem dospělých, nad 4 osoby další auto – podle času příletu nebo odchodu
  z ubytování (i u letů mezi místy trasy) – a v časové ose napíše *· v noci taxi, pevná cena 55 € za auto (v odhadu ceny započteno)*, v kroku Let
  a ve Shrnutí u dopravy *taxi na letiště FCO (noc) 55 € za auto*. U ostatních letišť zůstává *v noci spíš taxi
  (v odhadu ceny je MHD)*. Výsledky hledání (bez známých časů cesty z ubytování) počítají dál MHD.
- **Hlídané ceny** uložené před touto volbou se dál počítají bez cesty do města, ať jde nová cena porovnat s dřívější;
  dotaz na API bez pole `arrival` taky (viz [API](#api)).

**Odkud jsou čísla** (`data/arrival.json`, `server/lib/arrival.js`) – na osobu a jeden směr, jízdenka pro dospělého,
nejlevnější běžná cesta letištním busem, vlakem nebo metrem do centra; kde z letiště veřejná doprava nejezdí (Hurghada,
Šarm aš-Šajch, Marsa Alam, Akaba, Djerba; k terminálu Punta Cany a Tivatu), 🚕 taxi – cena za auto děleno dvěma; „od“ = cena online předem; kde je známá i
běžná cena v den cesty (pole `typ` – Stansted Express od 9,90 £, běžně 21 £; flibco Charleroi od 14,99 €, v den odjezdu
~19 €; Terravision Bergamo od 5 €, běžně 8 €; Memmingen flibco online od 6,99 €, běžně ~15 € (Allgäu Airport Express online 15 €, v autobuse 20 €); Funchal 702 předem 2 €,
na palubě 2,65 €; Luton od 10 £, běžně ~17 £; Manchester od 2,90 £, běžně ~6 £; Torp-ekspressen od 289 NOK, běžně
~360 NOK), štítek ukáže obě a do odhadu ceny cesty (Kč) jde ta běžná. U Stanstedu a Lutonu je běžná cena bezkontaktní
jízdné mimo špičku z [vyhledávače jízdného TfL](https://api.tfl.gov.uk/Stoppoint/910GSTANAIR/FareTo/910GLIVST)
(Stansted – Liverpool Street 21 £, ve špičce 23 £; Luton Airport Parkway – St Pancras 12,30 £ + Luton DART 4,90 £, ověřeno
23. 10. 2026); u Manchesteru a Torpu je běžná cena jen ze sekundárních zdrojů (²; oficiální stránka cenu v den cesty
neuvádí) a poznámka štítku to říká. Kde se cena
v den cesty neliší, „od“ se nepíše (Heathrow metro 5,90 £ kdykoli podle TfL, Flybus Keflavík pevně 3 999 ISK); Southend:
Off-Peak 13,40 £ platí i v den cesty (ve špičce 20,10 £). Bez běžné ceny zůstávají Flygbussarna ve Stockholmu (Skavsta,
Arlanda, Västerås) a flibco Hahn – cenu v den cesty neuvádí oficiální ani důvěryhodný sekundární zdroj. Cesta *na*
letiště (odlet, `access.js`) počítá s cenou „od“ – jízdenka na odlet se kupuje předem:

1. **Ověřená tabulka 166 letišť** z oficiálních stránek letiště, dopravce nebo dopravního svazu, **ověřeno 7. a 18. 10.
   2026**: 74 z prvního kola, 59 nejčastějších dalších cílů z Prahy a okolí (živé hledání „kamkoli“ ve třech obdobích –
   britská regionální letiště, Itálie, Francie, Kanáry, Madeira, Řecko, Balkán, Kavkaz, Maroko, Perský záliv, Thajsko,
   Male, Cancún, New York, Tokio) a 24 dalších (18. 10.: řecké a španělské ostrovy, Chorvatsko, turecká letoviska,
   Pobaltí, Jordánsko, taxi v Egyptě, Akabě a na Djerbě); stránky, které se z cloudu nenačtou, ověřené ve skutečném Chromu (PC, `research/
   arrival-check-2.md` na větvi `pc-research`). **23. 10. 2026** znovu ověřených ~40 nejčastějších letišť českých
   nízkonákladových cest; opraveno: Stansted běžně 21 £ (TfL, dřív 23 £ ze sekundárního zdroje), Gatwick z TfL (oficiální),
   Alicante C-6 4,70 € (od 24. 7. 2026), Soluň 01X 2 € (od 12/2024), Amsterdam NS 5,50 €, Istanbul Havaist HVL-9 470 TRY,
   Treviso Barzi končí na Tronchettu (ne Piazzale Roma). **28. 11. 2026** 4. kolo: Podgorica, Ho Či Minovo Město, Hanoj,
   Bali (Kuta), Kolombo, Toronto, Curych a Punta Cana (taxi); **29. 11. 2026** Tivat (taxi). U 29 letišť (²) jen sekundární zdroj – oficiální stránka cenu neuvádí,
   ukazuje ji až po vyplnění formuláře nebo se nedala načíst; u 21 dalších je jízdné oficiální a jen čas jízdy ze
   sekundárních zdrojů nebo odhadem (uvedeno v poznámce). Přepočet na Kč kurzem ČNB k 6. 10. 2026 (MAD, EGP, AED, ALL, RSD, MDL, GEL, AMD, QAR, MVR,
   JOD, TND, LKR, VND, DOP kurzy ostatních měn k 30. 9. 2026), zaokrouhleno na 10 Kč a aspoň 10 Kč (městský autobus v Tbilisi,
   Batumi, Kišiněvě, Ho Či Minově Městě nebo na Bali stojí méně).
2. **Letiště z tabulky [cesty na letiště](#doprava-na-letiště)** (~35 letišť do ~450 km od Česka, `access.js`) – stejný
   spoj obráceně (Vídeň, Mnichov, Berlín, Drážďany…), s popiskem odhad. Letiště v obou tabulkách mají stejné jízdné „od“
   a čas: podle ověření 10/2026 se v `access.js` opravily Memmingen (450 → 370 Kč, online od 15 €; 19. 10. flibco od 6,99 € → 170 Kč), Frankfurt (155 → 170
   Kč), Krakov (80 → 110 Kč), Budapešť (140 → 170 Kč) a Záhřeb (200 → 220 Kč); test hlídá shodu.
3. **Odhad** pro ostatní letiště: vzdálenost do centra (letiště metropole s víc letišti od jejího středu, jinak typicky
   15 km u velkého, 10 km u středního a 6 km u malého letiště) → regionální jízdné z cesty na letiště (30 Kč + 1,5 Kč/km;
   15 min + 1,1 min/km + 10 min čekání) × cenová hladina země 1–5 z přehledu zemí (×0,5 / ×1 / ×2 / ×2,8 / ×4), aspoň
   jízdenka MHD země. Na ověřené tabulce dává odhad v geometrickém průměru ~1,2× skutečné ceny, u ~60 % letišť do
   dvojnásobku (test) – městský autobus za pár korun (Tbilisi, Dauhá, Bari) i expres za 10–15 € (Řím, Milán, Marseille)
   jeden vzorec netrefí, proto se nejčastější cíle ověřují. Odhadem zůstává mimo jiné Bournemouth (jediná linka
   z letiště do města, 737, měla licenci jen do 11. 9. 2026).

| Letiště | Čím do centra | Jízdné | Kč | Čas | Zdroj |
|---|---|---|---|---|---|
| BVA Paříž | autobus Aérobus do Paris Porte Maillot | 17,90 € | 440 ⚠ | 1 h 15 | [aeroportparisbeauvais.com](https://www.aeroportparisbeauvais.com/acces-et-parking/navette-aerobus-paris-aeroport) |
| CDG Paříž | vlak RER B do centra (Gare du Nord, Châtelet) | 14 € | 340 | 35 min | [iledefrance-mobilites.fr](https://www.iledefrance-mobilites.fr/titres-et-tarifs/detail/ticket-paris-region-aeroports) |
| ORY Paříž | metro 14 do Châtelet | 14 € | 340 | 25 min | [iledefrance-mobilites.fr](https://www.iledefrance-mobilites.fr/titres-et-tarifs/detail/ticket-paris-region-aeroports) |
| CRL Brusel | autobus flibco do Bruxelles-Midi | od 14,99 €, běžně ~19 € | 460 ⚠ | 55 min | [flibco.com](https://www.flibco.com/en/shuttle/bus-brussels-charleroi-airport) |
| BRU Brusel | autobus STIB Airport Line 12 do evropské čtvrti | 7,90 € | 190 | 30 min | [stib-mivb.be](https://www.stib-mivb.be/travel/other-mobility-solutions/airport-line) |
| STN Londýn | vlak Stansted Express do Liverpool Street | od 9,90 £, běžně 21 £ | 600 ⚠ | 48 min | [stanstedexpress.com](https://www.stanstedexpress.com/tickets-fares/ticket-types) |
| LTN Londýn | Luton DART + vlak Luton Airport Express do St Pancras | od 10 £, běžně ~17 £ | 490 ⚠ | 32 min | [london-luton.co.uk](https://www.london-luton.co.uk/to-and-from-lla/trains/luton-airport-express) |
| LGW Londýn | vlak Southern / Thameslink do Victoria nebo London Bridge | 10,70 £ | 310 | 35 min | [api.tfl.gov.uk](https://api.tfl.gov.uk/Stoppoint/910GGTWK/FareTo/910GVICTRIC) |
| LHR Londýn | metro Piccadilly line do centra | 5,90 £ | 170 | 50 min | [api.tfl.gov.uk](https://api.tfl.gov.uk/Stoppoint/940GZZLUHRC/FareTo/940GZZLUPCC) |
| SEN Londýn | vlak Greater Anglia do Liverpool Street | od 13,40 £ (Off-Peak) | 390 ⚠ | 52 min | [greateranglia.co.uk](https://www.greateranglia.co.uk/train-times/southend-airport-to-london-liverpool-street) |
| MAN Manchester | vlak do Manchester Piccadilly | od 2,90 £, běžně ~6 £ ² | 170 | 20 min | [tpexpress.co.uk](https://www.tpexpress.co.uk/travelling-with-us/routes/trains-from-manchester-airport-to-manchester-piccadilly) |
| EDI Edinburgh | autobus Airlink 100 na Waverley Bridge | 6 £ | 170 | 30 min | [lothianbuses.com](https://www.lothianbuses.com/our-services/airport-buses/) |
| DUB Dublin | městský autobus Dublin Bus 16 do centra | 2,60 € | 60 | 40 min | [dublinbus.ie](https://www.dublinbus.ie/journey-information/dublin-airport-hub) |
| BGY Milán | autobus Terravision do Milano Centrale | od 5 €, běžně 8 € | 200 | 50 min | [terravision.eu](https://www.terravision.eu/airport_transfer/bus-bergamo-airport-milan/) |
| MXP Milán | vlak Malpensa Express do Milano Cadorna | 15 € | 370 ⚠ | 37 min | [malpensaexpress.it](https://www.malpensaexpress.it/en/travel-documents/tickets/) |
| LIN Milán | metro M4 do San Babila | 2,20 € | 50 | 12 min | [atm.it](https://www.atm.it/en/ViaggiaConNoi/InfoTraffico/Pages/M4passengerserviceinformation2.aspx) |
| TSF Benátky | autobus Barzi Service do Mestre a na Tronchetto | 10 € | 240 | 40 min | [barziservice.com](https://barziservice.com/en/travel-with-us/treviso-airport-line/) |
| VCE Benátky | autobus ACTV 5 Aerobus na Piazzale Roma | 10 € | 240 | 20 min | [veneziaunica.it](https://www.veneziaunica.it/en/buy-tickets/airport-transfers-marco-polo-and-canova) |
| CIA Řím | autobus SIT Bus Shuttle do Roma Termini | 6 € | 150 | 40 min | [sitbusshuttle.com](https://www.sitbusshuttle.com/en/transfer-ciampino-airport/) |
| FCO Řím | vlak Leonardo Express do Roma Termini | 14 € | 340 | 32 min | [trenitalia.com](https://www.trenitalia.com/en/connections/leonardo-express.html) |
| NAP Neapol | autobus Alibus na Napoli Centrale a do přístavu | 5 € | 120 | 15 min | [aeroportodinapoli.it](https://www.aeroportodinapoli.it/en/by-bus) |
| BLQ Boloňa | Marconi Express na Bologna Centrale | 8,20 € | 200 | 7 min | [marconiexpress.it](https://www.marconiexpress.it/en/tickets/fares/) |
| PSA Pisa | PisaMover na Pisa Centrale | 6,50 € | 160 | 5 min | [trenitalia.com](https://www.trenitalia.com/it/regionale/collegamenti-regionale/collegamenti-con-l-aeroporto-galileo-galilei-di-pisa.html) |
| FLR Florencie | tramvaj T2 do centra (Unità – Santa Maria Novella) | 2 € | 50 | 20 min | [files.at-bus.it](https://files.at-bus.it/s3fs-public/documents/Nuove%20tariffe%20AT%202026.pdf) |
| NYO Stockholm | autobus Flygbussarna do Stockholm C (Cityterminalen) | od 229 SEK | 500 ⚠ | 1 h 20 | [flygbussarna.se](https://www.flygbussarna.se/en/skavsta) |
| ARN Stockholm | autobus Flygbussarna do Stockholm C (Cityterminalen) | od 129 SEK | 280 | 40 min | [flygbussarna.se](https://www.flygbussarna.se/en/arlanda) |
| VST Stockholm | autobus Flygbussarna do Stockholm C (Cityterminalen) | od 229 SEK | 500 ⚠ | 1 h 20 | [flygbussarna.se](https://www.flygbussarna.se/en/vasteras) |
| GOT Göteborg | autobus Flygbussarna do Göteborg C | 129 SEK | 280 | 20 min | [flygbussarna.se](https://www.flygbussarna.se/en/landvetter) |
| TRF Oslo | autobus Torp-ekspressen do centra Osla | od 289 NOK, běžně ~360 NOK ² | 820 ⚠ | 1 h 35 | [torpekspressen.no](https://www.torpekspressen.no/billetter-og-priser/) |
| OSL Oslo | regionální vlak Vy na Oslo S | 129 NOK | 290 | 23 min | [visitoslo.com](https://www.visitoslo.com/no/transport/transport-flyplass/oslo-gardermoen) ² |
| HHN Frankfurt | autobus flibco do Frankfurt Hbf | od 18,99 € | 460 ⚠ | 2 h 10 | [flibco.com](https://www.flibco.com/en/shuttle/bus-frankfurt-hahn-airport) |
| FRA Frankfurt | S-Bahn S8 / S9 do centra (Hauptbahnhof ~11 min) | 6,90 € | 170 | 15 min | [vgf-ffm.de](https://www.vgf-ffm.de/fileadmin/VGF/Tickets__Tarife__Plaene/Fahrpreise/Documents/Preisliste_2026.pdf) |
| NRN Düsseldorf | autobus Airport Weeze Shuttle do Düsseldorf Hbf | 24 € | 590 ⚠ | 1 h 15 | [airport-weeze.com](https://airport-weeze.com/en/neuer-busdienst-vom-hauptbahnhof-duesseldorf-zum-airport-weeze/) |
| DUS Düsseldorf | S-Bahn / tramvaj U80 na Düsseldorf Hbf | 3,80 € | 90 | 18 min | [vrr.de](https://www.vrr.de/fileadmin/user_upload/pdf/service/downloads/Weitere_Broschueren_und_Tarifinformationen/VRR_Preise_2026.pdf) |
| CGN Kolín nad Rýnem | S-Bahn S19 na Köln Hbf | 4 € | 100 | 15 min | [vrs.de](https://www.vrs.de/fileadmin/01_Tickets/Rheinlandtarif/VRS_Preistabelle_06-2026_final.pdf) |
| FMM Mnichov | autobus flibco do München Hbf (ZOB), 15× denně od 1. 10. 2026 | od 6,99 €, běžně ~15 € | 370 ⚠ | 1 h 25 | [flibco.com](https://www.flibco.com/en/shuttle/bus-munich-memmingen-airport) |
| GRO Barcelona | autobus Sagalés Airport Line na Barcelona Nord | 22 € | 540 ⚠ | 1 h 15 | [sagalesairportline.com](https://www.sagalesairportline.com/en) |
| REU Barcelona | autobus Monbus na Barcelona Sants | 18,50 € | 450 ⚠ | 1 h 40 | [catalunya.monbus.es](https://catalunya.monbus.es/wp-content/uploads/2026/04/H_AeropuertoReus_2026-04.pdf) |
| BCN Barcelona | autobus Aerobús na Plaça de Catalunya | 7,45 € | 180 | 35 min | [aerobusbarcelona.es](https://aerobusbarcelona.es/en/rates/) |
| MAD Madrid | autobus Exprés Aeropuerto na Atochu | 5 € | 120 | 35 min | [emtmadrid.es](https://www.emtmadrid.es/Aeropuerto?lang=en-GB) |
| AGP Málaga | autobus A Express do centra | 4 € | 100 | 15 min | [aena.es](https://www.aena.es/en/malaga-costa-del-sol/getting-there/bus.html) |
| ALC Alicante | autobus C-6 do centra a na nádraží | 4,70 € | 110 | 25 min | [alicante.vectalia.es](https://alicante.vectalia.es/notificacion/modificacion-tarifas-2/) |
| PMI Palma | autobus EMT A1 na Plaça d'Espanya | 5 € | 120 | 25 min | [aena.es](https://www.aena.es/en/palma-de-mallorca/getting-there/bus.html) |
| VLC Valencie | metro 3 / 5 do centra (Xàtiva, Colón) | 4,80 € | 120 | 20 min | [metrovalencia.es](https://www.metrovalencia.es/en/fares/) |
| SVQ Sevilla | autobus EA (Tussam) do centra | 6 € | 150 | 35 min | [tussam.es](https://www.tussam.es/en/node/1397) |
| OPO Porto | metro E na Trindade | 2,25 € | 50 | 27 min | [en.metrodoporto.pt](https://en.metrodoporto.pt/pages/397) |
| LIS Lisabon | metro (červená linka) do centra | 1,90 € | 50 | 20 min | [metrolisboa.pt](https://www.metrolisboa.pt/en/2025/12/19/new-fares-2026-2/) |
| FAO Faro | autobus Próximo 16 na autobusové nádraží | 2,50 € | 60 | 15 min | [citiesinsider.com](https://citiesinsider.com/country/portugal/faro/guides/faro-transport/de) ² |
| ATH Atény | autobus X95 na Syntagma | 5,50 € | 130 | 1 h | [oasa.gr](https://www.oasa.gr/en/visit-athens/airport-express-bus-lines/) |
| SKG Soluň | autobus 01X do centra a na nádraží | 2 € | 50 | 45 min | [emakedonia.gr](https://www.emakedonia.gr/43-1731267976-p0bulpvmd3-731098) ² |
| LCA Larnaka | městský autobus do centra (Finikoudes) | 2,70 € (karta Motion 2 €) | 70 | 20 min | [publictransport.com.cy](https://www.publictransport.com.cy/cms/page/cash-tickets) |
| PFO Pafos | městský autobus 612 do Kato Pafos (přístav) | 2 € (po 21:00 3 €) | 50 | 35 min | [pafosbuses.com](https://www.pafosbuses.com/tickets) |
| MLA Valletta | autobus Airport Direct TD4 do Valletty | 3 € | 70 | 25 min | [publictransport.com.mt](https://www.publictransport.com.mt/easy-and-convenient-airport-transfers-with-airport-direct/) |
| DBV Dubrovník | autobus Platanus ke starému městu a do Gruže | 10 € | 240 | 35 min | [platanus.hr](https://platanus.hr/dubrovnik-airport-shuttle/) |
| SPU Split | autobus Platanus na autobusové nádraží | 10 € | 240 | 30 min | [platanus.hr](https://platanus.hr/split-airport-shuttle-bus/) |
| ZAG Záhřeb | autobus Pleso prijevoz na autobusové nádraží | 9 € | 220 | 35 min | [plesoprijevoz.hr](https://www.plesoprijevoz.hr/en) |
| BUD Budapešť | autobus 100E na Deák Ferenc tér | 2 500 Ft | 170 | 40 min | [bkk.hu](https://bkk.hu/en/tickets-and-passes/prices/airport-shuttle-bus-single-ticket/) |
| OTP Bukurešť | vlak CFR na Gara de Nord | 6,50 lei | 30 | 25 min | [cfrcalatori.ro](https://www.cfrcalatori.ro/en/bucuresti-nord-railway-station-henri-coanda-airport/) |
| SOF Sofie | metro M4 do centra (Serdika) | 0,80 € | 20 | 25 min | [metropolitan.bg](https://www.metropolitan.bg/en/information-for-citizens/trip-cards-sofia-metro) |
| KRK Krakov | vlak Koleje Małopolskie na Kraków Główny | 20 zł | 110 | 20 min | [krakowairport.pl](https://krakowairport.pl/en/train-en) |
| WAW Varšava | vlak SKM / KM nebo autobus 175 do centra | 4,40 zł | 20 | 30 min | [wtp.waw.pl](https://www.wtp.waw.pl/en/public-transport-step-by-step/airports-transport/) |
| WMI Varšava | autobus KM na nádraží Modlin + vlak KM do centra | 20 zł | 110 | 1 h | [mazowieckie.com.pl](https://www.mazowieckie.com.pl/en/travelers-area/airport-ticket-special-offer) |
| GDN Gdaňsk | autobus 210 na Gdańsk Główny | 4,80 zł | 30 | 40 min | [airport.gdansk.pl](https://www.airport.gdansk.pl/en/before-travel/getting-to-the-airport/bus) |
| AMS Amsterdam | vlak NS na Amsterdam Centraal | 5,50 € | 130 | 17 min | [rijdendetreinen.nl](https://www.rijdendetreinen.nl/en/tickets/schiphol-airport/amsterdam-centraal) ² |
| EIN Eindhoven | autobus Hermes 400 na Eindhoven Centraal | 5,15 € | 130 | 20 min | [eindhovenairport.nl](https://www.eindhovenairport.nl/en/public-transport) |
| RTM Rotterdam | autobus 33 + metro E do centra | 5,50 € | 130 | 20 min | [ret.nl](https://www.ret.nl/en/home/travel-products/tourist/rotterdam-the-hague-airport.html) |
| KEF Reykjavík | autobus Flybus na terminál BSÍ | 3 999 ISK | 710 ⚠ | 45 min | [flybus.is](https://flybus.is/keflavik-reykjavik-airport-transfer/) |
| IST Istanbul | autobus Havaist HVL-9 na Taksim | 470 TRY | 210 ⚠ | 1 h 30 | [hava.ist](https://www.hava.ist/) |
| SAW Istanbul | autobus Havabüs na Taksim | 485 TRY | 210 ⚠ | 1 h 30 | [havabus.com](https://www.havabus.com/yolcuservisi/taksim-sabihagokcenhavalimani.aspx) |
| TLV Tel Aviv | vlak Israel Railways do Tel Avivu (HaHagana, Savidor) | 13,50 ILS | 100 | 20 min | [visit.tel-aviv.gov.il](https://visit.tel-aviv.gov.il/move/airport) |
| RAK Marrákeš | autobus 19 (ALSA) na Jemaa el-Fna | 30 MAD | 70 | 25 min | [pointswithacrew.com](https://www.pointswithacrew.com/how-to-use-marrakech-airport-bus-19-to-marrakech-city-center-a-step-by-step-guide/) ² |
| CMN Casablanca | vlak ONCF do Casa Voyageurs | 50 MAD | 110 | 30 min | [onda.ma](https://www.onda.ma/fr/Nos-A%C3%A9roports/A%C3%A9roport-Casablanca-Mohammed-V/Acc%C3%A8s-Facilitations/Par-train) |
| DXB Dubaj | metro Red Line do centra (Burj Khalifa / Dubai Mall) | 7,50 AED | 40 | 27 min | [rta.ae](https://www.rta.ae/wps/portal/rta/ae/public-transport/Nol-Fares) |
| BKK Bangkok | vlak Airport Rail Link na Phaya Thai | 45 THB | 30 | 26 min | [railtravelstation.com](https://railtravelstation.com/airport-rail-link-city-line-suvarnabhumi-airport-to-bangkok-city-by-train/) ² |
| TFS Los Cristianos | autobus TITSA 40 do Los Cristianos a Playa de las Américas | 3,70 € | 90 | 40 min | [titsa.com](https://www.titsa.com/images/PDF_aeroexpress_web_linea40.pdf) |
| LPA Las Palmas | autobus Global 60 / 91 do centra (San Telmo) | 2,30 € | 60 | 20 min | [guaguasglobal.com](https://guaguasglobal.com/en/routes-timetables/touristic-information/airport/) |
| FUE Puerto del Rosario | autobus Tiadhe 3 do centra Puerto del Rosario | 1,45 € | 40 | 15 min | [tiadhe.com](https://tiadhe.com/en/line-03/) |
| OVD Oviedo | autobus ALSA na autobusové nádraží | 9 € | 220 | 45 min | [ctaconecta.com](https://www.ctaconecta.com/es/preguntas-frecuentes-2/) |
| FNC Funchal | autobus 702 (dříve 113) do centra Funchalu | od 2 €, na palubě 2,65 € | 60 | 50 min | [siga.madeira.gov.pt](https://siga.madeira.gov.pt/public/index.php/tiim) |
| CFU Kerkyra | městský autobus 15 na náměstí San Rocco | od 1,30 € | 30 | 15 min | [astikoktelkerkyras.gr](https://astikoktelkerkyras.gr/en/tickets/) |
| CHQ Chania | autobus KTEL na autobusové nádraží | 2,20 € | 50 | 25 min | [e-ktel.com](https://www.e-ktel.com/) |
| JSI Skiathos | autobus do města ke konečné u přístavu (zastávka 0) | 3 € | 70 | 10 min | [skiathostransports.gr](https://skiathostransports.gr/en/tickets/) |
| TIA Tirana | letištní autobus k Opeře na Skanderbegově náměstí | 400 ALL | 110 | 35 min | [tirana-airport.com](https://www.tirana-airport.com/en/transport-and-directions/15/By-Bus) |
| BEG Bělehrad | minibus A1 na náměstí Slavija | 400 RSD | 80 | 30 min | [bgprevoz.rs](https://bgprevoz.rs/vesti/nove-cene-prevoza-na-minibus-ekspres-linijama) |
| RMO Kišiněv | trolejbus 30 do centra (bulvár Ștefan cel Mare) | 7 MDL | 10 | 30 min | [rtec.md](https://rtec.md/tarife/) |
| HKT Phuket | letištní autobus 8411 na autobusové nádraží Phuket Town | 100 THB | 60 ⚠ | 1 h 15 | [phuket.airportthai.co.th](https://phuket.airportthai.co.th/) ² |
| KBV Krabi | letištní autobus 8415 do Krabi Town (pokračuje do Ao Nangu) | 90 THB | 60 | 30 min | [krabibus.com](https://krabibus.com/) |
| CNX Čiang Mai | městský autobus RTC (okružní linky z letiště) do starého města | 50 THB | 30 | 30 min | [aseannow.com](https://aseannow.com/thailand-news/chiang-mai-city-buses-to-resume-on-august-31-r3432/) ² |
| MLE Male | autobus R3 přes most Sinamalé do Male (West Park) | 10 MVR | 10 | 25 min | [maldivesairport.com](https://maldivesairport.com/transport/taxi-bus) ² |
| CUN Cancún | autobus ADO z letiště na autobusové nádraží ADO v centru | 145 MXN | 180 | 55 min | [international.ado.com.mx](https://international.ado.com.mx/result?retailerPartnerNumber=343401&departureArea=MXCUNCA&arrivalStation=MXCUNCAB&pax=1) |
| JFK New York | AirTrain do Jamaica + metro E do Manhattanu (Penn Station) | 11,75 USD | 250 | 50 min | [jfkairport.com](https://www.jfkairport.com/transportation/public-transport) |
| EWR New York | AirTrain + vlak NJ Transit do New York Penn Station | 17,25 USD | 370 ⚠ | 30 min | [njtransit.com](https://www.njtransit.com/destinations/newark-liberty-international-airport) |
| NRT Tokio | vlak Keisei Main Line (Limited Express) do Keisei-Ueno | 1 060 JPY | 150 ⚠ | 1 h 20 | [keisei.co.jp](https://www.keisei.co.jp/keisei/tetudou/fare/pdf/145a.pdf) |
| HND Tokio | vlak Keikyu do stanice Shinagawa | 330 JPY | 50 | 11 min | [keikyu.co.jp](https://www.keikyu.co.jp/ride/ticket/) |
| AYT Antalya | tramvaj AntRay T1A do centra (İsmetpaşa u Kaleiçi) | 50 TRY | 20 | 31 min | [antalyakart.com.tr](https://www.antalyakart.com.tr/Page/Faqs) |
| BJV Bodrum | autobus Havaş do centra Bodrumu (Merkez Otogar) | 270 TRY | 120 | 45 min | [havas.net](https://www.havas.net/otobus-hizmetleri) |
| KUT Kutaisi | letištní shuttle bus do centra (Kutaisi Tourism Center) | 5 GEL | 40 | 40 min | [kutaisi.travel](https://kutaisi.travel/en/10093/shuttle-buses-will-serve-passengers-from-kutaisi-international-airport-to-the-city-center/) |
| TBS Tbilisi | městský autobus 337 do centra (náměstí Svobody, Rustaveliho třída) | 1 GEL | 10 | 50 min | [tbilisiairport.com](https://www.tbilisiairport.com/en-EN/bus/page/bus) |
| BUS Batumi | městský autobus 10 do centra | 0,30 GEL | 10 | 20 min | [batumiairport.com](https://www.batumiairport.com/en-EN/bus/page/bus) |
| EVN Jerevan | autobus 201 (Elitebus) do centra (náměstí Republiky) | 300 AMD | 20 | 35 min | [zvartnots.aero](https://www.zvartnots.aero/EN/Content/Transport) |
| AGA Agadir | autobus AE Aerobus (ALSA) do centra (Vallée des Oiseaux) | 50 MAD | 110 | 50 min | [alsa.ma](https://www.alsa.ma/navette-aeroport) |
| RBA Rabat | letištní autobus ALSA na nádraží Rabat Ville a Rabat Agdal | 25 MAD | 60 | 45 min | [alsa.ma](https://www.alsa.ma/rabat/navette-aeroport-rabat) |
| FEZ Fès | městský autobus 16 na nádraží Fès (Ville Nouvelle) | 4 MAD | 10 | 40 min | [vanupied.com](https://www.vanupied.com/fes/venir-fes/aeroport-de-fes-maroc-et-navette-vers-la-medina.html) ² |
| TNG Tanger | autobus AE (ALSA) na nádraží Tanger Ville | 40 MAD | 90 | 40 min | [philipmallis.com](https://philipmallis.com/2025/08/06/how-to-use-the-tangier-airport-bus/) ² |
| AUH Abú Zabí | autobus A1 / A2 do centra (Al Zahiyah, Corniche) | 4 AED | 20 | 50 min | [admobility.gov.ae](https://admobility.gov.ae/en/pb-bus-service/hafilat-public-buses-fees) |
| SHJ Šardžá | městský autobus na autobusové nádraží Al Jubail (centrum) | 8 AED | 50 | 35 min | [en.wikivoyage.org](https://en.wikivoyage.org/wiki/Sharjah) ² |
| DOH Dauhá | metro Red Line do centra (Msheireb) | 2 QAR | 10 | 20 min | [metrotram.qa](https://www.metrotram.qa/media/pdf/pocket_map.pdf) |
| CAI Káhira | městský autobus CTA z nádraží u T1 do centra (Ramses, Tahrir) | 15 EGP | 10 | 1 h | [airconnect.live](https://airconnect.live/en/airports/cairo-airport-bus-guide) ² |
| CTA Catania | autobus Alibus do centra (Via Dusmet) a na nádraží Catania Centrale | 4 € | 100 | 15 min | [amts.ct.it](https://www.amts.ct.it/alibus) |
| BRI Bari | městský autobus AMTAB 16 na nádraží Bari Centrale | od 1 € | 20 | 50 min | [amtab.it](https://www.amtab.it/it/117-prova/servizi-di-trasporti/1038-biglietti01) |
| PMO Palermo | autobus Prestia e Comandè do centra (Politeama, Via Roma) a na nádraží | od 6 € | 150 | 45 min | [prestiaecomande.it](https://www.prestiaecomande.it/wp-content/uploads/2026/07/LineaPalermoAeroporto-V4.pdf) |
| CAG Cagliari | vlak Trenitalia na nádraží Cagliari v centru | 1,30 € | 30 | 8 min | [trenitalia.com](https://www.trenitalia.com/it/regionale/collegamenti-regionale/aeroporto-elmas-di-cagliari.html) |
| GOA Janov | autobus Airlink na nádraží Sestri Ponente + vlak do Genova Piazza Principe | 2,20 € | 50 | 35 min | [amt.genova.it](https://www.amt.genova.it/amt/biglietti-e-abbonamenti-2/biglietti-e-carnet/) |
| BDS Brindisi | autobus STP AP na nádraží a do centra k přístavu (Via del Mare) | od 1,20 € | 30 | 12 min | [stpbrindisi.it](https://www.stpbrindisi.it/images/pdf/tariffe/2015-09/Tariffario_Urbano_Brindisi_ultimate_stampa.pdf) |
| RMI Rimini | autobus Start Romagna 9 do centra (Arco d'Augusto) a na nádraží Rimini | 2 € | 50 | 25 min | [startromagna.it](https://www.startromagna.it/biglietti/startap-sistema-emv/) |
| MRS Marseille | autobus A1 (navette) na nádraží Marseille Saint-Charles | 15 € | 370 ⚠ | 40 min | [store.marseille.aeroport.fr](https://store.marseille.aeroport.fr/fr_FR/reservation/navettes-bus/) |
| NCE Nice | tramvaj 2 do centra (Jean Médecin) a k přístavu (Port Lympia) | od 1,70 € | 40 | 30 min | [lignesdazur.com](https://www.lignesdazur.com/) |
| TLS Toulouse | autobus 31 na Guyenne-Berry + tramvaj T1 do centra (Palais de Justice) | od 1,90 € | 50 | 45 min | [toulouse.aeroport.fr](https://www.toulouse.aeroport.fr/transports-et-acces/transports-en-commun) |
| LYS Lyon | autobus TCL C200 do Vaulx-en-Velin La Soie + metro A do centra | od 2,10 € | 50 | 1 h | [lyonaeroports.com](https://www.lyonaeroports.com/en/access-transports/bus-lines-tcl) |
| BRS Bristol | autobus Airport Flyer A1 přes Temple Meads na autobusové nádraží | 9,50 £ | 270 | 40 min | [firstbus.co.uk](https://www.firstbus.co.uk/bristol-bath-and-west/your-services/airport-flyer-services) |
| LPL Liverpool | autobus Arriva 500 na autobusové nádraží Liverpool ONE | 2 £ | 60 | 35 min | [merseytravel.gov.uk](https://www.merseytravel.gov.uk/tickets-and-pricing/ticket-types/adult-single-fare/) |
| EMA Nottingham | autobus Skylink Express do centra Nottinghamu (Friar Lane) | 3 £ | 90 | 36 min | [trentbarton.co.uk](https://www.trentbarton.co.uk/news-and-media/our-news/article/singlefarescheme) |
| LBA Leeds | autobus Flyer A1 do centra (nádraží Leeds, autobusové nádraží) | 2,50 £ | 70 | 40 min | [westyorks-ca.gov.uk](https://www.westyorks-ca.gov.uk/transport/buses/bus-service-improvement-plan/) |
| GLA Glasgow | autobus Glasgow Airport Express 500 na Buchanan Bus Station | 2 £ | 60 | 25 min | [firstbus.co.uk](https://www.firstbus.co.uk/greater-glasgow/tickets/ps2-fare-cap) |
| CPH Kodaň | metro M2 do centra (Kongens Nytorv, Nørreport) | 30 DKK | 100 | 15 min | [dinoffentligetransport.dk](https://dinoffentligetransport.dk/en/find-tickets/single-tickets/single-tickets-2-8-zones) |
| VNO Vilnius | autobus 3G / 88 do centra | 1 € | 20 | 20 min | [judu.lt](https://judu.lt/viesojo-transporto-keleiviams/bilietu-rusys-ir-kainos/) |
| HEL Helsinky | vlak HSL I / P na hlavní nádraží | 4,50 € | 110 | 30 min | [hsl.fi](https://www.hsl.fi/en/tickets-and-fares/single-tickets/single-ticket-prices-in-the-hsl-area) |
| HAM Hamburk | S-Bahn S1 na Hamburg Hbf | 4,10 € | 100 | 25 min | [hvv.de](https://www.hvv.de/en/tickets/single-day-tickets) |
| GVA Ženeva | vlak na Genève-Cornavin | 3 CHF | 80 | 7 min | [gva.ch](https://www.gva.ch/en/passengers/access-and-transport/trains/train-access) |
| TOS Tromsø | městský autobus 40 / 42 do centra | 50 NOK | 110 | 18 min | [svipper.no](https://svipper.no/meny/billetter-og-priser/busspriser/) |
| RVN Rovaniemi | autobus Airport Express do centra a na nádraží | 8 € | 200 | 15 min | [airportbus.fi](https://www.airportbus.fi/pages/timetables-summer) |
| SBZ Sibiu | městský autobus Tursib 11 do centra | 3,50 lei | 20 | 20 min | [sibiuairport.ro](https://www.sibiuairport.ro/en/info/transport-public) |
| VAR Varna | městský autobus 409 do centra | 1 € | 20 | 20 min | [visit.varna.bg](https://visit.varna.bg/en/public-transport-in-varna.html) |
| HER Heraklion | městský autobus 1 do centra (náměstí Eleftherias) | od 1,30 € | 30 | 20 min | [astiko-irakleiou.gr](https://astiko-irakleiou.gr/en/tickets/) |
| RHO Rhodos | městský autobus RODA do centra Rhodu | 2,50 € | 60 | 30 min | [rho-airport.gr](https://www.rho-airport.gr/en/category-detailed/ctg_id-265/nd_id-973) ² |
| KGS Kos | autobus KTEL do města Kos | 4 € | 100 | 40 min | [ktel-kos.gr](https://ktel-kos.gr/wp-content/uploads/dromologia/%CE%91%CE%95%CE%A1%CE%9F%CE%94%CE%A1%CE%9F%CE%9C%CE%99%CE%9F.pdf) |
| JTR Fira | autobus KTEL na autobusové nádraží ve Fiře | 2,20 € | 50 | 20 min | [ktel-santorini.gr](https://ktel-santorini.gr/pricetable/) |
| ACE Arrecife | autobus 22 (o víkendu 23) do Arrecife | 1,40 € | 30 | 15 min | [spain.info](https://www.spain.info/en/aeroplane/lanzarote-cesar-manrique-airport/) ² |
| IBZ Ibiza | autobus AERO 3 do města Ibiza (Eivissa) | 3,50 € | 90 | 20 min | [alsaibiza.es](https://www.alsaibiza.es/en/fares) |
| MAH Mahón | autobus 10 na autobusové nádraží v Mahónu | 2,80 € | 70 | 15 min | [aena.es](https://www.aena.es/en/menorca/getting-there/bus.html) |
| OLB Olbia | městský autobus ASPO 2 / 10 do centra Olbie | od 1 € | 20 | 15 min | [aspo.it](https://www.aspo.it/biglietti-e-abbonamenti/) |
| PUY Pula | letištní shuttle bus na autobusové nádraží v Pule | 6 € | 150 | 20 min | [airport-pula.hr](https://airport-pula.hr/en/passenger-info/shuttle-bus/) |
| ZAD Zadar | autobus Liburnija přes autobusové nádraží do starého města | 5 € | 120 | 20 min | [zadar-airport.hr](https://zadar-airport.hr/en/how-to-get-here/) |
| BOJ Burgas | městský autobus 15 na autobusové nádraží Jug (centrum) | 0,80 € | 20 | 30 min | [aifly.one](https://aifly.one/2026/06/boj-airport-guide/) ² |
| DLM Fethiye | autobus Havaş na autobusové nádraží Fethiye | 300 TRY | 130 | 1 h | [e-yasamrehberi.com](https://www.e-yasamrehberi.com/havas/dalaman-havalimani-fethiye-havas-saatleri.html) ² |
| GZP Alanya | autobus Havaş do Alanye (autobusové nádraží) | 350 TRY | 150 | 1 h | [e-yasamrehberi.com](https://www.e-yasamrehberi.com/havas/havas-alanya-gazipasa-havalimani-otobus-saatleri.htm) ² |
| VRN Verona | autobus ATV Aerobus na nádraží Verona Porta Nuova | 7 € | 170 | 20 min | [trenitalia.com](https://www.trenitalia.com/it/regionale/collegamenti-regionale/verona-airlink.html) |
| BIO Bilbao | autobus Bizkaibus A3247 do centra (Plaza Moyúa) a na Termibus | 5 € | 120 | 25 min | [bizkaia.eus](https://www.bizkaia.eus/es/web/bizkaibus/bus-al-aeropuerto) |
| BGO Bergen | tramvaj Bybanen 1 do centra (Byparken) | 51 NOK | 120 | 45 min | [en.visitbergen.com](https://en.visitbergen.com/visitor-information/travel-information/getting-here/to-bergen-by-plane/bergen-airport-flesland-to-bergen-city-center) |
| TLL Tallinn | tramvaj 2 / 4 do centra | 2 € | 50 | 20 min | [airport.ee](https://airport.ee/en/public-transport/) |
| RIX Riga | městský autobus 22 do centra (Staré Město, autobusové nádraží) | od 1,50 € | 40 | 40 min | [liveriga.com](https://www.liveriga.com/en/13353-how-to-get-from-riga-airport-to-the-city-center) |
| AMM Ammán | autobus Sariyah Airport Express na 7. okruh a severní autobusové nádraží | 3,50 JOD | 110 | 1 h | [qaiairport.com](https://www.qaiairport.com/en/facilities-services?facility=fa4be5ac-5615-4c16-96cb-584f721ba909) ² |
| TGD Podgorica | letištní autobus (MS Tours, BTC Zeta) na autobusové nádraží Podgorica | 2,70 € | 70 | 15 min | [cestee.com](https://cestee.com/airport/podgorica-tgd/transport) ² |
| SGN Ho Či Minovo Město | městský autobus 152 od mezinárodního terminálu T2 k tržnici Bến Thành | 5 000 VND | 10 | 55 min | [thaiest.com](https://thaiest.com/vietnam/travel/ho-chi-minh-airport-bus-152) ² |
| HAN Hanoj | letištní autobus 86 přes Long Biên a Operu na nádraží Ga Hà Nội | 50 000 VND | 40 | 55 min | [noibaiairport.vn](https://noibaiairport.vn/en/transportation) |
| DPS Kuta | autobus Trans Metro Dewata K2 do Kuty (Sentral Parkir Kuta) | 4 400 IDR | 10 | 30 min | [bali.antaranews.com](https://bali.antaranews.com/berita/411567/tarif-spesial-cuma-rp1000-naik-trans-metro-selama-agustus-2026) ² |
| CMB Kolombo | klimatizovaný autobus 187 po dálnici do Colombo Fort | 350 LKR | 20 | 50 min | [geckoroutes.com](https://www.geckoroutes.com/sri-lanka/colombo-airport/) ² |
| YYZ Toronto | vlak UP Express do Union Station v centru | 9,25 CAD | 140 | 28 min | [upexpress.com](https://www.upexpress.com/en/ways-to-pay/presto-fares) |
| ZRH Curych | vlak SBB (S2, S16, IC, IR) na hlavní nádraží Zürich HB | 7,20 CHF | 190 | 12 min | [zvv.ch](https://www.zvv.ch/en/abos-und-tickets/tickets/einzelbillette.html) |
| HRG Hurghada | taxi do centra (Dahar, Sakkala) | 175 EGP | 70 | 20 min | [airconnect.live](https://airconnect.live/en/airports/hurghada-airport-transport-guide) ² |
| SSH Šarm aš-Šajch | taxi do Naama Bay | 150 EGP | 60 | 20 min | [airconnect.live](https://airconnect.live/en/airports/sharm-el-sheikh-airport-transport-guide) ² |
| RMF Marsa Alam | taxi / předem objednaný transfer do Marsa Alamu | 17,50 € | 430 ⚠ | 55 min | [airportstaxitransfers.com](https://airportstaxitransfers.com/transportation/taxibookings/Transfer-from-Marsa-Alam-Airport-to-El-Quseir) ² |
| AQJ Akaba | taxi do centra Akaby | 6 JOD | 180 | 15 min | [airconnect.live](https://airconnect.live/en/airports/aqaba-airport-transport-guide) ² |
| DJE Houmt Souk | taxi do Houmt Souku | 12,50 TND | 90 | 15 min | [airmundo.com](https://airmundo.com/en/djerba-airport/taxi/) ² |
| PUJ Punta Cana | oficiální taxi z letiště do Bávara (El Cortecito, Los Corales) | 17,50 USD | 380 ⚠ | 30 min | [puntacanainternationalairport.com](https://www.puntacanainternationalairport.com/images/imagenes/servicios/pdf/taxis-rate-2024.pdf) |
| TIV Tivat | taxi do centra Tivatu (Porto Montenegro) | 5 € | 120 | 7 min | [airmundo.com](https://airmundo.com/en/tivat-airport/taxi/) ² |

⚠ = zvýrazněno (přes 350 Kč nebo přes 60 min). ² = sekundární zdroj. Čas je typická jízda bez čekání na spoj (u vlaku
a metra podle jízdního řádu, u autobusu podle dopravce).

**Pevná cena taxi z letiště do centra** (pole `taxi` v `data/arrival.json`, za auto do 4 osob, ověřeno 20. 10. 2026) –
jen tam, kde ji úředně stanoví město, stát nebo letiště; Lisabon, Barcelona, Vídeň, Budapešť, Malta (cena jen u stánku
na letišti) a další jezdí podle taxametru, proto v tabulce nejsou:

| Letiště | Kam | Pevná cena za auto | Kč (v noci) | Zdroj |
|---|---|---|---|---|
| FCO Řím | do centra uvnitř Aureliánských hradeb, vše v ceně | 55 € | 1 340 | [romamobilita.it](https://romamobilita.it/muoversi-a-roma/taxi/) (Roma Capitale) |
| CIA Řím | do centra uvnitř Aureliánských hradeb, vše v ceně | 40 € | 980 | [romamobilita.it](https://romamobilita.it/muoversi-a-roma/taxi/) |
| CDG Paříž | pravý břeh 56 €, levý břeh 65 €, bez příplatku za zavazadla | 56–65 € | 1 590 | [Arrêté du 24 décembre 2025](https://www.legifrance.gouv.fr/jorf/id/JORFTEXT000053228231) |
| ORY Paříž | levý břeh 36 €, pravý břeh 45 € | 36–45 € | 1 100 | [Arrêté du 24 décembre 2025](https://www.legifrance.gouv.fr/jorf/id/JORFTEXT000053228231) |
| MAD Madrid | kamkoli uvnitř okruhu M-30, nonstop, zavazadla v ceně (tarifa 4, i pro 2026) | 33 € | 810 | [madrid.es](https://www.madrid.es/portales/munimadrid/es/Inicio/Actualidad/Noticias/Madrid-actualiza-las-tarifas-para-el-taxi-con-una-subida-de-2-36-para-2026/?vgnextfmt=default&vgnextoid=793c06373b2fa910VgnVCM200000f921e388RCRD&vgnextchannel=a12149fa40ec9410VgnVCM100000171f5a0aRCRD) ³ |
| ATH Atény | do centra (uvnitř okruhu); 0–5 h noční 65 €, příplatky v ceně; od září 2026 (dřív 40 / 55 €) | 50 € / 0–5 h 65 € | 1 590 | [naftemporiki.gr](https://www.naftemporiki.gr/society/2162512/ayxiseis-stis-times-ton-tachi-sta-50-eyro-i-diadromi-aerodromio-athina/) ² |
| FLR Florencie | do centra; svátek 30 €, v noci (22–6 h) 32 €, zavazadlo +1,20 € | 28 € / 22–6 h 32 € | 780 | [comune.fi.it](https://servizi.comune.fi.it/sites/www.comune.fi.it/files/all._3_tariffe_fase_2-16052023_df.pdf) |
| NAP Neapol | nádraží a historické centrum 21 €, Molo Beverello 24 €, hotely na nábřeží 28,50 € | 21–28,50 € | 700 | [comune.napoli.it](https://static-www.comune.napoli.it/wp-content/uploads/2025/05/Tariffario_Taxi_2024.pdf) |
| MXP Milán | kamkoli v Miláně, mýto v ceně | 114 € | 2 780 | [comune.milano.it](https://www.comune.milano.it/documents/20118/68224/Tariffario+Taxi+(agg.+luglio+2024).pdf) |
| BGY Milán | kamkoli v Miláně | 128 € | 3 120 | [comune.milano.it](https://www.comune.milano.it/documents/20118/68224/Tariffario+Taxi+(agg.+luglio+2024).pdf) |
| JFK New York | na Manhattan; navíc příplatky (~5–10 $), mýto a spropitné | 70 $ | 1 520 | [nyc.gov (TLC)](https://www.nyc.gov/site/tlc/passengers/taxi-fare.page) |

Noční cena platí jen v nočních hodinách taxi (`nightFrom`–`nightTo`: Atény 0–5 h, Florencie 22–6 h) – přílet
v Aténách ve 23:30 je za denních 50 €, v 1:30 za nočních 65 € (server k tomu posílá i `dayCzk`, Kč za auto ve dne).
² = zpráva o rozhodnutí ministerstva dopravy (září 2026; web letiště aia.gr se z ověřování nedá načíst). ³ = stránka
města se z ověřování nedá načíst, ceny podle výsledků vyhledávání (stejně jako dřívější ceník comunidad.madrid).

## Vlak nebo bus místo letadla

Do blízkých měst (Vídeň, Berlín, Mnichov, Budapešť, Krakov…) bývá vlak nebo autobus stejně rychlý jako letadlo
i s cestou na letiště a odbavením – a mnohem levnější. Letsi to ukáže samo, jen v Evropě a jen tam, kde to dává smysl:

- **Výsledky letů** – u cílů v dosahu čip *🚆 ~4 h 20 · běžně ~450 Kč* (odhad; u zpátečního hledání cena tam i zpět –
  *· tam i zpět běžně ~900 Kč* –, ať jde porovnat s cenou letenek vedle; nejnižší cena *od ~299 Kč* je v popisku čipu;
  u cesty delší než ~8 h jen, když se vyplatí). U hledání ke konkrétnímu
  blízkému cíli nahoře srovnání **letadlo × vlak/bus** (vlak/bus *běžně ~450 Kč* a pod tím *od ~299 Kč*, na osobu;
  čas od dveří ke dveřím; letadlo = nejlevnější
  nabídka do tohoto cíle, která projde filtry výpisu, i s časem **svého** letu tam vč. přestupů – a když je jiná cesta
  aspoň o hodinu rychlejší, druhý řádek *⚡ nejrychlejší ~4 h 35 od 11 994 Kč*; cena a čas jsou vždy z téže cesty a
  u zpáteční platí čas pro oba směry (přímý let tam s návratem s přestupem na celý den „nejrychlejší“ není; u přesných
  dat Letsi nejrychlejší dvojici samostatných letenek složí samo, i když ji server mezi nejlevnějšími kombinacemi neposlal).
  Když neprojde žádná, napíše „skryto filtry“) a tlačítko *Ukázat spoje*:
  skutečné spoje RegioJetu na zvolený den (čas, délka, přestupy, vlak/bus, cena od–do, volná místa), na vyžádání i zpět,
  a odkazy na RegioJet, FlixBus, IDOS a Google Mapy. Když se let nenajde nebo je jich málo, nabídne vlak/bus i chytrá
  nápověda.
- **Průvodce cestou** – v kroku ✈️ Let u blízkého cíle volba *🚆 Pojedu vlakem / busem*: dny tam a zpět, výběr
  konkrétního spoje RegioJetu (jeho skutečná cena), nebo ponechat odhad (do ceny cesty jde *běžně*, *od* je jen
  v popisku). Vlak/bus pak nahradí let v termínech pobytu, v trase přes víc míst, v ceně ve Shrnutí, v plánovači, ve
  sdíleném odkazu i v kalendáři (.ics) – a jedním kliknutím jde vrátit zpět k letu.

**Od a běžně:** *od* = nejnižší cena, kterou jde najít (s rezervou, ve vhodný den); *běžně* = co typicky zaplatíš,
když musíš jet určitý den konkrétním spojem – medián nejlevnějšího spoje dne, který jde koupit, × 1,4 (v danou hodinu
nejede ten nejlevnější: ověřeno 10/2026 Praha–Brno RegioJet 229–399 Kč, ČD 269–435 Kč místo 199; Praha–Vídeň 450–600 Kč
místo 249; Praha–Budapešť 700–850 Kč místo 569), a čas nejrychlejšího spoje × 1,1 (nejvýš +30 min). Rozhoduje a srovnává se vždy *běžně*:
pravidlo „aspoň o polovinu levněji“, srovnání letadlo × vlak/bus, cena 🚆 v průvodci cestou, vlak/bus do města letiště
v [dopravě na letiště](#doprava-na-letiště) i přejezdy mezi místy trasy. Když si v *Ukázat spoje* nebo v průvodci
vybereš konkrétní spoj RegioJetu, platí jeho skutečná cena.

**Kde to dává smysl:** obě místa na pevnině Evropy (ne Velká Británie, Irsko, Island, Malta, Kypr ani ostrovy jako
Mallorca, Kanáry, Korsika, Sardinie, Sicílie, Kréta) a nejvýš ~1 100 km vzdušnou čarou (do Švédska a Norska po souši přes Øresundský most, z Polska a Pobaltí do Dánska, Švédska a Norska přes Berlín (z Pobaltí přes Kaunas a Varšavu) – ne přes Baltské moře ani Kaliningrad, do Finska přes Tornio na severu Švédska – Stockholm, Oslo ani Helsinky už ne). **Zvýrazní se**, když platí
jednoduché pravidlo: cesta po zemi (+45 min na nádraží a z něj) je nejvýš o 1,5 h delší než letadlo od dveří ke dveřím
(cesta na letiště + 2 h před odletem + nejrychlejší nalezený let – u zpáteční cesty pomalejší z obou směrů – + 45 min po přistání + cesta do města), **nebo** trvá do 6,5 h, **nebo** je
za běžnou cenu aspoň o polovinu levnější než nejlevnější let a do 10 h. Důvod se u srovnání vždy napíše česky a jmenuje let, se kterým
srovnává („rychleji než letadlem (nejrychlejší let ~4 h 35 od dveří ke dveřím, od 11 994 Kč)“). Ve výsledcích se
počítá z nabídek, které výpis po filtrech ukazuje (stejné pravidlo na serveru i v prohlížeči).

**Co je odhad a co živá data:**

| | Zdroj | Jak |
|---|---|---|
| **Odhad** (čip, srovnání, „běžně ~X Kč (od ~Y)“) | **Ceny** z živých cen RegioJetu **15. 10. 2026** (veřejné API webu, jednorázově: 45 tras z Prahy, Brna a Ostravy, 3 termíny za ~12, 33 a 61 dní po ~3 dnech; *od* = nejlevnější ze všech dní, *běžně* = medián nejlevnějšího spoje dne, který jde koupit). Praha ↔ 28 měst **změřeno** (Brno, Ostrava, Olomouc, Pardubice, Bratislava, Košice, Vídeň, Berlín, Drážďany, Mnichov, Frankfurt, Varšava, Krakov, Budapešť, Lvov, Benátky, Paříž, Amsterdam, Curych, Brusel…; *od* a čas = lepší z tohoto a z měření 13. 10. 2026 – nejrychlejší spoj a nejnižší cena RegioJetu a FlixBusu, průzkum `research/ground.md` ve větvi `pc-research`). Jinde **model podle vzdálenosti po pásmech** (Kč na osobu jedním směrem, *od* / *běžně*): **Česko a Slovensko** 30 + 0,85 / 30 + 0,95 Kč/km; **levný východ** mezi městy RegioJetu (Česko, Slovensko, Polsko, Maďarsko, Ukrajina) 140 + 0,5 / 100 + 0,85 Kč/km do 450 km a dál jen +0,1 Kč/km (Praha–Lvov běžně 449 Kč); **ostatní** (Německo, Rakousko, Švýcarsko, Francie, Benelux, Itálie a kam RegioJet nejezdí) 30 + 1,3 / 20 + 1,5 Kč/km i dál než 450 km – Praha → Gdaňsk (jen FlixBus ~900 Kč) vyjde běžně ~850 Kč, od ~750 Kč. Na 41 trasách (bez Lince a Salcburku – RegioJet tam prodává jen drahé partnerské vlaky za 1 340 a 2 010 Kč, FlixBus a ÖBB jezdí za ~300–600 Kč) klesl medián chyby *od* z 19,5 % na 10,8 % a *běžně* z 19,9 % na 13,3 %; *běžně* do ±25 % u 32 tras (dřív 25), nejhůř Praha–Vídeň +61 % (levná díky konkurenci – z Prahy ale platí změřená cena). Dřívější model byl na domácích trasách moc drahý (Praha–Olomouc 250 Kč, běžně 149 Kč) a do Německa moc levný (Frankfurt 380 Kč, běžně 639 Kč). **Čas** podle měření 13. 10.: do 450 km ~66 km/h, dál ~55 km/h + přestupy; vede-li přímka přes Alpy nebo Dinárské hory, o čtvrtinu déle (Praha–Klagenfurt ~7 h 20, ne 5 h 50); do Švédska a Norska po souši přes Øresundský most | bez sítě, počítá se u každého hledání a hledání nezpomalí; vždy označeno „odhad“ |
| **RegioJet – živé ceny** | veřejné rozhraní webu regiojet.cz (`brn-ybus-pubapi.sa.cz`, bez klíče) | **jen ze serveru** (z prohlížeče cizího webu vrací 403) a **jen na vyžádání** – po kliknutí na *Ukázat spoje* nebo při výběru spoje v průvodci; mezipaměť 3 h, jeden dotaz naráz, aspoň 1 s mezi dotazy, nejvýš 60 za hodinu, timeout 8 s, jedno opakování (také s odstupem a v hodinovém stropu); při chybě platí odhad |
| **FlixBus – jen odkaz** | jen UUID měst pro předvyplněný odkaz do e-shopu | podmínky FlixBusu zakazují automatické (komerční) využívání dat bez písemné smlouvy, proto Letsi jeho ceny ani spoje **nenačítá**; UUID jsou pevně v `data/ground.json` a skript `scripts/build-ground.mjs` je jen převezme – z FlixBusu nic nestahuje |
| **IDOS, Google Mapy – odkazy** | IDOS (vlaky ČD i zahraniční, autobusy) s datem; Google Mapy veřejnou dopravou bez data | ÖBB, DB, ČD, Trainline ani Omio data bez partnerské smlouvy nedávají – jen odkazy |

Města a jejich ID jsou v `data/ground.json` (262 měst: 170 měst RegioJetu s polohou hlavní zastávky z jeho seznamu,
107 z nich i s UUID FlixBusu, a 92 dalších větších evropských měst z našich dat do ~1 300 km od Česka, která FlixBus zná –
poloha středu města z FlixBusu). Místní názvy („Wien“, „Napoli“) jsou kvůli odkazům do IDOS a Google Map. Sestavení:
`npm run build:ground -- --cache <adresář>` stáhne jen seznam RegioJetu (1 dotaz, mezipaměť v `--cache` na 7 dní);
UUID FlixBusu, místní názvy a města mimo RegioJet převezme pevně z dosavadního `data/ground.json` – z FlixBusu nic
nestahuje (FlixBus jen odkazy). Nové město RegioJetu tak odkaz na FlixBus nemá, dokud se UUID nedoplní ručně. V DEMO režimu (`ATLAS_MOCK=1`) jsou spoje RegioJetu vymyšlené a označené.

**Vypínač:** živé spoje RegioJetu jsou ve výchozím stavu **vypnuté** (jen odhad a odkazy); zapne je až `REGIOJET_LIVE=1` (na Renderu: služba → Environment). Podmínky použití rozhraní RegioJetu nejsou veřejné, proto až po smlouvě v jejich **partnerském programu** (přihláška partners@regiojet.cz) – pak napojit jejich oficiální API a vypínač zapnout. Se zapnutým vypínačem je dotazů záměrně málo a jen na pokyn uživatele.

## Spuštění

Potřebuješ jen **Node.js 20+** – žádné balíčky se neinstalují.

```bash
npm start            # http://localhost:8080 – skutečné ceny
npm run demo         # vymyšlená ukázková data (offline, pro vyzkoušení UI)
npm test             # testy
```

Aplikace potřebuje server (ne jen otevřít HTML soubor): API aerolinek z prohlížeče nejdou volat kvůli CORS,
server navíc cachuje odpovědi, přepočítává měny a skládá kombinace.

### Nastavení (`.env`, volitelné)

Zkopíruj `.env.example` na `.env`:

| Proměnná | Výchozí | Význam |
|---|---|---|
| `TRAVELPAYOUTS_TOKEN` | – | zapne další aerolinky (zdarma na travelpayouts.com → Developers → API token) |
| `TRAVELPAYOUTS_MARKER` | – | tvůj affiliate marker (ID účtu) – připojí se k odkazům na Aviasales |
| `TRAVELPAYOUTS_TRS` | – | číslo projektu Travelpayouts; s markerem převede odkazy na Aviasales, Booking.com a DiscoverCars na partnerské (`tp.media`) a viditelně je označí jako „partnerský odkaz“ |
| `TRAVELPAYOUTS_PROGRAMS` | `aviasales` | programy, do kterých je projekt v Travelpayouts přijatý (čárkou: `aviasales,booking,discovercars`); jen ty dostanou partnerský odkaz – neschválený program by na `tp.media` vrátil 403 |
| `TRAVELPAYOUTS_MARKET` | `cz` | trh Aviasales, z jehož vyhledávání se berou ceny (bez něj API čte ruský trh) |
| `KIWI_ENABLED` | `1` | Kiwi.com: živá cena a porovnání aerolinek k vybranému letu (zdarma, bez klíče); `0` = vypnout |
| `XOTELO` | zapnuto | ceny hotelů z TripAdvisoru přes neoficiální bezplatné API Xotelo (bez klíče, bez provizí), když se nepoužívá LiteAPI – viz [Ceny hotelů](#ceny-hotelů); `off` = vypnout (zůstanou odkazy na partnery). Na místo a termín 1 + nejvýš 12 dotazů, v mezipaměti |
| `PEXELS_API_KEY` | – | krásné fotky měst na kartách (radar, tipy, detail cíle) z Pexels – zdarma klíč na pexels.com/api (200 dotazů/h, fotky se drží 7 dní na serveru a 30 dní v prohlížeči; **Pexels teď nové klíče nevydává** – stávající klíč funguje dál). Bez klíče fotky z Unsplash (klíč níž), jinak z Wikimedia Commons (oceněné fotky z článku o městě) |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | – | **krátké odkazy na sdílenou cestu** (`/c/Ab3kQ9xZ` místo `#trip=…` s tisíci znaky) s náhledem ve WhatsAppu (cíl, termín, fotka): cesta se uloží jen při sdílení, na 400 dní, v Redis od Upstash (zdarma 500 000 příkazů a 256 MB; console.upstash.com → Create database → REST API). Bez nich aplikace posílá dlouhý odkaz jako dřív (`/api/health` → `shortLinks`) |
| `STATS_KEY` | – | klíč ke **statistikám pro majitele**: s ním `/api/stats` (a stránka `statistiky.html`, která se na klíč zeptá) odpoví jen s hlavičkou `Authorization: Bearer <klíč>`, bez něj jsou souhrnné počty veřejné a záznamy návštěv (`/api/traces`) nejdou číst vůbec. Dlouhý náhodný text, např. `openssl rand -hex 32` |
| `UNSPLASH_ACCESS_KEY` | – | totéž z Unsplash, když Pexels klíč chybí nebo fotku nenajde. Zdarma: účet na [unsplash.com/developers](https://unsplash.com/developers) → *Your apps* → *New Application* (souhlas s podmínkami, název Letsi) → do Renderu se vkládá **Access Key** (ne Secret key). Nová aplikace je v ukázkovém režimu (50 dotazů/h) – stačí, fotka města se drží 7 dní na serveru a 30 v prohlížeči; při vyčerpání limitu se Unsplash na 15 min vynechá a karta má zatím fotku z Wikimedie. Bere se jen fotka, v jejímž popisu, adrese nebo štítcích je jméno města; podle podmínek Unsplash se fotky vkládají přímo z jeho serveru a u každé je drobně „Foto: autor / Unsplash“ s odkazy (u Pexels „/ Pexels“) |
| `LITEAPI_KEY` | – | hotely s cenou na tvoje data a hodnocením hostů z LiteAPI. Testovací klíč (`sand_…`, `sandbox_…`) = smyšlená data, nepoužije se (pak Xotelo). Ostrý klíč (`prod_…`) jen spolu s `LITEAPI_WHITELABEL`, jinak se nepoužije; chce firemní údaje, kartu a souhlas s podmínkami a hledání je zdarma jen do poměru 5000:1 k rezervacím – zapnout jen po rozhodnutí majitele, viz [Ceny hotelů](#ceny-hotelů). Pak má přednost před Xotelem |
| `LITEAPI_WHITELABEL` | – | doména white-label rezervační stránky LiteAPI – rezervace hotelu z LiteAPI vede tam; bez ní se ostrý `LITEAPI_KEY` nepoužije |
| `PARTNER_LOOKUP` | `1` | odkazy na Trip.com, Agodu a Hostelworld s termínem a hosty: server u nich jednou dohledá ID místa (jeden dotaz na místo a partnera, timeout 4 s, mezipaměť 30 dní); `0` = bez dotazů, odkazy jen s názvem místa (Trip.com hledání potvrdíš, Agoda úvodní stránka, Hostelworld stránka města bez dat). V DEMO se neptá nikdy |
| `PORT` | `8080` | port serveru |
| `MAX_ORIGINS` | `8` | kolik nejbližších letišť se v jednom hledání prohledá |
| `WIZZ_MAX_CALLS` | `60` | Wizz Air nemá „kamkoliv“ – kolik dotazů na trasy smí jedno hledání udělat (tam i zpět). Ceny tras si server pamatuje až 6 h a další hledání vezme nejdřív trasy, na které nedošlo, pak nejdéle nehledané – po 2–3 hledáních je prohledaná celá síť; ceny z paměti mají štítek „⏱ cena před …“ a při blokaci (429) se ukážou místo chyby |
| `RYANAIR_ENABLED` / `WIZZ_ENABLED` | `1` | `0` = zdroj vypnout |
| `SEARCH_RATE_LIMIT` | `40` | max. hledání z jedné IP za 10 minut (ochrana při veřejném nasazení, `0` = bez limitu); počítají se do něj i dotazy na živé spoje RegioJetu (jen ty, které opravdu jdou na RegioJet – odpověď z mezipaměti ne). Stejné hledání z téže adresy, které ještě běží (obnovená stránka, dvojklik), se podruhé nepočítá; aplikace totéž běžící hledání nespouští znovu, jen na něj počká |
| `VERIFY_RATE_LIMIT` | jako `SEARCH_RATE_LIMIT` | max. živých ověření ceny (`/api/verify` – Kiwi.com) z jedné IP za 10 minut, zvlášť od hledání; po hledání „kamkoliv“ aplikace sama ověří nejvýš 3 ceny z mezipaměti mezi prvními 10 cíli, další jen na tlačítko „⚡ Ověřit cenu živě“ |
| `EXPLORE_RATE_LIMIT` | 3× `SEARCH_RATE_LIMIT` | max. požadavků Objevuj (`/api/poi`, `/api/poi/trips`, `/api/poi/country`, `/api/itinerary`, `/api/roadtrip`, `/api/bike`, `/api/hike`, `/api/hikeplan`) z jedné IP za 10 minut, zvlášť od hledání (`0` = bez limitu). Počítá se jen požadavek, který opravdu jde na Wikidata, Wikipedii nebo BRouter – odpověď celá z mezipaměti serveru (stejné místo podruhé, návrat do Objevuj, už jednou spočítaná trasa) ne; v DEMO se počítá každý |
| `SEARCH_CONCURRENCY` | `4` | nával uživatelů: kolik různých hledání smí běžet naráz (jedno = 1–3 s procesoru a desítky MB paměti). Stejné hledání, které už běží (od kohokoli), se k němu jen připojí a nic navíc nestojí. Viz [docs/skalovani.md](docs/skalovani.md) |
| `SEARCH_QUEUE` | `20` | kolik dalších hledání čeká ve frontě; nad ní server nové hledání odmítne „Teď hledám pro hodně lidí najednou – zkus to prosím za minutu“ (503) místo pádu celého serveru. Hledání ve frontě, jehož klient odešel, se nespustí |
| `CACHE_SOFT_MB` | `320` | měkký strop paměti procesu (MB): nad ním server zahodí starší polovinu mezipaměti (Render zdarma má 512 MB) |
| `REGIOJET_LIVE` | `0` | `1` = zapnout živé spoje RegioJetu (až po smlouvě s RegioJetem); jinak vlak/bus místo letadla jako odhad a odkazy |
| `ROUTE_PRICES` | `0` | `1` = na stránkách tras `/letenky/praha-<cíl>` pruh s nejnižší zpáteční cenou, kterou server už má v mezipaměti Aviasales (sám nic nestahuje; stránka s cenou bez sdílené mezipaměti). Nezapínat, dokud to neschválí právník; od 23. 10. 2027 (nařízení EU 2026/2202, kabinový kufr v ceně) se cena neukáže ani s `1`. Stav v `/api/health` → `routePrices` |
| `REGIOJET_MAX_PER_HOUR` | `60` | nejvýš tolik dotazů na RegioJet za hodinu (pak jen odhad) |
| `REGIOJET_GAP_MS` | `1000` | nejmenší odstup dotazů na RegioJet (ms) |
| `FUEL_LIVE` | `1` | `0` = ceny paliva bez sítě (vestavěné orientační ceny s datem místo ČSÚ a Oil Bulletinu) |
| `FUEL_TIMEOUT_MS` | `8000` | timeout stahování cen paliva z ČSÚ a Oil Bulletinu (ms) |
| `MAPY_API_KEY` | – | volitelné, zdarma: [Mapy.com](#mapycom-volitelně-zdarma) – turistická mapa pod trasou pěšky a na kole, hledání vesnic, adres a míst (hrady, rozhledny) v Objevuj a záloha plánovače tras, když BRouter neodpovídá. Klíč: účet Seznam → [developer.mapy.com](https://developer.mapy.com/) → *Můj účet* → *Projekty* → *Nový projekt* (název Letsi) → v projektu je hned první **API klíč** – ten zkopírovat do Renderu. Bez klíče vše jako dřív |
| `MAPY_MAX_PER_HOUR` | `340` | strop kreditů Mapy.com za hodinu (dlaždice mapy 1, hledání / trasa / výškový profil 4). 340 × 720 h ≈ 245 000 < 250 000 kreditů zdarma měsíčně – volné kredity tak nedojdou ani při zneužití; nad stropem se Mapy.com do konce hodiny vynechá (mapa OpenFreeMap, trasy BRouter, hledání z vlastního seznamu míst) |
| `TILES_RATE_LIMIT` | `300` | max. dlaždic Mapy.com z jedné IP za 10 minut (každá – Mapy.com se neukládá) |
| `PHOTOS_RATE_LIMIT` | `60` | max. dotazů na fotky měst (`/api/photos`, dávka až 30 karet) z jedné IP za 10 minut – jen ty, které nejdou celé z mezipaměti serveru (Wikimedia, Pexels, Unsplash mají strop pro celý server) |
| `WEATHER_RATE_LIMIT` | `300` | max. míst s předpovědí z MET Norway (`/api/weather`) z jedné IP za 10 minut, jen mimo mezipaměť serveru; nad limitem je místo bez předpovědi (aplikace ukáže dlouhodobý průměr) |
| `FEEDBACK_EMAIL` | – | volitelné: adresa pro **💬 Napsat nám** v *⋯ Další → ℹ️ O aplikaci a soukromí* (mailto s předmětem „ATLAS – zpětná vazba (verze …, obrazovka: …)“). `/api/health` ji pošle jako `feedback: { email }` jen když je nastavená a platná (jedna adresa); bez ní tlačítko chybí. Adresa jen tady, v kódu žádná |
| `PUBLIC_URL` | `https://letsi.cz` (v `render.yaml`) | veřejná adresa webu (bez `/` na konci) pro kanonickou adresu, náhledy sdílených odkazů a `sitemap.xml` – až bude vlastní doména, stačí ji nastavit tady (viz [Přejmenování a doména](#přejmenování-a-doména)); výchozí je `url` v `server/brand.js` |
| `ATLAS_MOCK` | `0` | `1` = demo data (totéž co `npm run demo`) |

#### Čistý režim (veřejné spuštění)

Veřejná verze běží v **čistém režimu**: ceny letů jen orientačně z mezipaměti Aviasales (`TRAVELPAYOUTS_TOKEN`), odkaz
k nákupu na Aviasales, ubytování bez cen. Přepínač „režim“ v kódu není – je to kombinace proměnných výše:
`RYANAIR_ENABLED=0`, `WIZZ_ENABLED=0`, `KIWI_ENABLED=0`, `XOTELO=off`, bez ostrého `LITEAPI_KEY`, a podle rozhodnutí
majitele `REGIOJET_LIVE=0`. Ověření: `/api/health` → `ryanair`, `wizzair`, `kiwi`, `xotelo`, `liteapi` vypnuté,
`travelpayouts` zapnutý (`regiojet` podle `REGIOJET_LIVE`). Postup pro den spuštění, kontrola a návrat zpět:
[docs/spusteni.md](docs/spusteni.md).

### Počasí (MET Norway)

Předpověď na 9 dní dává MET Norway (norský meteorologický ústav, Locationforecast 2.0, data CC BY 4.0) – zdarma
i pro komerční provoz, bez klíče. Prohlížeč se ptá jen našeho serveru (`/api/weather`, `server/lib/weather.js`), server
se ptá MET podle jejich podmínek: User-Agent s názvem aplikace a adresou webu (`PUBLIC_URL`), stejné místo nejdřív
za 3 h a pak s `If-Modified-Since`, nejvýš ~16 dotazů za sekundu, souřadnice na 2 desetinná místa. IP adresa uživatele
se k MET nedostane. Z hodinové a šestihodinové řady server spočítá denní souhrny po místních dnech (nejhorší počasí dne,
max / min, úhrn srážek) a symboly MET převede na kódy WMO, se kterými počítají ikony. Při výpadku MET vrátí předpověď
do 12 h starou; DEMO se na MET neptá. Dřív šla předpověď z Open-Meteo přímo z prohlížeče – to je zdarma jen pro
nekomerční weby (plán 1.2, kap. 14).

### Hledání míst (GeoNames)

Našeptávač v polích Odkud a Kam, hledání v Objevuj, „Přidat místo do trasy“, střed města pro program a plánovač pobytu
a anglický název místa pro partnery ubytování (Benátky → Venice) hledají ve vlastním seznamu míst `data/places.json`
(~161 tisíc míst, 8 MB) – bez dotazu ven, bez limitu a stejně i v DEMO. Seznam je z výpisu
[GeoNames](https://www.geonames.org/) (CC BY 4.0, komerční užití povolené – na stejných datech stálo dřív
geokódování Open-Meteo, které je zdarma jen pro nekomerční weby): celé Česko a Slovensko včetně osad (Pustevny, Kvilda)
a hor a hradů, v Evropě města a obce od 500 obyvatel, slavná malá místa (Manarola, Sveti Stefan), ostrovy, hory,
jezera a parky (Mljet, Zugspitze, Plitvice), ve světě města od 15 000 obyvatel, hlavní města, v zemích, kam se jezdí
k moři a na dovolenou (Turecko, Egypt, Thajsko…), i menší letoviska (Side, Göreme, Dahab) a známé ostrovy, hory a parky
(Bali, Kilimandžáro). Název je české jméno z GeoNames (Benátky, Mnichov, Řezno), jinak hlavní název; hledá se
i podle místního, anglického, německého, polského a slovenského jména (München, Boloňa) bez diakritiky, podle
historického jen celého (Bombaj → Mumbai, „madr“ ale Madrid, ne Čennaí). Pořadí: velikost (počet obyvatel, u hor
a ostrovů známost, nejvýš jako milionové město), přesný název platí jako stokrát větší místo (o 1000 obyvatel víc) než
začátek jiného názvu – Most je tak před Móstoles a osada Zadov před Žádovicemi, ale „Pař“ najde Paříž před vesnicí Par;
obec na ostrově stejného jména je před ostrovem (Ibiza, Hvar). Dva znaky jen přesný název, nejvýš 6 výsledků. ID míst
(`geo:lat,lon|Název`) jsou stejná jako dřív z Open-Meteo, takže uložené cesty a hlídání cen platí dál. Server seznam
načte hned po startu (~0,2 s, ~25 MB paměti); když soubor chybí nebo je poškozený, návrhy jedou z vlastních dat a chyba
je v logu jednou. Co v seznamu chybí (vesnice v cizině, adresy, rozhledny), najde v Objevuj s klíčem Mapy.com jejich
našeptávač.

**Aktualizace:** `node scripts/build-places.mjs --cache <adresář>` stáhne ~630 MB z GeoNames do mezipaměti (podruhé
z ní, přerušené stahování naváže, poškozený soubor pozná podle CRC), za ~1 min sestaví `data/places.json` a vypíše
počty a kontrolu povinných míst
(Benátky, Hallstatt, Pustevny, Toledo… – stejný seznam hlídá `test/places-search.test.js`).

### Mapy.com (volitelně, zdarma)

S klíčem `MAPY_API_KEY` (postup v tabulce výše; základní tarif dává **250 000 kreditů měsíčně zdarma**, bez karty – když
dojdou, služba do konce měsíce stojí, placená spotřeba se bez výslovného zapnutí nezapne) Letsi přidá:

- **🗺️ Turistickou mapu** (Mapy.com *outdoor*, značené turistické a cyklotrasy) pod trasu 🥾 Pěšky, 🚴 Na kole
  i 🚆 Vlakem tam, na kole zpět. Ostatní mapy zůstávají OpenFreeMap. Nad mapou je logo Mapy.com a copyright
  („© Seznam.cz a.s. a další“), jak vyžadují [podmínky](https://developer.mapy.com/cs/rest-api/atributovani/).
- **🔎 Hledání míst v Objevuj** doplněné o našeptávač Mapy.com: vesnice a části obcí, adresy, hrady, rozhledny, chaty –
  i ty, které vlastní seznam míst (GeoNames) nemá. Větší města zůstávají první, stejné místo z obou zdrojů se ukáže
  jednou, pod návrhy je „Hledají i Mapy.com“. Ostatní hledání (lety, průvodce cestou) se nemění.
- **🧭 Zálohu plánovače tras:** když veřejný BRouter neodpovídá (výpadek, přetížení, timeout), trasu pěšky / na kole
  naplánuje Mapy.com (`foot_hiking`, `bike_road`, `bike_mountain`), výšky z jejich výškového profilu; okruh dané délky
  přes body na kružnici jako u BRouteru. Taková trasa nemá rozbor povrchu a cest (ten dává jen BRouter z OpenStreetMap)
  a pod ní je „Plánují Mapy.com“. Po výpadku jde 5 minut každá nová trasa rovnou na Mapy.com. Když BRouter jede,
  trasy dál plánuje on – rozbor povrchu, značených tras a cyklostezek zůstává a kredity se šetří.

**Klíč zůstává na serveru:** dotazy jdou ze serveru Letsi s hlavičkou `X-Mapy-Api-Key` a dlaždice mapy si prohlížeč bere přes
server (`/api/tiles/mapy/…`). Mapy.com sice umí klíč pro prohlížeč omezit na doménu, jenže hlavičku Referer podvrhne
každý skript – cizí by pak vyčerpal volné kredity. Přes server navíc platí hodinový strop kreditů (`MAPY_MAX_PER_HOUR`),
limit na IP a stačí jeden klíč v Renderu. **Nic se neukládá:** podmínky Mapy.com (od 1. 6. 2025, bod 4.6.2) zakazují
mezipaměť dlaždic i výsledků API, proto server dlaždice, návrhy ani trasy nedrží a dlaždice posílá prohlížeči
s `Cache-Control: no-store`. Každá dlaždice tak stojí kredit – po vyčerpání hodinového stropu mapa přejde na OpenFreeMap. Pojistka: odmítnutý klíč nebo došlé kredity (HTTP 401/403) → hodinu bez Mapy.com, 429 → podle
Retry-After, výpadek 3× po sobě → 5 minut; vše pak běží jako bez klíče. Stav je v `/api/health` (`maps`).

### Nasazení na internet (trvalý odkaz)

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/tomaspetera/travel-app)

1. Klikni na tlačítko výše a přihlas se přes GitHub (Render může chtít ověřit kartu – blokne 1 $ a hned vrátí).
2. Potvrď **Deploy Blueprint** a počkej 2–5 minut, až služba svítí zeleně **Live**.
3. Nahoře u služby je tvůj odkaz, např. `https://atlas-letenky.onrender.com` – ten si ulož.
4. Otevři `…/api/diag` – ukáže, jestli server na hostingu dosáhne na Ryanair a Wizz Air.

Varianty provozu:

- **Zdarma** – po 15 minutách bez návštěvy aplikace usne a první načtení pak trvá 30–60 s.
  Technicky ji jde držet vzhůru pravidelným „pingováním“ (např. UptimeRobot na `…/healthz` každých 5 min),
  ale zaměstnanci Renderu to označují za zneužití bezplatného tarifu – hrozí pozastavení služby. Nedoporučuji.
- **Starter za 7 $ měsíčně** (služba → Settings → General → Instance Type → Starter) – běží nonstop bez usínání.
  Letsi na něm běží od 4. 12. 2026 (`plan: 0.5c-512mb` v render.yaml – Render dnes Starter nazývá takhle, starý název `starter` platí dál).

#### Automatické nasazení po každé změně

Služba vytvořená z adresy veřejného repozitáře se na Renderu sama nenasazuje. Nasazení proto spouští GitHub Actions
(`.github/workflows/deploy.yml`): u každé změny v `main` proběhnou testy, a když projdou, zavolá se Deploy Hook Renderu.

1. Render → služba → **Settings → Deploy Hook** → zkopíruj adresu (je tajná, nikam ji nevkládej veřejně).
2. GitHub → repozitář → **Settings → Secrets and variables → Actions → New repository secret**,
   název `RENDER_DEPLOY_HOOK`, hodnota = adresa z kroku 1 → **Add secret**.
3. Hotovo – každá nová verze v `main` se nasadí sama (průběh v záložce **Actions**), odkaz zůstává stejný.
   Ručně jde nasazení spustit v Renderu přes **Manual Deploy → Deploy latest commit**.

#### Claude na GitHubu (volitelně, z API kreditu)

Workflow `.github/workflows/claude-agent.yml` spouští Clauda přes [Agent SDK](https://code.claude.com/docs/en/agent-sdk/typescript)
(skript `.github/claude/agent.mjs`), placeného z kreditu Anthropic API – ne z předplatného. Propagační kredit API
pokrývá Agent SDK a API, **ne** Claude Code GitHub Action (ta skončí hláškou „Credit balance is too low“). Claude jen
mění soubory; větev, commit, PR a komentář dělá workflow, Claude sám ke GitHubu ani `git push` přístup nemá. Pravidla
pro Clauda jsou v `CLAUDE.md`.

- **`@claude`** v novém issue nebo v komentáři k issue („@claude na mobilu v Objevuj přetéká …“) → oprava jako PR
  a odkaz v issue; na otázku jen odpoví komentářem. Reaguje jen na lidi s právem zápisu do repozitáře.
- **Denní kontrola** (6:17 UTC) – každý den jedna oblast aplikace (Lety, Cesta, Objevuj, Přehled, zdroje cen, data,
  vzhled); ověřené chyby opraví a pošle jako PR, jinak nic nezaloží. Po 8. 11. 2026 (konec propagačního kreditu)
  se sama nespouští.
- **Ručně**: Actions → **Claude (Agent SDK)** → **Run workflow**, s vlastním úkolem, nebo prázdné = denní kontrola.

Jeden běh má strop 8 $ a 80 kroků (`CLAUDE_MAX_USD`, `CLAUDE_MAX_TURNS`). PR založený workflow sám testy nespustí,
proto je workflow spustí na jeho větvi (výsledek je u PR).

Nastavení (jednou):

1. [platform.claude.com/settings/keys](https://platform.claude.com/settings/keys) → **Create key** (scope **Default
   workspace**, platnost **Never**) → zkopíruj klíč.
2. GitHub → repozitář → **Settings → Secrets and variables → Actions → New repository secret**, název
   `ANTHROPIC_API_KEY`, hodnota = klíč → **Add secret**. Klíč nikam jinam nevkládej.
3. Strop útraty: [platform.claude.com/settings/billing](https://platform.claude.com/settings/billing) → **Spend limits**.
   Zůstatek a platnost kreditu jsou tamtéž, spotřeba na [platform.claude.com/usage](https://platform.claude.com/usage).

Bez klíče workflow nic nedělá (běh skončí hned a zeleně), na aplikaci ani nasazení to vliv nemá.

Funguje i kdekoliv jinde, kde běží Node.js – **Railway** (Hobby 5 $/měs.), **Fly.io**, vlastní VPS. Je přiložen `Dockerfile`:

```bash
docker build -t atlas . && docker run -p 8080:8080 --env-file .env atlas
```

GitHub Pages nestačí (je to jen statický hosting bez serveru).

## Vyhledávače a náhledy odkazů

Když někdo pošle odkaz na Letsi (WhatsApp, Messenger, Facebook, X, Slack, iMessage), ukáže se náhled s obrázkem,
názvem a popisem. Vše skládá server (`server/lib/seo.js`) z jednoho místa – `server/brand.js` a `PUBLIC_URL`:

- **Stránka** dostane `<title>`, popis, kanonickou adresu, Open Graph (`og:title`, `og:description`, `og:image`
  1200 × 630 s absolutní adresou, `og:locale` `cs_CZ`), Twitter Card `summary_large_image`, název aplikace pro iOS
  a JSON-LD `WebApplication` – jen stálá fakta (česky, zdarma), žádná hodnocení. V `public/index.html` je místo nich
  jen blok `<!-- brand … -->` / `<!-- /brand -->`, který server nahradí. JSON-LD je datový blok: CSP ho nehashuje
  (prohlížeč ho nespouští).
- **Náhledový obrázek** `public/og-image.png` (1200 × 630, ~215 kB – WhatsApp větší než ~300 kB nemusí ukázat).
  Sdílené odkazy na cestu, plán nebo nabídku nesou data za `#`, která roboti sociálních sítí nevidí, takže náhled je
  u všech odkazů stejný, obecný.
- **Karta „Jede někdo se mnou?“** (`public/js/sharecard.js`, Shrnutí průvodce a budoucí cesta v plánovači → 📤 Sdílet
  cestu): obrázek ve tvaru palubní vstupenky, který kreslí telefon (canvas) – Story 1080 × 1920 a příspěvek 1080 × 1350
  (4:5, Facebook i Instagram ho ve feedu ukážou celý). Jen odkud, kam a měsíc; cena, přesné datum ani ubytování ne.
  Story nechává volné pruhy, které Instagram překryje (nahoře ~14 %, dole ~20 %). Sdílí se nabídkou telefonu (soubor),
  odkaz nebo text s odkazem jde do schránky (Instagram klikací odkaz dovolí jen nálepkou ve Story); počítač obrázek
  stáhne. Odkaz `/#jed=…` otevře kamarádovi termín, počasí v tom měsíci a hledání letů na stejné dny z jeho letiště.
- **`/robots.txt`** (vše povoleno, odkaz na mapu webu) a **`/sitemap.xml`** (stránka aplikace – sekce jsou za `#` –,
  `/soukromi`, `/podminky` a obsahové stránky zemí, měsíců a tras z Prahy podle vypínačů `LIVE` a `TRASY_LIVE`
  v `server/lib/obsah.js`).
- **Stránka 404** pro neznámé adresy mimo API: česky, světlá i tmavá podle systému, s tlačítkem *Otevřít Letsi*, které
  vezme s sebou i část adresy za `#`. Dřív server na každou neznámou adresu poslal stránku aplikace se stavem 200 –
  vyhledávačům se pak jevila jako nekonečno kopií úvodní stránky. Sekce i sdílené odkazy (`/#trip=`, `/#plan=`,
  `/#offer=`, `/#jed=`, `/#s=`, zkratky `/#flights`) jsou na `/`, takže se pro ně nic nemění; offline dá service worker na jakoukoli
  adresu dál uloženou aplikaci. Chybějící soubor (`/js/neni.js`) dostane taky 404, ne stránku aplikace.
- **Manifest** (`/manifest.webmanifest`) posílá server se jménem a popisem z `brand.js`; ikony, barvy a zkratky jsou
  v souboru `public/manifest.webmanifest`.
- Po nasazení náhled ověříš ve [Sharing Debuggeru Facebooku](https://developers.facebook.com/tools/debug/) – tlačítko
  *Scrape Again* stáhne nový náhled (Facebook a Messenger si ho jinak pamatují i dny).

### Přejmenování a doména

Aplikace se jmenuje **Letsi** (dřív ATLAS) a vzhled Letsi 2.1 je výchozí pro všechny.

**Hotovo:** název a texty v aplikaci, na serveru, v právních textech a statistikách; titulek, popis a náhledový obrázek
(`server/brand.js`, `public/og-image.png`); ikony na plochu, úvodní obrazovky iOS, favicon a barvy lišty z balíku
identity; výchozí vzhled Letsi s kukátkem (nouzová cesta ke starému vzhledu: `?vzhled=atlas`, zpět `?vzhled=letsi`).
Technické názvy (`atlas_*` v prohlížeči, `ATLAS_MOCK`, mezipaměť `atlas-…`) zůstávají – jejich změna by lidem smazala
uložená data.

**Doména (hotovo 26. 11. 2026):** `letsi.cz` registrovaná u WEDOS (DNS: záznam A `216.24.57.1`, CNAME `www` →
`atlas-letenky.onrender.com`), na Renderu v **Custom Domains** `letsi.cz` i `www.letsi.cz` (www přesměruje na letsi.cz,
certifikát vydává Render sám) a `PUBLIC_URL=https://letsi.cz` – obojí i v `render.yaml`. Stará adresa
`atlas-letenky.onrender.com` stránky trvale (301) přesměruje na letsi.cz (`movedTo()` v `server/lib/seo.js`); API, soubory,
`/healthz` a `sw.js` ne, takže otevřená záložka nebo aplikace na ploše ze staré adresy nespadne. Na iPhonu ale ikona ze
staré adresy ukazuje nad Letsi adresu a pod ním lištu Safari (letsi.cz je mimo `scope` její aplikace; snímky testera
23. 12. 2026) – pomůže ikonu smazat a přidat znovu z letsi.cz. Data v prohlížeči (cesty,
nastavení) jsou vázaná na adresu – na letsi.cz se začíná načisto. Data ze staré adresy se záměrně nepřenášejí (před
spuštěním aplikace neměla veřejné uživatele): po přesměrování se na starou adresu online skoro nedá dostat, takže přenos
přes ⋯ Další → Přenos a záloha tam nejde spolehlivě udělat. Testeři si cesty na letsi.cz založí znovu.

| Co | Kde to změnit |
|---|---|
| Název, titulek, popis pro vyhledávače a náhled, popis aplikace na ploše, slogan a tři body na obrázku, popis obrázku | `server/brand.js` (jedno místo – stránka, náhled, manifest, JSON-LD, 404) |
| Adresa webu (kanonická, náhled, `sitemap.xml`, `robots.txt`) | proměnná `PUBLIC_URL` na Renderu; výchozí `url` v `server/brand.js` |
| Náhledový obrázek `public/og-image.png` | `npm run build:og` – šablona je v `scripts/build-og-image.mjs` (logo a znak `scripts/letsi-znak.svg`, písma z `public/vendor/fonts/letsi`), texty bere z `brand.js`. Potřebuje Playwright s Chromiem (`npm i -g playwright && npx playwright install chromium`), projekt závislost nemá. `npm test` pozná, když se obrázek po změně `brand.js` nebo šablony znovu nevygeneroval |
| Ikony na plochu a úvodní obrazovky iOS | `icon-1024.png` z balíku identity (`ikona/`) do `scripts/balik/`, `apple-touch-icon-180.png` do `public/icons/apple-touch-icon.png`, pak `npm run build:icons` (`scripts/build-icons.mjs` z ní vyrobí ikony z manifestu a úvodní obrazovky); favicon `public/vendor/letsi/` |
| Barvy | `public/css/letsi.css` (vzhled Letsi), `theme_color` a `background_color` v `public/manifest.webmanifest`, `theme-color` v `public/index.html` |
| Název v textech aplikace | `public/index.html` a `public/js/*.js`; `test/nazev-letsi.test.js` hlídá, že ve viditelných textech „ATLAS“ není |

Změna `brand.js` nebo `PUBLIC_URL` je nová verze aplikace (patří do otisku verze v `server/lib/pwa.js`): service
worker se aktualizuje a aplikace na ploše si nový název vezme sama (Chrome kontroluje manifest nejvýš jednou denně).

**Vlastní doména (.cz):** Render → služba → **Settings → Custom Domains**, u registrátora DNS záznam podle Renderu
(HTTPS zařídí Render), pak `PUBLIC_URL=https://…` v **Environment**. Uložené cesty a hlídané ceny jsou v prohlížeči
pod adresou webu – na nové doméně je uživatel neuvidí. Mají-li si je lidé přenést, nech starou adresu chvíli
nepřesměrovanou (kanonická adresa vede vyhledávače na novou) a doporuč přenos přes **💾 Přenos a záloha**: soubor stažený
na staré adrese nahrají na nové. U `letsi.cz` to neplatí – stará adresa se přesměrovává hned (viz Doména výš).

## Na počítači

Na obrazovce od 1024 px je obsah v jednom kontejneru uprostřed vedle postranního panelu (1240 px, od 1600 px 1360 px):
nadpis stránky a tlačítka vpravo lícují s okraji obsahu a na širokém monitoru nic nevisí vlevo s prázdnem vpravo.
Karty (radar, rychlé hledání, tipy, Objevuj, Země, Doporučení) mají ve všech sekcích stejnou šířku i poměr stran,
nadpisy sekcí jeden styl a nadpisy na fotkách tmavý přechod zleva, aby byly čitelné. Formulář Letů je v pravidelné
mřížce (Odkud | Kam, pod tím Cesta a Termín | Délka pobytu | Odlet mezi; do 1440 px Odlet mezi na vlastním řádku),
úvod Cesty má vlevo fotku a „Kam chceš jet?“, vpravo „Jak to funguje“. Karta země bez fotky ukáže velkou vlajku.
Vše je v `public/css/desktop.css` (načtený za základními styly, jen `@media (min-width:1024px)`), telefon a tablet se nemění.
Odkazy na `desktop*.css` mají v `index.html` stejné `media="(min-width:1024px)"` – na telefonu neblokují první vykreslení
(test hlídá, že žádné pravidlo není mimo `@media` od 1024 px).

Výsledky Letů (`public/css/desktop-flights.css`, za `desktop.css`): od 1200 px ve dvou sloupcích – vlevo panel
**Filtry a řazení** (řazení, letiště, aerolinky, max. cena, přepínače, Čas a přestupy, Odkud se vyplatí letět), který
při posunu stránky zůstává vidět, vpravo nabídky (nejlevnější cíle, seznam, karty, mapa, kalendář). Hlavička výsledků
s přepínačem pohledů a čipy aktivních filtrů jdou přes celou šířku; pořadí v HTML zůstává jako na telefonu (tam je panel
za tlačítkem ⚙️ Filtry). Řádek letu má do 1600 px cenu vedle letu a tlačítka pod ním, na velkém monitoru tři sloupce.
Srovnání 📌 odložených nabídek má karty uprostřed okna. Na Přehledu se úvodní Odkud / Kam neláme ani na 1024 px,
„Naposledy“ má odstup od fotky a dlaždice ⭐/📌 drží mřížku karet; v Zemích je hledání a přepínač na jednom řádku
a čtyři filtry pod nimi ve stejných sloupcích.

Z průchodu uživatele na notebooku (1366×768, 1440×900) a monitoru (1920×1080), taky v `desktop-flights.css`:
- **Nabídky hned vidět:** úvod Přehledu je nižší (na obrazovce do 820 px bez vysvětlující věty, „Zkus napsat“ na jednom
  řádku) a přepínač Kdykoliv / Víkendy / Svátky stojí vedle poznámky „Za osobu…“ – na 1366×768 je vidět celá první řada
  radaru (dřív žádná karta).
- **Nižší karty:** radar s výškou podle textu (pruh na štítky nahoře) po 4 v řadě (na 1024–1279 px po 3, od 1800 px po 6
  = 2 řady); Rychlé hledání a Nápady jako mozaika (první dlaždice přes dvě řady, 7 dlaždic bez díry); Tipy v jedné řadě;
  Země a Doporučení po 5–6 s výškou podle textu (Přehled na 1440 px z ~3 000 na ~2 260 px).
- **Země:** hledání a filtry se při procházení drží pod horní lištou (obrazovka od 821 px výšky).
- **Srovnání 📌:** okno široké jako karty (1 karta 460 px, 2 karty 800 px, 3 a víc 1100 px).
- **Klávesa „/“:** kurzor do hlavního hledání obrazovky (Přehled a Lety pole Kam, Objevuj místo, Země hledání; sbalený
  formulář Letů se rozbalí) – ne při psaní v poli ani s otevřeným oknem; u pole Kam na Přehledu drobná nápověda „/“.
- **Lety:** tipy „Jak ulovit nejlevnější letenku“ v plných řadách; karty se při najetí zvednou se stínem, z klávesnice
  mají viditelný rámeček.

Objevuj, Plánovač, Doporučení, Mapa a okna mají vlastní doplněk `public/css/desktop-explore.css` (po desktop.css, taky
jen od 1024 px): v Objevuj s místem je vlevo plán a seznam míst a vpravo velká mapa přes výšku okna, která se při
posouvání drží pod lištou; přehled celé země má mapu přes šířku a skupiny (města, cíle, UNESCO, parky) v mřížce karet.
Mapa navštívených zemí je přes celou šířku, legenda a statistiky pod ní ve třech sloupcích. Plánovač ukáže čtyři cesty
vedle sebe (dlaždice „Nová cesta“ stejně vysoká), dlaždice statistik na Přehledu vyplní šířku. Na širokém displeji je
okno země ve dvou sloupcích (vlevo fotka hlavního města s názvem, vpravo údaje), náhled cíle 🔎 vlevo let, cesta
z letiště a počasí a vpravo místa k vidění, okno cesty z plánovače širší s dny itineráře ve dvou sloupcích. Nově
otevřené okno začíná nahoře (dřív si drželo posun z minulého).

**Průvodce Cestou od 1280 px** (`public/css/desktop-trip.css`, hned za `desktop.css`): u kroků Let, Trasa, Ubytování
a Auto je vpravo přilepený **přehled cesty** – termín, kroky s cenou a stavem („vybráno 1 z 2“, „zatím nevybráno“;
klepnutím se ke kroku vrátíš) a cena celkem i na osobu (v hlavičce se pak neopakuje). Ubytování má filtry v jednom
řádku nástrojů, na monitoru od 1600 px hotely jako karty ve dvou sloupcích (do 1440 px v řádku bez sloupce hodnocení).
Program je přes celou šířku s mapou přilepenou vedle dnů a zastávkami dne spojenými čarou, Shrnutí ve dvou sloupcích:
vlevo průběh cesty, vstup a Co zařídit, vpravo cena, rezervace a tlačítka. Na telefonu je přehled skrytý (cena je
v hlavičce) a rozvržení kroků stejné jako dřív.

## Vzhled Letsi (zkušební přepínač)

Aplikace se od ledna 2027 jmenuje Letsi. Barvy a písma nové identity (Letsi 2.1: Vápno, Noc, Pistácie; písma Onest
a Unbounded) jsou zatím schované za přepínačem, aby se daly vyzkoušet na vlastním telefonu, než se zapnou všem:

- `…/?vzhled=letsi` – zapne vzhled Letsi; volba se uloží v prohlížeči (`localStorage` `atlas_look`) a platí i po zavření,
- `…/?vzhled=atlas` – vrátí vzhled ATLASu.

Parametr z adresy po načtení zmizí, takže se odkaz s ním nesdílí dál. Úvodní skript v `public/index.html` (ten, co
nastavuje motiv bez probliknutí) dá stránce `<html data-brand="letsi">` a všechna pravidla v `public/css/letsi.css` jsou
jen pod tímto atributem – bez přepínače se aplikace nezmění. Platí pro světlý i tmavý režim. Písma jsou z vlastního
serveru (`public/vendor/fonts/letsi/`, licence SIL OFL) a stáhnou se, jen když je vzhled zapnutý. Rajče (červená tečka
„slunce“) a kurzíva „si“ v tomto kroku nejsou – přijdou s kukátkem.

## Statistiky pro majitele

Souhrnné počty z `GET /api/stats` čitelně na telefonu: `…/statistiky.html` (období 7 / 30 / 90 dní, `?dni=7`) – hlavní
čísla, trychtýř od otevření po uloženou cestu, průzkum ceny Plus, zájem o Plus a tabulka po dnech. Z aplikace na ni nic
nevede, vyhledávače ji nemají (noindex) a do offline sady aplikace nepatří; ukazuje jen souhrnné počty. Oddíl Kde to
drhne ukazuje poměry počtů, které si server dělá sám (hledání bez výsledku, limit, chyby, nefunkční sdílený odkaz).
S nastaveným `STATS_KEY` se stránka zeptá na klíč a drží ho jen v paměti otevřené stránky.

Oddíl **Cesty návštěv** (`GET /api/traces`, jen se `STATS_KEY`) ukazuje souhrnně, kde návštěvy končí, co lidé dělali
před odchodem, jak návštěvy začínají a co následovalo po opakovaném klepnutí. Data jsou jen od lidí, kteří v aplikaci
sami zapnuli **Pomáhat se zlepšováním** (karta na Přehledu od druhé návštěvy, přepínač v Další a v O aplikaci, ve
výchozím stavu vypnuto). Záznam nese náhodné číslo návštěvy jen v paměti stránky, pořadí obrazovek a hlavních akcí se
sekundami – žádný text, místa, ceny, IP adresu ani prohlížeč; nejvýš 300 návštěv denně, smaže se do 31 dnů
(`server/lib/traces.js`). Jednotlivé návštěvy stránka neukazuje.

## Odkazy do aplikací v telefonu

Aplikace na cestování většinou veřejné API nemají, Letsi je proto otevírá **odkazem**. Je-li aplikace v telefonu,
otevře se ona, jinak její web. Odkazy jsou malé štítky vedle odkazu na trasu (`SearchHelp.wazeUrl`, `PID_APP`, `pidLeg`):

- **🚗 Navigovat ve Waze** (oficiální formát `https://waze.com/ul?ll=LAT,LON&navigate=yes`, developers.google.com/waze/deeplinks,
  ověřeno 20. 10. 2026; souřadnice na 5 desetinných míst). Ukáže se u úseků autem:
  - autem na letiště odletu (poloha letiště z hledání) a z letiště domů (`favorite=home` – adresa Domov uložená ve Waze);
  - z letiště do prvního místa, přejezdy mezi místy a z posledního místa na letiště (krok Trasa i Průběh cesty);
  - zastávky výletu autem v Objevuj;
  - v kartě 📍 Dnes na cestě u hotelu, jen ve dny s půjčeným autem. Tam jde o hledání podle názvu (`q=`), protože hotel polohu nemá.
- **🎫 Jízdenka v PID Lítačka**: u cesty na letiště pražskou MHD (na Ruzyni autobus 59 + metro A, k vlaku/busu na jiné letiště MHD na nádraží; podle
  rozpisu ceny ze serveru) v kroku Let, v souhrnu a v průběhu cesty. Odkaz vede na oficiální stránku aplikace
  `app.pidlitacka.cz` s odkazy do App Store a Google Play (odkaz z pid.cz). Jízdenku předvyplnit nejde.
- **Bez odkazu zůstává:**
  - **ČD / Můj vlak**: vyhledávání na cd.cz je skriptová aplikace bez veřejného formátu adresy s odkud/kam/datem. Vlaky ČD dál přes IDOS.
  - **easyJet** a **Scoot**: vlastní formát hledání není veřejně popsaný a web easyJet automatické ověření blokuje (403). U jejich letů dál Kiwi.com, Google Flights a Skyscanner.
  - **Mytrip** a **Airpaz**: zdokumentované hledání s trasou a datem nemají.
  - Odkazy FlixBus zůstávají beze změny.

## Aplikace na ploše a offline

Letsi jde přidat na plochu telefonu i počítače jako aplikaci (PWA): otevře se přes celou obrazovku bez lišty prohlížeče
a s vlastní ikonou a **uložené cesty a plány uvidíš i bez internetu**.

- **Chrome, Edge, Android**: v postranním panelu (na mobilu v nabídce **Více**) je **📲 Přidat Letsi na plochu** –
  otevře instalační dialog prohlížeče. Na počítači jde instalovat i ikonou v adresním řádku.
- **iPhone a iPad**: Safari instalaci nabídnout neumí, Letsi proto ukáže návod **Sdílet → Přidat na plochu → Přidat**.
- Spuštěnému z plochy se položka už nenabízí. Instalace a offline režim fungují jen přes https (Render) a na `localhost`.

**Offline funguje**: aplikace se otevře z uložené kopie (nahoře pruh „📴 Jsi offline“), plánovač s uloženými cestami
a kartou [📍 Dnes na cestě](#-dnes-na-cestě),
rozpracovaná cesta z průvodce, hlídané ceny a navštívené země (vše je v localStorage prohlížeče), přehled zemí
s doporučeními, vstupní podmínky a mapa navštívených zemí. **Nefunguje** nic, co potřebuje server nebo cizí web – hledání
letů, ceny, ubytování, počasí, dlaždice map. Místo „Failed to fetch“ pak Letsi napíše „Jsi offline – připoj se
k internetu a zkus to znovu.“ (při připojení, ale nedostupném serveru „Server Letsi je teď nedostupný…“).

### 💾 Přenos a záloha (PC ↔ telefon)

Cesty z plánovače, hlídané ceny, 📌 odložené nabídky, domov radaru, navštívené země, ⭐ moje cíle a 🙈 skrytá města,
odškrtnuté položky „Před cestou“ a 🏠 vlastní ceny na letiště jsou jen v localStorage jednoho prohlížeče. **📲 Přenést do jiného zařízení** (⋯ Další, na počítači postranní panel)
je přenese odkazem s QR kódem, **💾 Přenos a záloha** (nad plánovačem, na mobilu i v nabídce **Více**) souborem –
nic se neukládá na server a nepotřebuje to účet.

- **📲 Přenést do jiného zařízení** (`public/js/transfer.js`, QR kodér `public/js/qr.js`): totéž co soubor zálohy
  (stejný formát s verzí `v`, stejné pročištění a sloučení v `backup.js`) zkomprimované (deflate-raw, base64url –
  `sharelink.js`) v odkazu `#sync=…`. Část za `#` prohlížeč na server neposílá, hlášení chyb ji vynechává a aplikace ji
  po otevření hned smaže z adresy (`history.replaceState`), takže nezůstane v historii. QR kód je vlastní kodér podle
  ISO/IEC 18004 (bajtový režim, oprava M, a když se nevejde, L, verze 1–40 podle délky): odkaz do 2 331 bajtů s M,
  do 2 953 s L – menší data (pár hlídání, cest z plánovače, ⭐ a domov) se vejdou, s několika cestami z průvodce obvykle
  ne. Pak okno nabídne **📤 Poslat odkaz** (sdílení telefonu – AirDrop, Quick Share, e-mail, chat) nebo na počítači
  **🔗 Kopírovat odkaz**, a soubor zálohy; odkaz nad 200 000 znaků jen soubor. Klepnutí na QR kód ho ukáže přes celou
  obrazovku, velikost je na celé pixely displeje (ostřejší pro fotoaparát). Druhé zařízení po otevření odkazu ukáže, co
  přibude, a nabídne **Sloučit** (jako obnova ze zálohy – nic nesmaže) nebo **Nahradit…**: to nejdřív řekne, co by
  z tohoto zařízení zmizelo nebo se přepsalo, nabídne stáhnout zálohu, a hláška po nahrazení má **Vrátit**. Do
  prázdného zařízení jen **📥 Přenést sem**. Odkaz jde i vložit (**📥 Mám odkaz z jiného zařízení**) – pro Letsi na
  ploše iPhonu, který má jiné úložiště než Safari, kam se otevře odkaz z fotoaparátu. Motiv a nastavení zařízení se
  nepřenášejí. Testy: `test/qr.test.js` (příklady normy, matice referenčního kodéru segno pro všech 40 verzí × L/M,
  zpětné dekódování nezávislým dekodérem `test/qrdecode.js`), `test/transfer.test.js`.

- **⬇️ Stáhnout zálohu** uloží `atlas-zaloha-RRRR-MM-DD.json`. **📲 Poslat do jiného zařízení** (telefon s Chromem)
  otevře systémové sdílení (e-mail, Disk, Nearby Share…); soubor se posílá jako `.txt`, protože Chrome sdílí jen
  některé typy souborů (JSON ne). Obnova bere `.json` i `.txt`.
- **📂 Obnovit ze zálohy** nejdřív ukáže, co by přibylo („2 cesty (1 nová, 1 změněná) · 1 hlídaná cena (1 nová) ·
  4 země na mapě (3 nové)…“), a teprve **Sloučit** to přidá. **Nic nesmaže**: cesty, které už v zařízení jsou, zůstanou. Stejná
  cesta = stejné `tripId` z průvodce, jinak stejné `pid` (stálé id, které cesta z plánovače dostane při první záloze –
  upravená cesta se tak pozná jako *změněná*, ne jako nová kopie), jinak stejný plán. Změněné (i jen jinak odškrtnuté
  „Sbaleno“) přepíše jen zaškrtnuté „Přepsat změněné cesty“ – a i pak zůstanou odškrtnutí a vlastní položky „Sbaleno“
  z obou zařízení; domov radaru jen „Převzít domov“ (když tu žádný není, převezme se sám). Hlídání se nezdvojí (i s vlastní
  spotřebou a cenou paliva u cesty autem a s klouzavým termínem 📅 – ten se porovnává bez dat, takže stejné klouzavé
  hlídání z jiného dne je pořád totéž) a vejde se jich nejvýš 12 jako u ♡ Hlídat; navštívené země se sjednotí,
  odškrtnutí „Před cestou“ taky (cizí cesty nevytlačí odškrtnutí tohoto zařízení). **🏠 Vlastní ceny na letiště**
  (`{ "VIE": 350 }` – kód letiště → celé Kč 0–5 000, nejvýš 12) obnova doplní jen u letišť, která v zařízení cenu
  nemají; jinou cenu v zařízení nepřepíše (náhled řekne, u kolika se liší). ⭐ / 🙈 města ze zálohy přibudou,
  jen když tu ještě v žádném seznamu nejsou (volba tohoto zařízení zůstane), nejvýš 30 v každém. **🔖 Kódy rezervací** (jinak jen
  v zařízení) záloha nese a obnova k cestě doplní ty, které chybějí (stejné „co“ a kód = tatáž, nejvýš 6). Importovaná hlídání si nesou čas
  poslední kontroly, takže je kontrolka nehledá víc než ta přidaná ručně. Když se sloučený stav do úložiště prohlížeče
  nevejde, nesloučí se nic a Letsi to řekne.
- **📌 Odložené nabídky** obnova doplní podle letu a nastavení hledání (nejvýš 12, s odletem v minulosti ne); nabídku,
  kterou zařízení už má, nahradí jen verze s novější cenou.
- Soubor je **cizí vstup** (mohl ho poslat kdokoli): `public/js/backup.js` z něj postaví nové objekty jen se známými
  poli – plány přes `PlanShare.sanitize` jako u sdíleného odkazu (s delšími limity: poznámky 20 000 znaků, aktivita
  1 000, „Sbaleno“ 300 položek), cesty z průvodce přes `Trip.sanitizeTrip`, 📌 odložené nabídky přes `Pins.clean`
  (`public/js/pins.js` – odkazy jen http(s), čas ceny ne z budoucnosti), místa, data, časy, volby formuláře a čísla
  podle pevných pravidel; HTML, neznámé klíče a `__proto__` se nedostanou dál. Záloha z novější
  verze Letsi se odmítne s hláškou „aktualizuj aplikaci“.
- Nepřenáší se rozpracovaná cesta v průvodci (uložené cesty v plánovači ji mají celou), uložené výsledky hledání
  a radaru, nedávná hledání, paměť cen, Objevuj a motiv.
- Otevření okna požádá prohlížeč o **trvalé úložiště** (`navigator.storage.persist()`), aby data sám nesmazal; okno
  ukáže, jestli ho prohlížeč dal. Nad plánovačem je připomínka, když záloha ještě nebyla nebo je starší než 30 dní.

**Proč nikdy neukáže starý kód** (`public/sw.js`, `server/lib/pwa.js`, `public/js/pwa.js`):

- Service worker bere stránku i soubory aplikace (HTML, JS, CSS, `vendor/`, `data/*.json`) **vždy nejdřív ze sítě**
  s ověřením u serveru a každou úspěšnou odpověď si uloží; uloženou kopii použije, **jen když síť selže**. Na `/api/*`,
  jiné metody než GET a cizí weby (dlaždice map, písma, partneři) nesahá – jdou rovnou na server a nic z nich neukládá.
  Stejně krátký odkaz `/c/…`: je to stránka serveru s přesměrováním do aplikace – uložená místo aplikace by se offline
  otevírala jen jako „Otevírám cestu…“ a přesměrovávala pořád dokola.
- **Pomalá síť nebo nedostupný server** (výpadek, nasazení): stránka, která ze sítě nepřijde do 1,5 s, se otevře
  z uložené kopie a **všechny její soubory taky** (stejná verze, nikdy směs staré stránky s novými skripty). Na síť se
  čeká i po dlouhé pauze – server od 4. 12. 2026 neusíná (placený plán Renderu), takže vracející se návštěvník po
  nasazení dostane hned novou verzi. `pwa.js` se od service workeru dozví, že stránka je z uložené kopie, vezme si její
  verzi a jakmile server odpoví, ověří, jestli není novější – pak nabídne „Obnovit“ (viz níže). Na stav serveru
  (`/api/health`) start čeká nejvýš 1 s, zdroje cen se doplní, až odpoví; trvá-li to přes 2,5 s, nahoře je pruh
  „Čekám na server Letsi…“ s letadlem na trase, které po odpovědi „doletí“ a pruh zmizí.
- **Úvodní obrazovka aplikace na ploše** (`#launch` v `index.html`): navazuje na úvodní obrazovku Chromu, pak z ikony
  vylétne papírová vlaštovka, za letu se promění v letadlo (~0,9 s) a obrazovka se rozplyne do hotového přehledu;
  čeká-li se dál, letadlo přelétá přes obrazovku. S „omezeným pohybem“ v systému bez animací.
- Server posílá kód aplikace (HTML, JS, CSS, manifest) s `Cache-Control: no-cache`: prohlížeč se při každém načtení
  zeptá (nezměněný soubor = `304` bez dat). S `max-age` by otevřený panel po obnovení vzal soubor z paměti bez ptaní –
  ani service worker by se o tom nedozvěděl – a po nasazení by běžel starý kód. Obrázky, písma a data mapy mezipaměť mají dál.
  Soubory mají vedle `Last-Modified` i **ETag podle obsahu** (zvlášť pro brotli / gzip / bez komprese) a ten má přednost:
  nasazení posune čas změny u všech souborů, ale nezměněné dál odpoví `304` – po nasazení se stáhne jen to, co se
  opravdu změnilo (místo celé aplikace ~600 kB).
  **Skripty a styly s otiskem obsahu v adrese** (`server/lib/pwa.js` `versionAssets`): server ve stránce doplní ke
  skriptům, stylům, odloženým modulům (`data-later`) a knihovnám map (`data-files` → `Lazy.url`) `?v=<otisk>` a takovou
  adresu posílá s `Cache-Control: public, max-age=31536000, immutable` – obsah pod ní se nikdy nezmění (nová verze =
  nová adresa), takže ji prohlížeč drží bez ptaní serveru (a s placeným Edge Caching na Renderu i Cloudflare – na
  plánu zdarma Render na okraji nic neukládá). Adresa bez otisku nebo s jiným (starší stránka či service worker)
  dostane dnešní soubor s `no-cache` jako dřív. Měření a co hlídat: `docs/skalovani.md`.
- **Opakované otevření bez ptaní serveru:** stránka ze sítě nese verzi v hlavičce `X-Atlas-Build`; je-li stejná jako
  verze service workeru (otisk obsahu všech souborů), vezme service worker skripty a styly té stránky rovnou z uložené
  sady (jsou totožné) – ušetří ~30 ověření u serveru při každém otevření (na Renderu 0,2–0,8 s). Jiná verze = soubory
  ze sítě jako dřív, starý kód nikdy.
- **Rychlý start na telefonu** (měřeno v Playwrightu: 412 px, ~Fast 4G 150 ms / 1,6 Mbit/s, procesor 4× pomalejší):
  stránku si prohlížeč žádá ze sítě už při probouzení service workeru (*navigation preload* – ověření u serveru dál
  zajistí `Cache-Control: no-cache` stránky); `data/countries.json` a `/api/health`, na které start čeká, než ukáže pole
  Odkud/Kam, se stahují hned se stránkou (`<link rel="preload" as="fetch" crossorigin>` – týž požadavek jako `fetch()`
  v aplikaci, nestahuje se dvakrát); desktopové styly mají `media="(min-width:1024px)"`, na telefonu tedy neblokují
  první vykreslení; `flags.js` si pamatuje, jestli prohlížeč umí vlajky (kreslení emoji na plátno jen jednou na verzi
  prohlížeče). Bez poskakování: pole úvodu mají výšku už v HTML (třídy `pi pi-dark`) a sekce Přehledu pod úvodem jsou
  do startu (`html.booted`, app.js `boot`) skryté – dřív se nadpisy bez obsahu po vykreslení radaru a karet posunuly
  dolů (CLS 0,14 → 0,005). Mizející úvodní obrazovka aplikace na ploše už nepřekáží klepnutí.
  Opakované otevření (service worker): skripty uložené při instalaci service worker po aktivaci jednou znovu uloží
  z uložené sady (`sw.js` `rewriteScripts`) – Chrome k nim jinak přidá úplnou předkompilaci, jejíž načítání stálo
  na hlavním vlákně ~0,9 s (4× pomalejší procesor) při každém startu; DOMContentLoaded ~1,6 s → ~0,8 s, přehled
  použitelný ~1,9 s → ~1,1 s. Výsledky posledního hledání (uložené až ~0,6 MB) se při startu jen načtou (plánovač,
  hlídání a průvodce je čtou), vykreslí se ale až při prvním otevření Letů (flights.js `lastDrawNow`) a předpověď
  počasí k nim se stáhne, až prohlížeč nemá co dělat; `go()` při startu nečte posun stránky (vynucené rozvržení).
  **Moduly mimo Přehled až po startu** (`public/js/lazy.js`): průvodce cestou (`trip.js`), Objevuj (`places.js`)
  a „Co zařídit a co sbalit“ (`pretrip.js`) – ~160 kB po kompresi, třetina skriptů – nejsou v `index.html` jako
  `<script>`, ale v `data-later` skriptu `lazy.js`. Stáhnou se, až je Přehled vykreslený a prohlížeč nemá co dělat
  (`Lazy.soon` z app.js `boot`), nebo hned, když je něco potřebuje dřív (`Lazy.need('trip')`: sdílená cesta `#trip=`,
  Přehled s rozpracovanou nebo právě probíhající cestou – karty ↩ Pokračuj a 📍 Dnes na cestě se tak vykreslí jednou,
  hned celé). Klepnutí před dostažením na modul počká (`Lazy.run`; Cesta a Objevuj mezitím „Načítám…“, bez sítě
  „Zkusit znovu“), načtený modul se volá hned jako dřív. Service worker se zaregistruje až po nich – instalace je jen
  ověří (304), nestahuje je podruhé. První návštěva (demo, stejné měření): přehled použitelný ~4,2 s → ~3,4 s,
  LCP ~4,35 s → ~3,5 s, staženo do té doby 656 → 499 kB; opakovaná beze změny (~1,25 s); s rozpracovanou cestou
  start počká na průvodce jako dřív.
- `/sw.js` skládá server: verze je otisk obsahu všech souborů v `public/` a uložených dat (ne čas změny – nasazení
  se stejnými soubory nic nezmění) a seznam souborů k uložení při instalaci je stránka + vše, na co odkazuje
  `index.html` (skripty i odložené moduly z `data-later` a styly – pod adresou s otiskem jako ve stránce, manifest a jeho
  ikony) + `data/countries.json`,
  `data/entry.json` a mapa světa – offline jsou tak i průvodce, Objevuj a Před cestou.
  Přejmenovaný skript se do seznamu dostane sám, chybějící soubor se vynechá.
- Nové nasazení = jiný `sw.js` → prohlížeč nainstaluje nový service worker, ten si uloží novou sadu souborů, hned
  převezme otevřené stránky a staré mezipaměti smaže. Verzi stránky nese stránka sama – server ji dosadí do
  `<meta name="atlas-build">` (`serveIndex` v `server/lib/pwa.js`, platí i pro uloženou kopii). Otevřená stránka porovná
  verzi se serverem (hlavička `X-Atlas-Build` z `HEAD /sw.js`) při načtení, **hned po návratu do aplikace či na panel**
  (nejvýš jednou za 15 s), po připojení k internetu a každých 30 minut:
  - **aplikace na ploše** se po návratu (pryč aspoň 30 s) **sama obnoví** – úvodní animace a nová verze –, pokud je
    „v klidu“: nikde kurzor, žádné otevřené okno, hledání ani výsledky a pohled s uloženým stavem (přehled, cesta,
    mapa, země, plánovač, doporučení);
  - jinak (a v prohlížeči vždy) ukáže **„✨ Je k dispozici nová verze Letsi – Obnovit“** – nic se neobnoví samo, aby
    nezmizel rozepsaný formulář ani výsledky hledání.
- Ikonu, název a úvodní obrazovku nainstalované aplikace na Androidu má Android uložené v instalaci (WebAPK); Chrome
  je podle manifestu aktualizuje sám – manifest kontroluje při spuštění nejvýš jednou denně, u změny ikony či názvu se
  může zeptat „Aktualizovat?“. Obsah aplikace se přeinstalováním neřeší – ten je vždy nejnovější.
- Kontrola v prohlížeči: DevTools → Application → Manifest, Service workers a Cache storage (`atlas-<verze>`).

**Ikony** (`public/icons/`) jsou kukátko Letsi (znak Noc na Pistácii `#D6DE82`): 1024, 512 a 192 px („any“),
maskovatelná 512 px pro Android, 96 px pro zkratky v manifestu a 180 px pro iOS. Všechny z manifestu jsou **plný
čtverec** Pistácie bez průhledných rohů se znakem na 60 % šířky: launchery (MIUI ap.) ikonu s průhlednými rohy zvětší,
oříznou a zaoblí po svém a znak pak naráží na okraje; plný čtverec jen zaoblí a znak se vejde i do kruhu (bezpečná
zóna 80 %). Chrome na Androidu ukáže tuhle ikonu ~128 dp na středu své úvodní obrazovky (pozadí `background_color`,
dole `name`); úvodní obrazovka v aplikaci (`#launch` v `index.html`) začíná přesně tímhle stavem – dlaždice 128 px na
středu okna se znakem ve stejné velikosti a poloze – a teprve pak se dlaždice rozplyne a oči se rozehrají, takže na sebe
obě obrazovky navazují. Vytváří je `npm run build:icons` (`scripts/build-icons.mjs` bez závislostí: znak vezme z ikony
balíku identity `scripts/balik/icon-1024.png`, každou velikost přepočítá průměrem plochy a PNG zakóduje přes
`node:zlib`); test hlídá, že uložené PNG odpovídají skriptu – po nové ikoně z balíku ho stačí spustit znovu.

**Úvodní obrazovka na iPhonu a iPadu**: iOS ukáže od klepnutí na ikonu do prvního vykreslení stránky obrázek
`apple-touch-startup-image` – bez něj bílou plochu, která u tmavé aplikace problikne. Letsi má pro každý displej
(13 iPhonů na výšku, 9 iPadů na výšku i na šířku) jednobarevný obrázek v barvě úvodní obrazovky aplikace (Vápno
`#F3F4F0`, `public/icons/splash/`, 1bitové PNG s paletou, 184–786 B, dohromady 16 kB). Ke každému je i tmavá varianta
`<š>x<v>-tmava.png` v Noci (`#14161F`) s `media … and (prefers-color-scheme: dark)` (světlá má `light`), aby
v tmavém režimu před tmavou úvodní obrazovkou neproblikla světlá plocha. Odkazy v `index.html` vytvoří stejný
`npm run build:icons` a test hlídá, že obrázky mají rozměry podle `media`. Ikonu a název dokreslí až úvodní obrazovka
v aplikaci: kde přesně na displeji bude, záleží na výšce stavového řádku (styl `black` posouvá stránku pod něj), a obrázek
s ikonou jen o kousek vedle by při prvním vykreslení poskočil. Service worker obrázky dopředu nestahuje – iOS si je
načte jednou při přidání na plochu.

**Prohlížeče**: ověřeno v Chromu, Edge a ve WebKitu, jádru Safari (Playwright WebKit 26.6, profil iPhone 13 i Safari
na počítači) – bez chyb, se stejnými cenami. Starším Safari (do 15.3) doplní `index.html` `Object.hasOwn`
a `Array.prototype.at`. Rozmazání pod průhlednými prvky (`backdrop-filter`) je jen ozdoba: horní lišta má pod textem
plné pozadí a do průhledna přechází jen spodní okraj, takže zůstane čitelná i tam, kde se rozmazání nevykreslí.
Na skutečném iPhonu zbývá ověřit přidání na plochu, tmavou úvodní obrazovku místo bílé, úvodní animaci a okraje
displeje.

## Sdílení odkazem

**🔗 Zkopírovat odkaz na cestu** (shrnutí průvodce) a **🔗 Sdílet plán** (plánovač) vytvoří odkaz, který nese celou
cestu nebo plán. Dlouhý odkaz nese data v části adresy za `#`, kterou prohlížeč na server neposílá – platí, dokud ho
někdo má, i po novém nasazení. Se zapnutými krátkými odkazy (klíče Upstash, viz níž) sdílení místo něj vytvoří krátký
odkaz `/c/<id>`: cesta se uloží na serveru na 400 dní, bez jména a kódů rezervací (`server/lib/shortlinks.js`). JSON je v odkazu zkomprimovaný (`public/js/sharelink.js`: deflate-raw přímo
v prohlížeči přes `CompressionStream`, base64url se značkou `z` na začátku). Odkaz je asi 3,7× kratší: cesta do
Barcelony autem na letiště s trasou Barcelona → Lloret de Mar → Tarragona a programem na 7 nocí měla 18 135 znaků
a teď má 4 945, plán z plánovače (Lisabon, 5 dní s lety a programem) má 1 935 znaků (živá data, 7. 10. 2026).

- Odkaz se zkomprimuje už při vykreslení tlačítka a kliknutí ho jen zkopíruje, protože Safari dovolí zápis do schránky
  jen přímo v obsluze kliknutí. Když se obsah mezitím změnil, zapíše se přes `ClipboardItem` s Promise (Safari), jinak
  přes `writeText` po kompresi. Když schránka nejde vůbec, nabídne se odkaz k ručnímu zkopírování.
- Dřívější odkazy (`#trip=` / `#plan=` + base64url JSON, začínají vždy `ey`) fungují dál. Prohlížeč bez
  komprese deflate-raw (Safari do 16.3, Chrome do 102, Firefox do 112) vytvoří odkaz postaru a zkomprimovaný rozbalí
  vlastním inflate podle RFC 1951 (test ho porovnává se zlib na stovkách vstupů).
- **🔖 Kódy rezervací** v odkazu nikdy nejsou – plán do odkazu bere jen známá pole a cesta z průvodce je nemá.
- Odkaz je cizí vstup: rozbalí se nejvýš 1 MB (ochrana proti „kompresní bombě“), poškozený odkaz ukáže hlášku
  „Odkaz na cestu je poškozený“ a data projdou stejným pročištěním jako dřív (`Trip.sanitizeTrip`, `PlanShare.sanitize`).
- **Krátký odkaz** `…/c/Ab3kQ9xZ` (s náhledem ve WhatsAppu: cíl, termín, fotka) se ukládá v Redis od Upstash, ne na
  disku Renderu – ten bezplatný Render při každém nasazení maže. Cesta se uloží jen při sdílení a po 400 dnech ji Upstash
  sám smaže. Bez klíčů `UPSTASH_REDIS_REST_URL` a `UPSTASH_REDIS_REST_TOKEN` aplikace pošle dlouhý odkaz s `#`.

## Jak to funguje

```
prohlížeč (public/)                         server (server/, Node bez závislostí)
 ├ našeptávač míst  ── GET /api/places ──▶  places.js   české názvy, země, regiony, seznam míst z GeoNames
 ├ náhled letišť    ── GET /api/origins ─▶  airports.js 4 000 letišť s pravidelnými lety (OurAirports + OpenFlights)
 └ hledání          ── POST /api/search ─▶  search.js   letiště v okruhu → dotazy na poskytovatele → skládání
        ▲  NDJSON stream průběhu + výsledek     ├ providers/ryanair.js, wizzair.js, travelpayouts.js (+ mock.js)
        └──────────────────────────────────     ├ optimizer.js   nejlevnější kombinace tam/zpět, open-jaw, kalendář
                                                ├ fx.js          kurzy (open.er-api.com → ECB → orientační)
                                                └ cache.js       TTL cache (ceny 20–60 min, trasy 24 h)
```

- **Kamkoliv**: Ryanair a Travelpayouts vrátí nejlevnější lety do všech destinací jedním dotazem na letiště.
  Wizz Air se prochází trasu po trase v rámci rozpočtu dotazů. Když Ryanair vrátí termín, který nesedí na zadaný
  počet nocí nebo dny v týdnu, Letsi dohledá ceny po dnech a termín složí přesně. Z živých letů tam a zpět, které už
  má (Ryanair, Wizz Air – ne ceny z mezipaměti Travelpayouts, ani dohledané po dnech, ani celé zpáteční letenky), složí
  i kombinace dvou aerolinek a letišť: pro každý cíl 3 nejlevnější a z nich do výpisu ty, které zdroje samy nenabídly
  (jen v konečném výsledku, ne v průběžném). Lety k tomu drží po cílech jen nejlevnější let trasy a dne, průběžně zahodí
  ty, které mezi 3 nejlevnější kombinace cíle už patřit nemůžou, a cíl složí, jakmile do něj žádný zdroj nic nepřinese –
  široké hledání tak nedrží v paměti všechny stažené lety do konce (výsledek je stejný jako ze všech najednou). Stáří ceny
  z paměti tras Wizz Air (*⏱ cena před 2 h*) zůstane u kombinace podle staršího letu; „Je to dobrá cena?“ počítá dál jen
  z nabídek zdrojů.
- **Konkrétní cíl**: Ryanair a Wizz Air stáhnou ceny po dnech oběma směry pro každou dvojici letišť (domov × cíl), Kiwi
  jedním dotazem na týden ze všech letišť v okolí na všechna cílová (bez Ryanairu a Wizz Air, ty jsou z vlastních zdrojů –
  ve výsledcích Kiwi tak zbude místo pro easyJet, Vueling, Smartwings a další) a optimalizátor najde nejlevnější
  kombinace v rámci počtu nocí – včetně návratu na jiné letiště v okolí. Travelpayouts se ptá na zpáteční letenky
  (společná cena) pro každou dvojici letišť (nejvýš 16); kde mezipaměť zpáteční cenu nemá, stáhne jednosměrné ceny tam
  a zpět a cestu složí stejně jako u živých zdrojů – dvě samostatné letenky, každá svůj odkaz na Aviasales (*2 samostatné
  letenky – kup obě*, u dvou aerolinek i štítek *2 aerolinky*). Nejvýš 8 takových dvojic a 100 dotazů navíc, let zpět
  se hledá, jen když je let tam.
- **Průběžné výsledky**: když rychlejší zdroj doběhne a pomalejší (hlavně Kiwi.com) ještě hledá, ukáže se výpis už po
  pár sekundách pod pruhem *Průběžné výsledky – Kiwi.com ještě hledá (12/30)…* a průběžně se doplňuje (filtry, pohled,
  rozbalené nabídky, přiblížená mapa s otevřeným cílem, fokus klávesnice i místo na stránce zůstanou – ve sloupcích
  *✈︎ Lety* let, na který se díváš; pod prstem ani pod otevřeným oknem se nepřekreslí). Filtr letišť a aerolinek vyřazuje:
  aerolinka nebo letiště, které přibude až s dalším výsledkem, je vidět (jen *jen lety odsud* platí i pro nová letiště).
  ♡ hlídání, paměť cen, nedávná a uložená hledání, ověřování živě i „Je to dobrá cena?“ u letu vybraného z náhledu berou
  až konečný výsledek – stejný, jako kdyby náhledy nebyly; když hledání skončí bez něj (zrušené jiným hledáním, chyba,
  zavřená aplikace), má let „Je to dobrá cena?“ aspoň ze statistiky náhledu s poznámkou *podle průběžných výsledků*.
- **Doprava na letiště** je odhad (`server/lib/access.js`): veřejnou dopravou vlak/bus do města letiště + cesta na letiště
  + příplatek přes hranici, autem palivo nebo nabíjení (spotřeba × aktuální cena z `server/lib/fuel.js`) + parkování podle
  počtu nocí (přičítá optimalizátor k celé cestě) + známky – viz [Doprava na letiště](#doprava-na-letiště).

### API

| Endpoint | |
|---|---|
| `GET /api/health` | stav zdrojů (`providers` = zdroje cen, `maps` = Mapy.com: zapnuto, pojistka, kredity za hodinu), kurzy |
| `GET /api/geocode?q=Karlštejn&mapy=1` | města a místa (střed, ne letiště) z vlastního seznamu míst (GeoNames, `data/places.json`); `mapy=1` (hledání v Objevuj) s klíčem Mapy.com i jejich návrhy (`src: "mapy"`) |
| `GET /api/tiles/mapy/{set}/{z}/{x}/{y}[@2x]` | dlaždice Mapy.com přes server (jen s `MAPY_API_KEY`): `set` `basic` / `outdoor` / `winter` / `aerial`, `z` 0–20, `@2x` jen `basic` a `outdoor`; neplatná 400, bez klíče 404, strop kreditů / chyba Mapy.com 503 |
| `GET /api/places?q=vid` | našeptávač (`ap:VIE`, `metro:LON`, `cc:CZ`, `rg:kanary`, `geo:lat,lon\|Název`) |
| `GET /api/origins?from=ap:BRQ&radius=200` | letiště, která se prohledají, se vzdáleností a cestou na letiště (`ground`); volitelně jako u hledání `groundMode`, `kmRate`, `carFuel`, `carCons`, `carPrice` (dřívější `carKmCzk`), `adults`, `trip=oneway` a `nights` (autem parkování na typickou délku cesty, výchozí 7) a `own=VIE:350,BTS:270` (🏠 vlastní ceny na letiště, jako `accessOverride` u hledání). Odpověď má i `access` (použité volby a `fuelCc` – země domova, jejíž cena nafty a benzínu platí) |
| `GET /api/nearby?lat=49.2&lon=16.6&radius=250` | letiště v okolí bodu (nejvýš 15) s cestou na letiště (`ground`); volby jako u `/api/origins` (výchozí veřejnou dopravou), odpověď má i `access` |
| `GET /api/fuel` | aktuální ceny paliva v Kč/l po zemích `CZ`, `DE`, `AT`, `SK`, `PL`, `HU` – `{ diesel, petrol, date, source, label }` (`source` `czso` / `wob` / `builtin` / `demo`) – a `updated`, `sources`, `defaultFuel`, `lPer100`; `ev` = nabíjení elektroauta `{ default: 16, range: [13, 22], date: "2026-10-06", label, kwhPer100: 19, operators: [{ name, ac?, dc?, price?, note?, secondary?, text }] }`. Cache 1 h |
| `GET /api/fx` | směnné kurzy pro okno země – `{ base: "CZK", rates: { EUR: 0.0407, … }, source, date }` (`rates[X]` = X za 1 Kč) z mezipaměti serveru (`server/lib/fx.js`, žádný dotaz ven navíc); limit 60 za 10 min z jedné adresy, cache 1 h. Prohlížeč na zdroj kurzů nesahá a jeho IP adresu nevidí |
| `POST /api/search` | hledání, viz `normalizeQuery` v `server/lib/search.js`; odpověď je NDJSON (průběh, pak výsledek); mezi nimi nejvýš 3× `{ type: "partial", result }` – náhled s `partial: true` (nejvýš 30 cílů, ve výpisu ~60 nabídek, bez mřížky termínů a nejbližších dnů), než doběhnou pomalejší zdroje; `"noPartial": true` náhledy vypne (kontrola hlídaných cen, radar) |
| `GET /api/verify?from=BGY&to=BCN&out=2026-11-10&back=2026-11-14&adults=2` | živá cena a alternativy z Kiwi.com |
| `GET /api/stays?city=Milán&iata=BGY&checkin=…&checkout=…&adults=2` | ubytování seřazené podle poměru cena/hodnocení + odkazy na partnery (`links[]` s `prefill`: `full` / `city` / `none`; Trip.com, Agoda a Hostelworld s ID místa dohledaným u partnera, viz `PARTNER_LOOKUP`); bez `cc` se země dopočte z `lat`/`lon`, bez `cityEn` anglický název z geokódování (podle `gid` – ID GeoNames místa vybraného v hledání, jinak podle názvu v okolí); `gid` zároveň najde místo na TripAdvisoru. Nabídky z Xotela mají navíc `rating5` (TripAdvisor 0–5), `reviewsUrl` a `rates: [{ name, totalCzk, perNightCzk }]` (ceny u webů, nejlevnější první); `providers[]` má u neúplného výsledku `partial: true`. Malé místo bez hotelů na TripAdvisoru: hotely z okolí s `nearby: { place, km, city }` (místo TripAdvisoru, jeho vzdálenost; `distanceKm` od místa pobytu) a v odpovědi `nearbyFrom: [{ name, km }]`, ubytování v místě bez ceny z OpenStreetMap (`provider: 'osm'`) s `osmFallback: true`; `GET /api/stays/check` (ověření volna) bere u nich `near` = místo hotelu pro odkazy na weby. Souřadnice samotného letiště se nepoužijí: metropole má střed z databáze, letiště z ověřené tabulky dopravy do města (`data/arrival.json`) střed místa, kam doprava jede (Tenerife Jih → Los Cristianos, Lanzarote → Arrecife, Rhodos → město Rhodos – geokódování názvu ostrova by skončilo uprostřed ostrova bez hotelů), jinak geokódování názvu |
| `POST /api/stayplan` | trasa přes víc míst: návrh `{ arrival, departure, nights, transport, count?, exclude? }`, nebo přepočet `{ arrival, departure, transport, bases: [{ name, lat, lon, cc }], ground? }`. Přejezdy `{ km, carMin, transitMin, transitKind: 'rail'\|'bus', border: { from, to }\|null, basis: 'route'\|'estimate', hsr?: true, fast?: true, long, carUrl, transitUrl }` (`hsr` = odhad tempa rychlovlaku, `fast` = přímý vlak z tabulky jízdních řádů), `pending` = kolik tras autem se ještě počítá; u přepočtu i `bases[{ cc, country }]` a s `ground` (město, kam se jede vlakem/busem) `groundLegs`. Přepočet nad limitem přepočtů na IP odpoví bez nových tras z BRouteru |
| `GET /api/cars?pickup=BGY&dropoff=MXP&from=2026-11-10T09:00&to=2026-11-14T18:00` | předvyplněné odkazy na půjčovny; s `puCity`/`puLat`/`puLon` (`doCity`…) vyzvednutí / vrácení ve městě – srovnávače na nejbližším letišti, pobočky ve městě v Google Mapách |
| `GET /api/ground?from=ap:PRG&to=ap:VIE&date=2026-11-10&adults=2` | vlak nebo bus místo letadla: `from`/`to` jako v hledání (`ap:`, `metro:`, `geo:`, kód letiště) nebo `fromLat`/`fromLon`/`fromName`/`fromCc`; volitelně `flightCzk`, `trips` (2 = cena letu tam i zpět), `flightMin`, `live=0`. Odpověď `{ from, to, km, est: { minutes, czk, typ, basis }, worth: { worth, rule, reason, doorMin }, why, links, live? }` (`czk` = od, `typ` = běžně) – `live` (spoje RegioJetu) jen s datem; `why` = proč se po zemi nedá (ostrov, moře, daleko) |
| `GET /api/poi?lat=…&lon=…&radius=8` | místa k vidění (Wikidata + Wikipedie). `name` česky, jinak místní název (v Katalánsku katalánsky, v Portugalsku portugalsky…), teprve pak anglicky; `extract` (úvod článku) a `description` (krátký popis z Wikidat) – anglický úvod nahradí český popis, když nějaký je (anglický zůstane v `extractEn`); `descLang` = jazyk textu karty (`extract`, jinak `description`): `cs` / `en`; `includes` = části sloučené do celku (katedrála na Hradě); kavárna a restaurace `eatery`, `visitMin: 30`. Výlety (`category: 'daytrip'`, nejvýš 8) řadí `server/lib/daytrips.js`: význam (jazykové verze, UNESCO, památky v místě, článek na Wikivoyage, doporučení z oddílu *Go next* článku o městě na anglické Wikivoyage a krátký seznam klasik `CLASSICS` – jen QID Wikidat) a dosah (ideál do ~2 h jednou cestou, nad 2,5 h výrazně níž); předměstí bez památek, města pojmenovaná po letišti a cíle, které už pokrývá program ve městě, vypadnou. `reach` = `{ transitMin, carMin, mode: 'rail'\|'bus'\|'boat' }` (odhad jako u přejezdů, `transfers.js`; ostrov lodí bez auta), `why` = proč tam jet jednou větou |
| `GET /api/poi/trips?lat=…&lon=…` | Objevuj s okruhem 50/100 km: nejzajímavější místa v okolí do ~120 km (`items` – stejné cíle a mezipaměť jako `POST /api/roadtrip`, `category: 'daytrip'`, `distanceKm`, `score`, `reach`, `why` jako u `/api/poi`; skóre bez penalizace za čas cesty – plánovač výletů s ním počítá sám); výpadek Wikidat 503 |
| `GET /api/poi/country?cc=IT&lat=…&lon=…` | 🌍 celá země: `{ cc, country, city, dest, unesco, park, degraded }` – města a další cíle ze sekcí *Cities* / *Other destinations* článku o zemi na anglické Wikivoyage (v pořadí redaktorů, `wv: true`, `blurb` = anglický popis), památky UNESCO jen této země a národní parky z Wikidat (krátké dotazy po sobě, fronta zoo a parků); `distanceKm` od `lat`/`lon`, bez `cc` země podle polohy. Bez Wikivoyage města z Wikidat (velkoměsta) a `degraded` (mezipaměť hodina, jinak 30 dní); neznámá země 400, výpadek Wikidat 503 |
| `GET /api/poi/country?cc=IT&cat=mountain&lat=…&lon=…` | 🌍 „Co hledáš?“ – kategorie země (`mountain`, `beach`, `island`, `lake`, `castle`, `sight`): `{ cc, country, cat, degraded, items }`, nejvýš 20 nejznámějších míst (podle jazykových verzí) s `cats` a `nature`. Seznam dá vyhledávání Wikidat přes WDQS (`SERVICE wikibase:mwapi`, `haswbstatement:P17=<země> haswbstatement:P31=<třída>\|…` podle odkazů – kurátorovaný seznam tříd P31 pro každou kategorii; přímý dotaz P31 + P17 trvá přes minutu), podrobnosti a české názvy (štítek, jinak název českého článku) jeden krátký dotaz; stejná fronta Wikidat jako přehled země, mezipaměť pro každou zemi a kategorii 30 dní (bez popisů hodinu). Neznámá kategorie 400, výpadek 503; DEMO vymyšlená místa |
| `POST /api/roadtrip` | výlety z místa: `mode` `day` (jednodenní) nebo `loop` (okruh s přespáním), `transport` `car` nebo `transit` (vlak a autobus), `interests` (`towns`, `sights`, `culture`, `nature`, `spa`, `kids`), `lat`, `lon`, `label`, `start`, `days`, `pace`, `exclude`, `include`, `region` (klíč oblasti, např. `toskansko` – cíle jen uvnitř hranice z `data/regions.json`, připnuté vždy; když by jich zbylo méně než dny + 3, zůstane kruh 120 km; `inRegion: true` v odpovědi = cíle se omezily na oblast a aplikace pod plán napíše „Cíle jen z oblasti“). `degraded: true` jen když se nenačetly popisy z Wikipedie (ne když se příroda nebo hrady ještě načítají); cíl místo obce pod ním (Montserrat místo Monistrolu) má `gateway` = název obce; cíle mají `cc` a `nameEn`; přespání `overnight { name, cc, country, bookUrl }` – Booking hledá „název, země“ anglicky (u památky obec pod ní) |
| `POST /api/bike` | okruh na kole: `lat`, `lon`, `km` (5–150), `bike` (`road`, `trekking`, `gravel`, `mtb`), `scenery` (`city`, `mixed`, `nature`), `hills` (`flat`, `normal`, `hilly`), `variant` (jiná trasa, 0–9 = deset různých směrů okruhu) → délka, stoupání, čas, povrch, geometrie a odkazy do Mapy.com / Google Map |
| `POST /api/bike` (`kind: "train"`) | „Vlakem tam, na kole zpět“: navíc `label` a `cc` domova; odpověď má `station { name, lat, lon, cc }` a `train { idosUrl, googleUrl }`, trasa vede z nádraží domů. 404 = v dosahu není vhodné nádraží |
| `POST /api/hike` | pěší okruh: `lat`, `lon`, `km` (2–40), `scenery`, `hills`, `variant` → jako `/api/bike` + `trailPct` (značené trasy), `roadPct`, `descent`; čas chůze podle DIN 33466 |
| | `/api/bike` i `/api/hike` s klíčem Mapy.com: `tiles: "mapy"` = pod trasu turistickou mapu; `source: "mapy"` = trasa ze zálohy Mapy.com (`…Pct` pak `null`, `ascent` `null`, když nevyšel výškový profil) |
| `GET /api/climate?iata=BKK` / `?lat=&lon=` / `?cc=TH` | dlouhodobé podnebí: `hi[12]`, `lo[12]` (průměrná denní maxima a minima °C), `p[12]` (srážky mm/měsíc), `src` (`wmo` / `ghcn` = meteostanice, `nasa` = model) a `source` (popis zdroje); země bez údajů (`?cc=AD`) vrací `{ none: true }` |
| `GET /api/weather?pts=50.09,14.42;41.90,12.50` | předpověď MET Norway pro nejvýš 40 míst: `places` ve stejném pořadí – `{ tz, now: { t, code, wind, rh }, days: [{ date, code, hi, lo, pop, rain }] }` (kód počasí WMO, místní dny, nejvýš 9 dní), místo bez předpovědi `null`; `&tz=1` jen časová pásma míst (bez dotazu na MET) |
| `POST /api/hikeplan` | túra na každý den: `lat`, `lon`, `label`, `start`, `end`, `arrivalTime`, `departureTime`, `kids`, `fromBase` (`false` = střed oblasti, start každý den u cíle), `radius`, `exclude` (id cílů) → `days[]` s `hike` (cíl, start, `km`, `ascent`, `minutes` podle DIN 33466, `difficulty`, `food` z OpenStreetMap nebo `null` = neznám, `rain`, `kids`, `geometry`, `mapyUrl`) a `items` pro plánovač; `area`, `spare`, `warnings`. Nejvýš 6 tras z BRouteru na plán (bez zálohy Mapy.com), jeden dotaz Overpass |
| `GET /api/nature` | oblast hor a přírody, ve které místo leží (`lat`, `lon` → `area: { cs, kind, sub }` nebo `null`) – krok Program pak nabídne túry |
| `POST /api/itinerary` | rozplánování míst do dnů (`lat`, `lon`, `start`, `end`, `arrivalTime`, `departureTime`, `pace`, `interests`, `exclude`, `include`, `radius` – okruh míst jako u `/api/poi`, 1–25 km, výchozí 10) |
| `GET /api/diag` | živý test, jestli server dosáhne na jednotlivé zdroje |

Další pole hledání: `minTemp` (15–35 °C, jen teplé cíle; každá nabídka má `tempHi`, skupina `dest.climate`) a `bags`
(`none` / `cabin` / `checked`; poplatek `bagCzk` je započtený v `perPersonCzk`, `flightCzk` zůstává čistá letenka).
`perPersonCzk` = `flightCzk` + `bagCzk` (cena nabídky, řazení, kalendář, max. cena); `tripCzk` = navíc `groundCzk`
(doprava na domácí letiště, autem i parkování) a `arrCzk` (z letiště do města) – odhad od dveří ke dveřím.
`openJaw` (výchozí `true`) = návrat i na jiné letiště v okolí domova a přílet / odlet z různých letišť cílového města;
autem (`groundMode: "car"`) se návrat vždy vrací na letiště odletu, kde auto stojí – `openJaw` pak platí jen pro cíl.

Doprava na letiště: `groundMode` `transit` (výchozí) / `car`, `kmRate` = násobek odhadu jízdného (0 = nepočítat,
výchozí 1; **bez `groundMode` jde o dřívější Kč/km a dělí se 1,1** – starší odkazy a hlídané ceny s `kmRate: 1.1` tak
dostanou výchozí odhad). Auto: `carFuel` `diesel` (výchozí) / `petrol` / `ev`, `carCons` = spotřeba na 100 km (nafta
a benzín 2–30 l, výchozí 6 / 7; elektro 8–40 kWh, výchozí 19), `carPrice` = vlastní cena v Kč/l (5–150) nebo Kč/kWh
(1–40), bez ní aktuální cena v zemi domova (`fuel.js`) a u elektroauta odhad nabíjení DC 16 Kč/kWh; Kč/km = `carCons` /
100 × cena. **Dotaz jen s `carKmCzk` (0,5–10) bez `carFuel`** – starší klienti, uložená hledání a odkazy – počítá jako
dřív silniční km × Kč/km. 🏠 Vlastní ceny veřejnou dopravou: `accessOverride: { "VIE": 350, "BTS": 270 }` (kód letiště →
celé Kč 0–5 000 na osobu jedním směrem, nejvýš 12; neplatné položky se vynechají, autem se nepoužijí) – u daného letiště
místo odhadu, tam i zpět, bez `kmRate`. Dotaz (`query`) vrací `carFuel`, `carCons`, `carPrice`, `carKmCzk` (`null`,
kromě dřívějšího Kč/km, kde je naopak `carFuel` `null`) a `accessOverride` (`null` = žádné). Každé letiště v `origins` má `ground`: veřejnou dopravou
`{ mode: "transit", km, minutes, czk, local, breakdown: [{ k, label, czk, min? }] }` (`czk` = na osobu jedním směrem,
`breakdown` = rozpis `intercity` / `regional` / `access` / `border`; s vlastní cenou `own: true`, `estCzk` = odhad,
který nahradila, a `breakdown` `[{ k: "own", label: "vlastní cena", czk }]`), autem `{ mode: "car", km, roadKm, minutes, czk,
fuelCzk, carKmCzk, carFuel, parkBaseCzk, parkDayCzk, tolls: [{ cc, czk, days, label }], adults, dropOff, breakdown }`
(`czk` = na osobu a let: palivo jedním směrem + půl známky; u `dropOff` – jen tam – palivo tam i zpět a celá známka;
`fuelCzk` = round(`roadKm` × `carKmCzk`); parkování online předem = `parkBaseCzk` + `parkDayCzk` × počet dní; `tolls`
a `breakdown` – `fuel` / `park` (`czk` za den, `base` základ) / `toll` – za auto). Položka
`fuel` navíc nese pohon a cenu: `{ fuel, cons, unit: "l" | "kWh", price, priceLabel, kmCzk, fuelCzk, custom, country,
date, source }` – `priceLabel` např. „nafta 50,65 Kč/l · ČSÚ, 40. týden 2026 (28. 9.–4. 10.)“, `source` `czso` / `wob` /
`builtin` / `demo` / `ev` / `custom` (u dřívějšího Kč/km jen `kmCzk` a `fuelCzk`). Vypnuto `off: true`, `czk: 0` a prázdný
`breakdown`. `/api/origins` autem navíc `ground.trip: { days, perPerson, fuel, park, tolls, total }`. Nabídky mají
`groundCzk` (doprava tam i zpět na osobu, autem i s parkováním) a autem tam i zpět `parkCzk` (parkování na osobu, podle
nocí té nabídky); `perPersonCzk = flightCzk + groundCzk + bagCzk + arrCzk`.

Cesta z letiště do města (`server/lib/arrival.js`): `"arrival": true` přičte k ceně jízdné z letiště příletu do města
a z města na letiště odletu (letiště domova ne) – i v řazení, kalendáři, `nearby`, `maxPrice` a u cesty přes víc měst;
**bez pole se nepřičítá** (dřívější klienti, odkazy a hlídané ceny), formulář ho posílá vždy. Nabídky mají `arrCzk`
(Kč/os. tam i zpět; u přesných dat i každý let), kombinace cesty přes víc měst taky. Odpověď má vždy (i s `arrival:
false`) `arrivals` – `{ "BVA": { iata, city, gen, lat, lon, mode: "bus" | "train" | "metro" | "tram", how, fare, cur,
from?, czk, min, km, note?, src, date, sec?, basis: "table" } }` k letištím příletu a odletu ve výsledcích (`gen` =
město ve 2. pádě, `from` = cena online předem, `sec` = sekundární zdroj); letiště z tabulky cesty na letiště
`basis: "access"`, ostatní `basis: "estimate"` s `est: true` (bez `fare`, `src`, `date`).

Cestující s dětmi (`server/lib/search.js` `paxQuery`): vedle `adults` (1–9) volitelně `children` (děti 2–11 let, platí
sedadlo) a `infants` (miminka do 2 let na klíně, nejvýš jedno na dospělého); sedadel (`seats` = dospělí + děti) nejvýš 9.
Ceny zůstávají na osobu, `totalCzk` je za všechna sedadla – miminko se do ceny nepočítá (poplatek aerolinky za let Letsi
nezná, doplní se při nákupu). Wizz Air dostane v `adultCount` všechna sedadla (místo pro celou rodinu; `childCount` ani
`infantCount` se neposílají – jak s nimi timetable počítá cenu, ověřené není), odkazy na rezervaci Ryanairu (`children`,
`infants`) a Wizz Air (`…/dospělí/děti/miminka/null`) děti a miminka předvyplní. Kiwi.com, Aviasales a Ověřit (Google
Flights, Skyscanner) dostanou jen dospělé – zápis dětí v jejich adrese ověřený není, UI to u tlačítek Koupit říká. Bez
dětí se dotaz ani odpověď nemění. `/api/stays` bere `children` a `infants` taky: Booking.com (`group_children`),
Trip.com a Agoda (`children`) je dostanou zvlášť, ostatním odkazům se děti 2–11 přičtou k hostům; ceny hotelů ze zdrojů
jsou za pokoj pro dospělé.

Přesná data: místo `dateFrom`/`dateTo` + nocí pošli `"exactOut": "2026-11-14", "exactBack": "2026-11-21"` (a volitelně
`"flexDays": 1` = každé datum ±1 den); u `"trip": "oneway"` stačí `exactOut`. U přesných dat se na den a trasu nechají
všechny přímé lety (+ lety s přestupem, nejvýš ~12 variant), Kiwi se ptá se seznamy letišť a zvlášť jen na přímé lety.
Odpověď navíc má `nearby` (konkrétní cíl: nejlevnější známá cena po dnech ±3 kolem odletu/návratu z už stažených dat,
`lowcostOnDay` / `lowcostNear` a česká nápověda `hint`, když v zadaný den Ryanair/Wizz nemá volný let – nelétá, nebo je
vyprodáno), lety Ryanairu a Wizz Air mají `otherDeps` (další odlety téhož dne bez ceny, Ryanair z letového řádu `timtbl`).
Ceny v `nearby` jsou ceny letenek (+ zavazadla); autem tam i zpět jen s návratem na letiště, kde auto stojí (`tripAdj` =
rozdíl letu, kdyby auto stálo jinde; den tam s návratem v zadaný den, den zpět s odletem v zadaný den – stejně jako po
kliknutí na den v pruhu). `hubs` = přestupní letiště, ze kterých
se u dálkových cílů hledalo navíc (i když z nich nic nevyšlo – UI je pak v nápovědě znovu nenabízí). Lety v `top`/`groups`
mají u přesných dat ke konkrétnímu cíli `groundCzk` a `bagCzk` (doprava na domácí letiště a zavazadla k tomu letu, Kč/os.)
– pohled ✈︎ Lety z nich spočítá i dvojici samostatných letenek, která mezi kombinacemi není. Návrat se s letem tam
nepáruje, když odlétá dřív než 2 h po jeho příletu.

Čas a přestupy: lety s přestupem z Kiwi.com mají `layovers` – `[{ "at": "MUC", "min": 95 }]`, čekání na každém přestupu v minutách spočítané z místních časů úseků (když čas některého úseku chybí, pole chybí). Let bez známého času příletu (Wizz Air) má vedle `arrEst: true` i `estMin` – odhad délky letu v minutách (vzdálenost / 780 km/h + 35 min), který UI používá jen pro filtr délky cesty; `durationMin` zůstává `null`. Filtry času a přestupů běží v prohlížeči (`public/js/searchhelp.js`), server se kvůli nim znovu neptá.

Je to dobrá cena: každá skupina má `priceStats` (`n`, `min`, `p25`, `median`, `p75`, `max`, `dateFrom`, `dateTo`, `mins`), u konkrétního cíle i `priceStats` celé trasy; každá nabídka má `priceLevel` (`level` `low` / `normal` / `high`, `basis`, `reason`, `ref`, `vsRef`, `pos`, `n`).

Odkud se vyplatí letět: každé letiště v `origins` má `best` – `{ czk, n }` (nejlevnější `perPersonCzk` a počet nabídek
s odletem odtud a u zpáteční i s návratem sem ze všech nabídek po filtrech; s návratem na jiné letiště se nepočítá) nebo
`null`; každá skupina má `fromBest` – `{ "VIE": 1650, "BRQ": 2100 }` (nejlevnější celá cesta do cíle z každého letiště,
ze všech nabídek cíle, ne jen z `options`). U konkrétního cíle je nabídka s `best` každého letiště vždy v `top`.

Cesta přes víc měst: `"trip": "multi", "legs": [{ "from": ["ap:PRG"], "to": ["metro:ROM"], "date": "2026-11-03" }, { "from": ["ap:NAP"], "to": ["ap:PRG"], "date": "2026-11-08", "flexDays": 1 }]` – 2 až 4 lety jedním směrem, data po sobě (týž den smí), nejvýš 90 dní. Cílem (a místem odletu dalších letů) musí být město nebo letiště, ne země. `radiusKm`, `kmRate`, `groundMode`, `carFuel`, `carCons`, `carPrice` (dřívější `carKmCzk`), `exclude` platí pro odlet 1. letu (autem s návratem domů parkování na celou cestu u 1. letu); když je cíl posledního letu stejný jako odkud 1. letu, letí se na kterékoliv letiště začátku cesty (s `openJaw: false` jen na letiště samotného místa; autem vždy na kterékoliv – nejlevnější kombinace se vrací tam, kde auto parkuje) a doprava z něj domů se přičte. Úseky se hledají nejvýš po dvou najednou s rozpočtem 24 dvojic letišť na zdroj. Průběh má navíc `legs: [{ label, state }]`. Odpověď má `mode: "multi"`, `legs: [{ label, from, to, date, flex, dest, options, count, nearby }]` (options = nejvýš 16 jednosměrných letů s `perPersonCzk` vč. dopravy a zavazadel), `links[i][a][b]` (`null` = let b úseku i+1 se po letu a stihne, jinak `{ why: "early" | "short" | "nextday" | "unknown", gapMin?, needMin?, move? }`; `unknown` = let a s přestupem bez známého příletu, další nejdřív 24 h po jeho odletu), `combos: [{ picks, perPersonCzk, totalCzk, flightCzk, groundCzk, bagCzk, arrCzk }]` (30 nejlevnějších navazujících cest), `returnsHome` a `stats.feasible`. `maxPrice` platí na celou cestu.

Skupiny v dosahu vlaku/busu mají `ground` (`km`, `min`, `czk` – od, `typ` – běžně, `basis` – `measured` / `distance`, `worth`, `rule`,
`reason`, `doorMin`, `from`, `to`, `regiojet`, `flixbus` a `q` pro `/api/ground`); u hledání ke konkrétnímu cíli má
srovnání i celý výsledek (`ground` s `flightCzk` a `trips` nejlevnější cesty, i když se žádný let nenašel).

Každá odpověď má `filters` (`maxPrice`, `directOnly`, `active`, `hidden` = kolik nabídek filtr skryl) a u každého zdroje
v `providers` (i v průběhu) `failed`, `retried`, `outage` (`null` / `partial` / `down` / `blocked`), `retryable` a
`retryAfter` (s) – UI podle toho ukáže „Kiwi.com neodpovědělo“ s tlačítkem Zkusit znovu. Kiwi při 503/429/výpadku
spojení dotaz zopakuje (po 3 neúspěšných pokusech za sebou v jednom hledání už ne); na chvíli (1–3 min) se vynechá až po
výpadku ve dvou různých hledáních.

Příklad:

```bash
curl -N -X POST localhost:8080/api/search -H 'content-type: application/json' -d '{
  "from": ["geo:49.3961,15.5912|Jihlava"], "radiusKm": 200,
  "to": [], "dateFrom": "2026-11-01", "dateTo": "2026-11-30",
  "trip": "return", "nightsMin": 2, "nightsMax": 5, "adults": 2
}'
```

## Přejezdy mezi místy

Trasa přes víc míst ukazuje u každého přejezdu (i z letiště na první místo a z posledního na letiště) stejná čísla
v kroku Trasa, ve Shrnutí, v časové ose, v kalendáři (.ics) i v poznámkách cesty uložené do plánovače – počítá je server
(`server/lib/transfers.js`, pravidla a zdroje v `data/transfers.json`), prohlížeč je jen zobrazí. Podle nich je i čas
příjezdu v Programu; cesta z letiště na první místo a z posledního na letiště nad hodinu zkrátí program prvního
a posledního dne (hodinu kryje rezerva 1,5 h po příletu a 3 h před odletem). S vlakem/busem místo letu se počítá
cesta z města příjezdu (ne z letiště):

Cena přejezdů je ve Shrnutí a v „Celkem“ jako odhad: **autem palivo** za auto (nafta 6 l/100 km za cenu v zemi startu,
`server/lib/fuel.js`; i z letiště na první místo a z posledního zpět) a na přejezdu od 80 km v Itálii, Francii, Chorvatsku
a Portugalsku **mýtné** podle km (0,08 / 0,08 / 0,065 / 0,08 €/km – ceníky 2026: A6 Paříž–Lyon ~37 €, Záhřeb–Split 26,40 €,
A1 Lisabon–Porto 25,05 €; `tollCzk` ve `server/lib/stayplan.js`), **vlakem / autobusem jízdenky** na osobu mezi
místy podle vzdálenosti (stejný model jako cesta vlakem místo letu, `distanceModel` v `server/lib/ground.js`; z letiště
a na letiště je v dopravě z letiště do města). Vlak v západní, severní a jižní Evropě je dražší než mezinárodní bus,
na kterém je model kalibrovaný: rychlovlak (vysokorychlostní trať nebo přímý spoj z tabulky níže) ~60 Kč + 2,8 Kč/km
vzdušnou čarou (Řím → Neapol ~590 Kč, Lisabon → Porto ~830 Kč, Barcelona → Valencie ~910 Kč), jiný vlak ~30 Kč +
2 Kč/km (Florencie → Pisa ~170 Kč) – podle přehledů cen 2026 (Frecciarossa / Italo Economy 18–28 €, Alfa Pendular
~30–35 €, Euromed od ~25 €).

**Doprava po úsecích:** každý přejezd (i z letiště na první místo a z posledního zpět) má v kroku Trasa přepínač
🚗 / 🚆 s časem a cenou zvolenou dopravou a v závorce s tou druhou; pod úseky jsou přejezdy celkem. Bez přepnutí jede
celá trasa jednou dopravou jako dřív (`route.transport`), přepnutý úsek se uloží do `route.legModes` podle id míst.
U trasy autem nabídne 💡 vlakem přejezdy, kde je vlak o 20+ min rychlejší (z letiště jako sousední přejezd; auto na
dvou oddělených částech se sloučí do delší). Auto se pak půjčí jen na úseky autem: vyzvednutí ráno ve městě, kde
úsek začíná (nebo na letišti po příletu), vrácení na letišti před odletem, nebo večer ve městě, kde končí. Úseky autem
na dvou oddělených částech trasy = dvě půjčení – průvodce nabídne jedno auto i přes úsek mezi nimi, nebo auto jen na
delší část. V kroku Auto jdou vybrat **📅 dny auta** (i u jednoho místa – Lisabon 5 nocí, auto 2. a 3. den): mimo den
příletu a odletu se auto vyzvedává a vrací ve městě (09:00 / 18:00) a cesta z letiště do města zůstane v ceně; na trase
přes víc míst jedou úseky v ty dny autem a ostatní vlakem / busem. Srovnávače půjčoven hledají podle kódu letiště
(jiný tvar adresy jsme neověřili), u města tedy na nejbližším letišti a pobočky přímo ve městě ukáže odkaz na Google Mapy.

- **Autem:** silniční vzdálenost a čas bez kolon z plánovače tras [BRouter](https://brouter.de/) (profil `car-fast`,
  nad OpenStreetMap) × **provoz podle regionu** + 5 min na start a cíl ve městě + **zácpy**, začíná-li nebo končí-li
  přejezd v jedné z ~30 velkých metropolí (Lagos, Káhira, Nairobi, Dháka, Jakarta, Manila, Bangkok, Bombaj, Dillí,
  Ciudad de México, São Paulo, Lima, Istanbul…; +15–45 min, orientačně podle TomTom Traffic Index a INRIX) + **hranice**.
  Faktory platí navíc k času BRouteru, který už sám počítá s typem silnice – proto jsou menší, než by byly u
  „volného“ plánovače: západní a severní Evropa, USA a Kanada 1,1; jižní a východní Evropa (vč. Česka), východní Asie,
  Blízký východ a severní Afrika 1,15; Latinská Amerika 1,2; jihovýchodní Asie 1,35; jižní Asie 1,4; východní a
  střední Afrika 1,3; západní Afrika 1,0 (BRouter tam už jezdí ~60 km/h – Lagos → Porto Novo 123 min, OSRM 82 min).
- **Hranice:** v Schengenu (a mezi Británií a Irskem) nic; jinde autem +30 min v Evropě, +45 min mimo ni; autobusem
  +45 min v Evropě, +75 min jinde a **+2 h v Africe** (vystupují všichni, kontrola zavazadel, přestup do jiného
  minibusu). U přejezdu je *🛂 přechod hranice Nigérie → Benin – počítej s kontrolou a vízem* se stavem vstupních
  podmínek další země a odkazem na ně; autem upozorní, že s půjčeným autem přes hranici často nesmíš.
- **Veřejnou dopravou:** *🚆 vlakem / busem* jen v zemích, kde se mezi městy běžně jezdí vlakem (většina EU,
  Švýcarsko, Británie, Japonsko, Korea, Čína, Tchaj-wan, Indie…; a ne u místa, o kterém mezipaměť nádraží z výletů
  na kole ví, že u něj žádné není) – čas autem + 10–30 min na nádraží; mezi dvěma městy na vysokorychlostní trati
  v téže zemi (Itálie, Francie, Španělsko, Německo, Rakousko, Británie, Japonsko, Čína, Korea, Tchaj-wan; v Itálii,
  Francii a Španělsku jen na téže trati – rychlotratě tam vedou paprskovitě, Barcelona–Valencie, Bordeaux–Marseille
  ani Turín–Benátky po nich nejedou, `hsr.lines`) nejvýš 40 min + 0,25–0,5 min/km vzdušnou čarou podle země (Čína 0,25; Francie, Španělsko, Japonsko, Tchaj-wan 0,3;
  Itálie 0,35; Británie a Korea 0,4; Německo 0,45; Rakousko 0,5 – Westbahn jezdí ~200 km/h se zastávkami). Jinde
  *🚌 autobusem / minibusem* – čas autem × 1,2 (Evropa) až 1,3 + 15–45 min čekání + hranice. Vždy „odhad“ (mimo
  tabulku přímých vlaků níže); odkaz do Google Map je „ověř spoje“.
- **Přímé rychlé vlaky podle jízdního řádu:** tabulka ~100 ověřených spojů mezi hlavními nádražími ~80 měst
  (`railLinks` v `data/transfers.json`) – Česko a sousedé (Praha–Brno/Olomouc/Ostrava/Pardubice/Plzeň/Drážďany/Berlín/
  Vídeň/Bratislava, Vídeň–Brno/Bratislava/Budapešť, Žilina–Košice, Koralmbahn Štýrský Hradec–Klagenfurt 42 min…),
  Německo, Polsko, Švýcarsko, Benelux, Paříž (Eurostar, TGV Lyria, ICE, TGV do Bordeaux a Marseille), Skandinávie,
  Finsko, Portugalsko, Itálie (Milán–Florencie–Řím–Neapol, Benátky–Florencie/Řím), Španělsko (Madrid–Sevilla/Málaga,
  Euromed Barcelona–Valencie) a pár rychlých tratí jinde: Al Boraq Tanger–Casablanca–Rabat, Acela New York–Washington/Filadelfie/Boston, YHT
  Istanbul–Ankara–Konya, Haramain Mekka–Medína, Afrosiyob Taškent–Samarkand–Buchara, Whoosh Jakarta–Bandung,
  Káhira–Alexandrie, Dillí–Ágra. Minuty = typický nejrychlejší **pravidelný** přímý vlak jízdního řádu 2026 (v každém
  směru 3. nejkratší jízda dne – ne jediný výjimečný spoj; průměr obou směrů; bez dočasných výluk) + **20 min** na cestu
  na nádraží, z něj a čekání. Leží-li obě místa do **15 km** od nádraží spoje, je přejezd vždy *🚆 vlakem* (i v zemi,
  kde se jinak jezdí autobusem) a trvá právě tolik – jízdní řád nahradí odhad z času autem, i když by vyšel kratší
  (Praha → Brno: odhad s trasou 2 h 50 min, vlak 2 h 37 min + 20 min = ~2 h 55 min), i odhad tempa rychlovlaku
  (Frankfurt → Mnichov 3 h 35 min místo 2 h 55 min). Místo **15–60 km** od nádraží jede přes uzel: místní spoj k nádraží (týž odhad jako jiné přejezdy)
  + 10 min přestup + spoj – ale jen když je to rychlejší než odhad (Lovaň → Brusel → Paříž ano, Baden → Vídeň → Brno
  ne); dál se spoj nepoužije. Letiště nikdy není „u nádraží“, cesta z něj k vlaku se počítá vždy. Hranice: v Schengenu
  nic, jinde jako u ostatních vlaků; Eurostar z/do Londýna má v minutách **odbavení 60 min** (Eurostar doporučuje přijít
  75 min před odjezdem v Londýně, 45–90 min jinde; kontrola pasů je jeho součástí), hranice se proto nepřičítá podruhé.
  K nádražím daleko za městem minuty navíc (Whoosh: Halim +25, Tegalluar +42; Buchara-Kogon +15). Takový přejezd má
  v odpovědi `fast: true` a průvodce u jeho času veřejnou dopravou píše jen *vlakem (jízdní řád)* místo *vlakem / busem
  (odhad)* – v trase, shrnutí, kalendáři i poznámkách plánovače (Vídeň → Brno *~1 h 50 min vlakem (jízdní řád)*).
- **Zdroje tabulky (ověřeno 6. 10. 2026):** ÖBB Scotty (fahrplan.oebb.at – jízdní řády evropských železnic v systému
  HAFAS): všechny přímé vlaky dne v út 27. 10. a čt 12. 11. 2026 (při výluce – méně vlaků, objížďka – hodnota ze dne bez
  ní, kontrolně út 13. 10.); Amtrak GTFS (feed z 6. 10. 2026); seat61.com (Maroko, Turecko, Uzbekistán, Indie, Indonésie –
  stránky z června až září 2026); blog.wego.com a Saudipedia (Haramain, 2026); ask-aladdin.com (Egypt 2026); eurostar.com
  (odbavení). Itálie, Španělsko a Francie (doplněno 18. 10. 2026): souhrny jízdních řádů z vyhledávání (e656.net,
  trenitalia.com, blablacar.es, kombo.co, kelbillet.com, omio) – 3. nejkratší přímá jízda odhadem z uvedených
  nejrychlejších a běžných jízd; Madrid–Sevilla a Madrid–Málaga se zpomalením tratí v roce 2026, Madrid–Barcelona
  (do 13. 12. 2026 o ~25 min pomalejší) v tabulce není. Vynechané: Casablanca–Marrákeš (od 9/2025 výluky kvůli stavbě rychlotrati Kenitra–Marrákeš, jízdní
  řád se mění), Madrid–Lisabon (přímý vlak v roce 2026 nejezdí), Budapešť–Bělehrad (v jízdním řádu 2026 žádný spoj,
  provoz po nové trati odložený), Lublaň–Záhřeb (5 vlaků denně, pomalejší než autobus), Bangkok–Ajutthaja (vlak není
  jasně rychlejší); Barcelona–Paříž jezdí přímo jen 2× denně, proto typický dobrý spoj i s přestupem (~6 h 55 min).
- **Bez trasy** (BRouter neodpoví, je mimo rozpočet, přejezd delší než 500 km vzdušnou čarou, DEMO) platí stejná
  pravidla nad odhadem ze vzdušné vzdálenosti (zajížďka 1,2–1,35, rychlost podle regionu) a u času autem je
  „odhad“ místo „podle trasy“.
- **Ohleduplně k BRouteru:** jeden dotaz naráz, aspoň 1 s mezi dotazy (společná fronta s trasami na kole), nejvýš
  20 čekajících; na jeden přepočet trasy nejvýš 8 nových výpočtů a 9 s čekání – co nedoběhne, počítá se dál na pozadí
  (a co se do 8 nevešlo, spočítá další přepočet) a prohlížeč si to za pár sekund vyžádá znovu (nejvýš 3×). Trasy
  se ukládají 30 dní podle bodů zaokrouhlených na ~1 km a bez ohledu na směr, takže úprava trasy už spočítané úseky
  znovu nepočítá; nenalezená trasa 6 h, výpadek 10 min.
  Střed města v pěší zóně („target island“) se zkusí znovu s body o kus blíž k sobě, jiná chyba výpočtu profilem `car-eco`.
  Přepočty trasy z jedné IP mají vlastní limit – 3× `SEARCH_RATE_LIMIT` za 10 minut, zvlášť od hledání (do jeho limitu se
  nepočítají) a počítá se jen přepočet, který opravdu potřebuje novou trasu. Nad limitem přepočet neodmítne (žádné 429),
  jen nespustí nové výpočty: trasy z mezipaměti, ostatní odhadem (a ne „pending“, prohlížeč se znovu neptá).
- **Návrh trasy** počítá s týmiž časy: běžný přejezd je nejvýš ~3 h 20 min autem a ~3 h 45 min veřejnou dopravou
  (6hodinový přejezd přes hranici tedy „krátký“ není); když skutečná trasa ukáže delší přejezd než odhad, návrh se
  jednou zopakuje s ní.

**Kalibrace** (čas BRouteru z 6. 10. 2026 → výsledek):

| Přejezd | Autem | Veřejnou dopravou |
|---|---|---|
| Lagos → Porto Novo (122 km, hranice Nigérie–Benin) | ~3 h 25 min (skutečně 3 h a víc) | 🚌 ~6 h 10 min (skutečně ~6 h) |
| Porto Novo → Abeokuta (208 km, hranice) | ~3 h 55 min | 🚌 ~6 h 50 min – vlak tam nejezdí |
| Praha → Brno (208 km) | ~2 h 20 min | 🚆 ~2 h 50 min |
| Milán → Boloňa (215 km) | ~2 h 40 min | 🚆 ~1 h 50 min (rychlovlak) |
| Vídeň → Salcburk (296 km) | ~3 h 15 min | 🚆 ~2 h 45 min (Railjet 2 h 25 min + 20 min, z tabulky spojů) |
| Paříž → Lyon (463 km) | ~4 h 35 min | 🚆 ~2 h 15 min (TGV 1 h 55 min + 20 min, z tabulky spojů) |

**Přímé vlaky z tabulky** (odhad bez trasy z BRouteru; dřív = čas autem + nádraží, v závorce jízdní řád 2026):

| Přejezd | Dřív | Teď |
|---|---|---|
| Vídeň → Brno | 🚆 2 h 30 min | 🚆 1 h 50 min (Railjet 1 h 31 min) |
| Praha → Pardubice / Olomouc / Ostrava | 🚆 2 h 20 / 3 h 30 / 4 h 25 min | 🚆 1 h 15 / 2 h 35 / 3 h 40 min (57 min / 2 h 14 / 3 h 18) |
| Krakov → Varšava | 🚆 4 h 05 min | 🚆 2 h 45 min (EIP 2 h 27 min) |
| Curych → Bern | 🚆 2 h 10 min | 🚆 1 h 15 min (IC 56 min) |
| Brusel → Paříž | 🚆 3 h 55 min | 🚆 1 h 45 min (Eurostar 1 h 26 min) |
| Londýn → Paříž | 🚆 5 h 25 min | 🚆 3 h 50 min (Eurostar 2 h 28 min + odbavení 60 min) |
| Frankfurt → Mnichov | 🚆 2 h 55 min (odhad tempa VRT) | 🚆 3 h 35 min (ICE 3 h 16 min) |
| Stockholm → Göteborg | 🚆 5 h 35 min | 🚆 3 h 50 min (3 h 28 min) |
| Tanger → Casablanca | 🚌 5 h 55 min | 🚆 2 h 30 min (Al Boraq 2 h 10 min) |
| New York → Washington | 🚌 5 h 50 min | 🚆 3 h 20 min (Acela 2 h 58 min) |
| Lovaň → Paříž (26 km od Bruselu) | 🚆 4 h 05 min | 🚆 3 h 00 min (přes Brusel) |
| Baden → Brno (23 km od Vídně) | 🚆 2 h 40 min | 🚆 2 h 40 min (přes Vídeň by to bylo pomalejší) |

## Omezení (upřímně)

- Ryanair a Wizz Air nemají veřejné API pro vývojáře; Letsi používá stejná rozhraní jako jejich weby. Když je změní,
  je potřeba upravit adaptér (testy v `test/providers.test.js` popisují očekávaný tvar odpovědí).
- Ceny jsou základní tarif bez příplatků. Kabinový nebo odbavený kufr umí Letsi přičíst (🧳 Zavazadla v „Další možnosti“),
  ale jen jako odhad podle dopravce (`server/lib/baggage.js`, stav 10/2026) – přesnou cenu ukáže až rezervace.
- Kombinace dvou aerolinek / různých letišť jsou **dvě samostatné letenky** – při zpoždění prvního letu druhá aerolinka
  nečeká. Aplikace to u výsledku označí.
- Doprava na letiště je jen odhad: jízdné podle vzdálenosti a tabulky cest na ~35 letišť (ne jízdní řád ani živé ceny),
  parkování online předem jako základ + sazba za den (18 letišť proložených ceníky ověřenými 10/2026 – u týdenních ceníků
  přesně jen na 3–14 dní –, ostatní odhad; skutečná cena se mění se sezónou a obsazeností) a dálniční známky podle
  orientačních ceníků 2026 (cena v původní měně, na Kč aktuálním kurzem). Cena nafty a benzínu je celostátní týdenní průměr
  (u dálnice bývá vyšší, za hranicí platí cena země, odkud jedeš), spotřeba je zadaná, ne podle auta, rychlosti a zimy;
  elektroauto počítá s rychlonabíjením za odhad 16 Kč/kWh. Autem se nepočítá opotřebení auta ani mýtné za úseky
  v Polsku; u cesty přes víc měst si ručním výběrem letů můžeš složit i návrat na jiné letiště, než kde auto parkuje
  (cena pak počítá, jako by ses vrátil k autu).
- Časy *🏠 Kdy vyrazit* (z domu, domů, z ubytování na letiště) jsou odhad z modelu cesty na letiště, ne z jízdních
  řádů – Letsi neví, kdy jede první vlak nebo poslední bus; 2 h před odletem a 45 min po přistání jsou paušál.
- Cesta z letiště do města: jízdné z ověřené tabulky (166 letišť, u 29 jen sekundární zdroj; 10–11/2026) se mění – dopravci zdražují, „od“ platí
  jen online předem a u řidiče nebo ve špičce bývá dráž; čas je typická jízda bez čekání (po půlnoci letištní bus často
  nejede a zbývá taxi). Počítá se jízdenka pro dospělého na osobu do jednoho místa v centru (nádraží, terminál), ne
  k ubytování – rodinné, skupinové a časové jízdenky, slevy pro děti ani taxi pro víc lidí se nepočítají. Ostatní
  letiště jsou odhad podle vzdálenosti a cenové hladiny země. U letovisek (Antalya, Hurghada, Šarm aš-Šajch) cesta
  do centra města neříká nic o cestě do hotelu v letovisku – tam se obvykle jede transferem nebo taxi, které stojí víc.
- Přejezdy mezi místy trasy: čas autem je z trasy BRouteru s **průměrnými** faktory provozu a hranic – skutečná zácpa,
  stavba nebo fronta na hranici může cestu prodloužit o hodiny. Veřejná doprava je odhad z času autem, jen mezi městy
  z tabulky ~100 přímých vlaků čas podle jízdního řádu 2026 (typický nejrychlejší pravidelný spoj – ne každý vlak tak
  jede, výluky, zpoždění ani změny jízdního řádu po 12. 12. 2026 v ní nejsou; živé jízdní řády Letsi nenačítá) – konkrétní
  spoj ověř přes odkaz. Země bez kódu z Wikidat se dopočítá podle nejbližšího letiště, takže
  u místa těsně u hranice může vyjít sousední země (Basilej → Francie).
- Ceny hotelů z Xotela (TripAdvisor) jsou orientační – web je u rezervace může mít jinak (daně, poplatky, jiný pokoj)
  a hotel se od zjištění ceny (až 2 h, TripAdvisor sám se zpožděním) mohl vyprodat – proto „Ceny z …“ a ↻ Aktualizovat
  ceny; Letsi je přepočítá z EUR aktuálním kurzem. Xotelo je neoficiální API: může zpomalit, omezit dotazy nebo skončit
  (pak zůstanou odkazy). Místo na TripAdvisoru se hledá ve Wikidatech, kde ID chybí u řady měst (u velkých měst ho
  doplní tabulka) – takové místo dostane jen odkazy. Ceny se zjišťují jen pro 12 hotelů do 15 km od místa.
- Odkazy na partnery ubytování: Booking.com, Airbnb, Hotels.com, Kayak a Google Hotels dostanou místo, data i počet hostů
  (Kayak „Město-Země“ anglicky, protože samotné jméno víceznačné místo pošle jinam – Lagos do Portugalska, a na české
  verzi cz.kayak.com, která se otevře česky s cenami v Kč – stejně odkaz na půjčení auta; Google Hotels
  termín a hosty v parametru `ts`, jehož formát Google nezveřejňuje – kdyby ho změnil, zůstane jen místo). Trip.com,
  Agoda a Hostelworld potřebují k předvyplnění své vlastní ID místa: server ho u každého jednou dohledá – Trip.com
  v našeptávači svého webu (`cityId`; ze stejnojmenných měst to nejbližší k místu, nejvýš 50 km – „Porto Novo“ je
  i na Kapverdách), Agoda ze stránky města `/city/<město>-<země>.html`, Hostelworld ze stránky města (odkaz na jeho
  hledání) – a výsledek drží v mezipaměti 30 dní (chybu hodinu). Na místo a partnera je to jeden dotaz s timeoutem 4 s
  bez opakování, souběžně s hledáním hotelů, a když selže, hledání ubytování nespadne. S ID odkaz rovnou ukáže nabídky
  na termín a hosty. Kde ID není (Agoda nemá stránku Porto-Novo), nebo kdyby partner svůj web změnil, zůstane dosavadní
  odkaz: Trip.com vyplní místo, termín i hosty do formuláře (hledání potvrdíš), Agoda otevře úvodní stránku, Hostelworld
  stránku města (data zadáš). Místo, kde Hostelworld hostely nemá – stránka města chybí (404) nebo v záhlaví hlásí
  „0 Hostels in …“ a odkaz s ID nemá (Lagos, Porto-Novo, Abeokuta, Mikulov, Telč 10/2026; i s daty by na ní nic nebylo)
  –, dostane stránku země s poznámkou „v místě hostely nemá – zkus jinde v zemi“ a odkaz se přesune na konec seznamu.
  `PARTNER_LOOKUP=0` dohledávání vypne, DEMO se partnerů neptá. Ověřeno 6. a 7. 10. 2026 ve skutečném Chromu (Hotels.com
  předvyplní místo, termín i hosty; Trip.com zůstává anglicky a v eurech – koruny neumí, s `curr=CZK` ukázal dolary).
- Vlak mimo tabulku přímých spojů je čas autem + cesta na nádraží: na regionálních tratích sedí, na rychlé trati,
  která v tabulce chybí, bývá ve skutečnosti kratší (mezi městy z tabulky platí jízdní řád – Vídeň → Brno ~1 h 50 min).
- Cesta přes víc měst = samostatné letenky na každý let; přejezdy mezi městy (třeba Řím → Neapol) Letsi nepočítá do ceny ani nehledá.
- Vlak/bus je mimo změřené trasy z Prahy jen **odhad podle vzdálenosti** (Alpy a Dinárské hory s přirážkou ~25 %) –
  pomalé tratě bez hor bývají delší (Praha–Linec, Ostrava–Krakov), rychlé kratší (Praha–Ostrava 3 h 16 místo ~4 h 15).
  Živé spoje má jen RegioJet – a do Rakouska ukazuje i pomalé spoje s přestupem přes partnery; ostatní dopravce ukáže
  až odkaz. Cena „od ~X Kč“ je kalibrovaná na nejnižší ceně RegioJetu i FlixBusu – kde jezdí jen RegioJet, bývá
  skutečná cena vyšší (Praha–Frankfurt: RegioJet od 739 Kč, odhad ~380 Kč; FlixBus může být levnější, Letsi ho nenačítá).
- Kolín nad Rýnem vede RegioJet jen jako zastávku letiště Kolín/Bonn: v datech je to město Kolín (odkazy na Köln),
  spoje RegioJetu ale končí na letišti. Místa, která v `data/ground.json` nejsou (Lutych, Terst, Zelená Hora), mají
  v odkazech do IDOS a Google Map český název – ten tam nemusí projít.
- Odkaz na RegioJet nese jeden `tariffs=REGULAR` na cestujícího – tak adresu skládá i web RegioJetu (počet cestujících
  = počet tarifů). Odkazy RegioJet, FlixBus i IDOS jsou ověřené v prohlížeči 6. 10. 2026 (předvyplní města, den
  i počet cestujících a rovnou hledají).
- Podmínky Ryanairu zakazují automatické stahování dat pro komerční účely – aplikace je určená pro osobní použití.
  Pro komerční provoz je potřeba smluvní zdroj dat (např. Travelpayouts / Aviasales jako affiliate partner).
- Hlídané ceny se kontrolují jen v otevřeném a viditelném panelu prohlížeče (data jsou v localStorage, server nemá účty
  ani úložiště a bezplatný Render usíná). Zavřená stránka nehlídá nic.
- „Za teplem“ a podnebí berou dlouhodobé průměry z meteostanice u letiště. Kde stanice není (do 10 km, ve stejné
  zemi do 25 km – třeba Rhodos, Kos, Santorini, Pula, Istanbul), zůstává buňka NASA POWER 0,5°, která u pobřežních
  letovisek dává maxima o 1–5 °C nižší (buňka zahrnuje i moře). Stanice je na letišti, ne na pláži: na Mallorce či
  Kypru jsou noci u letiště chladnější než v letovisku u moře. Předpověď počasí jde nejvýš 9 dní dopředu.
- Štítek předpovědi u nabídek a na kartách radaru je jen u cest s odletem do 9 dní; pozdější cesty mají dál jen
  dlouhodobý průměr 🌡️ (není to předpověď). Cesta, která za dosah předpovědi pokračuje, ji má jen na první dny (napíše
  to po najetí myší), u cesty jen tam se počítají tři dny od odletu. Jeden dotaz na `/api/weather` pokryje nejvýš 40 cílů
  výsledku – při víc cílech v dosahu předpovědi zbylé ukážou jen průměr 🌡️. Den, který předpověď MET pokryje jen
  zčásti (konec dosahu), server vynechá – cesta s odletem ten den pak ukáže průměr 🌡️. Pravděpodobnost srážek dává
  MET jen ve Skandinávii; jinde je ve štítku jen ikona, teploty a úhrn srážek (déšť podle kódu počasí a úhrnu).
  Časové pásmo místa (hranice dne, západ slunce) je podle nejbližšího letiště – u hranice pásem může vyjít o hodinu vedle.
- Bezpečnostní hodnocení zemí odpovídá doporučením MZV ČR k 5. 10. 2026 – před cestou si je vždy ověř na webu MZV.
- Vstupní podmínky jsou stav k 10/2026 pro turistickou cestu s běžným pasem; ceny registrací a víz jsou orientační
  (přepočet z místní měny) a datum platnosti pasu se počítá pro jistotu od návratu.
- Render může pozastavit bezplatnou službu, která volá externí API v neobvykle velkém objemu; proto má server
  limit hledání na IP (`SEARCH_RATE_LIMIT`) a strop dotazů na Wizz Air (`WIZZ_MAX_CALLS`).

## Data a licence

- Letiště: [OurAirports](https://ourairports.com/data/) (public domain) + názvy měst a časová pásma z
  [OpenFlights](https://openflights.org/data) (© OpenFlights,
  [ODbL](https://opendatacommons.org/licenses/odbl/1-0/) – pro `data/airports.json` jako odvozenou databázi platí stejná
  licence). Aktualizace: `npm run build:airports`.
- Počty cestujících na letištích (výběr letišť z okolí – odkud se opravdu létá, ne podle typu z OurAirports):
  [Wikidata](https://www.wikidata.org/) vlastnost P3872 (CC0), `data/airport-pax.json`. Aktualizace:
  `node scripts/build-airport-pax.mjs`.
- Počasí: [MET Norway](https://www.met.no/en) (Locationforecast 2.0, CC BY 4.0 – upraveno na denní souhrny). Kurzy:
  open.er-api.com ([Rates By Exchange Rate API](https://www.exchangerate-api.com) – odkaz v okně země a v ℹ️ O aplikaci,
  jak chce bezplatné použití), ECB; prohlížeč je bere jen přes server (`/api/fx`).
- Hledání míst: [GeoNames](https://www.geonames.org/) ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) – vybraná místa, česká a další jména, upravený výběr), `data/places.json`.
  Aktualizace: `node scripts/build-places.mjs --cache <adresář>` (viz [Hledání míst](#hledání-míst-geonames)).
- Hranice oblastí pro okruh v Objevuj (Toskánsko, Apulie, Kalábrie, Istrie i se slovinským pobřežím, Algarve, Normandie,
  Provence, Goa, Skotsko, Laponsko – zastávky okruhu „po Toskánsku“ zůstanou v Toskánsku): [OpenStreetMap](https://www.openstreetmap.org/copyright) přes Nominatim
  (© přispěvatelé OpenStreetMap, ODbL), zjednodušené na ~2 km (místa do 3 km za hranicí, hlavně na pobřeží, patří k oblasti), `data/regions.json`. Aktualizace:
  `NODE_USE_ENV_PROXY=1 node scripts/build-regions.mjs` (proxy jen tam, kde je potřeba; jen vybrané oblasti:
  `node scripts/build-regions.mjs istrie`).
- Ceny paliva: ČSÚ (DataStat, sada CENPHMT, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)) a Evropská komise –
  Weekly Oil Bulletin (© Evropská unie, CC BY 4.0), obojí upraveno (výběr paliv a zemí, přepočet na Kč/l); ceny nabíjení elektroaut:
  ceníky provozovatelů (ČEZ, PRE, E.ON, IONITY; Shell, MOL a Tesla ze sekundárních zdrojů) k 6. 10. 2026.
- Cesta z letiště do města: ceníky letišť, dopravců a dopravních svazů (zdroj u každého letiště v `data/arrival.json`
  a v tabulce [Z letiště do města](#z-letiště-do-města), ověřeno 7. 10. 2026), kurzy ČNB.
- Vlak a bus: seznam měst a zastávek RegioJetu (`brn-ybus-pubapi.sa.cz/restapi/consts/locations`), UUID měst FlixBusu
  (jen pro odkazy, pevně v datech – skript je nestahuje), změřené spoje z Prahy z průzkumu `research/ground.md` (větev `pc-research`); sestavuje `node scripts/build-ground.mjs` do
  `data/ground.json` (zdroj a datum jsou v souboru).
- Podnebí: meteostanice u letišť – [normály WMO 1991–2020](https://www.ncei.noaa.gov/products/wmo-climate-normals)
  (NOAA NCEI) a průměry 1991–2020 spočítané z denních měření [NOAA GHCN-Daily](https://www.ncei.noaa.gov/products/land-based-station/global-historical-climatology-network-daily)
  (každý měsíc průměr aspoň ze 100 změřených dní z 5 různých let), sestavuje `node scripts/build-climate-stations.mjs`
  (normály WMO s nejvýš 2 nesousedními chybějícími měsíci se doplní průměrem sousedních – Janov; ručně určená
  stanice tam, kde pravidla žádnou nenajdou – Terst, Istanbul, Tivat (Herceg Novi); ručně převzaté normály letišť, která v souborech NOAA
  nejsou a buňka NASA je o stupně vedle – Florencie NOAA 1991–2020, Santorini observatoř v Athénách 2013–2025, src `manual`;
  normály WMO z Arménie se nepoužijí – vypadají jako průměry měsíčních extrémů, Jerevan proto buňka NASA);
  jinde [NASA POWER](https://power.larc.nasa.gov/) Climatology API (MERRA-2, 2001–2020, buňky 0,5°), sestavuje
  `node scripts/build-climate.mjs` (po něm je třeba znovu spustit i skript se stanicemi). Obojí do `data/climate.json`.
- Země: cenová hladina podle Světové banky (PPP / směnný kurz, upravená na turistické ceny), bezpečnost podle MZV ČR,
  FCDO a US State Dept. Vstupní podmínky (`data/entry.json`): MZV ČR, oficiální weby e-víz a registrací, WHO a CDC.
- Před cestou (`public/data/pretrip.json`): MZV ČR, Kancelář zdravotního pojištění, VZP, Portál veřejné správy, OSN
  (úmluvy o silničním provozu), gov.uk; zásuvky a napětí z Wikipedie (CC BY-SA 4.0), viz
  [Před cestou: co zařídit a co sbalit](#před-cestou-co-zařídit-a-co-sbalit).
- Fotky zemí na obsahových stránkách (`public/obsah/foto/`, 42 souborů): [Wikimedia Commons](https://commons.wikimedia.org/),
  jen CC0, volné dílo, CC BY a CC BY-SA (stejné pravidlo jako fotky měst – `commonsCredit()`), oříznuté na 236×368 a uložené
  jako WebP; oříznutá fotka pod CC BY-SA zůstává pod CC BY-SA. Autor, licence s odkazem na její znění a stránka souboru
  jsou u každé fotky v `data/obsah-foto.json` a na stránce pod ikonou „i“ v rohu okénka. Nová fotka: vybrat a ověřit
  licenci ručně, zapsat do `data/obsah-foto.json` (i `checked`), ořez `NODE_USE_ENV_PROXY=1 node scripts/build-obsah-foto.mjs <ISO2>`
  (globální Playwright, nikdy v CI ani při startu serveru).
- Vlajky na Windows: písmo Twemoji Country Flags (Twemoji, CC BY 4.0; detekce z country-flag-emoji-polyfill, MIT),
  přibaleno v `public/vendor/flags/`.
- Mapa světa: d3, topojson-client, world-atlas (ISC, přibaleno v `public/vendor/`).
- Písma Inter, Sora a Caveat (SIL Open Font License 1.1), přibaleno v `public/vendor/fonts/` – stránka nic
  nestahuje z Google Fonts, IP uživatele se ke Googlu nedostane.
- Mapy míst: MapLibre GL JS (BSD-3-Clause, přibaleno v `public/vendor/maplibre/`), podklad OpenFreeMap
  (© OpenMapTiles, data © přispěvatelé OpenStreetMap, ODbL), záloha dlaždice OpenStreetMap.
- Trasy na kole a přejezdy autem mezi místy trasy: [BRouter](https://brouter.de/) (veřejný server, bez klíče; jiný
  server přes `BROUTER_URL`), data © přispěvatelé OpenStreetMap. Odkazy do [Mapy.com](https://mapy.com/) přes jejich veřejné URL API (bez klíče).
- Chaty a restaurace u túr na každý den: [Overpass API](https://overpass-api.de/) nad OpenStreetMap (veřejný server,
  bez klíče, jeden dotaz na plán, mezipaměť 30 dní; jiný server přes `OVERPASS_URL`), data © přispěvatelé OpenStreetMap.
- Volitelně (`MAPY_API_KEY`): [REST API Mapy.com](https://developer.mapy.com/) – turistická mapa, našeptávač míst,
  plánování tras a výškový profil, © Seznam.cz, a.s. a další; logo a copyright podle jejich pravidel atribuce.
- Původní jednosouborová verze aplikace je pro srovnání v `legacy/ATLAS-puvodni.html`.
