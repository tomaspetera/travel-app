---
name: content-strategy-cz
description: "Plánuje obsah Letsi pro český trh: o čem psát, co udělat dřív, obsahové pilíře a skupiny témat, roční kalendář podle českých svátků a prázdnin, zdroje nápadů (našeptávač Googlu a Seznamu, Search Console, české komunity, otázky testerů) a jak jeden kus obsahu rozložit do sítí. Použij u otázek „o čem psát?“, „co má přednost?“, „proč obsah nepřivádí lidi?“ nebo při sestavení obsahového plánu na čtvrtletí."
license: MIT – viz .claude/skills/MARKETING-LICENSE.md
metadata:
  puvod: "coreyhaines31/marketingskills – content-strategy 2.1.8 (+ content-distribution), upraveno pro Letsi a český trh"
  verze: "1.0"
---

# Obsahový plán Letsi

Obsah je další vstupní dveře do Letsi: každá užitečná stránka nebo příspěvek je místo, kde člověk Letsi najde.
Každý kus má být **dohledatelný** (odpovídá na to, co lidé hledají), **sdílitelný** (lidé ho pošlou dál), nebo obojí.
Přednost má dohledatelný – vyhledávání je základ, který se sčítá.

## Než začneš

1. Přečti `.agents/product-marketing.md` (persony, problém, jazyk zákazníků, konkurence, poznatky). Ptej se jen na
   to, co chybí: na kolik času je obsah, kdo ho píše, jaké formáty zvládne (text, záznam obrazovky, video).
2. **Trh a jazyk (`trh`)**: výchozí `cz`. Témata a slova ber z českých dotazů a českých diskuzí; pro jiný trh je
   sestav znovu z místní poptávky (jiné svátky, prázdniny, letiště, doklady), ne překladem.
3. **Pravidla Letsi:** nic placeného (žádné placené nástroje na klíčová slova – stačí Search Console, Seznam
   Webmaster, Google Trends a našeptávače), žádná vymyšlená čísla, ceny letenek jen orientační s datem, emoji nikdy
   v nadpisech. **Letsi nemá blog**; obsah žije na stránkách `/zeme`, `/kam-v-…`, `/letenky/…` a v aplikaci. Blog
   nebo nová sada stránek je nová funkce – jen navrhnout v PR.

## Dohledatelný obsah

**Brána „co přidáme“:** než začneš, přečti první výsledky v Googlu i na Seznamu a napiš jednu větu, co Letsi přidá,
co nikdo z nich nemá (vlastní data, výpočet, nástroj, jasnější odpověď). Když ji nenapíšeš, kus nedělej – byla by to
jedenáctá kopie téhož.

Pak: konkrétní dotaz, odpověď hned nahoře, nadpisy podle toho, jak se lidé ptají, data se zdrojem a datem ověření.
Podrobně v `seo-cz`.

## Sdílitelný obsah

Nový pohled nebo vlastní data, příběh, který něco ukáže, věc, kterou člověk pošle, aby pomohl nebo vypadal chytře.
Pro Letsi: „Kolik stojí cesta na letiště Vídeň, Katovice a Bratislava z deseti českých měst“ (vlastní výpočet z dat
Letsi) [nápad – ověřit data a poptávku].

## Pilíře Letsi (výchozí návrh)

| Pilíř | Proč | Kde žije | Příklady témat |
|---|---|---|---|
| **Odkud letět** | hlavní rozdíl Letsi: cena i s cestou na letiště | `/letenky/…`, aplikace, sítě | Vídeň, nebo Praha z Brna; jak se dostat na letiště Katovice; parkování a vlak |
| **Kam a kdy** | sezónní poptávka | `/kam-v-…`, `/zeme/…` | za teplem v lednu; jarní prázdniny; prodloužené víkendy |
| **Doklady a praktické** | český kontext, kterým se liší od Googlu | `/zeme/…` | kam stačí občanka; varování MZV; roaming mimo EU (eSIM), kartička pojišťovny |
| **Celá cesta** | od letenky k plánu pobytu | aplikace (průvodce Cestou), sítě | ubytování, auto, program po dnech |
| **Za oponou** | důvěra a testeři | sítě zakladatele | testovací verze, jak Letsi vydělává, přiznaná chyba |

## Témata podle fáze člověka

| Fáze | Česká slova v dotazu | Příklad |
|---|---|---|
| Zjišťuje | „jak“, „kdy“, „co potřebuju“, „kam“ | „kdy letět do Řecka“, „potřebuju pas do Turecka“ |
| Srovnává | „nebo“, „vs“, „z Vídně“, „z Katovic“, „levně“ | „Vídeň nebo Praha letenky“, „letenky z Katovic“ |
| Rozhoduje | „letenky do“, „cena“, „parkování letiště“ | „letenky Praha Barcelona“, „parkování letiště Vídeň“ |
| Plánuje | „itinerář“, „co vidět“, „půjčení auta“ | „Kréta 7 dní co vidět“ |

Slova, která lidé píšou do vyhledávače (třeba „nejlevnější letenky“), smí být v dotazu, ale Letsi je nikdy nedá jako
slib (`.agents/product-marketing.md`, Slova, kterým se vyhýbáme).

## Odkud brát nápady (zdarma)

