# Ročni preizkusi na dveh telefonih

Preizkusi pokrivajo zgodbi US-13 (prijava in registracija) in US-14 (sinhronizacija med napravami) ter zahtevo NFR-17 iz [specifikacije](SPECIFIKACIJA.md).

V stolpec »Rezultat« vpiši »OK« ali »NE« in kratko, kaj se je zgodilo. Prazen rezultat pomeni, da preizkus še ni bil narejen.

| | Telefon A | Telefon B |
|---|---|---|
| Model | | |
| Različica sistema | | |
| Datum preizkusa | | |
| Preizkusil/-a | | |

## Priprava

- V korenu projekta mora biti datoteka `.env` z naslovom strežnika (glej `.env.example`).
- Zaženi `npx expo start` in odpri aplikacijo v Expo Go na obeh telefonih.
- Na obeh telefonih vklopi samodejno nastavitev časa, ker pri spremembi istega zapisa odloča ura telefona.
- Med načinom letenja aplikacije ne osvežuj in ne zapiraj, ker se v Expo Go brez računalnika ne naloži.
- Uporabi izmišljene podatke. Veljaven testni IBAN je `SI56 1910 0000 0123 438`.
- Če strežnik miruje, lahko prva zahteva traja do ene minute.
- Z istega naslova IP je dovoljenih 20 prijav in registracij v 15 minutah. Telefona na istem Wi-Fi si to omejitev delita.

Preizkuse v razdelkih A in B naredi po vrsti, ker vsak nadaljuje stanje prejšnjega.

## A. Prijava in registracija (US-13)

| # | Koraki | Pričakovano | Rezultat |
|---|---|---|---|
| A1 | Telefon A, brez prijave: izpolni in shrani podatke s.p. Nato »Prijava ali nov račun« → »Nov račun«, vpiši e-pošto in geslo z vsaj 8 znaki, tapni »Ustvari račun«. | Aplikacija se vrne v Nastavitve, kjer piše »Prijavljen kot …« in »Zadnja sinhronizacija: …«. | |
| A2 | Telefon B: registracija z isto e-pošto. | »Ta e-poštni naslov je že registriran.« | |
| A3 | Telefon B: prijava z napačnim geslom, dolgim vsaj 8 znakov. | »Napačen e-poštni naslov ali geslo.«, odprt ostane zaslon Prijava. | |
| A4 | Telefon B v načinu letenja: prijava z geslom s 6 znaki. | »Geslo mora imeti vsaj 8 znakov.« Napake o povezavi ni, torej zahteva ni bila poslana. | |
| A5 | Telefon B, še vedno v načinu letenja: prijava s pravilnim geslom. | »Ni povezave s strežnikom. Poskusi znova.« | |
| A6 | Telefon B, internet vklopljen: prijava s pravilnim geslom. | V Nastavitvah so podatki s.p. s telefona A. | |

## B. Sinhronizacija podatkov s.p. in odjava (US-14)

| # | Koraki | Pričakovano | Rezultat |
|---|---|---|---|
| B1 | A: spremeni naziv, shrani in počakaj nekaj sekund. B: »Sinhroniziraj zdaj«. | Na A se čas sinhronizacije posodobi sam, na B je novi naziv. | |
| B2 | A: spremeni naziv, shrani in počakaj nekaj sekund. B: pojdi na domači zaslon telefona in se vrni v aplikacijo. | Na B je novi naziv brez tapa na gumb. | |
| B3 | A v načinu letenja: spremeni naziv in shrani. Vklopi internet in tapni »Sinhroniziraj zdaj«. Nato sinhroniziraj B. | Brez povezave se izpiše napaka. Po vklopu interneta se sprememba pošlje in je vidna na B. | |
| B4 | Oba v načinu letenja: na A shrani naziv »Ime A«, nekaj sekund pozneje na B »Ime B«. Vklopi internet in sinhroniziraj A, nato B, nato še enkrat A. | Na obeh je »Ime B«. | |
| B5 | Ponovi B4, vendar sinhroniziraj najprej B, nato A. | Na obeh je »Ime B«: odloča čas spremembe, ne vrstni red pošiljanja. | |
| B6 | A v načinu letenja: spremeni naziv, shrani in tapni »Odjava«. | Okno opozori: »Nekatere spremembe še niso na strežniku in bodo izgubljene. Podatki na tej napravi bodo izbrisani.« | |
| B7 | A: tapni »Prekliči«. Nato znova tapni »Odjava« in potrdi. | Po preklicu se nič ne spremeni. Po potrditvi je obrazec prazen in uporabnik ni več prijavljen. | |
| B8 | A: vklopi internet in se znova prijavi. | Prikaže se naziv s strežnika, neposlane spremembe iz B6 ni. | |

## C. Stranke in računi (US-14, NFR-17)

Te preizkuse je mogoče narediti, ko so končani zasloni za stranke in račune.

| # | Koraki | Pričakovano | Rezultat |
|---|---|---|---|
| C1 | A: ustvari stranko in račun 2026-001 z več postavkami. B: odjava in ponovna prijava. | Na B je račun 2026-001 z istimi postavkami, stranko in podatki s.p. | |
| C2 | A v načinu letenja: označi račun 2026-001 kot plačan. Vklopi internet in tapni »Sinhroniziraj zdaj«. Nato sinhroniziraj B. | Na B je račun 2026-001 »Plačan«. | |
| C3 | Oba v načinu letenja: spremeni ime iste stranke na A, nekaj sekund pozneje še na B. Vklopi internet in sinhroniziraj A, nato B, nato še enkrat A. | Na obeh je ime s telefona B. | |
| C4 | A: izbriši stranko ali račun, ki ga aplikacija dovoli izbrisati. Sinhroniziraj A, nato B. | Zapis izgine tudi na B. | |
| C5 | Pri 200 računih in povezavi Wi-Fi petkrat izmeri čas od tapa »Sinhroniziraj zdaj« do izpisa novega časa sinhronizacije. Strežnik pred meritvijo ne sme mirovati. | Vsaka meritev je krajša od 5 s. V rezultat vpiši vseh pet časov. | |
