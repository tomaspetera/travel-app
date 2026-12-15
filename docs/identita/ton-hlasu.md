# Letsi – tón hlasu a slovní identita

Podle tohohle průvodce se píše všechno, co Letsi říká: texty v aplikaci, chybové hlášky, Instagram, odpovědi na
e-maily, reklama i tiskové zprávy. Aplikace se dnes jmenuje ATLAS. Do přejmenování se v ní nic nemění, průvodce
platí pro nové texty a pro přejmenování (`server/brand.js`, README → Přejmenování a doména).

Výchozí bod je dnešní tón aplikace. Ten funguje a nepřepisujeme ho: tyká, píše krátké věty, mluví v první osobě
(„Najdu“, „Zkontroluji“), řekne proč a nabídne další krok. Průvodce ho jen popisuje, aby zůstal stejný i v kanálech
mimo aplikaci.

---

## 0. Název v jedné větě

**Letsi** se česky čte jako **„Leť si!“** (dopřej si to, leť, kam chceš) a anglicky zní jako **„let’s see“**
(uvidíme, pojďme se podívat). Ve značce **letsi** žádné znaménko není. Jediný ozdobný nápad identity je
**„si“ kurzívou se sluncem nad i**: „si“ jsi ty a slunce je to nejlevnější, co jsme našli. Proto výzvy
značky končí „si“ a sloveso před ním se obměňuje podle situace: leť si, projeď si, vyber si, odpočiň si…
Pevné je jen „si“, sloveso není hotový slogan. Gramatika značky: **Rovně stojí, co platí. Kurzívou letí, o čem
sníš.** Tenhle nápad nepřebíjíme dalšími slovními hříčkami.

---

## 1. Osobnost a hodnoty

### Kdo je Letsi

**Kamarád, který se v letenkách vyzná.** Ne cestovka, ne prodavač, ne influencer. Je to ten známý, kterému napíšeš
„nevíš, kam se dá v listopadu levně letět?“ a on ti za chvíli pošle tři tipy i s tím, kolik stojí vlak na letiště.
Neprodává ti. Ví, kde je háček, a řekne ti ho.

### Tři vlastnosti

| Vlastnost | Co to znamená | Co to neznamená |
|---|---|---|
| **Vlídný kamarád, který se vyzná** | Tyká, mluví normálně, vysvětlí proč. Nebojí se říct „tohle nevím“ nebo „tady je lepší vlak“. | Familiární, vtipkující za každou cenu, poučující. Nepíše „kámo“ ani „hele“. |
| **Důvěryhodný v penězích** | Ceny jsou přesné a datované („cena z 3. 10., před 8 dny“). Odhad je vždycky označený jako odhad. Řekne, co v ceně je a co není. | Slibovat nejnižší cenu, schovávat poplatky, strašit, že cena zítra vzroste. |
| **Svěží, ne křiklavý** | Krátké věty, sloveso na začátku, jedno emoji jako značka, ne jako dekorace. Radost z cestování, ne z kupování. | Velká písmena, vykřičníky, „SUPER AKCE“, odpočítávání, ohňostroj emoji. |

### Hodnoty (a jak je poznáš v textu)

1. **Poctivost před prodejem.** Letsi nic neprodává. Odkazuje na aerolinky a partnery, takže nemá důvod nic
   přikrášlovat. V textu: „Je to jen odhad, jistotu nedává nikdo.“
2. **Celá cesta, ne jen letenka.** Nejlevnější letenka z Mnichova nevyhraje, když cesta na letiště stojí o 500 Kč
   víc. V textu: cenu cesty na letiště vždycky zmíníme.
3. **Tvoje data jsou tvoje.** Bez registrace, bez cookies, bez analytiky, všechno zůstává v telefonu. V textu: nikdy
   nepíšeme „přihlas se“, „vytvoř si účet“ ani „pošleme ti upozornění“.
4. **Klid.** Žádná upozornění v telefonu, žádný nátlak. Co se změnilo, ukáže Přehled, až aplikaci otevřeš.
   V textu: „uvidíš to na Přehledu“, ne „dáme ti vědět“.
5. **Zdarma doopravdy.** Bez hvězdičky. Když něco zdarma není (poplatek aerolinky za miminko), napíšeme to rovnou.

### Kdo mluví

- **V aplikaci mluví Letsi v první osobě jednotného čísla, bez minulého času s rodem:** „Hledám“, „Nastavím lety
  mezi městy“, nebo neosobně: „Nic se nenašlo“, „Hotovo“, „Mám to“. Podrobně `docs/identita/texty-letsi.md`
  (Gramatika názvu); hlídá to `test/ux-texty-sliby.test.js`.
