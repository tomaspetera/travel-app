---
name: launch-cz
description: "Plánuje spuštění Letsi nebo nové funkce na českém trhu: je to připravené, kdy a kde to oznámit, nábor testerů, testovací verze, Letsi Plus, kontrola webu před spuštěním, Co je nového v aplikaci a oznámení z hotových změn v repu. Použij u otázek „můžeme to pustit?“, „jak to oznámit?“, „jak sehnat testery?“ nebo před větší novinkou. Bez placené reklamy, podle českého práva."
license: MIT – viz .claude/skills/MARKETING-LICENSE.md
metadata:
  puvod: "coreyhaines31/marketingskills – launch 2.2.4 (+ site-launch-qa), upraveno pro Letsi a český trh"
  verze: "1.0"
---

# Spuštění a novinky Letsi

Spuštění není jeden den. Je to řada menších „spuštění“: testovací verze, každá větší funkce, Letsi Plus. Každé je
příležitost, aby se o Letsi dozvěděl někdo nový.

## Než začneš

1. Přečti `.agents/product-marketing.md` (stav produktu, cíle, tón, zakázaná slova, poznatky). Ptej se jen na to,
   co tam chybí nebo se týká jen tohohle spuštění.
2. **Trh a jazyk (`trh`)**: výchozí `cz`. Pro jiný trh ověř znovu kanály, média, zákony a jazyk; Letsi je zatím jen
   česky, takže jiný trh znamená nejdřív překlad aplikace (velká změna – jen navrhnout).
3. **Pravidla Letsi (`CLAUDE.md`)**: nic placeného (žádná placená reklama ani placené nástroje), žádná upozornění
   do telefonu, žádné „keep-alive“ dotazy na server, emoji nikdy v nadpisech a tlačítkách, design bez „AI“ vzhledu
   (identita Letsi 2.1). Na produkci nevolat `/api/search`.

## Kde Letsi je (prosinec 2026)

- Veřejná testovací verze na letsi.cz, sbírá testery (karta „Chceš být tester Letsi?“ v aplikaci). [z repa]
- Letsi Plus je jen chystané na jaro; aplikace se ptá na zájem a cenu, nic se neprodává. [z repa]
- [Server na bezplatném plánu po 15 minutách bez návštěvy usne a první načtení trvá asi minutu. Před větším
  zveřejněním to s majitelem vyřeš (plán serveru), nikdy ne pravidelnými dotazy na probuzení. z repa: `render.yaml`
  `plan: free`; když je tam `starter`, bod smaž.]

## Je to připravené? (Simple, Lovable, Complete)

Dvě chyby z opačných konců: **věčné ladění v tichosti** (nikdo se o tom nedozví) a **„ještě jednu funkci“**
(termín se pořád posouvá). Uprostřed je verze, která:

- **dělá jednu věc** (Letsi: „levné letenky ze všech letišť v okolí i s cestou na letiště“),
- **lidé ji chtějí používat**, ne jen vydržet (když by ji nikomu nebylo líto ztratit, ještě není hotová),
- **je celá** pro tu jednu věc, bez zjevných děr.

Když neprojde, zmenši rozsah, ne ambice. Když už prochází a pořád se ladí, je čas pustit.

## Fáze

1. **Interní** – známí testují zdarma, opravují se velké chyby. (Letsi: hotovo.)
2. **Testovací verze** – veřejná adresa, nábor testerů, zpětná vazba přímo z aplikace. (Letsi: teď.)
   - Každému testerovi poděkuj a řekni, co se podle něj změnilo. Testeři, kteří vidí dopad, doporučují dál.
   - Ptej se konkrétně (co tě zdrželo, co jsi čekal jinak), ne „jak se ti to líbí“.
3. **Větší novinky** – rozumná funkce = malé spuštění (viz Co oznamovat).
4. **Letsi Plus** – až bude co prodávat: stránka Zdarma × Plus, konečná cena včetně daní, tlačítko „Objednávka zavazující
   k platbě“ (`CLAUDE.md`), podmínky a odstoupení od smlouvy. Do té doby jen „chystáme“, žádné sliby termínu.

## Kanály: vlastní, pronajaté, vypůjčené

Všechno má vést zpátky na **vlastní** kanál, protože jen ten Letsi nikdo nevezme.

