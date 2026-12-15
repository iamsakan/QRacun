// Pravila računa: zneski (8.6.2), stanje (8.5), številka (8.6.3) in sklic.
// Nič od tega se ne shranjuje v bazo, ampak se izračuna ob vsakem prikazu.

import { todayIso } from './format';

// Klavzula na računu, ko s.p. ni zavezanec za DDV.
export const VAT_EXEMPT_NOTE = 'DDV ni obračunan (1. odst. 94. člena ZDDV-1).';

// Zaokroži na 2 decimalki (cente). Number.EPSILON popravi primere, kot je 1.005,
// ki je v računalniku shranjen kot 1.00499999... in bi se sicer zaokrožil navzdol.
export function round2(x) {
  return Math.round((x + Number.EPSILON) * 100) / 100;
}

// Znesek postavke brez DDV: količina × cena.
export function lineTotal(item) {
  return round2(item.quantity * item.price);
}

// Zneski računa: brez DDV, DDV in za plačilo. vatRate je v %, 0 pomeni brez DDV.
export function invoiceTotals(items, vatRate) {
  const net = round2(items.reduce((sum, item) => sum + lineTotal(item), 0));
  const vat = round2((net * vatRate) / 100);
  return { net, vat, total: round2(net + vat) };
}

// Znesek za plačilo celega računa.
export function invoiceTotal(invoice) {
  return invoiceTotals(invoice.items, invoice.vatRate).total;
}

// Stanje računa: 'paid', 'overdue' ali 'open'.
// Datumi so besedilo LLLL-MM-DD, zato jih lahko primerjamo kar kot besedilo.
export function invoiceStatus(invoice, today = todayIso()) {
  if (invoice.paidDate) return 'paid';
  if (invoice.dueDate < today) return 'overdue';
  return 'open';
}

// Besedilo oznake stanja (NFR-12: stanje ni označeno samo z barvo).
export const STATUS_LABELS = {
  open: 'Odprt',
  overdue: 'Zapadel',
  paid: 'Plačan',
};

// Naslednja številka računa v letu: največja obstoječa »LLLL-NNN« + 1.
// numbers so številke vseh računov, year je leto iz datuma izdaje.
export function nextInvoiceNumber(numbers, year) {
  const prefix = `${year}-`;
  let max = 0;
  for (const number of numbers) {
    if (!number.startsWith(prefix)) continue;
    const seq = Number(number.slice(prefix.length));
    if (Number.isInteger(seq) && seq > max) max = seq;
  }
  return prefix + String(max + 1).padStart(3, '0');
}

// Sklic za plačilo: 'SI00 2026-004'. Za kodo UPN QR se presledek odstrani.
export function invoiceReference(number) {
  return `SI00 ${number}`;
}