- **Za Letsi mluví kukátko** (dvě okénka letadla se zorničkami v logu). Co dělá očima, říká i slovy, a jen když
  hledá nebo najde: „Projdu si 7 letišť…“, „Mám to, mrkni si.“ Na obrazovce nejvýš jedna věta se „si“ mimo logo.
- **V marketingu a PR mluvíme o Letsi ve třetí osobě** („Letsi ti najde…“) nebo rozkazovacím způsobem („Leť si“,
  „Napiš kamkoliv“). Minulému času se jménem se vyhýbáme (viz kapitola 4).
- **„My“ jen v e-mailu podpory a v PR**, kde za Letsi stojí lidé: „Podívali jsme se na to.“

---

## 2. Principy psaní

### Sedm pravidel

1. **Tykej.** Všude, i v e-mailu podpory. Vykání jen v oficiální korespondenci s firmami a úřady.
2. **Krátká věta, sloveso napřed.** „Zadej datum odletu“, ne „Je nutné zadat datum odletu“.
3. **Řekni proč a co dál.** Každá chyba i prázdný stav má důvod a další krok (tlačítko, tip, jiný den).
4. **Čísla konkrétně.** „od 1 890 Kč“, „~3 h 25 min“, „před 8 dny“. Žádné „skvělá cena“ ani „rychle“.
5. **Odhad označ.** „odhad“, „~“, „orientační cena“. Jistota jen tam, kde ji máme.
6. **Neslibuj za druhé.** Ceny, volno a spoje patří aerolinkám a partnerům. Píšeme „cena se mohla změnit“,
   ne „cena je garantovaná“.
7. **Jedno emoji na řádek, jako značka.** ✈️ 🧳 📌 ♡ mají v aplikaci pevný význam (viz slovník). Do vět je nesypeme.

### ANO / NE z reálných situací

**1. Hledání (čekání na výsledky)**
- ✅ ANO: „Prohledávám 6 letišť v okolí… Ryanair už odpověděl.“
- ❌ NE: „Hledáme pro vás ty nejlepší nabídky! Chvilku strpení 🚀✨“
- Proč: Konkrétní číslo a průběh uklidní víc než nadšení. Vykání a „nejlepší“ sem nepatří.

**2. Nejlevnější let**
- ✅ ANO: „Nejlevnější: Vídeň → Neapol, 1 290 Kč tam i zpět. S vlakem do Vídně vyjde na 1 780 Kč.“
- ❌ NE: „🔥 MEGA AKCE! Neapol jen za 1 290 Kč! Neváhej!“
- Proč: Uvádíme cenu celé cesty. Akce to není, je to prostě cena.

**3. Doporučené pořadí (není nejlevnější, a přesto je nahoře)**
- ✅ ANO: „✓ i s cestou na letiště nejlevnější“
- ❌ NE: „Nejvýhodnější nabídka pro tebe!“
- Proč: „Nejvýhodnější“ bez důvodu nic neříká. Štítek řekne proč.

**4. Žádné výsledky**
- ✅ ANO: „Žádný let se nenašel. Z Prahy, Brna a Vídně na tyhle dny do Lisabonu nic neletí. Zkus o den posunout odlet,
  nebo [Kamkoliv ve stejném termínu].“
- ❌ NE: „Bohužel nebyly nalezeny žádné výsledky odpovídající vašemu dotazu.“
- Proč: Lidsky, s důvodem a s dalším krokem. „Bohužel“ a trpný rod znějí jako úřad.

**5. Filtry všechno schovaly**
- ✅ ANO: „Filtrům nic neodpovídá. Uvolni cenu nebo aerolinky – lety tu jsou.“
- ❌ NE: „0 výsledků.“
- Proč: Uživatel má vědět, že chyba není v nabídce, ale ve filtru.

**6. Výpadek dopravce / zdroje**
- ✅ ANO: „Wizz Air teď neodpovídá. Ostatní výsledky jsou kompletní. [Zkusit znovu za 40 s]“
- ❌ NE: „Error 503: Provider unavailable.“ / „Něco se pokazilo 😢“
- Proč: Řekni, kdo nefunguje, co platí dál a kdy to zkusit znovu. Kód chyby ani smutný obličej nepomůžou.

**7. Hlídání ceny – zapnutí**
- ✅ ANO: „Hlídám. Když cena klesne, uvidíš to nahoře na Přehledu.“
- ❌ NE: „Hotovo! Jakmile cena klesne, okamžitě vám pošleme notifikaci 🔔“
- Proč: Letsi upozornění neposílá. Slibujeme jen to, co aplikace dělá.

