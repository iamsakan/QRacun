# QRačun: funkcionalna specifikacija

| | |
|---|---|
| **Člani** | Tilen Kristan, Anel Šakanović |
| **Repozitorij** | https://github.com/iamsakan/QRacun |
| **Platforma in orodja** | Aplikacija: Android in iOS, React Native (Expo SDK 58), JavaScript, lokalna baza SQLite (expo-sqlite). Strežnik: Node.js, Express, PostgreSQL; gostovanje Render (strežnik) in Neon (baza) |
| **Različica dokumenta** | 0.3, 2. 12. 2026 |

---

## 1. Uvod

### 1.1 Namen

QRačun je mobilna aplikacija, s katero samostojni podjetnik (s.p.) na telefonu sestavi račun in ga stranki pošlje kot PDF s kodo UPN QR. Stranka kodo skenira v mobilni banki, zato ji IBAN-a, zneska in sklica ni treba prepisovati. Podjetnik v aplikaciji vidi, kateri računi so odprti, plačani in zapadli, in za zapadle pripravi opomin. Po neobvezni prijavi se podatki prek strežnika sinhronizirajo med napravami, zato jih podjetnik ne izgubi z izgubo telefona.

### 1.2 Uporabniki

| Vloga | Opis |
|---|---|
| Podjetnik (s.p.) | Edini uporabnik aplikacije. Izdaja račune strankam, jih pošilja kot PDF in spremlja, ali so plačani. Aplikacijo lahko uporablja na več napravah (npr. telefon in tablica). |
| Stranka | Aplikacije ne uporablja. Prejme PDF računa in ga plača s skeniranjem kode UPN QR v svoji mobilni banki. |

### 1.3 Obseg

**Aplikacija omogoča:**

- vnos podatkov s.p. (naziv, naslov, davčna številka, IBAN, status zavezanca za DDV, privzeti rok plačila),
- vodenje seznama strank,
- izdajo računa z več postavkami ter urejanje, podvajanje in brisanje računov,
- izdelavo PDF računa s kodo UPN QR, pošiljanje prek sistemskega okna za deljenje in tiskanje,
- spremljanje stanja računov (odprt, plačan, zapadel) in pripravo besedila opomina,
- letno statistiko izdanih in plačanih zneskov,
- izvoz in uvoz varnostne kopije (JSON) ter izvoz seznama računov (CSV),
- neobvezno registracijo in prijavo ter sinhronizacijo podatkov med napravami prek strežnika; brez prijave aplikacija deluje samo lokalno.

**Izven obsega** (v tej različici aplikacija tega ne dela):

- samodejno preverjanje plačil pri banki: plačilo podjetnik označi ročno,
- obnovitev pozabljenega gesla in sprememba e-pošte uporabnika,
- sočasno izdajanje računov na dveh napravah brez povezave: računa lahko dobita isto številko (8.6.3),
- skupni dostop več uporabnikov do istih podatkov (npr. računovodja),
- davčno potrjevanje računov pri FURS: aplikacija je namenjena plačilom z nakazilom na transakcijski račun,
- e-računi v obliki eSLOG,
- dobropisi, avansni računi in ponudbe,
- druge valute kot EUR in drugi jeziki kot slovenščina.

### 1.4 Slovar pojmov

| Pojem | Pomen v tej aplikaciji |
|---|---|
| s.p. | Samostojni podjetnik, izdajatelj računa. Njegovi podatki so v Nastavitvah. |
| UPN QR | Univerzalni plačilni nalog s kodo QR. Koda vsebuje vse podatke za plačilo, ki jih mobilna banka prebere. |
| Sklic | Referenca prejemnika na plačilnem nalogu. V aplikaciji je to `SI00` + številka računa, npr. `SI00 2026-004`. |
| Postavka | Vrstica računa: opis, količina, enota in cena na enoto brez DDV. |
| Odprt, Zapadel, Plačan | Stanja računa, opisana v razdelku 8.5. |
| Zavezanec za DDV | Če s.p. ni zavezanec, je DDV 0 in na računu je izpisana klavzula po 1. odstavku 94. člena ZDDV-1. |
| Opomin | Besedilo za zapadel račun, ki ga podjetnik pošlje stranki. |
| Varnostna kopija | Datoteka JSON z vsemi podatki aplikacije (podatki s.p., stranke, računi). |
| Sinhronizacija | Izmenjava sprememb med aplikacijo in strežnikom: aplikacija pošlje svoje spremembe in prejme spremembe z drugih naprav (8.6.5). |
| Žeton (JWT) | Niz, ki ga strežnik vrne ob prijavi in s katerim aplikacija dokazuje, kdo je uporabnik. Velja 30 dni. |
| Cursor | Največja številka spremembe na strežniku, ki jo naprava že ima. Ob naslednji sinhronizaciji zahteva samo novejše spremembe. |

---

## 2. Funkcionalne zahteve

**Prioritete (MoSCoW):** **Must**: brez tega aplikacija nima smisla, mora delovati na zagovoru. **Should**: pomembno, naredite, če je le mogoče. **Could**: dobrodošlo, če ostane čas. **Won't**: zavestno izpuščeno.

### US-01: Podatki s.p.

**Kot** podjetnik **želim** enkrat vpisati podatke svojega s.p., **da** se samodejno izpišejo na vsakem računu in v kodi UPN QR.

**Prioriteta:** Must

```gherkin
Scenario: Shranjevanje veljavnih podatkov
  Given odprt je zaslon Nastavitve
  When vpišem naziv »Janez Novak s.p.«, naslov, pošto in kraj, davčno številko in IBAN »SI56 1910 0000 0123 438« ter tapnem »Shrani nastavitve«
  Then se izpiše »Nastavitve shranjene.«
  And po ponovnem zagonu aplikacije so podatki še vedno izpolnjeni

Scenario: Neveljaven IBAN
  Given odprt je zaslon Nastavitve
  When vpišem IBAN »SI56 0123 4567 8901 234« in tapnem »Shrani nastavitve«
  Then se pod poljem IBAN izpiše »IBAN ni veljaven slovenski IBAN.«
  And podatki se ne shranijo

Scenario: Manjka obvezen podatek
  Given odprt je zaslon Nastavitve in polje Davčna številka je prazno
  When tapnem »Shrani nastavitve«
  Then se pod poljem izpiše »Obvezen podatek«
  And podatki se ne shranijo
```

### US-02: Vodenje strank

**Kot** podjetnik **želim** imeti seznam strank z naslovi, **da** jih pri novem računu samo izberem in jih ne vpisujem znova.

**Prioriteta:** Must

```gherkin
Scenario: Dodajanje stranke
  Given odprt je zaslon Stranke
  When tapnem »Nova stranka«, vpišem ime »Pekarna Klas d.o.o.«, ulico »Celovška cesta 12« in kraj »1000 Ljubljana« ter tapnem »Shrani stranko«
  Then je »Pekarna Klas d.o.o.« na seznamu strank, urejenem po imenu

Scenario: Prazno obvezno polje
  Given odprt je obrazec Nova stranka
  When pustim polje »Ulica in hišna številka« prazno in tapnem »Shrani stranko«
  Then se pod poljem izpiše »Obvezen podatek«
  And stranka se ne shrani

Scenario: Brisanje stranke, ki ima račune
  Given stranka »Pekarna Klas d.o.o.« ima vsaj en račun
  When na obrazcu Uredi stranko tapnem »Izbriši stranko« in potrdim »Izbriši«
  Then se izpiše »Stranka ima račune, zato je ni mogoče izbrisati.«
  And stranka ostane na seznamu
```

### US-03: Izdaja računa

**Kot** podjetnik **želim** na telefonu sestaviti račun s postavkami, **da** ga izdam takoj po opravljeni storitvi in ne šele, ko pridem do računalnika.

**Prioriteta:** Must

