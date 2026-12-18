// Varnostna kopija (US-10) in izvoz seznama računov za računovodjo (US-12).
// Datoteki JSON in CSV nastaneta v začasni mapi aplikacije (Paths.cache) in prideta ven le,
// ko ju uporabnik deli (NFR-06). Uvoz zamenja vse podatke v eni transakciji (replaceAll, NFR-09).

import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';

import { getCustomer, getProfile, listCustomers, listInvoices, replaceAll } from './db';
import { fileStamp, formatDate, todayIso } from './format';
import { STATUS_LABELS, invoiceStatus, invoiceTotals } from './invoice';

export const BACKUP_APP = 'QRacun';
export const BACKUP_VERSION = 1;
export const BACKUP_ERROR = 'Uvoz ni uspel. Datoteka ni veljavna varnostna kopija.';

// ---------- Varnostna kopija JSON ----------

export function backupFileName(date = new Date()) {
  return `racuni_kopija_${fileStamp(date)}.json`;
}

// Vsebina kopije. Oznaki app in version povesta, da je datoteka res kopija QRačun,
// in omogočita, da bi kasnejša različica aplikacije prepoznala starejšo obliko.
export function buildBackup(profile, customers, invoices, date = new Date()) {
  return {
    app: BACKUP_APP,
    version: BACKUP_VERSION,
    exportedAt: date.toISOString(),
    profile,
    customers: customers.map(({ id, name, address, city, taxNumber, email }) => ({
      id,
      name,
      address,
      city,
      taxNumber,
      email,
    })),
    invoices: invoices.map(
      ({ id, number, customerId, issueDate, serviceDate, dueDate, paidDate, vatRate, note, items }) => ({
        id,
        number,
        customerId,
        issueDate,
        serviceDate,
        dueDate,
        paidDate,
        vatRate,
        note,
        items,
      })
    ),
  };
}

const isText = (value) => typeof value === 'string';
const isDate = (value) => isText(value) && /^\d{4}-\d{2}-\d{2}$/.test(value);
const isNumber = (value) => typeof value === 'number' && Number.isFinite(value);
const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);

function isValidProfile(p) {
  return (
    isObject(p) &&
    isText(p.name) &&
    isText(p.iban) &&
    typeof p.vatPayer === 'boolean' &&
    isNumber(p.vatRate) &&
    isNumber(p.defaultDueDays)
  );
}

function isValidCustomer(c) {
  return isObject(c) && isText(c.id) && c.id !== '' && isText(c.name) && isText(c.address) && isText(c.city);
}

function isValidItem(item) {
  return isObject(item) && isText(item.description) && isNumber(item.quantity) && isNumber(item.price);
}

function isValidInvoice(inv, customerIds) {
  return (
    isObject(inv) &&
    isText(inv.id) &&
    inv.id !== '' &&
    isText(inv.number) &&
    customerIds.has(inv.customerId) &&
    isDate(inv.issueDate) &&
    isDate(inv.serviceDate) &&
    isDate(inv.dueDate) &&
    (inv.paidDate == null || isDate(inv.paidDate)) &&
    isNumber(inv.vatRate) &&
    Array.isArray(inv.items) &&
    inv.items.length > 0 &&
    inv.items.every(isValidItem)
  );
}

// Prebere besedilo datoteke in vrne { profile, customers, invoices }.
// Če datoteka ni veljavna kopija, vrže napako z besedilom BACKUP_ERROR (US-10, Neveljavna kopija).
// Vse preverimo, preden se baze sploh dotaknemo, zato slaba datoteka ne pokvari ničesar.
export function parseBackup(text) {
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error(BACKUP_ERROR);
  }
  if (!isObject(data) || data.app !== BACKUP_APP || data.version !== BACKUP_VERSION) {
    throw new Error(BACKUP_ERROR);
  }
  const { profile, customers, invoices } = data;
  if (!isValidProfile(profile) || !Array.isArray(customers) || !Array.isArray(invoices)) {
    throw new Error(BACKUP_ERROR);
  }
  if (!customers.every(isValidCustomer)) throw new Error(BACKUP_ERROR);
  // Vsak račun mora imeti stranko iz iste kopije, sicer bi bil račun brez kupca.
  const customerIds = new Set(customers.map((c) => c.id));
  if (!invoices.every((inv) => isValidInvoice(inv, customerIds))) throw new Error(BACKUP_ERROR);
  return { profile, customers, invoices };
}

// Zapiše besedilo v datoteko v začasni mapi in odpre sistemsko okno za deljenje.
async function shareTextFile(name, content, mimeType, UTI) {
  const file = new File(Paths.cache, name);
  file.create({ overwrite: true });
  await file.write(content);
  await Sharing.shareAsync(file.uri, { mimeType, UTI, dialogTitle: name });
}

