---
name: referrals-cz
description: "Navrhuje, jak se Letsi šíří doporučením: sdílení cesty a pozvánky odkazem, chvíle, kdy o sdílení požádat, testeři a jejich přátelé, citáty a hodnocení od uživatelů, později odměna za doporučení v Letsi Plus. Použij u otázek „jak dostat Letsi k přátelům uživatelů?“, „kdy a jak požádat o doporučení?“, „smíme sbírat a zveřejňovat hodnocení?“. Bez placených odměn a podle českého práva o recenzích."
license: MIT – viz .claude/skills/MARKETING-LICENSE.md
metadata:
  puvod: "coreyhaines31/marketingskills – referrals 2.2.7, upraveno pro Letsi a český trh"
  verze: "1.0"
---

# Doporučení a sdílení Letsi

Lidé, kteří přišli na doporučení, přicházejí s důvěrou. Letsi nemá účty, platby ani rozpočet na odměny, takže klasický
program „doporuč a dostaneš X“ teď nedává smysl. Dává smysl šíření zabudované v produktu a poctivě požádat ve
správnou chvíli.

## Než začneš

1. Přečti `.agents/product-marketing.md` (kdo rozhoduje – v rodině nebo partě obvykle jeden, kdo pak posílá odkaz
   ostatním; cíle; slova; poznatky). Doplň jen to, co tam chybí.
2. **Trh a jazyk (`trh`)**: výchozí `cz`. Pro jiný trh ověř znovu pravidla recenzí, soutěží a odměn a jak se tam
   odkazy obvykle sdílejí (WhatsApp, Messenger, jiné).
3. **Pravidla Letsi:** nic placeného (žádné placené nástroje na doporučení), žádná upozornění do telefonu, žádné
   e-maily (Letsi slibuje „bez e-mailů“), žádný účet. Údaje lidí jen nutné, šifrovaně a s dobou smazání (`CLAUDE.md`).

## Co už v Letsi je [z repa]

- **Sdílení cesty krátkým odkazem** `/c/<id>` – náhled cesty, otevře ji v aplikaci (`public/js/sharelink.js`,
  `server/lib/shortlinks.js`); sdílet jde i plán (`public/js/planshare.js`) a jednu nabídku letu
  (`public/js/offershare.js`).
- **Pozvánka** `/j/<data>` – náhled pozvánky, nic se neukládá na server.
- Server počítá otevřené a nefunkční sdílené odkazy (souhrnně, bez sledování lidí). [`docs/mapa.md`]
- Karta „Chceš být tester Letsi?“.

## Hodí se Letsi šíření v produktu?

Šíření „samo“ funguje, když každé použití ukáže produkt někomu dalšímu. U Letsi ano: cestu plánuje jeden a posílá
ji ostatním. Každý sdílený odkaz je reklama, kterou nikdo neplatí.

Zesilovače (návrhy, ne hotové funkce):
- **Náhled odkazu, který prodává sám:** v náhledu v Messengeru a WhatsAppu cíl, termín a „naplánováno v Letsi“.
- **Příjemce může hned něco udělat:** „Naplánuj podobnou“ nebo „Hledej ze svého domova“ na stránce sdílené cesty.
- **Sdílet jde i výsledek hledání** („Vídeň vyjde i s vlakem levněji než Praha – podívej“).
Každá taková změna je funkce v aplikaci – jen navrhnout v PR (`CLAUDE.md`).

## Kdy požádat o sdílení

Ptej se ve chvíli, kdy má člověk radost, ne při prvním otevření:
- po hledání, kde cizí letiště i s cestou vyšlo levněji;
- po dokončení průvodce Cestou (shrnutí s odkazy);
- když tester řekne „Ano, jsem pro“ – „Znáš někoho, kdo teď plánuje cestu?“.

**Jak, od nejúčinnějšího:** sdílení přímo v aplikaci (systémové menu sdílení) → osobní odkaz → zpráva s předvyplněným
textem → příspěvek na sítích → kód (funguje i ústně).

Předvyplněný text ve stylu Letsi: krátký, konkrétní, s tykáním a bez „neváhej“. „Plánuju Barcelonu na září, mrkni
na to: [odkaz]“.