```gherkin
Scenario: Račun brez DDV
  Given podatki s.p. so vpisani, s.p. ni zavezanec za DDV, obstaja stranka »Pekarna Klas d.o.o.« in zadnji račun v letu 2026 ima številko 2026-004
  When na zaslonu Nov račun izberem stranko, dodam postavki »Izdelava logotipa« 1 × 240,00 in »Vizitke« 2 × 25,50 ter tapnem »Ustvari račun«
  Then nastane račun 2026-005 z zneskom za plačilo »291,00 €«
  And odpre se zaslon s podrobnostmi računa 2026-005

Scenario: Račun z DDV
  Given v Nastavitvah je vklopljeno »Zavezanec za DDV« s stopnjo 22 %
  When ustvarim račun s postavko 1 × 100,00
  Then račun prikazuje »Brez DDV 100,00 €«, »DDV 22 % 22,00 €« in »Za plačilo 122,00 €«

Scenario: Postavka brez opisa
  Given odprt je zaslon Nov račun z izbrano stranko
  When pustim opis postavke prazen in tapnem »Ustvari račun«
  Then se izpiše »Vsaka postavka potrebuje opis.«
  And račun ne nastane

Scenario: Rok plačila pred datumom izdaje
  Given odprt je zaslon Nov račun z datumom izdaje 20.11.2026
  When izberem rok plačila 10.11.2026 in tapnem »Ustvari račun«
  Then se izpiše »Rok plačila ne more biti pred datumom izdaje.«
  And račun ne nastane
```

### US-04: Plačilo z UPN QR

**Kot** podjetnik **želim**, da ima vsak račun kodo UPN QR s podatki za plačilo, **da** jo stranka plača s skeniranjem in ji ni treba ničesar prepisovati.

**Prioriteta:** Must

```gherkin
Scenario: Koda na računu
  Given obstaja račun 2026-005 za 291,00 € z rokom plačila 05.12.2026 in v Nastavitvah je veljaven IBAN
  When odprem podrobnosti računa 2026-005
  Then se prikaže koda UPN QR
  And mobilna banka po skeniranju izpolni prejemnika, IBAN, znesek 291,00 €, sklic »SI00 2026-005«, namen »Plačilo računa 2026-005« in rok 05.12.2026

Scenario: IBAN ni vpisan
  Given v Nastavitvah IBAN ni vpisan
  When odprem podrobnosti računa
  Then se namesto kode izpiše »UPN QR ni na voljo. V nastavitvah vpiši veljaven IBAN in podatke s.p.«
```

### US-05: Pošiljanje in tiskanje računa

**Kot** podjetnik **želim** račun poslati stranki kot PDF ali ga natisniti, **da** ga ima v pisni obliki s kodo za plačilo.

**Prioriteta:** Must

```gherkin
Scenario: Pošiljanje PDF
  Given odprte so podrobnosti računa 2026-005
  When tapnem »Pošlji PDF«
  Then se odpre sistemsko okno za deljenje z datoteko »racun_2026-005.pdf«
  And PDF vsebuje podatke s.p., kupca, postavke, znesek za plačilo in kodo UPN QR

Scenario: Preklic deljenja
  Given odprto je okno za deljenje PDF
  When okno zaprem brez izbire aplikacije
  Then ostanem na podrobnostih računa in stanje računa se ne spremeni

Scenario: Tiskanje
  Given odprte so podrobnosti računa
  When tapnem »Predogled in tiskanje«
  Then se odpre sistemski predogled tiskanja z računom na strani A4
```

### US-06: Spremljanje plačil

**Kot** podjetnik **želim** videti, kateri računi so plačani, odprti in zapadli, **da** vem, koliko denarja še pričakujem in koga moram opomniti.

**Prioriteta:** Must

```gherkin
Scenario: Označitev plačila
  Given račun 2026-005 ima oznako »Odprt«
  When na podrobnostih tapnem »Označi kot plačan«
  Then se izpiše »Račun označen kot plačan.«
  And oznaka se spremeni v »Plačan« in pri računu je shranjen današnji datum plačila

Scenario: Samodejno zapadel račun
  Given neplačan račun 2026-003 ima rok plačila 04.11.2026 in danes je 20.11.2026
  When odprem zaslon Računi
  Then ima račun oznako »Zapadel«
  And njegov znesek je prištet k znesku »Zapadlo« v povzetku na vrhu zaslona

Scenario: Preklic plačila
  Given račun ima oznako »Plačan« in rok plačila še ni potekel
  When tapnem »Označi kot neplačan«
  Then se izpiše »Račun je spet odprt.« in oznaka se spremeni v »Odprt«
```

### US-07: Iskanje in filtri

**Kot** podjetnik **želim** med računi iskati po stranki ali številki in jih filtrirati po stanju, **da** med več deset računi najdem tistega, ki ga potrebujem.

**Prioriteta:** Should

```gherkin
Scenario: Iskanje po stranki
  Given obstajajo računi strank »Pekarna Klas d.o.o.« in »Studio Lipa d.o.o.«
  When v iskalno polje na zaslonu Računi vpišem »lipa«
  Then seznam prikaže samo račune stranke »Studio Lipa d.o.o.«

Scenario: Filter zapadlih
  Given obstajajo odprti, plačani in zapadli računi
  When tapnem filter »Zapadli«
  Then seznam prikaže samo račune z oznako »Zapadel«

Scenario: Ni zadetkov
  When v iskalno polje vpišem »xyz«
  Then se izpiše »Ni računov za ta prikaz.«
```

### US-08: Opomin za zapadel račun

**Kot** podjetnik **želim** stranki poslati opomin za zapadel račun, **da** mi besedila ni treba vsakič pisati na roko.

**Prioriteta:** Should

```gherkin
Scenario: Pošiljanje opomina
  Given račun 2026-003 za 120,00 € je zapadel 04.11.2026 in danes je 20.11.2026
  When na podrobnostih računa tapnem »Pošlji opomin«
  Then se odpre okno za deljenje z besedilom, ki vsebuje številko računa, znesek 120,00 €, »16 dni zamude«, IBAN in sklic SI00 2026-003

Scenario: Račun še ni zapadel
  Given rok plačila računa še ni potekel
  When odprem podrobnosti računa
  Then gumba »Pošlji opomin« ni
```

### US-09: Urejanje, podvajanje in brisanje računa

**Kot** podjetnik **želim** popraviti napako na računu ali ponoviti račun za isto storitev, **da** podatkov ne vnašam znova.

**Prioriteta:** Should

```gherkin
Scenario: Urejanje
  Given odprte so podrobnosti računa 2026-005
  When tapnem »Uredi«, spremenim ceno postavke in tapnem »Shrani spremembe«
  Then račun ima nov znesek in še vedno številko 2026-005

Scenario: Podvajanje
  Given odprte so podrobnosti računa 2026-005
  When tapnem »Podvoji« in na obrazcu tapnem »Ustvari račun«
  Then nastane račun 2026-006 z istimi postavkami in današnjim datumom izdaje
  And odpre se zaslon s podrobnostmi računa 2026-006

Scenario: Preklic brisanja
  Given odprte so podrobnosti računa 2026-005
  When tapnem »Izbriši račun« in v oknu »Račun 2026-005 bo trajno izbrisan.« tapnem »Prekliči«
  Then račun ostane nespremenjen
```

### US-10: Varnostna kopija

**Kot** podjetnik **želim** podatke izvoziti v datoteko in jih uvoziti nazaj, **da** jih ne izgubim ob menjavi ali izgubi telefona.

**Prioriteta:** Should

```gherkin
Scenario: Izvoz
  Given v aplikaciji so stranke in računi
  When v Nastavitvah tapnem »Izvozi varnostno kopijo (JSON)«
  Then nastane datoteka »racuni_kopija_LLLLMMDD_UUMM.json« in odpre se okno za deljenje

Scenario: Uvoz veljavne kopije
  Given na telefonu (npr. v aplikaciji Datoteke) je shranjena varnostna kopija
  When tapnem »Uvozi varnostno kopijo«, v izbirniku datotek izberem kopijo in v oknu »Uvozi podatke« tapnem »Uvozi«
  Then se izpiše »Podatki uvoženi.«
  And podatki s.p., stranke in računi so enaki kot v kopiji

Scenario: Neveljavna kopija
  Given na telefonu je datoteka, ki ni varnostna kopija QRačun
  When jo izberem v izbirniku datotek in potrdim »Uvozi«
  Then se izpiše »Uvoz ni uspel. Datoteka ni veljavna varnostna kopija.«
  And obstoječi podatki ostanejo nespremenjeni

Scenario: Preklic izbire datoteke
  When tapnem »Uvozi varnostno kopijo« in v izbirniku datotek tapnem »Prekliči«
  Then ostanem na zaslonu Nastavitve in podatki se ne spremenijo
```

### US-11: Statistika

**Kot** podjetnik **želim** videti, koliko sem v letu izdal in koliko mi je bilo plačano, **da** imam pregled nad prometom.

**Prioriteta:** Could