1. **Search Console** (sitemap odeslaná 29. 11. 2026): dotazy, na které se Letsi už zobrazuje.
2. **Našeptávač Googlu a Seznamu, Google Trends (Česko):** jak lidé dotaz skutečně píšou a kdy roste.
3. **Otázky testerů a zpětná vazba z aplikace:** otázky → témata, námitky → obsah, který je předem vyvrátí.
4. **Komunity:** diskuze na cestujlevne.com, Reddit (r/czech, r/Czechia), facebookové skupiny o cestování – jen číst
   a zapisovat otázky a slova, nic automaticky nestahovat.
5. **Recenze konkurence v českém App Store** (FlyAway, Zaleťsi, Kiwi.com): co lidi štve (ukázky v kontextu produktu).
6. **Obsah konkurence:** co pokrývají opakovaně, co chybí, co je zastaralé (`site:` dotaz v Googlu).

Výstup: tabulka Téma | Dotaz | Fáze | Formát | Proč (s doslovnou větou ze zdroje) | Priorita.

## Co má přednost

Každý nápad oznámkuj 1–10 a vynásob vahou:

| Kritérium | Váha | Otázka |
|---|---|---|
| Dopad na lidi | 40 % | jak často se téma objevuje u testerů a v komunitách, jak moc to bolí |
| Sedí k Letsi | 30 % | vede přirozeně k hledání v Letsi? máme vlastní data? |
| Poptávka ve vyhledávání | 20 % | hledá se to (Trends, našeptávač, Search Console)? jak silná je konkurence? |
| Náročnost | 10 % | máme data a čas? (vyšší známka = snazší) |

Seřaď podle součtu, dělej odshora.

## Poměr v kalendáři (výchozí)

- **60 % dohledatelné** – základ, který se sčítá (stránky tras, letišť, měsíců, dokladů).
- **30 % sdílitelné** – vlastní data, příběhy, za oponou.
- **10 % pokusy** – nový formát nebo kanál.

Je to start, ne pravidlo; nový web může mít víc dohledatelného.

## Roční kalendář (Česko)

Obsah chystej **4–8 týdnů před** obdobím, kdy lidé plánují [odhad; ověř v Google Trends].

- **Státní a ostatní svátky** (zák. č. 245/2000 Sb., [zakonyprolidi.cz](https://www.zakonyprolidi.cz/cs/2000-245), ověřeno 4. 12. 2026): 1. 1., Velký pátek, Velikonoční pondělí, 1. 5.,
  8. 5., 5. 7., 6. 7., 28. 9., 28. 10., 17. 11., 24.–26. 12. Které z nich tvoří prodloužený víkend, se mění podle
  roku – spočítej pro daný rok (Letsi to umí v aplikaci).
- **Prázdniny:** jarní (podle okresu, termíny na daný školní rok vydává MŠMT – ověř), velikonoční, letní (červenec
  a srpen), podzimní, vánoční.
- **Sezóny poptávky:** leden–březen za teplem a plánování léta; jaro city breaky; léto u moře; podzim prodloužené
  víkendy; prosinec Vánoce a Silvestr.

## Rozložit jeden kus do kanálů

Jeden výborný kus, rozložený do kanálů, má větší dosah než jedenáct průměrných příspěvků. Myslí se na to už při
psaní: mezititulky, které obstojí jako samostatný příspěvek, čísla a citáty, které půjdou do grafiky.

Na každý hlavní kus (nová sada stránek, nová funkce, vlastní data):
- [ ] 3–5 samostatných příspěvků z hlavních bodů,
- [ ] 1 karusel na Instagram,
- [ ] 1–2 krátká videa (záznam obrazovky telefonu),
- [ ] 1–2 grafiky s číslem nebo citátem (identita Letsi 2.1, číslo se zdrojem a datem),
- [ ] odpovědi v komunitách, kde to pravidla dovolí (s „dělám Letsi“),
- [ ] plán opakování: krátké formáty žijí dny, stránky na webu roky.

Provedení na sítích v `social-cz`.

**Vlastní, pronajaté, vypůjčené:** vypůjčené publikum (cizí weby, tvůrci, média) přináší objevení, pronajaté (sítě)
zapojení, vlastní (letsi.cz a aplikace) je jediné, které Letsi nikdo nevezme. Všechno veď na letsi.cz. Chyby:
postovat všude bez hlavního kusu; stavět jen na síti, která může dosah kdykoli srazit.

## Odkazy z jiných webů

Nejvíc odkazů podle jedné studie získávají stránky se souhrnem čísel, slovníčky a nástroje či kalkulačky (Foundation
Inc., březen 2026, studie firemních SaaS webů – pro Letsi jen orientačně, podle původní skill). Pro Letsi:
srovnávací tabulky cesty na letiště a přehled dokladů podle zemí jsou přirozené „citovatelné“ stránky.

## Výstup

1. **Pilíře** (3–5) s důvodem a tématy.
2. **Prioritní témata:** název, dohledatelné / sdílitelné, formát, dotaz a fáze, proč (doslovná věta ze zdroje),
   priorita.
3. **Mapa propojení:** které stránky odkazují na které (rozbočovač → paprsky).
4. **Kalendář** na čtvrtletí podle českých svátků a prázdnin.

## Otázky k zadání

1. Na co se ptají testeři nejčastěji?
2. Kolik času týdně je na obsah a kdo píše?
3. Které stránky už přivádějí lidi (Search Console)?
4. Co konkurence pokrývá špatně nebo zastarale?

## Související skills

`seo-cz` (vyhledávače a AI, stránky ze šablon), `social-cz` (sítě a recyklace), `launch-cz` (oznámení),
`product-marketing-cz` (kontext a poznatky).
