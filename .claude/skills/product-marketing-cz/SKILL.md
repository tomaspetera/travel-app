---
name: product-marketing-cz
description: "Vede a aktualizuje kontext produktu Letsi v .agents/product-marketing.md: produkt, cílová skupina, persony, konkurence, čím se lišíme, námitky, jazyk zákazníků, tón Letsi 2.1, důkazy, cíle a poznatky. Použij, když se mění nabídka, ceny, cílová skupina nebo pozice vůči konkurenci, když přibude ověřený poznatek z kampaně či od testerů, nebo když se ptáš, co do kontextu patří. Ostatní české marketingové skills (*-cz) z tohoto dokumentu vycházejí."
license: MIT – viz .claude/skills/MARKETING-LICENSE.md
metadata:
  puvod: "coreyhaines31/marketingskills – product-marketing 2.2.3, upraveno pro Letsi a český trh"
  verze: "1.0"
---

# Kontext produktu Letsi

Dokument `.agents/product-marketing.md` je společný podklad pro všechny marketingové texty. Každý, kdo píše o Letsi
(příspěvek, stránku, e-mail, brief pro tvůrce), začne tady, aby se nic nevysvětlovalo dvakrát.

## Než začneš

1. Přečti `.agents/product-marketing.md` celý. Shrň **verzi** a poslední 2–3 řádky **Historie změn**.
2. Zeptej se, které oddíly se mají změnit, a sbírej jen pro ně. Nepřepisuj, co platí.
3. **Trh a jazyk (`trh`)**: výchozí `cz` (Česko, čeština, tykání, Kč). Dokument popisuje český trh. Až se půjde
   jinam (např. `sk`, `pl`), přidej oddíl „Trh: SK“ jen s tím, co se liší (jazyk a oslovení, konkurence, letiště
   v dosahu, vyhledávače, kanály, zákony). Nic z českého oddílu nepřekládej naslepo – ověř znovu.

## Pravidla dokumentu

- **Repozitář je veřejný.** Žádné osobní údaje provozovatele (jméno, e-mail, IČO, adresa, osobní Instagram) a žádná
  čísla provizí od partnerů.
- **Každé tvrzení má značku původu:** **[ověřeno]** (s odkazem a datem otevření), **[z repa]** (soubor v repozitáři),
  **[z rešerše MM/RRRR]**, **[odhad]**, **[neověřeno]**. Bez značky tvrzení nepřidávej.
- **Žádná vymyšlená čísla.** Když číslo chybí, napiš „doplní majitel“. Statistiky aplikace jsou za klíčem.
- **Jazyk zákazníků doslovně**, s datem a zdrojem (recenze v českém App Store u konkurence, články, odpovědi
  testerů se svolením). Doslovná věta má větší cenu než uhlazený popis.
- **B2C:** „ideální zákazník“ je člověk. Persony jsou typy lidí, kteří Letsi používají, ne role ve firmě.
- **Placená reklama:** nevede se („nic placeného“ v `CLAUDE.md`). Oddíl nech se stavem „nevede se“.
- **Hlídej zastaralé sliby.** Od 30. 11. 2026 jsou ceny letenek orientační (Aviasales, asi 48 h stará data, jeden
  zdroj). Slova „živé“, „aktuální“, „garantovaná“, „nejlevnější“ (jako slib) a „u více aerolinek“ do dokumentu
  nepatří. Když je najdeš jinde (README, `docs/identita/ton-hlasu.md`), zapiš to do oddílu Tón jako zastaralé.

## Oddíly

Nadpisy česky, v závorce anglický název, aby je našly i anglické skills:

1. Přehled produktu (Product Overview) – jedna věta, co dělá, „police“ (jak nás lidé hledají), typ, obchodní model.
2. Cílová skupina (Target Audience) – kdo, úkoly, kvůli kterým si Letsi „najmou“, konkrétní situace, opora v datech.
3. Persony (Personas) – tabulka: na čem jí záleží, co ji trápí, co jí Letsi slibuje.
4. Problém a bolesti (Problems & Pain Points) – hlavní problém, proč dnešní řešení nestačí, co to stojí, emoce.
5. Konkurence (Competitive Landscape) – přímí, sekundární, nepřímí; u každého, kde zaostává a kde je silnější.
6. Čím se lišíme (Differentiation) – poctivě, včetně „Co rozdíl NENÍ“.
7. Námitky (Objections) a pro koho Letsi není (anti-persona).
8. Přechod od zvyku (Switching Dynamics) – co tlačí pryč, co táhne k Letsi, zvyk, obavy.
9. Jazyk zákazníků (Customer Language) – doslovné věty, slova ano/ne, slovníček.
10. Tón značky (Brand Voice) – vlastnosti s „znamená / neznamená / skutečná věta“, tón podle situace, naše výrazy,
    „nikdy (a proč)“. Plný průvodce je `docs/identita/ton-hlasu.md`.