```gherkin
Scenario: Pregled leta
  Given v letu 2026 so izdani računi
  When na zaslonu Statistika izberem leto 2026
  Then se prikažejo zneski Izdano, Plačano, Odprto in Zapadlo, število računov, izdani zneski po mesecih in do 5 strank z največjim zneskom

Scenario: Leto brez računov
  Given v tekočem letu še ni računov
  When odprem zaslon Statistika
  Then so vsi zneski 0,00 € in izpiše se »V tem letu še ni računov.«
```

### US-12: Izvoz za računovodjo

**Kot** podjetnik **želim** seznam računov izvoziti v CSV, **da** ga pošljem računovodji ali odprem v Excelu.

**Prioriteta:** Could

```gherkin
Scenario: Izvoz CSV
  Given obstajajo računi
  When v Nastavitvah tapnem »Izvozi seznam računov (CSV)«
  Then nastane datoteka »racuni_LLLLMMDD_UUMM.csv« z eno vrstico na račun in stolpci, ločenimi s podpičjem
  And datoteka se v Excelu odpre s pravilnimi šumniki

Scenario: Ni računov
  Given v aplikaciji ni računov
  When tapnem »Izvozi seznam računov (CSV)«
  Then datoteka vsebuje samo vrstico z imeni stolpcev
```

### US-13: Prijava in registracija

**Kot** podjetnik **želim** ustvariti račun in se prijaviti, **da** so moji podatki shranjeni tudi na strežniku.

**Prioriteta:** Should

```gherkin
Scenario: Registracija
  Given uporabnik ni prijavljen in ima povezavo z internetom
  When v Nastavitvah tapnem »Prijava ali nov račun«, izberem »Nov račun«, vpišem e-pošto »ana@primer.si« in geslo z vsaj 8 znaki ter tapnem »Ustvari račun«
  Then se vrnem v Nastavitve, kjer piše »Prijavljen kot ana@primer.si«
  And podatki, ki so že na telefonu, se pošljejo na strežnik

Scenario: E-pošta je že registrirana
  Given račun z e-pošto »ana@primer.si« že obstaja
  When se z isto e-pošto poskusim registrirati
  Then se izpiše »Ta e-poštni naslov je že registriran.«

Scenario: Napačno geslo
  When se prijavim z napačnim geslom
  Then se izpiše »Napačen e-poštni naslov ali geslo.« in ostanem na zaslonu Prijava

Scenario: Prekratko geslo
  When na zaslonu Prijava vpišem geslo s 6 znaki in tapnem »Prijava«
  Then se izpiše »Geslo mora imeti vsaj 8 znakov.« in zahteva na strežnik ni poslana

Scenario: Ni povezave
  Given telefon je v načinu letenja
  When tapnem »Prijava«
  Then se izpiše »Ni povezave s strežnikom. Poskusi znova.«
```

### US-14: Sinhronizacija med napravami

**Kot** podjetnik **želim**, da se računi in stranke samodejno prenesejo na moje druge naprave, **da** lahko delam na kateri koli in podatkov ne izgubim.

**Prioriteta:** Should

```gherkin
Scenario: Podatki na drugi napravi
  Given na telefonu A sem prijavljen in imam račun 2026-001
  When se z istim računom prijavim na telefonu B
  Then je na telefonu B račun 2026-001 z istimi postavkami, stranko in podatki s.p.

Scenario: Sprememba brez povezave
  Given na telefonu A sem prijavljen in telefon je v načinu letenja
  When račun 2026-001 označim kot plačan in nato vklopim internet
  Then se sprememba v nekaj sekundah pošlje na strežnik
  And po sinhronizaciji na telefonu B je račun 2026-001 »Plačan«

Scenario: Ista stranka spremenjena na dveh napravah
  Given na telefonu A spremenim ime stranke ob 10:00:05, na telefonu B pa ob 10:00:09, oba brez povezave
  When se obe napravi sinhronizirata
  Then ima stranka na obeh napravah ime s telefona B

Scenario: Odjava
  Given na telefonu je sprememba, ki še ni na strežniku
  When v Nastavitvah tapnem »Odjava«
  Then okno opozori, da bodo neposlane spremembe izgubljene
  And po potrditvi so podatki na telefonu izbrisani, na strežniku ostanejo
```

### Won't (zavestno izpuščeno)

- Samodejno preverjanje plačil: zahteva povezavo z bančnim računom (PSD2), kar presega obseg seminarske naloge.
- Pozabljeno geslo: zahteva pošiljanje e-pošte s strežnika.
- Sinhronizacija v realnem času (npr. WebSocket): spremembe se prenesejo ob zagonu, v ospredju, po spremembi ali z gumbom, kar za enega uporabnika zadošča.
- Pošiljanje e-pošte neposredno iz aplikacije: uporabljamo sistemsko okno za deljenje, ki podpira e-pošto, Viber, WhatsApp in druge aplikacije.
- Davčno potrjevanje in e-računi eSLOG: glej 1.3.

---

## 3. Nefunkcionalne zahteve

| Oznaka | Kategorija | Zahteva | Kako preverimo |
|---|---|---|---|
| NFR-01 | Zmogljivost | Pri 200 računih se zaslon Računi prikaže v manj kot 1 s po tapu na zavihek. | ‹model telefona› v Expo Go, podatki uvoženi iz testne kopije; 5 meritev s štoparico, upoštevamo najdaljšo. |
| NFR-02 | Zmogljivost | PDF računa z 10 postavkami je pripravljen v manj kot 2 s od tapa »Pošlji PDF« do okna za deljenje. | ‹model telefona› v Expo Go, 5 meritev s štoparico, upoštevamo najdaljšo. |
| NFR-03 | Uporabnost | Uporabnik, ki aplikacijo pozna, ustvari račun z eno postavko za obstoječo stranko v manj kot 30 s; potrebnih je največ 6 dotikov in 2 vnosa besedila (opis, cena). | 5 ponovitev s štoparico od zaslona Računi do zaslona s podrobnostmi novega računa. |
| NFR-04 | Pravilnost | Vsebina UPN QR ustreza pravilu v 8.6.1 (19 polj, kontrolna vsota, znesek v centih na 11 mest). | Enotski testi `__tests__/logic.test.js` (`npm test`); test kodo tudi prebere z dekoderjem QR in primerja bajte. Skeniranje kode z vsaj eno slovensko mobilno banko. |
| NFR-05 | Pravilnost | Zneski so zaokroženi na 2 decimalki po pravilu v 8.6.2; datumi so v obliki DD.MM.LLLL, zneski z decimalno vejico in piko za tisočice (1.234,50 €). | Enotski testi `__tests__/logic.test.js`. |
| NFR-06 | Varnost (MASVS-STORAGE) | Podatki so shranjeni samo v zasebni mapi aplikacije (baza `qracun.db`). Žeton za prijavo je v varni shrambi naprave (Keychain na iOS, Keystore na Androidu), ne v bazi. Izvoženi PDF, JSON in CSV nastanejo v začasni mapi aplikacije in pridejo ven le, ko jih uporabnik sam deli. | Pregled kode: `src/db.js` (expo-sqlite), `expo-secure-store` v `src/sync.js`, `Paths.cache` v `src/pdf.js` in `src/backup.js`; aplikacija ne zahteva dovoljenja za zunanji pomnilnik. |
| NFR-07 | Varnost (MASVS-NETWORK) | Vsa komunikacija s strežnikom poteka prek HTTPS; drugih omrežnih zahtev aplikacija nima. | `EXPO_PUBLIC_API_URL` v `.env` se začne s `https://`; `fetch` se v mapi `src/` pojavi samo v `src/api.js`. |
| NFR-08 | Varnost (MASVS-PRIVACY) | Aplikacija ne vsebuje analitike, oglasov ali drugih storitev tretjih oseb. | Pregled odvisnosti v `package.json` in `server/package.json`. |
| NFR-09 | Zanesljivost | Neuspel uvoz varnostne kopije ne spremeni obstoječih podatkov; uvoz poteka v eni transakciji SQLite. | Scenarij »Neveljavna kopija« pri US-10. |
| NFR-10 | Zanesljivost | Aplikacija v celoti deluje brez omrežja; spremembe se shranijo lokalno in se pošljejo ob naslednji uspešni sinhronizaciji. | Vse zgodbe Must preverimo v načinu letenja; scenarij »Sprememba brez povezave« pri US-14. |
| NFR-11 | Dostopnost | Vse dotikalne površine so velike vsaj 48 × 48 dp (Android) oziroma 44 × 44 pt (iOS). | Accessibility Scanner (Android) na vseh štirih glavnih zaslonih. |
| NFR-12 | Dostopnost | Stanje računa ni označeno samo z barvo: oznaka ima besedilo »Odprt«, »Plačan« ali »Zapadel«. | Pregled zaslonov Računi in Podrobnosti računa. |
| NFR-13 | Združljivost | Android 7.0 (API 24) ali novejši, iOS 16.4 ali novejši (najnižji različici, ki ju podpira Expo SDK 58). | Najnižji različici določata React Native 0.88 (`minSdk 24`) in expo-modules-core (iOS 16.4); zagon na emulatorju Android z API 24. |
| NFR-14 | Varnost (MASVS-AUTH) | Gesla so na strežniku shranjena samo kot zgoščena vrednost bcrypt; žeton JWT velja 30 dni; z istega naslova IP je mogočih največ 20 poskusov prijave ali registracije v 15 minutah. | Testi `server/test/api.test.js` (geslo ni shranjeno v berljivi obliki, napačno geslo vrne 401); pregled `server/src/auth.js`. |
| NFR-15 | Varnost (MASVS-AUTH) | Uporabnik ne more brati ali spreminjati podatkov drugega uporabnika, tudi če pošlje njegov id zapisa. | Test »uporabnik ne vidi in ne more spremeniti podatkov drugega uporabnika« v `server/test/api.test.js`. |
| NFR-16 | Zanesljivost | Sinhronizacija z neveljavnimi podatki vrne napako 400 in strežnik iz te zahteve ne shrani ničesar. | Test »neveljavni podatki vrnejo 400« v `server/test/api.test.js`. |
| NFR-17 | Zmogljivost | Ko strežnik ne miruje, sinhronizacija 200 računov traja manj kot 5 s. Po 15 minutah mirovanja (brezplačni Render) lahko prva zahteva traja do 60 s. | ‹model telefona›, Wi-Fi, 5 meritev s štoparico od tapa »Sinhroniziraj zdaj« do izpisa časa sinhronizacije. |