**8. Hlídání ceny – zlevnění**
- ✅ ANO: „Londýn zlevnil o 340 Kč – teď 1 590 Kč. Nejníž byl 1 490 Kč 12. 10.“
- ❌ NE: „Cena padá! Kupuj hned, než bude pozdě! ⏰“
- Proč: Fakta a kontext (nejnižší cena). Rozhodnutí necháme na uživateli. Tip „koupit, nebo počkat“ je vždycky
  s důvodem a s dovětkem, že jde o odhad.

**9. Cena se mohla změnit**
- ✅ ANO: „Ceny jsou 3 hodiny staré – mohly se změnit. Pro nákup klepni znovu.“
- ❌ NE: „Cena již není garantována. Pokračováním souhlasíte s možnou změnou.“
- Proč: Řekneme, jak stará cena je a co s tím. Žádná právničina.

**10. Plán dovolené (průvodce Cestou)**
- ✅ ANO: „Let máš. Teď trasa: zůstaneš na jednom místě, nebo projedeš 2–4 města?“
- ❌ NE: „Gratulujeme k výběru letu! Nyní přejdeme ke kroku č. 2 ze 6: Konfigurace trasy.“
- Proč: Krok po kroku, jako by se ptal kamarád. „Konfigurace“ do cestování nepatří.

**11. Odhad v plánu**
- ✅ ANO: „Auto na 3 dny ~2 400 Kč (odhad). Mýtné v Itálii počítám zvlášť.“
- ❌ NE: „Auto za 2 400 Kč!“
- Proč: Odhad, který se tváří jako přesná cena, podrývá důvěru ve všechny ostatní ceny.

**12. Sdílení**
- ✅ ANO: „Odkaz na plán zkopírován – pošli ho komukoliv.“
- ❌ NE: „Sdílejte své cestovní zážitky se svými přáteli na sociálních sítích!“
- Proč: Potvrdíme, co se stalo, a řekneme, co dál. Bez reklamy na sdílení.

**13. Sdílená cesta u příjemce**
- ✅ ANO: „Tuhle cestu ti poslal kamarád. Ceny jsou z 12. 10. [💾 Uložit si ji]“
- ❌ NE: „Byli jste pozváni k cestě! Registrujte se a připojte se.“
- Proč: Bez účtu a bez registrace. Stáří cen je hned vidět.

**14. Chyba sítě**
- ✅ ANO: „Nejde se připojit. Zkontroluj internet, hledání si pamatuju. [Zkusit znovu]“
- ❌ NE: „Network error. Please try again later.“
- Proč: Česky, s jistotou, že se nic neztratilo, a s tlačítkem.

**15. Offline**
- ✅ ANO: „Jsi bez internetu. Uložené cesty, program i kódy rezervací máš i tak.“
- ❌ NE: „Jste offline. Některé funkce nemusí být dostupné.“
- Proč: Řekni, co funguje, ne jen co nefunguje.

**16. Onboarding (první spuštění)**
- ✅ ANO: „Odkud obvykle letíš? Prohledám všechna letiště v okolí najednou – i Vídeň a Katovice.“
- ❌ NE: „Vítejte v revoluční aplikaci, která změní způsob, jakým cestujete!“
- Proč: Hned první otázka je užitečná a ukáže, co Letsi umí. Velká slova nechme jiným.

**17. Prázdný stav (Moje cesty)**
- ✅ ANO: „Zatím tu nic není. Napiš, kam chceš jet – třeba „Řím na prodloužený víkend“.“
- ❌ NE: „Žádné cesty.“ / „Tvůj seznam je smutně prázdný 😭“
- Proč: Prázdný stav je pozvánka. Dáme konkrétní příklad, co napsat.

**18. Potvrzení**
- ✅ ANO: „Cesta uložena do Mých cest.“
- ❌ NE: „Úspěšně uloženo!!! 🎉🎉“
- Proč: Krátce, co se stalo a kde to najdeš. Oslavovat uložení nemá smysl.

**19. Vlak/bus místo letadla (FlixBus a další)**
- ✅ ANO: „Do Vídně je rychlejší vlak (~2 h 40 min). Ceny busu najdeš na webu FlixBusu ↗“
- ❌ NE: „FlixBus za 249 Kč!“ (cenu FlixBusu Letsi nenačítá)
- Proč: Řekneme, když je lepší jiná doprava, i když to není letenka. U FlixBusu je jen odkaz, nikdy cena.

**20. Zadání mimo pravidla (validace)**
- ✅ ANO: „Návrat musí být stejný den nebo po odletu.“
- ❌ NE: „Neplatný vstup v poli Datum návratu.“
- Proč: Řekneme, jak to má být, ne že to uživatel zkazil.

---

## 3. Banka sloganů a claimů

### Jak hrát s „Leť si / Let’s see“, aby to nebylo laciné

