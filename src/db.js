// Lokalna baza SQLite (datoteka qracun.db v zasebni mapi aplikacije, NFR-06).
// To je edina datoteka, ki dostopa do baze; zasloni kličejo samo te funkcije.
//
// Stolpci imajo enaka imena kot polja, ki jih sprejema strežnik (docs/openapi.yaml),
// zato jih sinhronizacija (korak B6) pošlje brez preimenovanja. Stolpci za sinhronizacijo:
//   updatedAt - čas zadnje spremembe na napravi (ISO 8601, UTC); ob konfliktu zmaga novejši
//   deleted   - 1 pomeni izbrisan; zapis ostane, da se izbris prenese na strežnik
//   dirty     - 1 pomeni, da sprememba še ni na strežniku

import { randomUUID } from 'expo-crypto';
import * as SQLite from 'expo-sqlite';

import { nextInvoiceNumber } from './invoice';

const SCHEMA = `
  PRAGMA journal_mode = WAL;

  CREATE TABLE IF NOT EXISTS customers (
    id        TEXT PRIMARY KEY NOT NULL,
    name      TEXT NOT NULL,
    address   TEXT NOT NULL,
    city      TEXT NOT NULL,
    taxNumber TEXT NOT NULL DEFAULT '',
    email     TEXT NOT NULL DEFAULT '',
    deleted   INTEGER NOT NULL DEFAULT 0,
    updatedAt TEXT NOT NULL,
    dirty     INTEGER NOT NULL DEFAULT 1
  );

  CREATE TABLE IF NOT EXISTS invoices (
    id          TEXT PRIMARY KEY NOT NULL,
    number      TEXT NOT NULL,
    customerId  TEXT NOT NULL,
    issueDate   TEXT NOT NULL,
    serviceDate TEXT NOT NULL,
    dueDate     TEXT NOT NULL,
    paidDate    TEXT,
    vatRate     REAL NOT NULL,
    note        TEXT NOT NULL DEFAULT '',
    items       TEXT NOT NULL,
    deleted     INTEGER NOT NULL DEFAULT 0,
    updatedAt   TEXT NOT NULL,
    dirty       INTEGER NOT NULL DEFAULT 1
  );

  CREATE INDEX IF NOT EXISTS invoices_customer_idx ON invoices (customerId);

  CREATE TABLE IF NOT EXISTS settings (
    key   TEXT PRIMARY KEY NOT NULL,
    value TEXT NOT NULL
  );
`;

let dbPromise = null;

// Vrne odprto bazo. Odpre se samo enkrat; vsi naslednji klici dobijo isto povezavo.
export function getDb() {
  if (!dbPromise) dbPromise = openAndCreate();
  return dbPromise;
}

// Odpre datoteko in ustvari tabele, če jih še ni (IF NOT EXISTS).
async function openAndCreate() {
  const db = await SQLite.openDatabaseAsync('qracun.db');
  await db.execAsync(SCHEMA);
  return db;
}

// Nov id za stranko ali račun (UUID). Ustvari ga aplikacija, zato zapis lahko nastane
// brez povezave in se pozneje z istim id-jem prenese na strežnik.
export function newId() {
  return randomUUID();
}

// Trenutni čas za updatedAt, npr. '2026-11-25T09:12:40.120Z'.
export function now() {
  return new Date().toISOString();
}

// Pokliče se po vsaki spremembi podatkov. Zaenkrat ne naredi nič;
// v koraku B6 bo sprožila sinhronizacijo.
function notifyChange() {}

function text(value) {
  return String(value ?? '').trim();
}

// ---------- Nastavitve (tabela settings: pari ključ in vrednost) ----------

// Vrednost nastavitve kot besedilo ali null, če je ni.
export async function getMeta(key) {
  const db = await getDb();
  const row = await db.getFirstAsync('SELECT value FROM settings WHERE key = ?', key);
  return row ? row.value : null;
}

