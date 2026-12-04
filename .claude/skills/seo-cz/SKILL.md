---
name: seo-cz
description: "SEO a AI SEO Letsi pro český trh: obsahové stránky ze šablon a dat (země, měsíce, trasy, letiště), Google i Seznam, citace v odpovědích AI (Google AI Overviews, ChatGPT, Perplexity, Copilot, Seznam Asistent). Použij, když plánuješ novou sadu stránek, ptáš se, jestli budou stránky dost užitečné, proč AI cituje konkurenci, co AI o Letsi říká, nebo jak dostat Letsi do indexu Googlu, Seznamu a Bingu. Bez placených nástrojů."
license: MIT – viz .claude/skills/MARKETING-LICENSE.md
metadata:
  puvod: "coreyhaines31/marketingskills – programmatic-seo 2.1.3 a ai-seo 2.12.7, spojeno a upraveno pro Letsi a český trh"
  verze: "1.0"
---

# SEO a AI SEO Letsi

Cíl: aby člověk, který hledá „letenky z Vídně“ nebo se ptá AI „odkud letět z Brna“, narazil na Letsi – ve výsledcích
vyhledávání i jako zdroj v odpovědi AI. Klasické SEO tě dostane do výsledků, AI SEO do citací. Dobré pozice ve
vyhledávání zůstávají nejlepším předpokladem i pro citace, takže jedno stojí na druhém.

## Než začneš

1. Přečti `.agents/product-marketing.md` (police, jazyk zákazníků, konkurence, rozhodnutí v Poznatcích – hlavně „na
   obsahových stránkách neukazujeme ceny letenek“).