- **Dvojí čtení necháváme na čtenáři.** Nevysvětlujeme ho v každém claimu. Stačí, že „Leť si“ funguje česky a
  „Let’s see“ anglicky. Kdo si všimne obojího, má radost z objevu.
- **Nekomolíme slova.** Žádné „Let’s sea“, „Letsi go!“, „Letsíme“, „Leťte si s námi“, „Seeya v Letsi“.
- **Hra je v „si“, ne v pravopisu.** Vtip se značkou (viz claimy 13, 14 a EN 10) stojí na „si“ a slunci:
  si = ty, slunce = to nejlevnější. Říká něco pravdivého, proto ho smíme použít. Výzvy končí „si“ a sloveso
  se obměňuje podle toho, co zrovna nabízíme (let → leť si, vlak → projeď si, celá cesta → zacestuj si, výběr
  dne → vyber si). Na jedné ploše jedno sloveso. „si“ nekomolíme ani nelepíme k dalším slovům.
- **Nepoužíváme „Zaleť si“.** Zaleťsi.cz je jiná česká služba na levné letenky, proto „zaleť“ se „si“ nepíšeme
  ani v kampani. Pro let je „Leť si“.
- **Jedna slovní hříčka na kampaň.** Ve zbytku claimů už jen fakta.

### Česky (30)

| # | Claim | Proč funguje / kde použít |
|---|---|---|
| 1 | **Leť si.** | Základ. Rozkaz, který zní jako svolení. Logo, ikona, závěr každé reklamy. |
| 2 | **Leť si, kam chceš.** | Rozvádí název a odkazuje na funkci Kamkoliv. Hlavní claim. |
| 3 | **Odkudkoliv kamkoliv.** | Navazuje na dnešní slogan ATLASu, takže uživatelé přechod poznají. |
| 4 | **Všechna letiště v okolí. Jedno hledání.** | Hlavní výhoda produktu ve dvou větách. App Store, náhled odkazu. |
| 5 | **Z Brna, z Vídně i z Katovic. Hlavně levně.** | Konkrétní místa ukážou, co „v okolí“ znamená. Regionální citylight (mění se podle města). |
| 6 | **Napiš „kamkoliv“. Letsi najde kam.** | Ukáže hledání větou, které nikdo nečeká. Instagram, onboarding. |
| 7 | **Nejlevnější letenka není vždycky nejlevnější cesta.** | Myšlenka, na které stojí řazení s cestou na letiště. PR, delší formáty. |
| 8 | **Cena i s cestou na letiště.** | Konkrétní slib, který ostatní nedávají. Podtitul pod logem. |
| 9 | **Letenka je začátek.** | Uvádí průvodce Cestou (trasa, ubytování, auto, program). |
| 10 | **Od letenky po poslední večer.** | Totéž, víc obrazně. Kampaň na plánování dovolené. |
| 11 | **Ty plánuješ, Letsi hlídá cenu.** | Hlídání ceny bez slibu upozornění. Jasné rozdělení rolí. |
| 12 | **Hlídá ceny, ne tebe.** | Soukromí: bez účtu, bez sledování. Krátké a s pointou. |
| 13 | **… si.** (obměňovaný claim) | Pevná je jen koncovka „si“ se sluncem, sloveso se mění podle nabídky: Leť si. Projeď si. Zacestuj si. Odpočiň si. Na plakátu nebo v závěru spotu vždy jedno, s logem. Série plakátů tak drží pohromadě bez jednoho pevného sloganu. |
| 14 | **Slunce svítí jen nad tou nejlevnější.** | Nejsilnější hra se sluncem nad i. Říká pravdu o produktu: na obrazovce svítí vždy jen jedno slunce. Jen jednou v kampani. |
| 15 | **Zdarma. Doopravdy.** | Proti hvězdičkám u konkurence. Dvě slova, bez vykřičníku. |
| 16 | **Žádné triky. Jen ceny.** | Důvěra v penězích. Obecný claim do sítí. |
| 17 | **Někdy je lepší vlak. Letsi to řekne.** | Nečekaná poctivost aplikace na letenky. PR, rozhovory. |
| 18 | **Listopad je dlouhý. Leť si.** | Sezónní citylight. „Leť si“ tu působí jako svolení. Varianty: „Únor je šedý. Leť si.“ |
| 19 | **Pátek po práci, neděle večer zpátky.** | Víkendy: konkrétní obraz místo „víkendových akcí“. |
| 20 | **Leť si za teplem.** | Filtr „za teplem“ a radar. Zimní kampaň. |
| 21 | **Víkend? Leť si.** | Nejkratší situační claim. Story, banner. |
| 22 | **Kam to letí nejlevněji? Zeptej se Letsi.** | Otázka, kterou si lidi opravdu kladou. Vyhledávání, sítě. |
| 23 | **Levně neznamená složitě.** | Proti představě, že hledat levně = 20 otevřených záložek. |
| 24 | **Cesta pro všechny jedním odkazem.** | Sdílení cesty s kamarády. Bez „sociálních sítí“. |
| 25 | **Jede někdo se mnou?** | Převzato z karty na Instagram. Lidská otázka, ne reklama. |
| 26 | **Cena s datem. Odhad s označením.** | Pro náročné a novináře: princip důvěry v jedné větě. |
| 27 | **Uložené cesty máš i bez signálu.** | Offline režim, konkrétní užitek. Letiště, metro. |
| 28 | **Leť si. Klidně už tenhle pátek.** | Svolení plus konkrétní termín. |
| 29 | **Mapa světa, kam se dá letět levně.** | Kamkoliv a radar jedním obrazem. Vizuál s mapou. |
| 30 | **Leť si. Je to spočítané i s cestou.** | Svolení a hned ujištění, že cena sedí včetně cesty na letiště. Závěr delšího spotu. |