// Shrani nastavitev; null jo izbriše. Uporablja se tudi za pomožne vrednosti,
// kot sta _cursor in _lastSync (sinhronizacija, B6).
export async function setMeta(key, value) {
  const db = await getDb();
  if (value === null || value === undefined) {
    await db.runAsync('DELETE FROM settings WHERE key = ?', key);
  } else {
    await db.runAsync(
      'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value',
      key,
      String(value)
    );
  }
}

// ---------- Podatki s.p. ----------

// Podatki s.p., preden jih uporabnik vpiše. Oblika je enaka kot profile.data na strežniku
// (docs/openapi.yaml): vatPayer je true/false, vatRate in defaultDueDays sta števili.
export const EMPTY_PROFILE = {
  name: '',
  address: '',
  city: '',
  taxNumber: '',
  regNumber: '',
  iban: '',
  email: '',
  vatPayer: false,
  vatRate: 22,
  defaultDueDays: 15,
};

const PROFILE_KEYS = Object.keys(EMPTY_PROFILE);

// Prebere podatke s.p. V tabeli so vse vrednosti besedilo, zato jih pretvorimo nazaj v prave tipe.
export async function getProfile() {
  const db = await getDb();
  const rows = await db.getAllAsync(
    `SELECT key, value FROM settings WHERE key IN (${PROFILE_KEYS.map(() => '?').join(', ')})`,
    PROFILE_KEYS
  );
  const profile = { ...EMPTY_PROFILE };
  for (const { key, value } of rows) {
    if (key === 'vatPayer') profile.vatPayer = value === '1';
    else if (key === 'vatRate' || key === 'defaultDueDays') profile[key] = Number(value);
    else profile[key] = value;
  }
  return profile;
}

// Zapiše podatke s.p. kot besedilo in jih označi za pošiljanje na strežnik.
// Kliče se znotraj transakcije (saveProfile, replaceAll).
async function writeProfile(db, profile) {
  for (const key of PROFILE_KEYS) {
    const value = profile[key] ?? EMPTY_PROFILE[key];
    let stored;
    if (key === 'vatPayer') stored = value ? '1' : '0';
    else if (key === 'vatRate' || key === 'defaultDueDays') stored = String(value);
    else stored = text(value);
    await db.runAsync(
      'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value',
      key,
      stored
    );
  }
  // Čas spremembe in oznaka »še ni na strežniku«, enako kot updatedAt in dirty pri strankah.
  await db.runAsync(
    `INSERT INTO settings (key, value) VALUES ('_profileUpdatedAt', ?), ('_profileDirty', '1')
     ON CONFLICT (key) DO UPDATE SET value = excluded.value`,
    now()
  );
}

// Shrani podatke s.p. v eni transakciji.
export async function saveProfile(profile) {
  const db = await getDb();
  await db.withTransactionAsync(() => writeProfile(db, profile));
  notifyChange();
}

// ---------- Stranke ----------

export const CUSTOMER_HAS_INVOICES = 'Stranka ima račune, zato je ni mogoče izbrisati.';

function rowToCustomer(row) {
  return {
    id: row.id,
    name: row.name,
    address: row.address,
    city: row.city,
    taxNumber: row.taxNumber,
    email: row.email,
  };
}

// Vse neizbrisane stranke, urejene po imenu, s številom računov.
export async function listCustomers() {
  const db = await getDb();
  const rows = await db.getAllAsync(
    `SELECT c.*,
       (SELECT COUNT(*) FROM invoices i WHERE i.customerId = c.id AND i.deleted = 0) AS invoiceCount
     FROM customers c
     WHERE c.deleted = 0`
  );
  // Urejanje v JavaScriptu, ker SQLite ne pozna slovenske abecede (č za c, ne za z).
  return rows
    .map((row) => ({ ...rowToCustomer(row), invoiceCount: row.invoiceCount }))
    .sort((a, b) => a.name.localeCompare(b.name, 'sl'));
}

// Ena stranka ali null. Vrne tudi izbrisano, da račun še vedno pokaže ime kupca.
export async function getCustomer(id) {
  const db = await getDb();
  const row = await db.getFirstAsync('SELECT * FROM customers WHERE id = ?', id);
  return row ? rowToCustomer(row) : null;
}