2. **Trh a jazyk (`trh`)**: výchozí `cz`. V Česku vedle Googlu počítej se Seznamem. Podíl vyhledávačů v ČR za
   listopad 2026: Google 78,87 %, Seznam 14,08 %, Bing 5,36 % ([StatCounter](https://gs.statcounter.com/search-engine-market-share/all/czech-republic),
   ověřeno 4. 12. 2026; StatCounter měří zobrazení na webech s jeho kódem, je to odhad). Pro jiný trh ověř znovu
   vyhledávače, jazyk dotazů a místní zdroje, které AI cituje; český seznam dotazů nepřekládej doslova.
3. **Pravidla Letsi:** nic placeného (žádné placené SEO a AI nástroje; Search Console, Seznam Webmaster, Bing
   Webmaster Tools a Google Trends jsou zdarma), na produkci nevolat `/api/search`, nová stránka nebo routa patří
   do `docs/mapa.md`, `npm test` musí projít. Větší přestavby jen navrhnout v PR.

## Co Letsi už má [z repa, prosinec 2026]

- Obsahové stránky ze šablon a dat repozitáře (`server/lib/obsah.js`, data `data/obsah.json`): rozcestník `/zeme`,
  42 zemí `/zeme/<slug>`, 12 měsíců `/kam-v-<měsíc>`, 41 tras `/letenky/praha-<cíl>`. Sitemap má 99 adres.
- Vypínače indexace `LIVE` a `TRASY_LIVE` (nová várka stránek může běžet s `noindex` mimo sitemap, než je hotová).
- Drobečky s `BreadcrumbList` (strukturovaná data), stránky bez skriptů (`CONTENT_CSP`).
- `robots.txt` pouští všechny roboty včetně AI (`User-agent: *` / `Allow: /`) kromě `/api/` (`Disallow: /api/` –
  robot, který vykreslí úvodní stránku, nespouští hledání letů) a odkazuje na sitemap (`server/lib/seo.js` robotsTxt).
- `/llms.txt` s krátkým popisem Letsi pro AI asistenty a odkazy na stejné stránky jako sitemap (`seo.js` llmsTxt,
  odkazy z `obsah.js` contentLinks).
- Vlastní data na stránce: cesta z centra do centra (MHD, odhad letu, letiště → centrum), podnebí letiště (NOAA),
  doklad pro občany ČR (MZV s datem), kurz ČNB. **Ceny letenek na obsahových stránkách nejsou** (rychle stárnou).
- Sitemap odeslaná do Google Search Console 29. 11. 2026. Seznam Webmaster a Bing Webmaster Tools – stav neznámý.

## 1. Nejdřív index

Vyhledávač ani AI nemůže citovat stránku, kterou nemá v indexu. Než začneš psát, ověř, že klíčové stránky jsou:

| Kde lidé hledají | Index, který rozhoduje | Kde to ověřit (zdarma) |
|---|---|---|
| Google, Google AI Overviews a AI Mode, Gemini | Google | Google Search Console |
| Seznam.cz a Seznam Asistent | Seznam | Seznam Webmaster ([reporter.seznam.cz/wm](https://reporter.seznam.cz/wm)) |
| ChatGPT s vyhledáváním, Copilot | Bing | Bing Webmaster Tools |
| Claude (s vyhledáváním) | Brave | search.brave.com |
| Perplexity | vlastní index a další zdroje | ruční dotaz |

Zdroj tabulky: skill ai-seo (stav 2026); ověř v dokumentaci platforem, mění se to.

**Seznam:** SeznamBot respektuje `robots.txt` a čte sitemap (direktiva `Sitemap:` v `robots.txt`,
[nápověda Seznamu](https://o-seznam.cz/napoveda/vyhledavani/en/crawling-control/)). Web přidej do Seznam
Webmaster a odešli sitemap [přesný postup v rozhraní neověřen]. Seznam a Bing podporují IndexNow (rychlé ohlášení
nové adresy, [indexnow.org](https://www.indexnow.org/)); Google na seznamu není. IndexNow by v Letsi znamenal
kód navíc – jen navrhnout.

**AI na Seznamu:** od ledna 2025 dává Seznam u informačních, nekomerčních dotazů AI souhrn se zdroji
([lupa.cz, 23. 1. 2025](https://www.lupa.cz/aktuality/seznam-cz-do-weboveho-vyhledavani-nasadil-umelou-inteligenci-sumarizuje-informace/));
od května 2026 je Seznam Asistent pro všechny přihlášené a objevuje se i ve výsledcích vyhledávání
([lupa.cz, 25. 5. 2026](https://www.lupa.cz/aktuality/seznam-rozsiril-testovani-seznam-asistenta-uzivatele-na-ai-chatbota-narazi-i-ve-vyhledavani/)).
Platí totéž co jinde: jasná česká odpověď se zdrojem.

## 2. Stránky ze šablon a dat (programmatic SEO)

**Zásady:**
- **Každá stránka má vlastní užitek.** Ne jen vyměněné jméno města v jinak stejném textu. Letsi má vlastní data
  (cesta na letiště, podnebí, doklad, kurz) – na nich stav.
- **Vlastní data vyhrávají.** Pořadí obhajitelnosti: vlastní (Letsi je spočítal) → z produktu → od uživatelů →
  licencovaná → veřejná (nejslabší).
- **Odpověď na to, co člověk hledá.** Kdo hledá „letiště Vídeň z Brna“, chce vědět, jak se tam dostane, za kolik
  a jak dlouho – ne obecný text o Vídni.
- **Raději 50 výborných než 5 000 slabých.** Žádné vstupní stránky jen pro vyhledávač, žádná nahuštěná klíčová
  slova, žádný duplicitní obsah. Masově generované texty bez užitku porušují pravidla Googlu („scaled content
  abuse“).

**Postup pro novou sadu stránek:**
1. **Vzor dotazu a proměnné:** „letenky z <letiště>“, „<letiště> z <město> jak se dostat“, „kam letět v <měsíc>“.
2. **Ověř poptávku zdarma:** Google Trends (Česko), našeptávač Googlu a Seznamu, dotazy ve Search Console, otázky
   v komunitách. Bez poptávky stránky nedělej.
3. **Kdo dnes vyhrává:** podívej se na první výsledky v Googlu i Seznamu. Napiš jednou větou, co Letsi přidá navíc.
   Když to nejde napsat, stránku nedělej.
4. **Data:** odkud, jak často se obnovují, kdo je ověřuje (datum ověření na stránce).
5. **Šablona:** nadpis s dotazem, úvod s odpovědí v první větě, sekce z dat, podmíněný obsah (co se liší podle dat),
   odkazy na příbuzné stránky, výzva k hledání v aplikaci.
6. **Propojení (rozbočovač a paprsky):** `/zeme` → `/zeme/<slug>` → `/letenky/praha-<cíl>`; měsíce ↔ země. Žádná
   osiřelá stránka, vše v sitemap, drobečky.
7. **Indexace:** nová várka nejdřív s `noindex` (vypínač), po kontrole zapnout.
8. **Testy a mapa:** test v `test/obsah.test.js`, záznam v `docs/mapa.md`.

**Které vzory dávají Letsi smysl** (ze 12 vzorů původní skill):

| Vzor | Příklad dotazu | Stav |
|---|---|---|
| Místa | „letenky z Vídně“, „trasy z Katovic“ | trasy zatím jen z Prahy; další letiště po ověření poptávky [odhad] |
| Srovnání | „Vídeň, nebo Praha – odkud letět z Brna“ | silný rozdíl Letsi (cena i s cestou); srovnání musí být pravdivé a ověřitelné |
| Výběr | „kam letět v lednu za teplem“ | hotovo (`/kam-v-…`) |
| Persony | „letenky s dětmi“, „víkend za teplem“ | jen s vlastním obsahem, jinak slabé |
| Slovníček | „co je orientační cena letenky“ | slabé, nízká priorita |

**Kontrola před spuštěním sady:** vlastní titulek a popis, jeden hlavní nadpis, strukturovaná data, rychlé načtení
na telefonu, odkazy z rozbočovače, v sitemap, bez kolidujícího `noindex`. Po spuštění sleduj indexaci, chyby
procházení a pozice v Search Console a Seznam Webmaster.

## 3. AI SEO: aby Letsi AI citovala

**Postoj Googlu:** pro AI Overviews a AI Mode nejsou potřeba žádné zvláštní značky ani soubory a obsah se nemá psát
zvlášť pro AI; platí běžné dobré SEO a užitečný obsah pro lidi
([Google](https://developers.google.com/search/docs/fundamentals/ai-optimization-guide)). Ostatní AI (ChatGPT,
Perplexity, Copilot) víc odměňují dobře „vytažitelnou“ strukturu. Obojí splníš, když píšeš pro lidi a přehledně.

**Struktura:**
- Každý oddíl začni přímou odpovědí. Klíčová odpověď krátká (40–60 slov je zvyk, ne změřené optimum).
- Nadpisy tak, jak se lidé ptají („Jak se dostat z Brna na letiště Vídeň?“).
- Srovnání v tabulce, postup v číslovaném seznamu, jedna myšlenka na odstavec.
- Otázky a odpovědi (FAQ) přirozeným jazykem; data s datem ověření („Ověřeno u MZV 2. 12. 2026“).

**Důvěryhodnost:** ve studii GEO (Aggarwal a kol., KDD 2024) zvedly viditelnost v odpovědích AI hlavně citace,
statistiky se zdrojem a srozumitelný text; nahuštěná klíčová slova ji snížila. Pro Letsi: čísla jen se zdrojem
a datem (MZV, ČNB, NOAA, jízdné dopravců), žádná vymyšlená. Výsledky studie nepřeváděj na předpověď návštěvnosti.

**Přítomnost mimo letsi.cz:** AI cituje i cizí weby a diskuze. Pro Letsi: české cestovatelské weby a komunity,
Reddit, zmínky v médiích, recenze. Popis Letsi má být všude stejný (profil na Instagramu, GitHub, O aplikaci) –
AI hledá shodu. Vlastní stránku na Wikipedii nezakládej (střet zájmů, Letsi zatím není dost známé) [odhad].

**Roboti AI:** `robots.txt` Letsi pouští všechny (zakázané je jen `/api/`), včetně robotů, kteří sbírají data pro trénování modelů
(GPTBot, ClaudeBot). Vyhledávací roboti (OAI-SearchBot, PerplexityBot, Claude-SearchBot) a trénovací jsou různí;
zákaz trénovacího robota citace nutně nezastaví. Jestli trénování zakázat, je rozhodnutí majitele.

**`llms.txt`:** Letsi ho už má (`/llms.txt`, `server/lib/seo.js` llmsTxt). Pro Google zbytečný, jiným AI může
pomoci [podle skillu ai-seo, bez doložené studie]. Úpravy textu jdou přes PR a musí sedět s Častými otázkami na
úvodní stránce a s O aplikaci (`public/js/about.js`) – hlavně věta o zdroji cen, která platí jen pro čistý režim.
Novou sadu stránek do něj dostaneš přes `obsah.js` contentLinks, ne ručně.

## 4. Co o Letsi AI říká (kontrola správnosti)

Projdi 10–20 dotazů tak, jak je lidé píšou, v několika AI. Každý dotaz pusť víckrát, odpovědi se liší.

| Dotaz (příklad) | Google AI | ChatGPT | Perplexity | Seznam Asistent | Copilot | Cituje Letsi? | Koho cituje? |
|---|---|---|---|---|---|---|---|
| odkud letět z Brna levně | | | | | | | |
| vyplatí se letět z Vídně, když bydlím v Brně | | | | | | | |
| kam letět v lednu za teplem z Prahy | | | | | | | |
| potřebuju pas do Turecka | | | | | | | |
| aplikace na levné letenky z více letišť | | | | | | | |
| Letsi letenky – jak funguje | | | | | | | |

- **Když AI říká o Letsi něco špatně** (např. „živé ceny“, starý název ATLAS), najdi zdroj a oprav ho. Pozor:
  README v repu a `docs/identita/ton-hlasu.md` ještě popisují živé ceny – veřejný GitHub může AI číst.
- **Když Letsi chybí**, weby, které AI cituje místo něj, jsou seznam cílů pro obsah a zmínky.
- Dotazy na obecné pojmy málokdy něco přinesou; sleduj ty, které vedou k použití Letsi.

## 5. Měření

- Search Console (výkon a indexace; přehled pro AI funkce Googlu podle skillu ai-seo, neověřeno), Seznam Webmaster, Bing Webmaster Tools.
- Letsi vlastní počty: bez souhlasu jen souhrnné serverové počty, podrobnosti jen se souhlasem. Návštěvy z AI
  bývají vidět až později (přímé návštěvy, hledání názvu), čísla z AI odkazů jsou spodní odhad.
- Neslibuj návštěvnost. Vývoj sleduj po stránkách a typech dotazů, ne jen celkem.

## Časté chyby

- Stejný text s vyměněným městem.
- Stránky bez poptávky.
- Dvě stránky na stejný dotaz (přetahují se).
- Zastaralá data bez data ověření.
- Ceny letenek na obsahové stránce (rozhodnutí 11/2026).
- Psaní zvlášť „pro AI“ místo pro lidi.

## Související skills

`content-strategy-cz` (co psát a v jakém pořadí), `launch-cz` (kontrola webu před spuštěním), `social-cz`
(přítomnost v komunitách), `product-marketing-cz` (kontext a poznatky).
