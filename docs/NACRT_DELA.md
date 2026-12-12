# QRačun: načrt dela po korakih

Delo je razdeljeno na korake, vsak korak pa na nekaj manjših delov. Oba delata neposredno na veji `main`: po vsakem delu narediš commit in ga pushneš. Tako vsak del deluje sam zase in v zgodovini se vidi, kdo je kaj naredil.

- **Tilen (F, frontend):** mobilna aplikacija: postavitev, zasloni, lokalna baza, izračuni, UPN QR, PDF, varnostna kopija in testi aplikacije.
- **Anel (B, backend):** strežnik (Node.js, Express, PostgreSQL), objava na Render in Neon, povezava aplikacije s strežnikom (prijava, sinhronizacija) in specifikacija.

Vsak naj razume svoje datoteke, ker vaju bodo na zagovoru spraševali o kodi. Del, kjer se aplikacija poveže s strežnikom (B6, B7), naredi Anel, ker mora poznati oba konca.

## Pregled

| Korak | Kdo | Kaj | Počaka na |
|---|---|---|---|
| F0 | Tilen | Postavitev aplikacije in navigacija s praznimi zasloni | – |
| B0 | Anel | Postavitev strežnika in baze | – |
| F1 | Tilen | Oblikovanje, pravila računa, IBAN, testi | F0 |
| F2 | Tilen | Skupni gradniki | F0 (oznaka stanja po F1) |
| B1 | Anel | Registracija in prijava | B0 |
| F3 | Tilen | Lokalna baza (s stolpci za sinhronizacijo) | F1 |
| B2 | Anel | Sinhronizacija na strežniku | B1 |
| F4 | Tilen | Nastavitve | F2, F3 |
| F5 | Tilen | Stranke | F2, F3 |
| B3 | Anel | Testi strežnika | B2 |
| F6 | Tilen | UPN QR | F1 |
| F7 | Tilen | Seznam računov in Nov račun | F3, F5 |
| B4 | Anel | Objava na Render + Neon | B3 |
| F8 | Tilen | PDF in podrobnosti računa | F6, F7 |
| B5 | Anel | Opis API-ja (`docs/openapi.yaml`) | B2 |
| F9 | Tilen | Statistika, varnostna kopija, CSV | F3, F4 |
| B6 | Anel | Sinhronizacija v aplikaciji (`api.js`, `sync.js`, funkcije v `db.js`) | F3, B4 |
| B7 | Anel | Zaslon Prijava in razdelek v Nastavitvah | B6, F4 |
| F10 | Tilen | Testi zaslonov | vsi zasloni |
| B8 | Anel | Integracijski test, preizkus na dveh telefonih, specifikacija | vse |

Koraki, ki ne čakajo drug na drugega, gredo hkrati. Strežnik (B0 do B5) in aplikacija (F0 do F9) sta skoraj neodvisna in se srečata šele v B6.

---

## Kako delata z Gitom

### Enkrat na začetku (vsak na svojem računalniku)

```
git clone https://github.com/iamsakan/QRacun.git
cd QRacun
git config user.name "Ime Priimek"
git config user.email "eposta-tvojega-github-racuna"
git config pull.rebase false
```

`git config` brez `--global` velja samo za ta repozitorij, zato se commiti zapišejo pod pravi račun. `pull.rebase false` pove, naj `git pull` spremembe drugega združi s tvojimi (merge).

### Za vsak del

Delaš na veji `main`. Ko je del narejen in preizkušen (glej pravila spodaj):

```
git status
git add server/src/sync.js
git commit -m "Dodaj shranjevanje sprememb z verzijami"
git pull
git push
```

- `git status` pokaže spremenjene datoteke; z `git add` dodaš samo datoteke tega dela.
- `git pull` pred `git push` prenese commite drugega. Če javi konflikt, ga razreši v označenih datotekah, nato `git add` teh datotek in `git commit`.
- `git push` pošlje tvoje commite na GitHub.

### Pravila, da ne bo konfliktov

- Vsako datoteko v enem koraku spreminja samo eden. Datoteke so pri vsakem koraku naštete.
- Pri korakih B6 in B7 Anel ureja Tilnove datoteke `src/db.js`, `App.js`, `src/screens/SettingsScreen.js`, `__tests__/screens.test.js` in `.env.example` v korenu. Preden začne, se dogovorita, da jih Tilen v tem času ne spreminja.
- Knjižnice aplikacije se namestijo v F0, knjižnice strežnika v B0, zato se `package.json` med delom ne spreminja.
- Pred začetkom dela vedno `git pull`.
- Commit naj pove, kaj se je spremenilo: »Dodaj iskanje po strankah«, ne »popravki« ali »update«.
- Po vsakem commitu se mora zagnati, kar je že narejeno: aplikacija z `npx expo start`, strežnik z `npm run dev` v mapi `server`. Od F1 naprej mora delovati `npm test`, od B3 naprej tudi `npm test` v mapi `server`.
- Datotek `.env` in `.env.test` nikoli ne commitaj (so v `.gitignore`).