### 3.1 Osebni podatki in dovoljenja

Aplikacija med izvajanjem ne zahteva nobenega dovoljenja. Deljenje, tiskanje in izbira datoteke potekajo prek sistemskih oken, ki dovoljenja ne potrebujejo; dostop do interneta je na Androidu dodeljen ob namestitvi.

| Podatek ali dovoljenje | Zakaj ga potrebujemo | Kdaj ga zahtevamo | Kje je shranjen |
|---|---|---|---|
| Podatki s.p.: naziv, naslov, davčna številka, IBAN, e-pošta | Izpis na računu in podatki prejemnika v UPN QR | Ko uporabnik prvič odpre Nastavitve | Lokalna baza, tabela `settings` |
| Podatki strank: ime, naslov, davčna številka, e-pošta (stranka je lahko fizična oseba) | Izpis kupca na računu in podatki plačnika v UPN QR. E-pošta je samo shranjena in se ne uporablja za pošiljanje. | Pri dodajanju stranke | Lokalna baza, tabela `customers` |
| Varnostna kopija JSON z vsemi podatki | Prenos in obnova podatkov | Ko uporabnik tapne izvoz | Začasna mapa aplikacije, nato tam, kamor jo uporabnik deli. Datoteka ni šifrirana. |
| Datoteka, izbrana pri uvozu | Uvoz varnostne kopije | Ko uporabnik tapne »Uvozi varnostno kopijo« | Kopija se prebere in zapiše v bazo; preklic izbire obravnava US-10 |
| E-pošta in geslo uporabnika | Prijava | Ob registraciji | Strežnik (PostgreSQL na Neonu, regija EU); geslo samo kot zgoščena vrednost bcrypt |
| Žeton JWT | Dostop do strežnika | Po prijavi | Varna shramba naprave; ob odjavi se izbriše |
| Podatki s.p., strank in računov na strežniku | Sinhronizacija med napravami | Po prijavi, ob vsaki sinhronizaciji | Neon (EU). Uporabnik jih lahko izbriše z `DELETE /api/auth/me`; gumba za to v aplikaciji ta različica nima. |

---

## 4. Uporabniški vmesnik

### 4.1 Tok zaslonov

Med zasloni Računi, Stranke, Statistika in Nastavitve se preklaplja s spodnjo navigacijo.

```mermaid
flowchart LR
    NAV{{Spodnja navigacija}} --- R[Računi]
    NAV --- S[Stranke]
    NAV --- ST[Statistika]
    NAV --- N[Nastavitve]
    R -->|Nov račun| NR[Nov račun]
    R -->|tap na račun| PR[Podrobnosti računa]
    NR -->|Ustvari račun| PR
    PR -->|Uredi ali Podvoji| NR
    NR -->|Nova stranka v izbiri stranke| OS[Obrazec stranke]
    S -->|Nova stranka ali tap na stranko| OS
    PR -->|Pošlji PDF ali Pošlji opomin| SH([Sistemsko deljenje])
    PR -->|Predogled in tiskanje| PT([Sistemsko tiskanje])
    N -->|Izvozi JSON ali CSV| SH
    N -->|Prijava ali nov račun| PJ[Prijava]
    PJ -->|uspešna prijava| N
```

### 4.2 Zasloni

#### Računi

![Računi](img/01-racuni.png)

Začetni zaslon. Na vrhu sta seštevka odprtih in zapadlih zneskov, pod njima iskanje in filtri Vsi, Odprti, Zapadli, Plačani. Vsaka vrstica prikazuje stranko, številko, rok, znesek in oznako stanja. Gumb »Nov račun« odpre obrazec. **Pokriva:** US-06, US-07

#### Nov račun in Uredi račun

![Nov račun](img/02-nov-racun.png)

Izbira stranke s seznama (ali dodajanje nove), datum izdaje, datum storitve in rok plačila, poljubno število postavk, neobvezna opomba ter sproten izračun zneska. Isti zaslon se uporablja za urejanje in podvajanje računa. **Pokriva:** US-03, US-09

#### Podrobnosti računa

![Podrobnosti računa](img/03-podrobnosti-racuna.png)

Kupec, datumi, postavke, zneski, klavzula o DDV in koda UPN QR s IBAN-om in sklicem. Gumbi »Pošlji PDF«, »Predogled in tiskanje« in »Označi kot plačan« (oziroma »Označi kot neplačan«); pri zapadlem računu še »Pošlji opomin«. Spodaj so še gumbi »Uredi«, »Podvoji« in »Izbriši račun«. **Pokriva:** US-04, US-05, US-06, US-08, US-09

#### Stranke

![Stranke](img/04-stranke.png)

Seznam strank z iskanjem po imenu in številom računov. Gumb »Nova stranka« in tap na stranko odpreta obrazec stranke. **Pokriva:** US-02

#### Obrazec stranke

![Obrazec stranke](img/05-obrazec-stranke.png)

Ime ali naziv, ulica, pošta in kraj so obvezni, davčna številka in e-pošta neobvezni. Pri obstoječi stranki je spodaj gumb »Izbriši stranko«, ki zahteva potrditev. **Pokriva:** US-02

#### Statistika

![Statistika](img/06-statistika.png)

Izbira leta (gumbi z leti, v katerih so računi), zneski Izdano, Plačano, Odprto in Zapadlo, izdani zneski po mesecih in do 5 strank z največjim zneskom. **Pokriva:** US-11

#### Nastavitve

![Nastavitve](img/07-nastavitve.png)

Na vrhu je razdelek »Račun in sinhronizacija«: brez prijave gumb »Prijava ali nov račun«, s prijavo e-pošta, čas zadnje sinhronizacije, morebitna napaka ter gumba »Sinhroniziraj zdaj« in »Odjava«. Sledijo podatki s.p. s preverjanjem IBAN-a, stikalo »Zavezanec za DDV« s stopnjo, privzeti rok plačila (8, 15, 30 ali 60 dni) ter izvoz in uvoz podatkov. **Pokriva:** US-01, US-10, US-12, US-14

#### Prijava

![Prijava](img/08-prijava.png)

Izbira med »Prijava« in »Nov račun«, e-pošta in geslo. Med povezovanjem piše »Povezujem se s strežnikom ...«, napake se izpišejo pod obrazcem. Po uspešni prijavi se zaslon zapre in začne se sinhronizacija. **Pokriva:** US-13

---

## 5. Arhitektura

### 5.1 Kontekst (C4, raven 1)