- **Vlastní:** aplikace a web letsi.cz (obsahové stránky `/zeme`, `/kam-v-…`, `/letenky/…`), Co je nového
  v aplikaci, karta testera, sdílení cesty odkazem. **E-mailový seznam Letsi nemá a slibuje „bez e-mailů“.** Kdyby
  se to změnilo, je to změna slibu (nejdřív `product-marketing-cz`) a platí § 7 zák. č. 480/2004 Sb.: předchozí
  souhlas, zpráva zřetelně označená jako obchodní sdělení, uvedený odesílatel a platná adresa pro odhlášení
  ([zakonyprolidi.cz](https://www.zakonyprolidi.cz/cs/2004-480), ověřeno 4. 12. 2026).
- **Pronajaté:** Instagram, TikTok, Facebook (stránka a skupiny), Reddit – postupy ve `social-cz`. Vyber 1–2, kde
  cílová skupina opravdu je, a z každého příspěvku veď na letsi.cz.
- **Vypůjčené:** cizí publikum – české cestovatelské weby a blogy, podcasty, regionální média (tisková zpráva),
  tvůrci na sítích (`influencer-marketing-cz`). Weby s akčními letenkami jsou konkurence i možný doplněk („viděl
  jsem akci – kolik mě bude stát ode mě?“).
- **Product Hunt a podobné anglické katalogy:** pro české spotřebitele malý přínos [odhad]; jen když se jde ven.

## Co oznamovat a jak hlasitě

- **Velká novinka** (nová část aplikace): Co je nového, příspěvek a stories, zmínka testerům, případně tisková zpráva.
- **Střední** (vylepšení, nová data): Co je nového jednou větou, jeden příspěvek.
- **Drobnost a opravy:** žádné oznámení; ukáže se v práci aplikace.

**Co je nového** (`WHATS_NEW` v `public/js/app.js`, zvýšit `WN_ID`): jen u skutečně nové funkce, jedna věta „co
přibylo a kde to najdu“ (tón v `.agents/product-marketing.md`).

**Oznámení z hotových změn:** když máš přístup k repu, projdi sloučené PR (`git log` na `main` od posledního
oznámení), vyber, co se změnilo pro uživatele, a navrhni: řádek do Co je nového, příspěvek, seznam stránek, které
je potřeba upravit. Žádné číslo, které není v commitu nebo od majitele. Jen návrhy – zveřejňuje majitel.

## Kontrola před spuštěním webu nebo velké změny

**Obsah a odkazy**
- [ ] Žádné „doplníme“, testovací ceny ani zastaralé sliby (živé ceny, „Ověřit cenu“).
- [ ] Právní stránky `/soukromi` a `/podminky` odpovídají tomu, co aplikace dělá.
- [ ] Partnerské odkazy mají štítek „partnerský odkaz“; cena letenky je konečná včetně nevyhnutelných poplatků
      (nařízení EU 1008/2008, čl. 23), volitelné příplatky zvlášť.

**Měření a souhlas**
- [ ] Měření jen se souhlasem (zák. č. 127/2005 Sb., § 89 odst. 3 – souhlas pro vše kromě technicky nutného, od
      1. 1. 2022; [ÚOOÚ](https://uoou.gov.cz/media/seminare-uoou/prezentace/2024-06-12-p04-praxe-uoou-v-oblasti-cookies.pdf)).
      Letsi bez souhlasu z telefonu nic neposílá. [z repa]

**Vyhledávače**
- [ ] Ostrá stránka nemá `noindex` (u obsahových stránek vypínače `LIVE` a `TRASY_LIVE` v `server/lib/obsah.js`).
- [ ] `robots.txt` pouští, `sitemap.xml` má ostré adresy; mapa odeslaná do Google Search Console i Seznam Webmaster
      (`seo-cz`).
- [ ] Každá stránka má vlastní titulek, popis a jeden hlavní nadpis.

**Telefon a sdílení**
- [ ] Funguje na telefonu (~412 px, světlý režim), v Safari a v prohlížeči uvnitř Instagramu a Facebooku.
- [ ] Náhled odkazu (OG obrázek a titulek) sedí, když se adresa pošle v Messengeru nebo WhatsAppu.
- [ ] První načtení po spánku serveru ukáže „Probouzím se…“, ne chybu.

**Návrat zpět**
- [ ] Je známé, jak vrátit poslední nasazení (Render: předchozí deploy, nebo `git revert` a nové nasazení).

**Po spuštění (první dva týdny)**
- [ ] Search Console a Seznam Webmaster: chyby indexace a 404 denně první týden, pak týdně.
- [ ] Zpětná vazba testerů: co je naléhavé, co počká.
- [ ] Co se naučilo, navrhni jako řádek do Poznatků (`product-marketing-cz`).

## Den oznámení

- [ ] Co je nového v aplikaci (jen nová funkce).
- [ ] Příspěvek a stories podle `social-cz`; ceny jen s datem nalezení a dovětkem, že se mohou změnit.
- [ ] Příspěvky v komunitách jen tam, kde to pravidla dovolují, a vždy s tím, že jde o vlastní projekt (vystupovat
      jako nezávislý uživatel je klamavá praktika – zák. č. 634/1992 Sb., příloha č. 1 písm. v),
      [zakonyprolidi.cz](https://www.zakonyprolidi.cz/cs/1992-634)).
- [ ] Majitel má čas odpovídat na komentáře první hodiny.

## Po oznámení

- Odpověz všem, kdo reagovali; z otázek udělej podklady pro `content-strategy-cz`.
- Srovnávací stránky („Letsi a Google Flights“) jen pravdivé a ověřitelné: srovnávací reklama musí srovnávat
  podstatné a ověřitelné vlastnosti a nesmí konkurenta zlehčovat (§ 2980 občanského zákoníku, podle komentáře
  [epravo.cz](https://www.epravo.cz/top/clanky/kde-je-hranice-pripustnosti-srovnavaci-reklamy-100306.html)).
- Naplánuj další malé spuštění. Na rozjeté vlně se staví snáz než od nuly.

## Otázky k zadání

1. Co se spouští (testovací verze, velká funkce, drobnost, Plus)?
2. Kde dnes Letsi lidé nacházejí a kolik jich je (doplní majitel)?
3. Kdo odpovídá na komentáře a kdy má čas?
4. Je server připravený na nával (plán serveru)?

## Související skills

`social-cz` (příspěvky), `influencer-marketing-cz` (tvůrci), `seo-cz` (vyhledávače a AI), `referrals-cz`
(doporučování a sdílení), `content-strategy-cz` (obsahový plán), `product-marketing-cz` (kontext a poznatky).