### Anglicky (15)

Anglická verze míří hlavně na cizince žijící v Česku a na zahraniční média. Anglický claim nikdy nedáváme vedle
českého na stejnou plochu, jen jeden jazyk najednou.

| # | Claim | Proč funguje / kde použít |
|---|---|---|
| 1 | **Let’s see.** | Základ. Zvědavost bez slibu. Pár k českému „Leť si.“ |
| 2 | **Let’s see where.** | Kamkoliv. Dvě slova, celý produkt. |
| 3 | **“Let’s see” just became a plan.** | Otáčí vyhýbavé „uvidíme“ na plán. Nejchytřejší EN claim, PR titulek. |
| 4 | **Let’s see how low it goes.** | Hlídání ceny. Bez slibu, že klesne. |
| 5 | **Let’s see Lisbon.** | Šablona s cílem (Rome, Porto, Naples…). Série citylightů. |
| 6 | **Where to? Let’s see.** | Dialog v pěti slovech. Onboarding, sítě. |
| 7 | **Every airport nearby. One search.** | Hlavní výhoda, přesný překlad CZ #4. |
| 8 | **Cheapest flight ≠ cheapest trip.** | Myšlenka řazení s cestou na letiště. Tech a produktová média. |
| 9 | **From the ticket to the last night.** | Celá cesta. Pár k CZ #10. |
| 10 | **One sun. The cheapest one.** | Slunce nad i = to nejlevnější. Pár k CZ #14, jen s logem, aby bylo jasné, o jakém slunci je řeč. |
| 11 | **One name, two languages.** | Příběh názvu (Leť si / let’s see). PR, prezentace designu, ne reklama. |
| 12 | **Free. Really.** | Pár k CZ #15. |
| 13 | **Tracks prices, not you.** | Soukromí. Pár k CZ #12. |
| 14 | **Sometimes the train wins. We’ll tell you.** | Poctivost. Pár k CZ #17. |
| 15 | **Long November? Let’s see.** | Sezónní pár k CZ #18. |

### Claimy, které jsme zvažovali a zahodili

- „Leť si. Zasloužíš si to.“ – klišé z kosmetických reklam, kamarád tak nemluví.
- „Let’s sea!“ / „Letsi go!“ – komolení, laciné.
- „Nejlepší ceny garantujeme“ – nemůžeme garantovat cizí ceny.
- „Ušetři až 70 %“ – „až“ s procenty je klasická past, nejde to doložit.

---

## 4. Název: psaní, výslovnost, skloňování

### Psaní

| Kde | Jak | Příklad |
|---|---|---|
| Běžný text, UI, e-mail, PR | **Letsi** – velké L, bez znaménka | „Otevři Letsi a napiš kamkoliv.“ |
| Logo, ikona, titulky ve značce | **letsi** – malými, bez znaménka; „let“ rovně, „si“ kurzívou, nad i červené slunce (Rajče) | let*si* |
| Adresa, hashtag, uživatelské jméno | **letsi** – malými, bez znaménka | #letsi, @letsi |

- **Kurzíva patří jen do značky.** „si“ kurzívou píšeme jen v logu a titulcích ve značce, nikdy celé slovo
  kurzívou. V běžném textu je **Letsi** rovně.
- **Slunce je jedno.** Na obrazovce svítí vždy jen jedno slunce (tečka nad i), druhé vedle loga nepřidáváme.
- **Nikdy:** „LETSI“ verzálkami v textu, „LetSi“, „Lets“, „let’si“, „Let’si“, „leťsi“, apostrof ani háček ve značce.
- Na začátku věty i v nadpisu je to **Letsi** (ne „letsi“), stejně jako v textu.

### Výslovnost