```mermaid
flowchart TB
    P([Podjetnik s.p.]) -->|vnaša stranke in račune, označi plačila| APP[QRačun<br/>mobilna aplikacija]
    APP <-->|sinhronizacija, HTTPS in JSON| SRV[QRačun strežnik]
    APP -->|PDF računa prek sistemskega deljenja| K([Stranka])
    K -->|skenira UPN QR| B[Mobilna banka stranke]
    B -->|nakazilo s sklicem SI00| TRR[Transakcijski račun s.p.]
    P -.->|ročno preveri prilive| TRR
```

QRačun z mobilno banko in transakcijskim računom ne komunicira. Povezava med njimi je samo vsebina kode UPN QR (glej 7.2). Strežnik je neobvezen: brez prijave aplikacija deluje samo s podatki na telefonu.

### 5.2 Vsebniki (C4, raven 2)

```mermaid
flowchart LR
    APP[QRačun aplikacija<br/>React Native, Expo] -->|HTTPS, JSON, žeton JWT| API[QRačun API<br/>Node.js, Express na Renderju]
    API --> PG[(PostgreSQL<br/>Neon, regija EU)]
    APP --> LDB[(SQLite na napravi<br/>expo-sqlite)]
    APP --> SS[(Varna shramba naprave<br/>žeton JWT)]
```

Aplikacija vedno bere in piše v lokalno bazo SQLite, zato deluje tudi brez povezave. Ko je uporabnik prijavljen, modul `sync.js` pošilja spremembe na strežnik in prejema spremembe z drugih naprav (8.4, 8.6.5). API je opisan v `docs/openapi.yaml`.

### 5.3 Plasti aplikacije

```mermaid
flowchart LR
    UI[Zasloni<br/>React komponente, useState] --> DB[db.js<br/>dostop do baze]
    UI --> SV[Storitve<br/>invoice.js, upnQr.js, pdf.js, backup.js]
    UI --> SY[sync.js<br/>prijava, sinhronizacija]
    SV --> DB
    SY --> DB
    SY --> API[api.js<br/>klici na strežnik]
    DB --> L[(SQLite<br/>expo-sqlite)]
    SV --> F[(Začasna mapa aplikacije<br/>expo-file-system)]
```

Aplikacija nima ločene plasti ViewModel. Vsak zaslon je funkcijska komponenta React, ki stanje hrani z `useState` in ob prikazu (`useFocusEffect` iz React Navigation) prebere podatke iz `db.js`. `db.js` ima vlogo repozitorija in je edina datoteka, ki dostopa do SQLite; ko se podatki spremenijo, o tem obvesti `sync.js`, ki čez 2 s sproži sinhronizacijo. Storitve vsebujejo logiko brez uporabniškega vmesnika: `invoice.js` računa zneske, stanje in številko računa, `upnQr.js` sestavi vsebino kode in preveri IBAN, `pdf.js` izdela PDF iz HTML, `backup.js` izvozi in uvozi podatke. `api.js` pošilja zahteve na strežnik, `sync.js` skrbi za prijavo, odjavo in sinhronizacijo. Knjižnice po plasteh: zasloni uporabljajo React Native, React Navigation (spodnji zavihki in sklad zaslonov), `react-native-svg` za prikaz kode QR in `@react-native-community/datetimepicker` za izbiro datuma; podatki `expo-sqlite` in `expo-crypto` (UUID); storitve `qrcode-generator` (koda QR), `expo-print` (PDF in tiskanje), `expo-sharing` (deljenje datotek), `expo-file-system` in `expo-document-picker` (zapis in izbira datotek); sinhronizacija `expo-secure-store` (žeton). Logika je preverjena z enotskimi testi, zasloni s testi v `__tests__/screens.test.js`, sinhronizacija s pravim strežnikom v `__tests__/sync.integration.test.js` (Jest in React Native Testing Library).

Strežnik ima tri plasti: poti (`server/src/auth.js` za registracijo in prijavo, `server/src/sync.js` za sinhronizacijo), preverjanje vhoda (`server/src/validate.js`) in dostop do baze (`server/src/db.js`, poizvedbe SQL so napisane neposredno, shema v `server/src/schema.sql`). Knjižnice: `express` (HTTP), `pg` (PostgreSQL), `bcryptjs` (zgoščevanje gesel), `jsonwebtoken` (žetoni), `express-rate-limit` (omejitev poskusov prijave); testi z vgrajenim testnim okoljem Node.js in `supertest`.

---

## 6. Podatkovni model

Podatki so na napravi (SQLite) in, ko je uporabnik prijavljen, tudi na strežniku (PostgreSQL). Id strank in računov ustvari aplikacija (UUID), zato lahko nov zapis nastane brez povezave in se pozneje brez spremembe ida prenese na strežnik.

### 6.1 Baza na napravi

```mermaid
erDiagram
    CUSTOMERS ||--o{ INVOICES : "prejme"
    INVOICES ||--|{ INVOICE_ITEM : "vsebuje"
    CUSTOMERS {
        string id PK
        string name
        string address
        string city
        string taxNumber
        string email
        int deleted
        string updatedAt
        int dirty
    }
    INVOICES {
        string id PK
        string number
        string customerId FK
        string issueDate
        string serviceDate
        string dueDate
        string paidDate
        float vatRate
        string note
        string items "JSON seznam postavk"
        int deleted
        string updatedAt
        int dirty
    }
    INVOICE_ITEM {
        string description
        float quantity
        string unit
        float price
    }
    SETTINGS {
        string key PK
        string value
    }
```

`INVOICE_ITEM` ni ločena tabela: postavke so shranjene kot seznam JSON v stolpcu `items` tabele `invoices`, ker se vedno berejo in pišejo skupaj z računom.

Stolpci za sinhronizacijo, ki jih imata tabeli `customers` in `invoices`:

| Atribut | Tip | Opis |
|---|---|---|
| updatedAt | string | Čas zadnje spremembe na napravi (ISO 8601, UTC). Ob konfliktu obvelja zapis z novejšim časom. |
| deleted | int | 1 pomeni izbrisan. Zapis ostane v bazi, da se izbris prenese na strežnik; zasloni ga ne prikažejo. |
| dirty | int | 1 pomeni, da sprememba še ni na strežniku. |

### Stranka (tabela `customers`)

| Atribut | Tip | Obvezen | Opis |
|---|---|---|---|
| id | string | da | UUID, ustvari ga aplikacija |
| name | string | da | Ime ali naziv stranke |
| address | string | da | Ulica in hišna številka |
| city | string | da | Pošta in kraj, npr. »1000 Ljubljana« |
| taxNumber | string | ne | Davčna številka; prazen niz, če ni vpisana |
| email | string | ne | E-pošta; samo shranjena |

Stranke z neizbrisanimi računi ni mogoče izbrisati. To preverja aplikacija v `deleteCustomer`, baza tujega ključa ne uveljavlja.

### Račun (tabela `invoices`)

| Atribut | Tip | Obvezen | Opis |
|---|---|---|---|
| id | string | da | UUID, ustvari ga aplikacija |
| number | string | da | Številka v obliki LLLL-NNN (8.6.3). V bazi ni označena kot unikatna, ker lahko z drugo napravo pride enaka številka. |
| customerId | string | da | Stranka (`customers.id`) |
| issueDate | string | da | Datum izdaje, oblika LLLL-MM-DD |
| serviceDate | string | da | Datum opravljene storitve |
| dueDate | string | da | Rok plačila, ne pred datumom izdaje |
| paidDate | string | ne | Datum plačila; `null` pomeni neplačan |
| vatRate | float | da | Stopnja DDV v %; 0 pomeni brez DDV. Ob izdaji se prepiše iz nastavitev in se kasneje ne spreminja. |
| note | string | ne | Opomba na računu |
| items | string (JSON) | da | Seznam postavk, najmanj ena |

Izračunani podatki, ki se ne shranjujejo: znesek brez DDV, DDV in znesek za plačilo (8.6.2), stanje (8.5) in sklic (`SI00` + številka).

### Postavka (v stolpcu `items`)

| Atribut | Tip | Obvezen | Opis |
|---|---|---|---|
| description | string | da | Opis storitve ali blaga |
| quantity | float | da | Količina, večja od 0 |
| unit | string | ne | Enota, privzeto »kos« |
| price | float | da | Cena na enoto brez DDV v EUR, večja od 0 |

### Podatki s.p. in pomožne vrednosti (tabela `settings`)

Shranjeni kot pari ključ in vrednost (oba besedilo):

