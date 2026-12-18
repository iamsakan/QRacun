// Enotski testi logike brez uporabniškega vmesnika (NFR-04, NFR-05). Zaženeš jih z: npm test

import {
  addDays,
  daysBetween,
  fileStamp,
  formatAmount,
  formatDate,
  formatDateTime,
  formatMoney,
  formatNumber,
  parseNumber,
  pluralSl,
  toIsoDate,
} from '../src/format';
import {
  invoiceReference,
  invoiceStatus,
  invoiceTotal,
  invoiceTotals,
  lineTotal,
  nextInvoiceNumber,
  round2,
} from '../src/invoice';
import { formatIban, isValidSlovenianIban, normalizeIban, slovenianIbanDigits } from '../src/upnQr';

describe('oblikovanje', () => {
  test('znesek z decimalno vejico in piko za tisočice', () => {
    expect(formatMoney(291)).toBe('291,00 €');
    expect(formatMoney(1234.5)).toBe('1.234,50 €');
    expect(formatMoney(1234567.89)).toBe('1.234.567,89 €');
    expect(formatMoney(0)).toBe('0,00 €');
    expect(formatMoney(-12.3)).toBe('-12,30 €');
    expect(formatAmount(55.22)).toBe('55,22');
  });

  test('datum v obliki DD.MM.LLLL', () => {
    expect(formatDate('2026-11-05')).toBe('05.11.2026');
    expect(formatDate('')).toBe('');
    expect(formatDate(null)).toBe('');
  });

  test('datum in čas po lokalnem času', () => {
    const local = new Date(2026, 10, 20, 14, 5);
    expect(formatDateTime(local.toISOString())).toBe('20.11.2026 ob 14:05');
    expect(fileStamp(new Date(2026, 11, 2, 9, 5))).toBe('20261202_0905');
    // Ob 0:30 je po UTC še prejšnji dan, lokalni datum pa mora biti 1. 1.
    expect(toIsoDate(new Date(2026, 0, 1, 0, 30))).toBe('2026-01-01');
  });

  test('prištevanje dni in razlika med datumoma', () => {
    expect(addDays('2026-11-20', 15)).toBe('2026-12-05');
    expect(addDays('2026-12-25', 10)).toBe('2027-01-04');
    expect(daysBetween('2026-11-04', '2026-11-20')).toBe(16);
    // Čez premik ure na poletni čas (29. 3. 2026).
    expect(daysBetween('2026-03-20', '2026-04-04')).toBe(15);
  });

  test('količina brez odvečnih ničel', () => {
    expect(formatNumber(2)).toBe('2');
    expect(formatNumber(1.5)).toBe('1,5');
  });

  test('branje števila iz vnosnega polja', () => {
    expect(parseNumber('25,50')).toBe(25.5);
    expect(parseNumber('25.5')).toBe(25.5);
    expect(parseNumber('1.234,50')).toBe(1234.5);
    expect(parseNumber(' 240 ')).toBe(240);
    expect(parseNumber('')).toBeNaN();
    expect(parseNumber('12a')).toBeNaN();
  });
});