---

# Frontend (Tilen)

## F0 – Postavitev aplikacije

1. V koren repozitorija dodaj `package.json`, `package-lock.json`, `app.json`, `index.js`, `.gitignore`, `.env.example`, `eslint.config.js` in nov `README.md`. Zaženi `npm install`.
   - Commit: »Postavi projekt Expo z vsemi knjižnicami«
2. `src/theme.js` in `App.js` z navigacijo, za zdaj **brez** vrstic za sinhronizacijo (`setChangeListener`, `loadSyncState`, `syncNow`, `AppState`) in brez zaslona Prijava; te doda Anel v B7. V `src/screens/` ustvari 7 zaslonov kot prazne komponente, ki prikažejo samo ime, npr.:
   ```js
   import { Text, View } from 'react-native';
   export default function StatsScreen() {
     return <View style={{ padding: 16 }}><Text>Statistika</Text></View>;
   }
   ```
   - Commit: »Dodaj navigacijo s štirimi zavihki in praznimi zasloni«

**Preverjanje:** `npx expo start`, v Expo Go se odprejo štirje zavihki.

## F1 – Oblikovanje, pravila računa, IBAN

1. `src/format.js` (vse funkcije).
   - Commit: »Dodaj oblikovanje datumov in zneskov«
2. `src/invoice.js`.
   - Commit: »Dodaj izračun zneskov, stanje in številko računa«
3. `src/upnQr.js`, za zdaj samo `normalizeIban`, `formatIban` in `isValidSlovenianIban`.
   - Commit: »Dodaj preverjanje slovenskega IBAN«
4. `__tests__/logic.test.js`: bloka `oblikovanje` in `racun` ter test `preverjanje IBAN`.
   - Commit: »Dodaj enotske teste za oblikovanje, račun in IBAN«

**Preverjanje:** `npm test`.

## F2 – Skupni gradniki

Datoteka: `src/components.js`.

1. `Button`, `Field`, `Chip`, `Card`, `Row` in `styles`.
   - Commit: »Dodaj gumb, vnosno polje, izbirni gumb in kartico«
2. `DateField`.
   - Commit: »Dodaj izbiro datuma«
3. Ko je F1 narejen: `StatusChip`.
   - Commit: »Dodaj oznako stanja računa«

## F3 – Lokalna baza

Datoteka: `src/db.js`.

Baza ima že od začetka stolpce `updatedAt`, `deleted` in `dirty` ter id-je UUID, ker jih bo potrebovala sinhronizacija. Funkcij iz razdelka »Sinhronizacija« (`getDirtyChanges`, `applyServerChanges`, `clearAllData`) in `setChangeListener` še ne dodaj, to naredi Anel v B6. Funkcija `notifyChange` naj zaenkrat ne naredi nič.

1. `getDb`, `openAndCreate` (vse tri tabele), `newId`, `now`, funkcije za stranke (brisanje je oznaka `deleted`).
   - Commit: »Dodaj bazo SQLite in funkcije za stranke«
2. `getMeta`, `setMeta`, `EMPTY_PROFILE`, `getProfile`, `saveProfile`.
   - Commit: »Dodaj shranjevanje podatkov s.p.«
3. Funkcije za račune.
   - Commit: »Dodaj funkcije za račune«
4. `replaceAll`.
   - Commit: »Dodaj zamenjavo vseh podatkov v eni transakciji«

**Preverjanje:** v F4 in F5; po vsakem commitu se mora aplikacija zagnati brez napake.

## F4 – Nastavitve

Datoteka: `src/screens/SettingsScreen.js`, brez razdelka »Račun in sinhronizacija« (ta je v B7) in brez razdelka »Podatki« (F9).

1. Polja s podatki s.p. in shranjevanje.
   - Commit: »Dodaj obrazec s podatki s.p.«
2. Preverjanje obveznih polj in IBAN.
   - Commit: »Dodaj preverjanje vnosa v nastavitvah«
3. Stikalo za DDV, stopnja DDV, privzeti rok plačila.
   - Commit: »Dodaj nastavitve DDV in roka plačila«

**Preverjanje:** scenariji US-01.

## F5 – Stranke

1. `src/screens/CustomerEditScreen.js`: obrazec, preverjanje in shranjevanje (brez `returnToInvoice`).
   - Commit: »Dodaj obrazec za stranko«
2. `src/screens/CustomersScreen.js`: seznam, število računov, gumb »+ Nova stranka«, iskanje.
   - Commit: »Dodaj seznam strank z iskanjem«
3. Brisanje s potrditvijo.
   - Commit: »Dodaj brisanje stranke«