| Ključ | Obvezen | Opis |
|---|---|---|
| name, address, city, taxNumber | da | Naziv, ulica, pošta in kraj, davčna številka |
| iban | da | IBAN brez presledkov, preverjen po 8.6.4 |
| regNumber, email | ne | Matična številka, e-pošta |
| vatPayer | da | »1« zavezanec za DDV, »0« ni zavezanec |
| vatRate | da | Stopnja DDV v %, privzeto 22 |
| defaultDueDays | da | Privzeti rok plačila v dneh: 8, 15, 30 ali 60 |
| _profileUpdatedAt, _profileDirty | ne | Čas zadnje spremembe podatkov s.p. in ali je sprememba že na strežniku |
| _email | ne | E-pošta prijavljenega uporabnika |
| _cursor | ne | Največja številka spremembe na strežniku, ki jo naprava že ima |
| _lastSync | ne | Čas zadnje uspešne sinhronizacije |

### 6.2 Baza na strežniku

```mermaid
erDiagram
    USERS ||--o| PROFILES : "ima"
    USERS ||--o{ CUSTOMERS : "ima"
    USERS ||--o{ INVOICES : "ima"
    USERS {
        uuid id PK
        string email UK
        string password_hash
        timestamptz created_at
    }
    PROFILES {
        uuid user_id PK, FK
        jsonb data
        timestamptz updated_at
        bigint version
    }
    CUSTOMERS {
        uuid user_id PK, FK
        string id PK
        string name
        string address
        string city
        string tax_number
        string email
        boolean deleted
        timestamptz updated_at
        bigint version
    }
    INVOICES {
        uuid user_id PK, FK
        string id PK
        string number
        string customer_id
        date issue_date
        date service_date
        date due_date
        date paid_date
        float vat_rate
        string note
        jsonb items
        boolean deleted
        timestamptz updated_at
        bigint version
    }
```

Tabeli `customers` in `invoices` imata iste podatke kot na napravi, ključ pa je par (`user_id`, `id`), zato isti id pri dveh uporabnikih pomeni dva različna zapisa. Namesto stolpca `dirty` imajo vse tri tabele stolpec `version`: vsaka sprememba na strežniku dobi naslednjo številko iz zaporedja `change_seq`, po kateri aplikacija ve, katere spremembe že ima.

| Tabela | Atribut | Tip | Opis |
|---|---|---|---|
| users | id | uuid | Ključ, ustvari ga baza |
| users | email | text | Unikatna, shranjena z malimi črkami |
| users | password_hash | text | Zgoščena vrednost gesla (bcrypt), nikoli geslo samo |
| profiles | data | jsonb | Podatki s.p. v enaki obliki kot v aplikaciji |
| vse razen users | version | bigint | Številka zadnje spremembe zapisa |
| vse razen users | updated_at | timestamptz | Čas spremembe z naprave, ki je zapis nazadnje spremenila |

**Hramba:** glavni vir za prikaz je vedno baza na napravi; strežnik je skupna kopija za vse naprave istega uporabnika. Ob konfliktu (isti zapis spremenjen na dveh napravah) obvelja sprememba z novejšim `updatedAt` (8.6.5). Brez prijave so podatki samo na napravi. Ob odjavi se podatki na napravi izbrišejo, na strežniku ostanejo. Varnostna kopija ima to obliko (skrajšano):

```json
{
  "app": "racuni_sp",
  "version": 1,
  "exportedAt": "2026-12-02T10:15:00.000Z",
  "profile": { "name": "Janez Novak s.p.", "iban": "SI56191000000123438", "vatPayer": false, "vatRate": 22, "defaultDueDays": 15 },
  "customers": [ { "id": "3f2b8c1e-1a2b-4c3d-9e8f-0a1b2c3d4e5f", "name": "Pekarna Klas d.o.o.", "address": "Celovška cesta 12", "city": "1000 Ljubljana", "taxNumber": "", "email": "" } ],
  "invoices": [ { "id": "9a7c2d10-5b6e-4f21-8c3a-7d9e0f1a2b3c", "number": "2026-001", "customerId": "3f2b8c1e-1a2b-4c3d-9e8f-0a1b2c3d4e5f", "issueDate": "2026-11-10", "serviceDate": "2026-11-10", "dueDate": "2026-11-25", "paidDate": null, "vatRate": 0, "note": "", "items": [ { "description": "Izdelava logotipa", "quantity": 1, "unit": "kos", "price": 240 } ] } ]
}
```

Uvoz zamenja vse podatke na napravi; podatkov iz kopije in naprave ne združuje. Če je uporabnik prijavljen, se uvoženi podatki ob naslednji sinhronizaciji pošljejo na strežnik kot najnovejše spremembe, zapisi s strežnika, ki jih v kopiji ni, pa se vrnejo na napravo.

---

## 7. Zunanji vmesniki

Aplikacija uporablja lastni strežnik QRačun (7.1), drugih spletnih API-jev ne uporablja. Drugi zunanji vmesnik je podatkovni format UPN QR, ki ga bere mobilna banka stranke (7.2).

### 7.1 Strežnik QRačun

| | |
|---|---|
| **Namen** | Registracija, prijava in sinhronizacija podatkov med napravami |
| **Dokumentacija** | `docs/openapi.yaml` |
| **Avtentikacija** | Žeton JWT v glavi `Authorization: Bearer <žeton>`; aplikacija ga dobi z `POST /api/auth/register` ali `POST /api/auth/login`. Velja 30 dni. |
| **Omejitve** | Registracija in prijava: največ 20 poskusov v 15 minutah z istega naslova IP. Zahteva: največ 2 MB in 2000 zapisov. Brezplačni Render po 15 minutah brez zahtev zaspi, prva naslednja zahteva traja do ene minute; aplikacija čaka največ 70 s. |

**Zahteva** (naprava pošlje plačilo računa):

```http
POST https://qracun-api.onrender.com/api/sync
Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
Content-Type: application/json

{
  "since": 41,
  "changes": {
    "profile": null,
    "customers": [],
    "invoices": [
      { "id": "9a7c2d10-5b6e-4f21-8c3a-7d9e0f1a2b3c", "number": "2026-001", "customerId": "3f2b8c1e-1a2b-4c3d-9e8f-0a1b2c3d4e5f",
        "issueDate": "2026-11-10", "serviceDate": "2026-11-10", "dueDate": "2026-11-25", "paidDate": "2026-11-25",
        "vatRate": 0, "note": "", "items": [ { "description": "Izdelava logotipa", "quantity": 1, "unit": "kos", "price": 240 } ],
        "deleted": false, "updatedAt": "2026-11-25T09:12:40.120Z" }
    ]
  }
}
```

**Odgovor** (shranjeni račun in spremembe z drugih naprav po številki 41):

```json
{
  "cursor": 42,
  "changes": {
    "profile": null,
    "customers": [],
    "invoices": [ { "id": "9a7c2d10-5b6e-4f21-8c3a-7d9e0f1a2b3c", "number": "2026-001", "paidDate": "2026-11-25", "deleted": false, "updatedAt": "2026-11-25T09:12:40.120Z" } ]
  }
}
```

**Napake:**

| Primer | Kaj stori aplikacija |
|---|---|
| Ni povezave ali strežnik ne odgovori v 70 s | Spremembe ostanejo na napravi (dirty) in se pošljejo ob naslednji sinhronizaciji. V Nastavitvah oziroma na zaslonu Prijava piše »Ni povezave s strežnikom. Poskusi znova.« |
| 400 neveljavni podatki | Izpiše sporočilo strežnika; strežnik iz te zahteve ne shrani ničesar. |
| 401 pri sinhronizaciji | Izbriše žeton, podatki in neposlane spremembe ostanejo; piše »Prijava je potekla. Prijavi se znova.« |
| 401 pri prijavi | »Napačen e-poštni naslov ali geslo.« |
| 409 pri registraciji | »Ta e-poštni naslov je že registriran.« |
| 429 | »Preveč poskusov. Poskusi znova čez nekaj minut.« |
| 5xx | »Napaka na strežniku.«; spremembe ostanejo za naslednjo sinhronizacijo. |

### 7.2 Format UPN QR

| | |
|---|---|
| **Namen** | Prenos podatkov za plačilo iz računa v mobilno banko stranke |
| **Dokumentacija** | Tehnični standard UPN QR, Združenje bank Slovenije (upn-qr.si) |
| **Avtentikacija** | brez |
| **Omejitve** | Koda QR verzije 15, stopnja popravljanja napak M, znaki v kodiranju ISO 8859-2, omejene dolžine polj (8.6.1) |

**Vsebina kode** za račun 2026-004 (vsaka vrstica je eno polje, ločeno z LF; prazne vrstice so prazna polja):