// Izvozi vse podatke v JSON in odpre okno za deljenje (US-10, Izvoz).
export async function exportBackup() {
  const [profile, customers, invoices] = await Promise.all([getProfile(), listCustomers(), listInvoices()]);
  // Račun lahko kaže na izbrisano stranko (npr. po sinhronizaciji z drugim telefonom).
  // Tako stranko dodamo v kopijo, da je kopijo mogoče uvoziti nazaj.
  const known = new Set(customers.map((c) => c.id));
  for (const id of new Set(invoices.map((inv) => inv.customerId))) {
    if (known.has(id)) continue;
    const customer = await getCustomer(id);
    if (customer) customers.push(customer);
  }
  const backup = buildBackup(profile, customers, invoices);
  await shareTextFile(backupFileName(), JSON.stringify(backup, null, 2), 'application/json', 'public.json');
}

// Odpre izbirnik datotek in vrne besedilo izbrane datoteke ali null, če uporabnik prekliče (8.2).
export async function pickBackupFile() {
  const result = await DocumentPicker.getDocumentAsync({
    type: ['application/json', 'text/plain', 'application/octet-stream'],
    // Na Androidu beremo datoteko kar prek naslova content:// iz izbirnika. Kopija v začasni mapi
    // bi naletela na isto preverbo dovoljenj kot PDF od expo-print (»Missing 'READ' permission«).
    copyToCacheDirectory: Platform.OS === 'ios',
  });
  if (result.canceled) return null;
  return new File(result.assets[0].uri).text();
}

// Preveri besedilo kopije in z njim zamenja vse podatke na napravi (8.2).
export async function importBackup(text) {
  const { profile, customers, invoices } = parseBackup(text);
  await replaceAll(profile, customers, invoices);
}

// ---------- Izvoz CSV za računovodjo ----------

export function csvFileName(date = new Date()) {
  return `racuni_${fileStamp(date)}.csv`;
}

export const CSV_COLUMNS = [
  'Številka',
  'Datum izdaje',
  'Datum storitve',
  'Rok plačila',
  'Stranka',
  'Davčna številka stranke',
  'Osnova',
  'DDV',
  'Skupaj',
  'Stanje',
  'Datum plačila',
];

// Znesek z decimalno vejico in brez pike za tisočice (1234,50), da ga slovenski Excel prebere kot število.
function csvAmount(amount) {
  return amount.toFixed(2).replace('.', ',');
}

// Polje v narekovajih, če vsebuje podpičje, narekovaj ali novo vrstico; narekovaj se podvoji.
function csvField(value) {
  const text = String(value ?? '');
  return /[";\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

// Besedilo CSV: vrstica z imeni stolpcev in ena vrstica na račun, od najstarejšega naprej (US-12).
// Ločilo je podpičje, ker slovenski Excel vejico uporablja za decimalke.
// Na začetku je znak BOM (﻿), po katerem Excel prepozna UTF-8 in pravilno pokaže šumnike.
export function invoicesCsv(invoices, customers, today = todayIso()) {
  const byId = new Map(customers.map((c) => [c.id, c]));
  const sorted = [...invoices].sort(
    (a, b) =>
      a.issueDate.localeCompare(b.issueDate) || a.number.localeCompare(b.number, undefined, { numeric: true })
  );
  const rows = sorted.map((inv) => {
    const customer = byId.get(inv.customerId);
    const { net, vat, total } = invoiceTotals(inv.items, inv.vatRate);
    return [
      inv.number,
      formatDate(inv.issueDate),
      formatDate(inv.serviceDate),
      formatDate(inv.dueDate),
      customer?.name ?? '',
      customer?.taxNumber ?? '',
      csvAmount(net),
      csvAmount(vat),
      csvAmount(total),
      STATUS_LABELS[invoiceStatus(inv, today)],
      formatDate(inv.paidDate),
    ];
  });
  return '﻿' + [CSV_COLUMNS, ...rows].map((row) => row.map(csvField).join(';')).join('\r\n') + '\r\n';
}

// Izvozi seznam računov v CSV in odpre okno za deljenje (US-12).
export async function exportCsv() {
  const invoices = await listInvoices();
  const customers = await Promise.all([...new Set(invoices.map((inv) => inv.customerId))].map(getCustomer));
  const csv = invoicesCsv(invoices, customers.filter(Boolean));
  await shareTextFile(csvFileName(), csv, 'text/csv', 'public.comma-separated-values-text');
}