describe('racun', () => {
  const items = [
    { description: 'Izdelava logotipa', quantity: 1, unit: 'kos', price: 240 },
    { description: 'Vizitke', quantity: 2, unit: 'kos', price: 25.5 },
  ];

  test('račun brez DDV (US-03)', () => {
    expect(lineTotal(items[1])).toBe(51);
    expect(invoiceTotals(items, 0)).toEqual({ net: 291, vat: 0, total: 291 });
    expect(invoiceTotal({ items, vatRate: 0 })).toBe(291);
  });

  test('račun z DDV 22 % (US-03, 8.6.2)', () => {
    expect(invoiceTotals([{ quantity: 1, price: 100 }], 22)).toEqual({ net: 100, vat: 22, total: 122 });
    const example = [
      { quantity: 1, price: 200 },
      { quantity: 2, price: 25.5 },
    ];
    expect(invoiceTotals(example, 22)).toEqual({ net: 251, vat: 55.22, total: 306.22 });
  });

  test('zaokroževanje na 2 decimalki', () => {
    expect(round2(1.005)).toBe(1.01);
    expect(round2(0.1 + 0.2)).toBe(0.3);
    expect(lineTotal({ quantity: 1.5, price: 33.33 })).toBe(50);
  });

  test('stanje: plačan, zapadel, odprt (8.5)', () => {
    const today = '2026-11-20';
    expect(invoiceStatus({ paidDate: '2026-11-25', dueDate: '2026-11-04' }, today)).toBe('paid');
    expect(invoiceStatus({ paidDate: null, dueDate: '2026-11-04' }, today)).toBe('overdue');
    expect(invoiceStatus({ paidDate: null, dueDate: '2026-11-20' }, today)).toBe('open');
    expect(invoiceStatus({ paidDate: null, dueDate: '2026-12-05' }, today)).toBe('open');
  });

  test('številka računa (8.6.3)', () => {
    expect(nextInvoiceNumber(['2026-003', '2026-004'], 2026)).toBe('2026-005');
    expect(nextInvoiceNumber(['2026-003', '2026-004'], 2027)).toBe('2027-001');
    expect(nextInvoiceNumber([], 2026)).toBe('2026-001');
    expect(nextInvoiceNumber(['2026-999'], 2026)).toBe('2026-1000');
    expect(nextInvoiceNumber(['2026-1000', '2026-999'], 2026)).toBe('2026-1001');
  });

  test('sklic', () => {
    expect(invoiceReference('2026-004')).toBe('SI00 2026-004');
  });
});

test('preverjanje IBAN', () => {
  expect(isValidSlovenianIban('SI56 1910 0000 0123 438')).toBe(true);
  expect(isValidSlovenianIban('si56191000000123438')).toBe(true);
  // Napačna kontrolna vsota (US-01).
  expect(isValidSlovenianIban('SI56 0123 4567 8901 234')).toBe(false);
  // 18 in 20 znakov, druga država, prazno.
  expect(isValidSlovenianIban('SI56 1910 0000 0123 43')).toBe(false);
  expect(isValidSlovenianIban('SI56 1910 0000 0123 4380')).toBe(false);
  expect(isValidSlovenianIban('HR12 1001 0051 8630 0016 0')).toBe(false);
  expect(isValidSlovenianIban('')).toBe(false);

  expect(normalizeIban(' si56 1910 0000 0123 438 ')).toBe('SI56191000000123438');
  expect(formatIban('SI56191000000123438')).toBe('SI56 1910 0000 0123 438');

  // Vnos v polje, pred katerim je že izpisan »SI56«: tipkanje in lepljenje celega IBAN.
  expect(slovenianIbanDigits('19100000')).toBe('1910 0000');
  expect(slovenianIbanDigits('SI56 1910 0000 0123 438')).toBe('1910 0000 0123 438');
  expect(slovenianIbanDigits('si56191000000123438')).toBe('1910 0000 0123 438');
  expect(slovenianIbanDigits('1910 0000 0123 4389999')).toBe('1910 0000 0123 438');
  expect(slovenianIbanDigits('')).toBe('');
});

test('slovenska dvojina in množina', () => {
  const forms = ['račun', 'računa', 'računi', 'računov'];
  expect(pluralSl(1, forms)).toBe('1 račun');
  expect(pluralSl(2, forms)).toBe('2 računa');
  expect(pluralSl(3, forms)).toBe('3 računi');
  expect(pluralSl(4, forms)).toBe('4 računi');
  expect(pluralSl(5, forms)).toBe('5 računov');
  expect(pluralSl(11, forms)).toBe('11 računov');
  expect(pluralSl(101, forms)).toBe('101 račun');
  expect(pluralSl(102, forms)).toBe('102 računa');
});