```text
UPNQR




Pekarna Klas d.o.o.
Celovška cesta 12
1000 Ljubljana
00000029100


OTHR
Plačilo računa 2026-004
25.11.2026
SI56191000000123438
SI002026-004
Janez Novak s.p.
Dunajska cesta 1
1000 Ljubljana
199
```

**Napake:** če IBAN v nastavitvah ni veljaven, aplikacija kode ne izdela in na zaslonu izpiše opozorilo (US-04); PDF nastane brez kode. Predolga besedila se skrajšajo, znaki, ki jih ISO 8859-2 ne podpira, se zamenjajo z »?«. Znana omejitev: koda nima oznake ECI za ISO 8859-2, ker je knjižnica `qrcode-generator` ne podpira, zato je treba branje imen s šumniki preveriti s pravo mobilno banko.

### API-ji naprave

| API | Dovoljenje | Za kaj |
|---|---|---|
| Sistemsko deljenje (`expo-sharing`, `Share` iz React Native) | ni potrebno | Pošiljanje PDF računa, varnostne kopije in CSV (`expo-sharing`) ter besedila opomina (`Share`) |
| Izdelava PDF in tiskanje (`expo-print`) | ni potrebno | PDF iz HTML računa, sistemski predogled tiskanja |
| Zasebna mapa aplikacije (`expo-sqlite`, `expo-file-system`) | ni potrebno | Baza ter začasne datoteke PDF, JSON in CSV |
| Izbirnik datotek (`expo-document-picker`) | ni potrebno | Izbira varnostne kopije za uvoz |
| Izbirnik datuma (`@react-native-community/datetimepicker`) | ni potrebno | Datum izdaje, storitve in rok plačila |
| Varna shramba (`expo-secure-store`) | ni potrebno | Shranjevanje žetona JWT |
| Naključni UUID (`expo-crypto`) | ni potrebno | Id novih strank in računov |
| Omrežje (`fetch`) | `INTERNET` na Androidu, dodeljeno ob namestitvi | Klici na strežnik QRačun |

---

## 8. Dinamika

### 8.1 Izdaja in pošiljanje računa

```mermaid
sequenceDiagram
    actor P as Podjetnik
    participant A as Aplikacija
    participant DB as db.js
    participant PDF as pdf.js
    participant OS as Sistem
    P->>A: izbere stranko, vnese postavke, tapne »Ustvari račun«
    A->>A: preveri vnos
    alt vnos ni veljaven
        A-->>P: sporočilo, npr. »Vsaka postavka potrebuje opis.«
    else vnos je veljaven
        A->>DB: saveInvoice(račun)
        DB->>DB: nextInvoiceNumber(obstoječe številke, 2026)
        DB-->>A: račun 2026-005 z id
        A-->>P: podrobnosti računa s kodo UPN QR
        P->>A: tapne »Pošlji PDF«
        A->>PDF: shareInvoicePdf(račun, stranka, podatki s.p.)
        PDF->>OS: printToFileAsync(HTML računa)
        OS-->>PDF: datoteka PDF
        PDF->>OS: shareAsync(racun_2026-005.pdf)
        OS-->>P: okno za deljenje
    end
```

### 8.2 Uvoz varnostne kopije

```mermaid
sequenceDiagram
    actor P as Podjetnik
    participant A as Aplikacija
    participant B as backup.js
    participant DB as db.js
    P->>A: Nastavitve, tapne »Uvozi varnostno kopijo«
    A->>B: pickBackupFile()
    alt uporabnik prekliče izbiro
        B-->>A: ni datoteke
        A-->>P: ostane na Nastavitvah
    else izbrana datoteka
        B-->>A: besedilo datoteke
        A-->>P: okno »Uvozi podatke«
        P->>A: tapne »Uvozi«
        A->>B: importBackup(besedilo)
        alt besedilo ni veljavna kopija
            B-->>A: napaka
            A-->>P: »Uvoz ni uspel. Datoteka ni veljavna varnostna kopija.«
        else veljavna kopija
            B->>DB: replaceAll(podatki s.p., stranke, računi) v eni transakciji
            DB-->>B: končano
            B-->>A: končano
            A-->>P: »Podatki uvoženi.«
        end
    end
```

### 8.3 Prijava

```mermaid
sequenceDiagram
    actor P as Podjetnik
    participant A as Aplikacija
    participant S as Strežnik
    participant DB as PostgreSQL
    P->>A: vpiše e-pošto in geslo, tapne »Prijava«
    A->>A: preveri obliko e-pošte in dolžino gesla
    A->>S: POST /api/auth/login
    alt ni povezave
        A-->>P: »Ni povezave s strežnikom. Poskusi znova.«
    else napačno geslo
        S->>DB: poišči uporabnika po e-pošti
        DB-->>S: uporabnik
        S-->>A: 401 Napačen e-poštni naslov ali geslo.
        A-->>P: sporočilo pod obrazcem
    else uspeh
        S->>DB: poišči uporabnika, primerjaj geslo z zgoščeno vrednostjo
        DB-->>S: uporabnik
        S-->>A: 200 žeton JWT
        A->>A: shrani žeton v varno shrambo
        A->>S: POST /api/sync, prva sinhronizacija
        S-->>A: vsi podatki uporabnika
        A-->>P: Nastavitve, »Prijavljen kot ...«
    end
```

### 8.4 Sinhronizacija

Sinhronizacija se zažene ob zagonu aplikacije, ko se aplikacija vrne v ospredje, 2 s po vsaki spremembi podatkov, po prijavi in z gumbom »Sinhroniziraj zdaj«. Brez prijave se ne zažene.

```mermaid
sequenceDiagram
    participant A as Aplikacija, sync.js
    participant L as SQLite na napravi
    participant S as Strežnik
    participant DB as PostgreSQL
    A->>L: preberi zapise z oznako dirty in cursor
    L-->>A: spremembe, cursor 41
    A->>S: POST /api/sync, since 41 in spremembe
    alt ni povezave ali ni odgovora v 70 s
        A->>A: spremembe ostanejo dirty, napaka v Nastavitvah
    else žeton je potekel
        S-->>A: 401
        A->>A: izbriše žeton, podatki ostanejo
    else uspeh
        S->>DB: v eni transakciji shrani novejše zapise in prebere spremembe po 41
        DB-->>S: spremembe, cursor 42
        S-->>A: 200, spremembe in cursor 42
        A->>L: zapiše spremembe, počisti dirty, shrani cursor 42
    end
```

### 8.5 Stanja: račun

```mermaid
stateDiagram-v2
    state "Plačan" as Placan
    [*] --> Odprt : Ustvari račun
    [*] --> Zapadel : Ustvari račun z rokom v preteklosti
    Odprt --> Zapadel : rok plačila poteče
    Zapadel --> Odprt : rok podaljšan z urejanjem
    Odprt --> Placan : Označi kot plačan
    Zapadel --> Placan : Označi kot plačan
    Placan --> Odprt : Označi kot neplačan, rok še ni potekel
    Placan --> Zapadel : Označi kot neplačan, rok je potekel
    Odprt --> [*] : Izbriši
    Zapadel --> [*] : Izbriši
    Placan --> [*] : Izbriši
```

Stanje se ne shranjuje, ampak se izračuna ob vsakem prikazu: če je `paidDate` vpisan, je račun Plačan; sicer je Zapadel, če je `dueDate` pred današnjim dnem; sicer je Odprt. Zato račun preide v Zapadel brez dejanja uporabnika.

### 8.6 Algoritmi

#### 8.6.1 Vsebina UPN QR

- **Vhod:** račun (številka, rok plačila, znesek za plačilo v EUR), stranka (ime, ulica, kraj), podatki s.p. (naziv, ulica, kraj, IBAN).
- **Izhod:** besedilo z 19 polji in kontrolno vsoto, vsako zaključeno z LF; kodirano v ISO 8859-2 in izrisano kot koda QR verzije 15 s stopnjo M.
- **Pravilo:**

  | Polje | Vsebina | Največ znakov |
  |---|---|---|
  | 1 | `UPNQR` | |
  | 2–5 | prazno | |
  | 6–8 | ime, ulica in kraj plačnika (stranke) | 33 |
  | 9 | znesek v centih, dopolnjen z ničlami na 11 mest | 11 |
  | 10–11 | prazno | |
  | 12 | koda namena `OTHR` | 4 |
  | 13 | namen »Plačilo računa ‹številka›« | 42 |
  | 14 | rok plačila DD.MM.LLLL | 10 |
  | 15 | IBAN prejemnika brez presledkov | 19 |
  | 16 | sklic `SI00` + številka računa | 26 |
  | 17–19 | naziv, ulica in kraj prejemnika (s.p.) | 33 |
  | 20 | kontrolna vsota = 19 + vsota dolžin polj 1–19, na 3 mesta | 3 |