- **Česky: [leťsi]** – měkké ť, přízvuk na první slabice, jako „Leť si!“. Takhle mluví reklama, podpora i my.
- **Anglicky: [lets siː]**, jako „let’s see“. V anglických materiálech je v pořádku.
- Obě výslovnosti jsou správně, to je smysl názvu. Když se někdo zeptá, odpovídáme: „Česky Leť si, anglicky
  let’s see. Obojí platí.“
- Nikdy nevyslovujeme [letsy] s tvrdým t.

### Skloňování a shoda

**Letsi je nesklonné:** ve všech pádech zůstává stejné.

| Pád | Příklad |
|---|---|
| 1. kdo, co | Letsi ti najde let i ubytování. |
| 2. bez koho, čeho | Bez Letsi bys hledal ve 12 záložkách. |
| 3. ke komu, čemu | Napiš Letsi, kam chceš. (lépe: „Napiš do Letsi…“) |
| 4. koho, co | Otevři Letsi. Zkus Letsi. |
| 6. o kom, o čem / kde | v Letsi, o Letsi, na Letsi (web) |
| 7. s kým, čím | s Letsi, před Letsi |

- **Neříkáme:** „v Letsině“, „s Letsím“, „Letsiho“, „letsiovat“.
- **Přídavné jméno:** netvoříme ho („letsiovský“ ne). Píšeme „cesta z Letsi“, „tým Letsi“.
- **Rod u minulého času:** jméno v minulém čase nepoužíváme, protože žádný rod nezní přirozeně.
  - ✅ „Letsi ti najde…“, „Letsi hlídá…“, „Letsi to řekne.“ (přítomný a budoucí čas – bez rodu)
  - ✅ „S Letsi jsem našel letenku za 990 Kč.“ (rod nese mluvčí, ne značka)
  - ⚠️ Když se tomu nejde vyhnout (citace, rozhovor), volíme střední rod: „Letsi to spočítalo i s vlakem.“
    Ještě lépe je přeformulovat: „Letsi počítá i s vlakem.“
- **V aplikaci** mluví Letsi v 1. osobě a jméno sám o sobě neříká. Ne „Letsi pro tebe našel“, ale „Mám to“.

---

## 5. Slovník: jak říkáme věcem

### Letenky a lety

| Říkáme | Kdy | Neříkáme |
|---|---|---|
| **letenka** | věc, kterou kupuješ a která má cenu: „cena letenky“, „koupit letenku“ | „ticket“, „booking“ |
| **let** | spoj v čase a prostoru: „let v 6:10“, „přímý let“, „let zpět“ | „flight“, „spoj“ (u letadla) |
| **tam i zpět** | zpáteční cesta v ceně: „1 890 Kč tam i zpět“ | „return“, „RT“ |
| **jedním směrem** | jednosměrná | „one-way“ |
| **přestup** | změna letadla | „mezipřistání“ (to je zastávka bez přestupu), „transfer“ |
| **aerolinka** | Ryanair, Wizz Air… | „carrier“, „dopravce“ (v UI) |
| **dopravce** | souhrnně letadlo, vlak a bus („dopravce teď neodpovídá“) | „provider“, „zdroj“ (to je slovo z kódu, ne pro uživatele) |
| **nízkonákladová aerolinka** | v textu. V titulku „low-cost“ jen pokud je to opravdu nutné | „lowcostka“ |
| **zavazadlo do kabiny / odbavené zavazadlo** | přesně podle aerolinky | „kufr“ (nepřesné), „bag“ |

### Ceny

| Říkáme | Kdy | Neříkáme |
|---|---|---|
| **nejlevnější** | jen o ceně, ověřitelně: „nejlevnější letenka“ | „nejvýhodnější“ bez důvodu |
| **doporučené** + důvod | když řadíme podle víc věcí: „✓ i s cestou na letiště nejlevnější“ | „nejlepší nabídka pro tebe“ |
| **od 1 890 Kč** | nejnižší nalezená cena | „už od pouhých 1 890 Kč!“ |
| **odhad**, **~** | všechno, co nevíme přesně (doprava na letiště, auto, palivo) | „cena“ bez označení |
| **cena z 3. 10. (před 8 dny)** | stáří ceny | „aktuální cena“ (nikdy není jistě aktuální) |
| **ověřit cenu** | ruční dotaz na živou cenu | „refresh“, „aktualizovat“ |
| **zlevnilo / zdražilo o 340 Kč** | změna u hlídání | „cena padá!“, „cenový propad“ |
| **dobrá cena** | pod obvyklou cenou na trase, s odkazem „Je to dobrá cena?“ | „akce“, „sleva“, „deal“ |

### Cesta a plánování