// Shrani novo stranko (brez id) ali spremeni obstoječo. Vrne id stranke.
export async function saveCustomer(customer) {
  const db = await getDb();
  const id = customer.id ?? newId();
  // INSERT ... ON CONFLICT: če stranka s tem id že obstaja, se namesto vstavljanja posodobi.
  await db.runAsync(
    `INSERT INTO customers (id, name, address, city, taxNumber, email, deleted, updatedAt, dirty)
     VALUES (?, ?, ?, ?, ?, ?, 0, ?, 1)
     ON CONFLICT (id) DO UPDATE SET
       name = excluded.name, address = excluded.address, city = excluded.city,
       taxNumber = excluded.taxNumber, email = excluded.email,
       deleted = 0, updatedAt = excluded.updatedAt, dirty = 1`,
    id,
    text(customer.name),
    text(customer.address),
    text(customer.city),
    text(customer.taxNumber),
    text(customer.email),
    now()
  );
  notifyChange();
  return id;
}

// Izbriše stranko (oznaka deleted). Stranke z neizbrisanimi računi ni mogoče izbrisati (US-02).
export async function deleteCustomer(id) {
  const db = await getDb();
  const { count } = await db.getFirstAsync(
    'SELECT COUNT(*) AS count FROM invoices WHERE customerId = ? AND deleted = 0',
    id
  );
  if (count > 0) throw new Error(CUSTOMER_HAS_INVOICES);

  await db.runAsync('UPDATE customers SET deleted = 1, updatedAt = ?, dirty = 1 WHERE id = ?', now(), id);
  notifyChange();
}

// ---------- Računi ----------

function rowToInvoice(row) {
  return {
    id: row.id,
    number: row.number,
    customerId: row.customerId,
    issueDate: row.issueDate,
    serviceDate: row.serviceDate,
    dueDate: row.dueDate,
    paidDate: row.paidDate, // null pomeni neplačan
    vatRate: row.vatRate,
    note: row.note,
    items: JSON.parse(row.items), // postavke so v bazi shranjene kot besedilo JSON
  };
}

// Postavka v obliki, ki jo sprejme strežnik: opis, količina, enota (privzeto »kos«) in cena.
function cleanItem(item) {
  return {
    description: text(item.description),
    quantity: Number(item.quantity),
    unit: text(item.unit) || 'kos',
    price: Number(item.price),
  };
}

// Primerja številki računov kot števili, da je 2026-1000 za 2026-999.
function compareNumbers(a, b) {
  return a.localeCompare(b, undefined, { numeric: true });
}

// Vsi neizbrisani računi z imenom stranke, najnovejši prvi.
export async function listInvoices() {
  const db = await getDb();
  const rows = await db.getAllAsync(
    `SELECT i.*, c.name AS customerName
     FROM invoices i
     LEFT JOIN customers c ON c.id = i.customerId
     WHERE i.deleted = 0`
  );
  return rows
    .map((row) => ({ ...rowToInvoice(row), customerName: row.customerName ?? '' }))
    .sort((a, b) => b.issueDate.localeCompare(a.issueDate) || compareNumbers(b.number, a.number));
}

// En račun ali null, če ne obstaja ali je izbrisan.
export async function getInvoice(id) {
  const db = await getDb();
  const row = await db.getFirstAsync('SELECT * FROM invoices WHERE id = ? AND deleted = 0', id);
  return row ? rowToInvoice(row) : null;
}

// Številka, ki jo bo dobil nov račun s tem datumom izdaje (8.6.3).
// Upoštevajo se samo neizbrisani računi, zato izbrisana zadnja številka pride ponovno na vrsto.
export async function nextNumberFor(issueDate) {
  const db = await getDb();
  const rows = await db.getAllAsync('SELECT number FROM invoices WHERE deleted = 0');
  return nextInvoiceNumber(
    rows.map((row) => row.number),
    issueDate.slice(0, 4)
  );
}

