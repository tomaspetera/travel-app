---
name: social-cz
description: "Píše a plánuje neplacené příspěvky Letsi pro české sítě: Instagram (příspěvky, karusely, stories, reels), TikTok, Facebook (stránka a skupiny), Reddit a české cestovatelské komunity. Použij, když jde o to, co a kam postovat, jak napsat první větu, obsahové pilíře, kalendář, scénář krátkého videa, odpověď v komunitě nebo příspěvek z novinky v repu. Hlídá tón Letsi 2.1, orientační ceny s datem a české právo (označení reklamy, vystupování jako zákazník)."
license: MIT – viz .claude/skills/MARKETING-LICENSE.md
metadata:
  puvod: "coreyhaines31/marketingskills – social 2.6.1, upraveno pro Letsi a český trh"
  verze: "1.0"
---

# Sítě Letsi

Na každé síti vyhrává příběh a užitek. Triky s algoritmem jen zesílí dobrý příspěvek, nenahradí ho. Letsi má
konkrétní užitek, který se dá ukázat: kolik stojí cesta i s cestou na letiště a odkud se to vyplatí.

## Než začneš

1. Přečti `.agents/product-marketing.md`: persony, jazyk zákazníků, tón (oddíl Sítě), slova, kterým se vyhýbáme,
   poznatky. Ptej se jen na to, co tam chybí (cíl příspěvku, síť, čí účet).
2. **Trh a jazyk (`trh`)**: výchozí `cz` – čeština, tykání, Kč, česká letiště a letiště za hranicemi v dosahu. Pro
   jiný trh ověř znovu, které sítě a komunity tam lidé opravdu používají, místní pravidla označování reklamy a jazyk;
   český text nepřekládej doslova.
3. **Pravidla Letsi:** nic placeného (žádné propagované příspěvky, žádné placené plánovače), emoji nikdy v nadpisu
   ani v tlačítku a nikdy jako odrážky (vlajky zemí smí), vizuál podle identity Letsi 2.1 (barvy Vápno, Noc,
   Pistácie, Rajče jen pro slunce; písma Onest a Unbounded; žádné přechody ani sklo), osobní údaje majitele nikam.
4. **Grafika:** když existuje `.agents/brand.md` nebo `.agents/design.md`, vezmi barvy a písma odtud; jinak
   `public/css/letsi.css` a `docs/identita/`. Tón vždy z kontextu produktu.

## Ceny v příspěvcích

- Cena letenky je **orientační** (co za posledních ~48 h našli jiní na Aviasales). V příspěvku vždy **s datem
  nalezení** a dovětkem, že se může změnit: „Brno → Barcelona přes Vídeň, tam i zpět 2 140 Kč i s vlakem (nalezeno
  3. 12., ceny se mění).“ (vzor zápisu, ne skutečná cena – číslo vždy z hledání v Letsi)
- Nikdy „živá“, „aktuální“, „garantovaná“ cena, „nejlevnější“ jako slib, „ušetři až XX %“, „poslední místa“.
- Cena letenky je konečná včetně nevyhnutelných poplatků; zavazadla zvlášť a srozumitelně (nařízení EU 1008/2008,
  čl. 23).
- Nikdy cena FlixBusu – jen odkaz.

## Sítě pro Letsi

| Síť | K čemu pro Letsi | Formát | Poznámka |
|---|---|---|---|
| Instagram | hlavní síť; nábor testerů jde přes Instagram zakladatele | karusel, reel, stories | max. 3 hashtagy, česky (tón Letsi) |
| TikTok | dosah k mladším „víkendovým lovcům“ | krátké video z obrazovky telefonu | syrovější styl je v pořádku |
| Facebook | skupiny o cestování, regionální skupiny, rodiny | odpověď na otázku, příspěvek, kde to pravidla dovolí | stránka Letsi má malý dosah [odhad] |
| Reddit | r/czech, r/Czechia a další; otázky „odkud letět“ | věcný příspěvek nebo komentář | pravidla každého subredditu jiná – přečti postranní panel [neověřeno pro konkrétní subreddity] |
| České komunity | diskuze na cestujlevne.com, cestovatelská fóra | odpověď na otázku | Cestujlevně je zároveň konkurence |
| LinkedIn, X | spíš jen příběh zakladatele | text | pro spotřebitelskou aplikaci vedlejší [odhad] |