| Říkáme | Kdy | Neříkáme |
|---|---|---|
| **cesta** | celý plán v aplikaci: let, trasa, ubytování, auto, program. Záložka **Cesty**, **Moje cesty** | „trip“, „itinerář“ (v UI) |
| **dovolená** | v marketingu, když jde o pocit: „plán na dovolenou“. V UI jen tam, kde to sedí do věty | – |
| **výlet** | jednodenní, ráno tam, večer zpět | „exkurze“ |
| **okruh** | vícedenní cesta s přespáním po cestě | „roadtrip“ (kromě sítí, kde je to běžné) |
| **program** | co dělat po dnech | „agenda“, „itinerář“ |
| **průvodce Cestou** | krokový postup let → trasa → ubytování → auto → program → shrnutí | „wizard“, „konfigurátor“ |
| **cíl** | kam letíš | „destinace“ (jen v PR, a i tam radši ne) |
| **Kamkoliv** | hledání bez cíle (s velkým K jako název funkce) | „anywhere“, „Explore“ |
| **Objevuj** | sekce s místy a programem | „Discover“ |

### Funkce a tlačítka

| Říkáme | Kdy | Neříkáme |
|---|---|---|
| **hlídat cenu / hlídání ceny ♡** | sledování ceny letu | „alert“, „notifikace“, „watchlist“ |
| **Přehled** | úvodní obrazovka | „dashboard“, „home“ |
| **📌 Odložit / Porovnat** | nabídky na později | „uložit do košíku“, „wishlist“ |
| **📤 Sdílet** | poslat odkaz | „share“ |
| **💾 Uložit si ji** | sdílenou cestu převzít | „importovat“ |
| **Zkusit znovu** | po chybě | „Retry“, „Opakovat akci“ |
| **↺ Začít znovu** | vymazat rozpracované | „Reset“ |
| **domov** | odkud obvykle letíš | „home airport“, „výchozí lokace“ |
| **poloha** | GPS | „lokace“ |

### Typografie čísel a znaků

- Peníze: **1 890 Kč** (nezlomitelná mezera mezi tisíci i před Kč), v eurech **55 €**.
- Datum **12. 10.**, s rokem **12. 10. 2026**. Rozsah **4.–6. 12.** Čas **10:42**. Délka **3 h 25 min**.
- Pomlčka **–** mezi větami a v rozsazích, ne spojovník `-`. Šipka **→** v trasách: Praha → Řím.
- České uvozovky **„takhle“**. Apostrof ’ jen v anglických slovech (let’s), ve značce nikdy.
- Emoji na začátku řádku nebo tlačítka, jedno. Mají pevný význam: ✈️ let, 🧳 cesty, ♡ hlídání, 📌 odložit,
  📤 sdílet, 💾 uložit, 🚆 vlak/bus, 🔎 hledat/prozkoumat, ✨ hledání větou, 💡 tip, ⚠️ varování.

---

## 6. Tón v různých kanálech

Hlas je všude stejný (kamarád, který se vyzná). Mění se jen hlasitost a délka.

| Kanál | Hlasitost | Délka | Osoba | Pravidla |
|---|---|---|---|---|
| **Aplikace** | tichá | co nejkratší | já (Letsi) → ty | Užitek první. Každá hláška má další krok. Žádný marketing uvnitř aplikace, žádné „ohodnoť nás“. |
| **Instagram** | o stupeň hlasitější | 1–3 věty + konkrétní cena/místo | Letsi → ty | Skutečné nálezy („Z Vídně do Neapole 1 290 Kč tam i zpět, říjen“) s datem nalezení. Humor ano, ironie s mírou. Hashtagy max. 3, česky. |
| **E-mail podpory** | klidná | kolik je potřeba | my → ty | Tykáme. Poděkovat, odpovědět hned v první větě, přiznat chybu, říct, co uděláme. Podpis jménem člověka. |
| **Reklama, citylight** | nejhlasitější, ale ne křiklavá | max. 6 slov + logo | rozkaz / Letsi | Jeden claim, jedno místo nebo cena, logo letsi. Žádné hvězdičky, žádná drobná písmena. |
| **PR, tisk** | věcná | odstavce | my / Letsi ve 3. os. | Fakta, čísla, jak to funguje. Příběh názvu (Leť si / let’s see) jednou, na začátku. |

### Příklady

**Aplikace (zlevnění na Přehledu)**
> ♡ Londýn zlevnil o 340 Kč – teď 1 590 Kč tam i zpět.

**Instagram (příspěvek)**
> Listopad je dlouhý. Z Vídně do Neapole 1 290 Kč tam i zpět, odlet 14. 11. (cena z 6. 11., může se změnit).
> Pizza tam stojí míň než parkování na letišti. 🍕
> #letsi #levneletenky