**Preverjanje:** scenariji US-02.

## F6 – UPN QR

Datoteka: `src/upnQr.js`.

1. `LATIN2`, `cleanField`, `latin2Bytes`.
   - Commit: »Dodaj kodiranje ISO 8859-2 in čiščenje polj«
2. `buildUpnQr`.
   - Commit: »Dodaj sestavljanje vsebine UPN QR s kontrolno vsoto«
3. `makeUpnQr`, `upnQrSvg`.
   - Commit: »Dodaj izris kode QR«
4. Blok `UPN QR` v `__tests__/logic.test.js`.
   - Commit: »Dodaj teste UPN QR z dekodiranjem kode«

## F7 – Seznam računov in Nov račun

1. `src/screens/InvoicesScreen.js`: seznam, povzetek, iskanje in filtri.
   - Commit: »Dodaj seznam računov s povzetkom in filtri«
2. `src/screens/InvoiceEditScreen.js`: izbira stranke, datumi, postavke, izračun, shranjevanje.
   - Commit: »Dodaj obrazec za nov račun«
3. Preverjanje vnosa (štiri sporočila iz US-03).
   - Commit: »Dodaj preverjanje vnosa računa«
4. Nova stranka z obrazca računa (`returnToInvoice` in `popTo` v `CustomerEditScreen.js`).
   - Commit: »Dodaj novo stranko neposredno z obrazca računa«
5. Urejanje in podvajanje.
   - Commit: »Dodaj urejanje in podvajanje računa«

**Preverjanje:** scenariji US-03, US-07, US-09.

## F8 – PDF in podrobnosti računa

1. `src/pdf.js`: `upnTextForInvoice`, `invoiceQrSvg`, `invoiceHtml`, `shareInvoicePdf`, `printInvoice`.
   - Commit: »Dodaj PDF računa, deljenje in tiskanje«
2. `src/screens/InvoiceDetailScreen.js`: podrobnosti in zneski.
   - Commit: »Dodaj podrobnosti računa«
3. Označevanje plačila, urejanje, podvajanje, brisanje.
   - Commit: »Dodaj označevanje plačila in brisanje računa«
4. UPN QR, »Pošlji PDF«, »Predogled in tiskanje«, opomin.
   - Commit: »Dodaj UPN QR, PDF in opomin«

**Preverjanje:** scenariji US-04, US-05, US-06, US-08.

## F9 – Statistika, varnostna kopija, CSV

1. `src/screens/StatsScreen.js`.
   - Commit: »Dodaj statistiko po letih in mesecih«
2. `src/backup.js`: izvoz in uvoz JSON, izvoz CSV.
   - Commit: »Dodaj varnostno kopijo in izvoz CSV«
3. Razdelek »Podatki« v `SettingsScreen.js`.
   - Commit: »Dodaj gumbe za izvoz in uvoz v nastavitve«
4. Blok `izvoz in uvoz` v `__tests__/logic.test.js`.
   - Commit: »Dodaj teste za CSV in varnostno kopijo«

**Preverjanje:** scenariji US-10, US-11, US-12.

## F10 – Testi zaslonov

Datoteka: `__tests__/screens.test.js`, brez testov Prijava in razdelka za sinhronizacijo (dodata se v B7).

1. Nadomestki (mock) in test zaslona Računi.
   - Commit: »Dodaj okolje za teste zaslonov in test seznama računov«
2. Testi Nov račun, Podrobnosti, Stranka, Nastavitve, Statistika.
   - Commit: »Dodaj teste ostalih zaslonov«

**Preverjanje:** `npm test`.

---

# Backend (Anel)

## B0 – Postavitev strežnika in baze

Mapa: `server/`.

1. `server/package.json`, `server/package-lock.json`, `server/.gitignore`, `server/.env.example`, `server/.env.test.example`, `server/docker-compose.yml`. Zaženi `npm install` v mapi `server`.
   - Commit: »Postavi projekt strežnika z Express in PostgreSQL«
2. `server/src/schema.sql` in `server/src/db.js`.
   - Commit: »Dodaj shemo baze in povezavo s PostgreSQL«
3. `server/src/app.js` (zaenkrat samo `/api/health`, 404 in obravnava napak) in `server/src/index.js`.
   - Commit: »Dodaj zagon strežnika in preverjanje delovanja«

**Preverjanje:** `docker compose up -d`, `npm run dev`, http://localhost:3000/api/health vrne `{"ok":true}`; v bazi so tabele (`docker compose exec db psql -U postgres qracun -c "\dt"`).

## B1 – Registracija in prijava

1. `server/src/validate.js`: zaenkrat `isText` in `isEmail`.
   - Commit: »Dodaj preverjanje e-pošte«