Názvy konkrétních facebookových skupin a jejich pravidla se nepodařilo ověřit (Facebook nejde načíst bez
přihlášení). Před prvním příspěvkem: přečti pravidla skupiny (záložka s pravidly nebo popis), a když nejsou jasná,
zeptej se správce. Častá pravidla jsou „žádná reklama“, „reklama jen ve vyhrazený den“ nebo „jen se schválením“ –
za porušení hrozí vyloučení.

## Právo (ČR, ověřeno 4. 12. 2026)

- **Vlastní projekt přiznej.** Když majitel doporučuje Letsi ve skupině, musí být jasné, že jde o jeho projekt
  („dělám Letsi“). Vystupovat jako nezávislý zákazník je vždy klamavá praktika – zák. č. 634/1992 Sb., příloha č. 1
  písm. v) ([zakonyprolidi.cz](https://www.zakonyprolidi.cz/cs/1992-634)). Když majitel požádá známé, ať Letsi
  doporučí, ať řeknou svůj vztah („kamarád to dělá“): zadávat jiné osobě falešná spotřebitelská doporučení je také
  klamavé (písm. z)).
- **Reklama musí být poznat.** Kdo neuvede obchodní záměr, který není patrný ze souvislosti, jedná klamavě
  (tamtéž, § 5a odst. 2); reklamu, která je nekalou obchodní praktikou, zakazuje zák. č. 40/1995 Sb., § 2 odst. 1
  písm. b) ([zakonyprolidi.cz](https://www.zakonyprolidi.cz/cs/1995-40)). Na vlastním účtu Letsi je
  reklama zřejmá z účtu. Když za Letsi postuje někdo jiný za protislužbu, platí `influencer-marketing-cz`.
- **Partnerské odkazy** v příspěvku i v profilu označ „partnerský odkaz“ (stejně jako v aplikaci).
- **Žádné falešné recenze ani „spokojení zákazníci“**, kteří neexistují (příloha č. 1 písm. z). Citát testera jen se
  svolením.
- **Soutěže a losování:** pravidla soutěže, správce osobních údajů podle GDPR a právní kontrola dřív, než se vyhlásí
  [neověřeno: konkrétní podmínky podle zákona o hazardních hrách].

## Obsahové pilíře (výchozí návrh)

| Pilíř | Podíl | O čem |
|---|---|---|
| Odkud se to vyplatí | 35 % | srovnání letišť i s cestou na letiště (Brno: Vídeň, nebo Praha?), z obsahových stránek `/letenky/…` |
| Praktické české info | 25 % | doklady (do kterých zemí stačí občanka – stránka `/zeme`), MZV, roaming, prodloužené víkendy |
| Kam a kdy | 15 % | „kam za teplem v lednu“ ze stránek `/kam-v-…`, podnebí |
| Za oponou | 20 % | testovací verze, co přibylo, přiznaná chyba, jak Letsi vydělává (partnerské odkazy) |
| Výzva | 5 % | „Chceš být tester?“, „zkus to ze svého domova“ |

Podíly uprav podle Poznatků v kontextu produktu. Pilíře „Za oponou“ a „Výzva“ dávají smysl hlavně na účtu
zakladatele.

## První věta

První věta rozhodne, jestli se čte dál. Vzorce jsou jen tvar – naplň je konkrétním místem, číslem s datem nebo
příběhem.

- **Překvapivý fakt:** „Z Ostravy je Krakov blíž než Praha. A letenky odtud bývají jinde.“
- **Otázka člověka z cílové skupiny:** „Brno, letní prázdniny, čtyři lidi: Vídeň, nebo Praha?“
- **Příběh** (jen skutečný): „Tester mi napsal, že letenku z Vídně koupil a pak zaplatil víc za parkování.“
- **Užitek:** „Do 27 zemí stačí občanka. Tady je seznam.“ (číslo z `/zeme`, ověř aktuální stav)

## Bez „AI“ rukopisu

Lidé příspěvky, které znějí vygenerovaně, přeskočí. Nikdy:

- obrat „Nejde o X, jde o Y“ – řekni rovnou Y i s důvodem;
- výčty „Žádné X, žádné Y, žádné Z“ (jedno věcné „bez účtu“ je v pořádku);
- otázku, na kterou si text hned odpoví („Výsledek? O 30 % levněji.“), a odhalení přes dvojtečku;
- fráze „vysněná dovolená“, „revoluční“, „chytrá aplikace“, „posuň to na další level“, „neváhej“;
- anglickou dlouhou pomlčku (—); česky pomlčka s mezerami ( – ), střídmě;
- jednu větu na řádek přes celý příspěvek; piš odstavce a zalom tam, kde by se nadechl člověk;
- návnady „Souhlasíte?“, „Co myslíte?“ bez skutečné otázky; vyrobenou zranitelnost bez skutečného příběhu;
- emoji jako odrážky.

Úryvků a trojic nejvýš jednu na příspěvek. České uvozovky „takhle“.

## Krátké video (reels, TikTok)

- Do 3 sekund: obraz + věta + text na obrazovce najednou. Nestav napětí, řekni to hned.
- Většina lidí dívá bez zvuku: titulky vždy, nejvýš 2 řádky po 3–5 slovech, dobře čitelné.
- Pro Letsi nejlépe funguje záznam obrazovky telefonu: zadání „z Jihlavy“ → letiště v okolí → cena i s cestou.
  Datum hledání v obraze.
- Struktura 15–30 s: problém (0–3 s) → proč vadí (3–10 s) → jak to Letsi ukáže (10–25 s) → co udělat (25–30 s).
- Zvuk čistý; špatný zvuk shodí video víc než obraz.
- Další díl animované série (plné barvy, kukátko, titulek s fixem) dělá `scripts/reel.mjs` – postup je v jeho hlavičce.

## Recyklace obsahu

Jeden velký kus (obsahová stránka, nová funkce, odpověď testerovi) rozlož na víc příspěvků: karusel s hlavními
body, reel se záznamem obrazovky, stories s anketou, odpověď v komunitě s odkazem tam, kde to pravidla dovolují.
Každý příspěvek musí dávat smysl sám o sobě. Plán s `content-strategy-cz`.

## Komunity a naslouchání

- Hledej otázky, na které Letsi odpovídá: „odkud letět z Brna“, „vyplatí se Vídeň“, „parkování na letišti
  Katovice“, „potřebuju pas do…“.
- Odpověz věcně a užitečně i bez odkazu. Odkaz jen tam, kde pomůže a pravidla ho dovolí, vždy s „dělám Letsi“.
- Nestahuj obsah skupin automaticky; čti a odpovídej jako člověk.

## Měření

- Letsi zdroj návštěvy nepozná (nečte `utm_*` ani odkud kdo přišel – `public/js/count.js`, `server/lib/counts.js`)
  [z repa]. Počítej zprávy a komentáře u příspěvku a skoky v denních číslech otevření a hledání ve Statistikách.
  Odkaz s parametry (`utm_source` apod.) dává smysl až po změně v kódu – jen jako návrh funkce do PR.
- Týdně: 3 nejlepší a 3 nejhorší příspěvky a proč; uložení a sdílení mají větší váhu než lajky.
- Opakovaný vzor navrhni jako Poznatek do kontextu produktu.

## Zveřejňování

Skill připravuje **návrhy**. Zveřejňuje majitel ručně, případně přes bezplatné plánování v aplikaci sítě.
Nikdy nic nezveřejňuj sám bez výslovného souhlasu.

## Příspěvek z novinky v repu

Po sloučeném PR: přečti commit a rozdíl, zeptej se majitele, co se změnilo pro uživatele, a navrhni jeden příspěvek
(Instagram) a jednu odpověď do komunity. Žádné číslo, které není v commitu nebo od majitele, žádná tvrzení
o chování uživatelů, která nikdo nenahlásil.

## Otázky k zadání

1. Která síť a čí účet (Letsi, nebo zakladatel)?
2. Co má člověk po přečtení udělat (otevřít Letsi, stát se testerem, uložit si příspěvek)?
3. Kolik času týdně je na sítě a kdo odpovídá na komentáře?
4. Je k dispozici záznam obrazovky nebo fotky z cest?

## Související skills

`content-strategy-cz` (plán témat), `launch-cz` (oznámení novinek), `influencer-marketing-cz` (tvůrci),
`referrals-cz` (sdílení a doporučení), `product-marketing-cz` (kontext a poznatky).