// Shrani nov račun (brez id) ali spremembo obstoječega. Vrne id računa.
// Pri spremembi ostanejo številka, stopnja DDV in datum plačila nespremenjeni:
// številka se ne sme spremeniti (8.6.3), DDV velja ob izdaji (6.1), plačilo spreminja setInvoicePaid.
export async function saveInvoice(invoice) {
  const db = await getDb();
  const id = invoice.id ?? newId();
  const number = invoice.id ? '' : await nextNumberFor(invoice.issueDate);
  await db.runAsync(
    `INSERT INTO invoices (id, number, customerId, issueDate, serviceDate, dueDate, paidDate,
       vatRate, note, items, deleted, updatedAt, dirty)
     VALUES (?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, 0, ?, 1)
     ON CONFLICT (id) DO UPDATE SET
       customerId = excluded.customerId, issueDate = excluded.issueDate,
       serviceDate = excluded.serviceDate, dueDate = excluded.dueDate,
       note = excluded.note, items = excluded.items,
       updatedAt = excluded.updatedAt, dirty = 1`,
    id,
    number,
    invoice.customerId,
    invoice.issueDate,
    invoice.serviceDate,
    invoice.dueDate,
    Number(invoice.vatRate),
    text(invoice.note),
    JSON.stringify(invoice.items.map(cleanItem)),
    now()
  );
  notifyChange();
  return id;
}

// Označi račun kot plačan (paidDate = 'LLLL-MM-DD') ali neplačan (paidDate = null).
export async function setInvoicePaid(id, paidDate) {
  const db = await getDb();
  await db.runAsync(
    'UPDATE invoices SET paidDate = ?, updatedAt = ?, dirty = 1 WHERE id = ?',
    paidDate,
    now(),
    id
  );
  notifyChange();
}

// Izbriše račun (oznaka deleted, da se izbris prenese na strežnik).
export async function deleteInvoice(id) {
  const db = await getDb();
  await db.runAsync('UPDATE invoices SET deleted = 1, updatedAt = ?, dirty = 1 WHERE id = ?', now(), id);
  notifyChange();
}

// ---------- Uvoz ----------

// Zamenja vse podatke na napravi s podatki iz varnostne kopije (US-10, 8.2).
// Vse poteka v eni transakciji: če kateri koli zapis ne gre v bazo, se ne spremeni nič (NFR-09).
// Uvoženi zapisi obdržijo id-je iz kopije in dobijo nov updatedAt in dirty = 1, zato jih
// sinhronizacija pošlje na strežnik kot najnovejše spremembe. _cursor se pobriše, da strežnik
// ob naslednji sinhronizaciji vrne tudi zapise, ki jih v kopiji ni (6.2).
export async function replaceAll(profile, customers, invoices) {
  const db = await getDb();
  const time = now();
  await db.withTransactionAsync(async () => {
    await db.runAsync('DELETE FROM customers');
    await db.runAsync('DELETE FROM invoices');
    await db.runAsync("DELETE FROM settings WHERE key = '_cursor'");

    await writeProfile(db, profile);

    for (const c of customers) {
      await db.runAsync(
        `INSERT INTO customers (id, name, address, city, taxNumber, email, deleted, updatedAt, dirty)
         VALUES (?, ?, ?, ?, ?, ?, 0, ?, 1)`,
        c.id,
        text(c.name),
        text(c.address),
        text(c.city),
        text(c.taxNumber),
        text(c.email),
        time
      );
    }

    for (const inv of invoices) {
      await db.runAsync(
        `INSERT INTO invoices (id, number, customerId, issueDate, serviceDate, dueDate, paidDate,
           vatRate, note, items, deleted, updatedAt, dirty)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, 1)`,
        inv.id,
        inv.number,
        inv.customerId,
        inv.issueDate,
        inv.serviceDate,
        inv.dueDate,
        inv.paidDate ?? null,
        Number(inv.vatRate),
        text(inv.note),
        JSON.stringify(inv.items.map(cleanItem)),
        time
      );
    }
  });
  notifyChange();
}