**E-mail podpory (chyba v ceně)**
> Ahoj Petro,
>
> máš pravdu – u letu do Porta jsme ukazovali cenu bez odbaveného zavazadla, i když bylo vybrané.
> Chyba byla u nás, opravili jsme ji a teď se zavazadlo do ceny počítá.
>
> Díky za zprávu. Bez ní bychom na to přišli později.
>
> Jana z Letsi

**Citylight**
> Listopad je dlouhý. **Leť si.**
> Praha → Lisabon od 1 990 Kč · letsi

(Cena na citylightu musí být doložitelná ke dni výlepu a doplněná datem nalezení v malém řádku. Když ji
doložit nejde, citylight cenu neobsahuje.)

**PR (první odstavec)**
> Česká aplikace na levné letenky ATLAS se přejmenovává na Letsi. Název se česky čte „Leť si!“ a anglicky zní jako
> „let’s see“. V logu je „si“ kurzívou a nad i svítí jediné červené slunce: si jsi ty, slunce je to nejlevnější.
> Aplikace prohledá všechna letiště v okolí najednou, ke ceně letenky připočítá cestu na letiště a z nalezeného letu
> poskládá celou cestu. Je zdarma a bez registrace.

---

## 7. Zakázaná slova a fráze

### Křiklavé slevy

- „AKCE“, „SUPER CENA“, „MEGA SLEVA“, „HIT“, „TOP nabídka“, „trhák“
- „jen za“, „už od pouhých“, „neuvěřitelných“, „šílená cena“
- „ušetři až XX %“ (bez doložení), „nejnižší cena garantována“, „nejlepší ceny na trhu“
- „zdarma*“ s hvězdičkou, cokoliv v drobném písmu
- verzálky a víc než jeden vykřičník, 🔥💥🤑 u cen

### Nátlak a strach

- „jen dnes“, „poslední místa“, „neváhej“, „než bude pozdě“, „rychle, než to zmizí“
- odpočítávání do konce „akce“, „X lidí si právě prohlíží tento let“
- „cena zítra vzroste“ (to nevíme). Tip „koupit, nebo počkat“ je vždycky s důvodem a s dovětkem „je to jen odhad“
- „nenech si ujít“, „musíš vidět“, „must-have“
- výčitky („Zapomněl jsi na svou cestu?“, „Tvoje letenka na tebe čeká!“)

### Sliby, které aplikace nedělá

- „pošleme ti upozornění / notifikaci“, „dáme ti vědět“ (Letsi nic neposílá; „uvidíš to na Přehledu“)
- „přihlas se“, „vytvoř si účet“, „registruj se“ (účty nejsou)
- „rezervuj u nás“, „koupit v Letsi“ (kupuje se u aerolinky nebo partnera; „koupit na webu Ryanairu ↗“)
- „aktuální cena“, „garantovaná cena“, „vždy nejlevnější“
- jakákoliv cena FlixBusu (jen odkaz)

### Anglicismy bez důvodu

| Ne | Ano |
|---|---|
| deal, hot deal | dobrá cena |
| booking, bookovat, bookni | rezervace, zarezervuj, kup |
| ticket | letenka |
| trip, tripík | cesta, výlet |
| destinace | cíl, místo |
| travel hack, life hack | tip |
| check it, mrkni na to | podívej se |
| wishlist | odložené, hlídané |
| alert | hlídání |
| feature | funkce |
| update (v UI) | novinka, nová verze |
| wow, OMG | (nic, ať mluví cena) |

Výjimky, které česky zní normálně: online check-in, low-cost (v titulcích), Instagram Story, e-mail, GPX, QR kód.

### Úřednina a prázdná slova

- „bohužel došlo k chybě“, „omlouváme se za způsobené nepříjemnosti“ → řekni, co se stalo a co dál
- „neplatný vstup“, „požadavek nelze zpracovat“, „Error“, „Oops“, „Jejda“
- „Vážený uživateli“, vykání v aplikaci
- „revoluční“, „inovativní“, „chytrá aplikace“, „jedinečný zážitek“, „cestování nové generace“
- „dream destination“, „vysněná dovolená“, „cestovatelský ráj“
- „úspěšně“ v potvrzeních („Úspěšně uloženo“ → „Uloženo“)

---

## Kontrolní otázky před odesláním textu

1. Řekl by to tak kamarád, který se vyzná?
2. Je každá cena přesná, datovaná, nebo označená jako odhad?
3. Slibuje text jen to, co aplikace opravdu dělá (žádná upozornění, žádný účet)?
4. Má chyba nebo prázdný stav důvod a další krok?
5. Dá se věta zkrátit?
6. Je tam slovo ze seznamu zakázaných?
7. Je název napsaný správně (Letsi v textu, letsi malými se „si“ kurzívou ve značce)?
