# QRačun strežnik

Node.js + Express + PostgreSQL. Skrbi za registracijo, prijavo in sinhronizacijo podatkov med napravami. Opis API-ja je v [`docs/openapi.yaml`](../docs/openapi.yaml).

**Objavljeni strežnik:** https://qracun-api.onrender.com (preverjanje: https://qracun-api.onrender.com/api/health vrne `{"ok":true}`). Teče na Renderju (Frankfurt), baza `qracun` pa na Neonu (EU).

| Datoteka | Naloga |
| --- | --- |
| `src/index.js` | zagon: ustvari tabele in zažene strežnik |
| `src/app.js` | aplikacija Express, poti in obravnava napak |
| `src/auth.js` | registracija, prijava, preverjanje žetona JWT |
| `src/sync.js` | sinhronizacija (`POST /api/sync`) |
| `src/db.js` | povezava z bazo, transakcije, migracija |
| `src/schema.sql` | tabele |
| `src/validate.js` | preverjanje podatkov iz aplikacije |
| `test/api.test.js` | testi API-ja (Node test runner + Supertest) |

## Lokalni zagon

Potrebuješ Node.js 22 ali novejši in dve bazi PostgreSQL: `qracun` za razvoj in `qracun_test` za teste. Ukazi so za PowerShell.

```
cd server
npm ci
Copy-Item .env.example .env
Copy-Item .env.test.example .env.test
```

V `.env` vpiši naslov baze `qracun` (`DATABASE_URL`) in `JWT_SECRET` (dolg naključen niz, glej spodaj), v `.env.test` pa naslov baze `qracun_test`. Datotek `.env` in `.env.test` ne commitaj.

**Baza na Neonu:** na neon.tech ustvari projekt (regija v EU, npr. Frankfurt). V razdelku *Databases* dodaj bazi `qracun` in `qracun_test`. Naslov baze dobiš z gumbom *Connect*: izberi bazo in kopiraj *connection string*, ki se začne s `postgresql://`. Na koncu naslova zamenjaj `sslmode=require` z `sslmode=verify-full`, sicer knjižnica `pg` ob zagonu izpiše varnostno opozorilo.

**Baza v Dockerju:** namesto Neona lahko uporabiš lokalno bazo. Privzete vrednosti v `.env.example` in `.env.test.example` že kažejo nanjo.

```
docker compose up -d
docker compose exec db createdb -U postgres qracun_test
```

Zagon strežnika (ob vsaki spremembi kode se sam ponovno zažene):

```
npm run dev
```

Preverjanje: http://localhost:3000/api/health vrne `{"ok":true}`. Ob zagonu strežnik sam ustvari tabele, če jih še ni.

## Testi

```
npm test
```

Testi uporabljajo bazo iz `.env.test` in **pred vsakim testom izbrišejo vse podatke v njej**. Zato tečejo samo na bazi, ki ima v imenu `test`; pri drugi bazi se ustavijo, preden kaj izbrišejo. V `.env.test` nikoli ne vpiši baze, ki jo uporablja objavljeni strežnik.

## Objava na Render + Neon (brezplačno)

1. **Baza:** strežnik na Renderju uporablja bazo `qracun` na Neonu (glej zgoraj). Tabele ustvari sam ob prvem zagonu.
2. **Skrivnost za žetone:** ustvari dolg naključen niz in ga shrani, ker ga boš vpisal v Render:
   ```
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   ```
3. **Strežnik na Renderju:** na render.com izberi *New → Web Service* in poveži repozitorij `iamsakan/QRacun`.
   - Branch: `main`
   - Region: Frankfurt (EU Central)
   - Root Directory: `server`
   - Runtime: Node
   - Build Command: `npm ci`
   - Start Command: `npm start`
   - Instance Type: Free
   - Environment Variables: `DATABASE_URL` = naslov baze `qracun` z Neona, `JWT_SECRET` = niz iz 2. koraka
   - Health Check Path (v *Advanced*): `/api/health`
4. Ko se objava konča, odpri `https://qracun-api.onrender.com/api/health` (ime pred `.onrender.com` je *Name* iz 3. koraka); vrniti mora `{"ok":true}`.
5. V aplikaciji v datoteko `.env` (v korenu projekta) vpiši `EXPO_PUBLIC_API_URL=https://qracun-api.onrender.com` in znova zaženi `npx expo start`.

Render ob vsakem pushu na `main` sam znova objavi strežnik.

Brezplačni strežnik na Renderju po 15 minutah brez zahtev zaspi in se ob naslednji zahtevi zbuja do ene minute. Pred predstavitvijo enkrat odpri `/api/health`, da se zbudi.