2. `server/src/auth.js`: `createToken`, `requireAuth`, registracija.
   - Commit: »Dodaj registracijo z zgoščenim geslom«
3. Prijava, omejitev poskusov, `/me` (GET in DELETE). V `app.js` dodaj `app.use('/api/auth', authRouter)`.
   - Commit: »Dodaj prijavo, omejitev poskusov in podatke uporabnika«

**Preverjanje:** ročno, npr. v PowerShellu:
```
Invoke-RestMethod -Method Post -Uri http://localhost:3000/api/auth/register -ContentType "application/json" -Body '{"email":"ana@primer.si","password":"geslo1234"}'
```

## B2 – Sinhronizacija na strežniku

1. V `validate.js` dodaj `checkCustomer`, `checkInvoice`, `checkProfile`.
   - Commit: »Dodaj preverjanje strank, računov in podatkov s.p.«
2. `server/src/sync.js`: shranjevanje sprememb (pravilo zadnja sprememba zmaga, `version`).
   - Commit: »Dodaj shranjevanje sprememb z verzijami«
3. Branje sprememb po `since` in nov cursor. V `app.js` dodaj `app.use('/api/sync', syncRouter)`.
   - Commit: »Dodaj vračanje sprememb in cursor«

## B3 – Testi strežnika

Datoteka: `server/test/api.test.js`.

1. Testi prijave.
   - Commit: »Dodaj teste registracije in prijave«
2. Testi sinhronizacije (konflikt, izbris, ločenost uporabnikov, neveljavni podatki).
   - Commit: »Dodaj teste sinhronizacije«

**Preverjanje:** `npm test` v mapi `server` (16 testov).

## B4 – Objava na Render + Neon

Navodila so v `server/README.md`.

1. Ustvari bazo na Neonu in strežnik na Renderju, nastavi `DATABASE_URL` in `JWT_SECRET`.
2. V `server/README.md` dopiši dejanski naslov strežnika, v `docs/openapi.yaml` ga zamenjaj.
   - Commit: »Dodaj naslov objavljenega strežnika«

**Preverjanje:** `https://<ime>.onrender.com/api/health` vrne `{"ok":true}`.

## B5 – Opis API-ja

Datoteka: `docs/openapi.yaml`.

- Commit: »Dodaj opis API-ja v OpenAPI«

**Preverjanje:** datoteko prilepi na editor.swagger.io in preveri, da ni napak.

## B6 – Sinhronizacija v aplikaciji

1. `src/api.js`; v `.env.example` v korenu vpiši dejanski naslov strežnika.
   - Commit: »Dodaj klice na strežnik z obravnavo napak«
2. V `src/db.js` dodaj `setChangeListener` (in `notifyChange` naj ga pokliče), `getDirtyChanges`, `applyServerChanges`, `clearAllData`.
   - Commit: »Dodaj branje in zapis sprememb za sinhronizacijo«
3. `src/sync.js`.
   - Commit: »Dodaj prijavo, odjavo in sinhronizacijo«
4. V `App.js` dodaj sinhronizacijo ob zagonu, v ospredju in po spremembi.
   - Commit: »Zaženi sinhronizacijo ob zagonu in po spremembah«

## B7 – Prijava v aplikaciji

1. `src/screens/LoginScreen.js` in zaslon `Prijava` v `App.js`.
   - Commit: »Dodaj zaslon za prijavo in registracijo«
2. Razdelek »Račun in sinhronizacija« v `SettingsScreen.js`.
   - Commit: »Dodaj prijavo, sinhronizacijo in odjavo v nastavitve«
3. V `__tests__/screens.test.js` dodaj nadomestek za `../src/sync` in testa za prijavo in nastavitve.
   - Commit: »Dodaj teste zaslona Prijava«

**Preverjanje:** scenariji US-13.

## B8 – Integracijski test, preizkus in specifikacija

1. `__tests__/sync.integration.test.js` (navodila za zagon so v `README.md`).
   - Commit: »Dodaj test sinhronizacije dveh naprav s pravim strežnikom«
2. Oba na svojih telefonih gresta skozi vse scenarije iz specifikacije, tudi US-14 na dveh telefonih z istim računom. Kar ne deluje, popravi tisti, čigar je datoteka, v ločenem commitu.
3. Kodo UPN QR skenirajta z mobilno banko (s pravim IBAN-om v nastavitvah, plačila ne potrdita).
4. V specifikaciji vpiši model telefona v NFR-01, NFR-02 in NFR-17 ter stanje v tabeli sledljivosti.
   - Commit: »Posodobi sledljivost po preizkusu na telefonih«

---

## Ko je vse narejeno

- `npm test` in `npm run lint` v korenu ter `npm test` v mapi `server` brez napak.
- Strežnik na Renderju odgovori na `/api/health`.
- V specifikaciji je stanje vseh zgodb Must »narejeno«.