- **Robni primeri:** predolgo besedilo se skrajša na največjo dolžino; nove vrstice v besedilu se izpustijo; znaki zunaj ISO 8859-2 se zamenjajo z »?«; pri neveljavnem IBAN-u se koda ne izdela.
- **Primer:** račun 2026-004 za 291,00 € (razdelek 7.2). Znesek 291,00 € je 29100 centov, zapisano `00000029100`. Dolžine polj so skupaj 180, kontrolna vsota je 180 + 19 = `199`.

#### 8.6.2 Zneski računa

- **Vhod:** postavke (količina, cena na enoto v EUR) in stopnja DDV v %.
- **Izhod:** znesek brez DDV, DDV in znesek za plačilo v EUR na 2 decimalki.
- **Pravilo:** znesek postavke = zaokroži(količina × cena); brez DDV = zaokroži(vsota zneskov postavk); DDV = zaokroži(brez DDV × stopnja / 100); za plačilo = zaokroži(brez DDV + DDV). Zaokroževanje je na 2 decimalki.
- **Robni primeri:** decimalna količina (1,5 ure) je dovoljena; količina ali cena 0 ali manj je zavrnjena (US-03); stopnja 0 pomeni, da se vrstica DDV ne izpiše.
- **Primer:** 1 × 200,00 + 2 × 25,50 = 251,00 €; pri 22 % je DDV 55,22 € in za plačilo 306,22 €.

#### 8.6.3 Številka računa

- **Vhod:** leto iz datuma izdaje, obstoječe številke računov.
- **Izhod:** številka v obliki LLLL-NNN.
- **Pravilo:** poišči največjo številko, ki se začne z »LLLL-«, in ji prištej 1; če je v tem letu ni, je številka LLLL-001. Pri urejanju se številka ne spremeni.
- **Robni primeri:** prvi račun v novem letu dobi 001; za 2026-999 sledi 2026-1000; če uporabnik izbriše zadnji račun v letu, naslednji račun ponovno dobi njegovo številko; upoštevajo se tudi računi, prejeti z drugih naprav, če pa dve napravi brez povezave hkrati izdata račun, lahko dobita isto številko (1.3).
- **Primer:** obstajata 2026-003 in 2026-004, nov račun z datumom izdaje 20.11.2026 dobi 2026-005, račun z datumom 5.1.2027 pa 2027-001.

#### 8.6.4 Preverjanje IBAN

- **Vhod:** IBAN, kot ga vpiše uporabnik (lahko s presledki in malimi črkami).
- **Izhod:** veljaven ali neveljaven.
- **Pravilo:** odstrani presledke in pretvori v velike črke; IBAN mora imeti obliko `SI56` in 15 števk; prve 4 znake prestavi na konec, črke zamenjaj s števili (A = 10 … Z = 35); ostanek pri deljenju s 97 mora biti 1.
- **Robni primeri:** IBAN druge države (npr. HR) je zavrnjen; 18 ali 20 znakov je zavrnjeno.
- **Primer:** `SI56 1910 0000 0123 438` je veljaven; `SI56 0123 4567 8901 234` je neveljaven, ker ostanek ni 1.

---

#### 8.6.5 Sinhronizacija

- **Vhod:** zapisi na napravi z oznako `dirty` (vsak ima `updatedAt`), cursor naprave (celo število).
- **Izhod:** posodobljena baza na napravi in nov cursor.
- **Pravilo:**
  1. Aplikacija pošlje vse zapise z oznako `dirty` in `since` = cursor.
  2. Strežnik vsak zapis vstavi, če ga še nima; če ga ima, ga prepiše samo, če je poslani `updatedAt` novejši od shranjenega (zadnja sprememba zmaga). Vsak vstavljen ali spremenjen zapis dobi naslednjo številko `version`.
  3. Strežnik vrne vse zapise uporabnika z `version` > `since`, vse poslane zapise v obliki, kot so zdaj na strežniku, in nov cursor = največja `version` uporabnika.
  4. Aplikacija zapiše prejete zapise in jim počisti oznako `dirty`. Izjema je zapis, ki ga je uporabnik spremenil med sinhronizacijo (lokalni `updatedAt` se razlikuje od poslanega): ta ostane `dirty` in gre na strežnik naslednjič.
  5. Aplikacija shrani nov cursor.
- **Robni primeri:** isti zapis, poslan dvakrat z enakim `updatedAt`, se drugič ne shrani; izbris je zapis z `deleted` = true; zapis z idom drugega uporabnika se shrani pod pošiljateljem in drugega uporabnika ne spremeni; če je ura naprave napačna, zmaga sprememba s kasnejšim časom naprave, ki ni nujno res zadnja; ob prvi prijavi se podatki, ki so že na napravi, pošljejo v račun; ob prijavi v drug račun se podatki prejšnjega računa na napravi izbrišejo.
- **Primer:** naprava A ima cursor 41. Ista stranka je spremenjena na napravi A ob 10:00:05 in na napravi B ob 10:00:09. B se sinhronizira prva: strežnik shrani njeno spremembo z `version` 42. Nato A pošlje svojo spremembo; ker je 10:00:05 starejše od 10:00:09, je strežnik ne shrani in vrne zapis z naprave B. A ga zapiše in shrani cursor 42.

---

## 9. Sledljivost

Avtomatski testi: `__tests__/logic.test.js` (logika) in `__tests__/screens.test.js` (zasloni) z `npm test`; `server/test/api.test.js` (strežnik) z `npm test` v mapi `server`; `__tests__/sync.integration.test.js` (dve napravi in pravi strežnik, navodila v `README.md`).

| Zgodba | Prioriteta | Zasloni | Preverjanje | Stanje |
|---|---|---|---|---|
| US-01 | Must | Nastavitve | ročni test po scenarijih, test zaslona Nastavitve, enotski test IBAN | v delu |
| US-02 | Must | Stranke, Obrazec stranke | ročni test po scenarijih, test zaslona Stranka | v delu |
| US-03 | Must | Nov račun, Podrobnosti računa | ročni test po scenarijih, test zaslona Nov račun, enotski test zneskov | v delu |
| US-04 | Must | Podrobnosti računa | enotski testi UPN QR (z dekodiranjem kode), skeniranje z mobilno banko | v delu |
| US-05 | Must | Podrobnosti računa | ročni test po scenarijih, test zaslona (Pošlji PDF) | v delu |
| US-06 | Must | Računi, Podrobnosti računa | ročni test po scenarijih, testi zaslonov, enotski test stanj | v delu |
| US-07 | Should | Računi | ročni test po scenarijih, test zaslona Računi | v delu |
| US-08 | Should | Podrobnosti računa | ročni test po scenarijih | v delu |
| US-09 | Should | Podrobnosti računa, Nov račun | ročni test po scenarijih | v delu |
| US-10 | Should | Nastavitve | ročni test po scenarijih, enotski test branja kopije | v delu |
| US-11 | Could | Statistika | ročni test po scenarijih, test zaslona Statistika | v delu |
| US-12 | Could | Nastavitve | ročni test, odpiranje v Excelu, enotski test CSV | v delu |
| US-13 | Should | Nastavitve, Prijava | testi strežnika (registracija, prijava, napake), test zaslona Prijava, integracijski test | v delu |
| US-14 | Should | Nastavitve | testi strežnika (sinhronizacija, konflikt, izbris), integracijski test z dvema napravama, ročni test na dveh telefonih | v delu |

---

## 10. Zgodovina sprememb

| Različica | Datum | Spremembe |
|---|---|---|
| 0.1 | 20. 11. 2026 | Prva različica |
| 0.2 | 20. 11. 2026 | Prehod s Flutterja na React Native (Expo); uvoz kopije z izbirnikom datotek; gumbi namesto menija; posodobljene nefunkcionalne zahteve, arhitektura in diagrami |
| 0.3 | 2. 12. 2026 | Strežnik (Node.js, Express, PostgreSQL) za prijavo in sinhronizacijo; zgodbi US-13 in US-14; NFR-14 do NFR-17; vsebniki, podatkovni model naprave in strežnika, opis API-ja, diagrama prijave in sinhronizacije, algoritem sinhronizacije |