11. Důkazy (Proof Points) – jen doložitelné; citáty testerů jen se svolením.
12. Cíle (Goals) – obchodní cíl, hlavní akce, čísla (doplní majitel).
13. Placená reklama (Paid Ads) – „nevede se“.
14. Poznatky a rozhodnutí (Learnings).
15. Historie změn (Changelog).

## Tón: jak ho zjistit z důkazů

Tři přídavná jména z porady nic neříkají. Vlastnosti tónu stav na textech, které už existují:

1. Posbírej 10–20 vzorků (texty aplikace, stránky webu, příspěvky, odpovědi podpoře) a u každého kanál.
2. Všímej si délky vět, tykání, čísel místo přídavných jmen, jak se říká špatná zpráva.
3. Napiš 3–5 vlastností. Každá má sloupec **znamená**, **neznamená** a **skutečnou větu z Letsi**. Sloupec „neznamená“
   dělá práci: „vlídný“, který nevylučuje „kámo“, nic nehlídá.
4. Test: dej někomu, kdo Letsi zná, text podle profilu vedle textu konkurence. Když nepozná, který je Letsi,
   vlastnosti jsou moc obecné.
5. Tón je rozhodnutí majitele. Navrhni, majitel potvrdí.

## Uložení a verze

- Ukaž změny a zeptej se, jestli sedí.
- **Každá věcná změna:** zvyš verzi (v1 → v2), přepiš „Naposledy upraveno“ (RRRR-MM-DD) a **navrch** Historie změn
  přidej jeden řádek: co se změnilo a proč, s názvy oddílů. Staré řádky nepřepisuj ani nepřeřazuj.
  - Dobře: `- v2 (2027-01-15) – Námitky a Jazyk zákazníků podle 12 odpovědí testerů; nová námitka „pomalé načtení“.`
  - Špatně: `- v2 – úpravy dokumentu.`
- **Jen překlep:** verzi nezvyšuj.
- Když jde o skutečnou změnu pozice (například jiný slib než „cena i s cestou na letiště“), řekni to nahlas –
  všechny ostatní skills pak budou psát podle nového kontextu.
- Dokument je v repozitáři: změnu commitni česky s patičkou podle pravidel projektu.

## Poznatky a rozhodnutí (Learnings)

Historie změn říká, jak se měnil dokument. Poznatky říkají, co se zjistilo v praxi. Skills, které píšou texty, je
čtou před psaním.

**Řádek:** Datum | Poznatek (jedna věta, která změní text) | Doklad (test, kampaň, zdroj – s číslem a velikostí
vzorku) | Platí pro (kanály, skills) | Stav (`active`, `watch` = jeden případ, ověřit znovu, `retired`).

**Patří sem:** výsledek, který dosáhl plánovaného vzorku, nebo stejný vzor ve dvou kampaních; rozhodnutí majitele
s důvodem; oprava, kterou majitel řekl víc než jednou („nikdy nepiš Zaleť si“).

**Nepatří sem:** jednorázové historky (nanejvýš `watch`), poznámky k úkolu, nová námitka (ta patří do Námitek),
nová věta zákazníka (do Jazyka zákazníků).

**Vyřazení:** když poznatek vyvrátí novější test nebo se změní produkt (třeba ceny), změň stav na `retired`
a připiš proč. Nemaž – ať se nikdo neptá znovu na vyřešenou věc. Nejvýš asi 20 aktivních řádků.

**Kdo přidává:** kterákoli skill po kampani nebo testu řádek **navrhne**, majitel ho schválí, pak verze a Historie
změn jako u každé věcné změny.

## Tipy

- Ptej se konkrétně: „Co je to první, co testera na Letsi naštvalo?“, ne „Jaký problém řešíte?“
- Chtěj příklad: „Kdy naposledy jsi letěl z Vídně a proč?“
- Co se Letsi netýká (persony pro firemní nákup, placená reklama), přeskoč.