## Testeři a jejich přátelé (teď)

- Požádej testery, ať pošlou Letsi jednomu člověku, který právě plánuje cestu. Bez odměny, s poděkováním.
- Řekni jim, co se díky nim změnilo. Kdo vidí dopad, doporučuje dál.
- Nejaktivnější testery pozvi do programu ambasadorů (`influencer-marketing-cz`).

## Odměna za doporučení (až bude Letsi Plus)

Teprve až bude co dávat:
- **Oboustranná odměna** (oba dostanou třeba měsíc Plus) obvykle funguje líp než jednostranná [odhad podle
  původní skill]. Odměňuj až po skutečném použití, ne za samotné kliknutí.
- U levného předplatného působí líp konkrétní částka nebo délka („měsíc zdarma“) než procenta.
- Pravidla programu písemně a srozumitelně; ochrana proti zneužití (limity, žádné odměny za vlastní druhý účet).
- Odměna za doporučení na sítích = obchodní spolupráce → označit jako reklamu (`influencer-marketing-cz`).
- Losování o ceny mezi doporučujícími: nejdřív právník [neověřeno: podmínky podle zák. č. 186/2016 Sb.
  o hazardních hrách].

## Hodnocení a citáty uživatelů (ČR, ověřeno 4. 12. 2026)

Letsi je webová aplikace mimo obchody s aplikacemi, takže hodnocení jsou hlavně citáty testerů.

- **Nikdy falešné recenze ani doporučení** – ani je zadat jiné osobě, ani zkreslovat na sítích. Je to vždy
  klamavá praktika (zák. č. 634/1992 Sb., příloha č. 1 písm. z), [zakonyprolidi.cz](https://www.zakonyprolidi.cz/cs/1992-634)).
- **Netvrdit, že recenze jsou od skutečných uživatelů, když to Letsi neověřilo** (tamtéž, písm. y).
- **Když Letsi recenze zveřejňuje, musí uvést, zda a jak zajišťuje, že jsou od skutečných uživatelů** (§ 5a odst. 5).
  Pro citáty testerů: „Z odpovědí testerů, se svolením“.
- **Citát jen se svolením**, s křestním jménem nebo bez jména (GDPR: jméno je osobní údaj). Svolení si poznamenej.
- **Nevybírej jen pozitivní hlasy** pro „hodnocení“ a neodměňuj za kladné hodnocení. Kritiku ber jako podklad.
- Zakladatel ani jeho známí nesmí vystupovat jako nezávislí uživatelé (příloha č. 1 písm. v).

## Partnerské odkazy Letsi (pro úplnost)

Letsi samo dostává provize z partnerských odkazů (Aviasales, půjčovny aut, odvoz, eSIM, vstupenky, náhrady za
zpoždění). To není program doporučení, ale příjem: odkaz vždy označený „partnerský odkaz“ a provize nemění cenu ani
pořadí. Vlastní partnerský program pro tvůrce, kteří by Letsi propagovali za provizi, teď nemá z čeho platit.

## Měření

- Poměr otevřených sdílených odkazů k otevřením aplikace (souhrnné počty na serveru) – hrubý ukazatel šíření.
- Odpověď „Odkud o Letsi víš?“ (když bude v aplikaci – návrh) zachytí i doporučení ústně.
- Žádná převzatá „typická čísla“ z cizích studií – jen vlastní data.

## Časté problémy

| Problém | Co s tím |
|---|---|
| Lidé nesdílejí | ptát se ve šťastné chvíli; sdílení na jedno klepnutí |
| Odkaz se otevře, ale nic se nestane | stránka sdílené cesty musí nabídnout další krok |
| Nefunkční odkazy | sledovat počet nefunkčních sdílených odkazů a opravit příčinu |
| Odměny se zneužívají | limity, odměna až po skutečném použití |

## Související skills

`influencer-marketing-cz` (ambasadoři a označení), `launch-cz` (kdy oslovit), `social-cz` (sdílení na sítích),
`product-marketing-cz` (kontext a poznatky).
