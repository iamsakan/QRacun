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
  searchKey,
  toIsoDate,
} from '../src/format';
import {
  INVOICE_ERRORS,
  invoiceReference,
  invoiceStatus,
  invoiceTotal,
  invoiceTotals,
  lineTotal,
  nextInvoiceNumber,
  round2,
  statsYears,
  validateInvoice,
  yearStats,
} from '../src/invoice';
import jsQR from 'jsqr';

import {
  BACKUP_ERROR,
  CSV_COLUMNS,
  backupFileName,
  buildBackup,
  csvFileName,
  invoicesCsv,
  parseBackup,
} from '../src/backup';

import { invoiceFileName, invoiceHtml, reminderText } from '../src/pdf';

import {
  LATIN2,
  buildUpnQr,
  cleanField,
  formatIban,
  isValidSlovenianIban,
  latin2Bytes,
  makeUpnQr,
  normalizeIban,
  slovenianIbanDigits,
  upnQrSvg,
} from '../src/upnQr';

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

test('preverjanje računa (US-03)', () => {
  const ok = {
    customerId: 'c1',
    issueDate: '2026-11-20',
    dueDate: '2026-12-05',
    items: [{ description: 'Izdelava logotipa', quantity: 1, price: 240 }],
  };
  expect(validateInvoice(ok)).toEqual([]);
  // Rok na dan izdaje je dovoljen, decimalna količina tudi.
  expect(validateInvoice({ ...ok, dueDate: '2026-11-20', items: [{ ...ok.items[0], quantity: 1.5 }] })).toEqual([]);

  expect(validateInvoice({ ...ok, customerId: undefined })).toEqual([INVOICE_ERRORS.customer]);
  expect(validateInvoice({ ...ok, items: [ok.items[0], { description: '  ', quantity: 1, price: 5 }] })).toEqual([
    'Vsaka postavka potrebuje opis.',
  ]);
  expect(validateInvoice({ ...ok, items: [{ ...ok.items[0], price: 0 }] })).toEqual([INVOICE_ERRORS.numbers]);
  expect(validateInvoice({ ...ok, items: [{ ...ok.items[0], quantity: -1 }] })).toEqual([INVOICE_ERRORS.numbers]);
  expect(validateInvoice({ ...ok, items: [{ ...ok.items[0], quantity: NaN }] })).toEqual([INVOICE_ERRORS.numbers]);
  expect(validateInvoice({ ...ok, dueDate: '2026-11-10' })).toEqual(['Rok plačila ne more biti pred datumom izdaje.']);

  // Več napak hkrati, v vrstnem redu obrazca.
  expect(
    validateInvoice({ customerId: null, issueDate: '2026-11-20', dueDate: '2026-11-10', items: [{ description: '', quantity: 0, price: 0 }] })
  ).toEqual(Object.values(INVOICE_ERRORS));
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

test('ključ za iskanje brez velikih črk in strešic', () => {
  expect(searchKey('Čebelica ŽIGA Đurić')).toBe('cebelica ziga duric');
  expect(searchKey('Studio Lipa d.o.o.')).toContain('lipa');
  expect(searchKey(null)).toBe('');
});

describe('UPN QR', () => {
  // Račun 2026-004 iz specifikacije (7.2): 1 × 200,00 + 2 × 45,50 = 291,00 €, brez DDV.
  const invoice = {
    number: '2026-004',
    dueDate: '2026-11-25',
    vatRate: 0,
    items: [
      { description: 'Izdelava spletne strani', quantity: 1, unit: 'kos', price: 200 },
      { description: 'Vzdrževanje', quantity: 2, unit: 'ura', price: 45.5 },
    ],
  };
  const customer = { name: 'Pekarna Klas d.o.o.', address: 'Celovška cesta 12', city: '1000 Ljubljana' };
  const profile = {
    name: 'Janez Novak s.p.',
    address: 'Dunajska cesta 1',
    city: '1000 Ljubljana',
    iban: 'SI56 1910 0000 0123 438',
  };

  // Koda iz SVG -> slika (RGBA, vsak modul 4 × 4 piksle), ki jo prebere dekoder jsQR.
  function decode(svg) {
    const scale = 4;
    const size = Number(svg.match(/viewBox="0 0 (\d+)/)[1]) * scale;
    const pixels = new Uint8ClampedArray(size * size * 4).fill(255); // bela slika
    for (const [, x, y, length] of svg.matchAll(/M(\d+) (\d+)h(\d+)/g)) {
      for (let dy = 0; dy < scale; dy++) {
        for (let dx = 0; dx < length * scale; dx++) {
          const i = ((y * scale + dy) * size + x * scale + dx) * 4;
          pixels[i] = pixels[i + 1] = pixels[i + 2] = 0; // črn piksel
        }
      }
    }
    return jsQR(pixels, size, size);
  }

  test('vsebina kode za račun 2026-004 (8.6.1)', () => {
    const expected = [
      'UPNQR', '', '', '', '',
      'Pekarna Klas d.o.o.', 'Celovška cesta 12', '1000 Ljubljana',
      '00000029100', '', '', 'OTHR',
      'Plačilo računa 2026-004', '25.11.2026', 'SI56191000000123438', 'SI002026-004',
      'Janez Novak s.p.', 'Dunajska cesta 1', '1000 Ljubljana',
      '199',
    ];
    expect(buildUpnQr(invoice, customer, profile)).toBe(expected.join('\n') + '\n');
  });

  test('znesek v centih in kontrolna vsota', () => {
    // 1,5 × 33,33 = 50,00; DDV 22 % = 11,00; za plačilo 61,00 €.
    const text = buildUpnQr({ ...invoice, vatRate: 22, items: [{ quantity: 1.5, price: 33.33 }] }, customer, profile);
    const fields = text.split('\n');
    expect(fields).toHaveLength(21); // 20 polj, za zadnjim je še LF
    expect(fields[8]).toBe('00000006100');
    const length = fields.slice(0, 19).reduce((sum, field) => sum + field.length, 0);
    expect(fields[19]).toBe(String(length + 19).padStart(3, '0'));
  });

  test('brez veljavnega IBAN ali naziva s.p. ni kode (US-04)', () => {
    expect(buildUpnQr(invoice, customer, { ...profile, iban: 'SI56 0123 4567 8901 234' })).toBeNull();
    expect(buildUpnQr(invoice, customer, { ...profile, iban: '' })).toBeNull();
    expect(buildUpnQr(invoice, customer, { ...profile, name: '  ' })).toBeNull();
  });

  test('čiščenje polj', () => {
    expect(cleanField('  Pekarna\nKlas\r\n\td.o.o. ', 33)).toBe('Pekarna Klas d.o.o.');
    // Znaki zunaj ISO 8859-2 postanejo »?«, emoji je en znak.
    expect(cleanField('Café 😀 Москва €', 33)).toBe('Café ? ?????? ?');
    expect(cleanField('A'.repeat(50), 33)).toBe('A'.repeat(33));
    expect(cleanField(null, 10)).toBe('');

    const text = buildUpnQr(invoice, { ...customer, name: 'Zelo dolgo ime podjetja d.o.o.\nPodružnica Maribor' }, profile);
    expect(text.split('\n')[5]).toBe('Zelo dolgo ime podjetja d.o.o. Po');
  });

  test('kodiranje ISO 8859-2', () => {
    // Tabela se ujema z vgrajenim dekoderjem za bajte 160-255.
    const upper = Uint8Array.from({ length: 96 }, (_, i) => 160 + i);
    expect(new TextDecoder('iso-8859-2').decode(upper)).toBe(LATIN2);
    expect(latin2Bytes('Aa ČŠŽčšž')).toEqual([65, 97, 32, 0xc8, 0xa9, 0xae, 0xe8, 0xb9, 0xbe]);
    expect(latin2Bytes('€')).toEqual([63]);
  });

  test('koda QR verzije 15, ki jo dekoder prebere (NFR-04)', () => {
    const text = buildUpnQr(invoice, customer, { ...profile, name: 'Žan Čebašek s.p.' });
    expect(makeUpnQr(text).getModuleCount()).toBe(77); // verzija 15 = 17 + 4 × 15 modulov

    const svg = upnQrSvg(text, 200);
    expect(svg).toContain('width="200"');
    expect(decode(svg).binaryData).toEqual(latin2Bytes(text));
  });

  test('najdaljša možna vsebina gre v kodo', () => {
    const long = (ch) => ch.repeat(60);
    const text = buildUpnQr(
      { ...invoice, number: '2026-' + '9'.repeat(40) },
      { name: long('Š'), address: long('x'), city: long('y') },
      { ...profile, name: long('Č'), address: long('a'), city: long('b') }
    );
    expect(decode(upnQrSvg(text)).binaryData).toEqual(latin2Bytes(text));
  });
});

describe('dokumenti za stranko', () => {
  const profile = { name: 'Janez Novak s.p.', address: 'Dunajska cesta 1', city: '1000 Ljubljana', iban: 'SI56191000000123438' };
  const customer = { name: 'Studio Lipa d.o.o.', address: 'Glavni trg 3', city: '3000 Celje' };
  // Račun 2026-003 za 120,00 €, zapadel 04.11.2026 (US-08).
  const invoice = {
    number: '2026-003',
    issueDate: '2026-10-20',
    serviceDate: '2026-10-20',
    dueDate: '2026-11-04',
    vatRate: 0,
    note: '',
    items: [{ description: 'Fotografiranje', quantity: 1, unit: 'kos', price: 120 }],
  };

  test('opomin z dnevi zamude, IBAN in sklicem (US-08)', () => {
    const text = reminderText(invoice, profile, '2026-11-20');
    expect(text).toContain('2026-003');
    expect(text).toContain('120,00 €');
    expect(text).toContain('16 dni zamude');
    expect(text).toContain('IBAN: SI56 1910 0000 0123 438');
    expect(text).toContain('Sklic: SI00 2026-003');
    expect(reminderText(invoice, profile, '2026-11-05')).toContain('1 dan zamude');
    expect(reminderText(invoice, profile, '2026-11-06')).toContain('2 dneva zamude');
    // Brez veljavnega IBAN-a ni podatkov za plačilo.
    expect(reminderText(invoice, { ...profile, iban: '' }, '2026-11-20')).not.toContain('IBAN');
  });

  test('PDF: ime datoteke, zaščita besedila in koda (US-05)', () => {
    expect(invoiceFileName(invoice)).toBe('racun_2026-003.pdf');
    const html = invoiceHtml(invoice, { ...customer, name: 'A <b> & B' }, profile);
    expect(html).toContain('A &lt;b&gt; &amp; B');
    expect(html).not.toContain('<b> &');
    expect(html).toContain('Sklic: SI00 2026-003');
    expect(html).toContain('<svg');
    expect(html).toContain('DDV ni obračunan');
    // Brez IBAN-a PDF nastane brez kode (7.2), z DDV pa ima vrstice DDV.
    const withVat = invoiceHtml({ ...invoice, vatRate: 22 }, customer, { ...profile, iban: '' });
    expect(withVat).not.toContain('<svg');
    expect(withVat).toContain('DDV 22 %');
  });
});

test('statistika leta (US-11)', () => {
  const inv = (customerId, customerName, issueDate, dueDate, price, paidDate = null) => ({
    customerId,
    customerName,
    issueDate,
    dueDate,
    paidDate,
    vatRate: 0,
    items: [{ quantity: 1, price }],
  });
  // Vzorec s skice v specifikaciji, danes je 20.11.2026.
  const invoices = [
    inv('k', 'Pekarna Klas d.o.o.', '2026-06-03', '2026-06-18', 180, '2026-06-10'),
    inv('m', 'Marko Kovač', '2026-09-15', '2026-09-30', 65.5, '2026-09-20'),
    inv('l', 'Studio Lipa d.o.o.', '2026-10-20', '2026-11-04', 120),
    inv('k', 'Pekarna Klas d.o.o.', '2026-11-10', '2026-11-25', 291),
    inv('l', 'Studio Lipa d.o.o.', '2025-12-01', '2025-12-15', 0.1, '2025-12-02'),
  ];
  const stats = yearStats(invoices, 2026, '2026-11-20');
  expect(stats.amounts).toEqual({ issued: 656.5, paid: 245.5, open: 291, overdue: 120 });
  expect(stats.counts).toEqual({ issued: 4, paid: 2, open: 1, overdue: 1 });
  expect(stats.months).toEqual([0, 0, 0, 0, 0, 180, 0, 0, 65.5, 120, 291, 0]);
  expect(stats.top).toEqual([
    { id: 'k', name: 'Pekarna Klas d.o.o.', total: 471 },
    { id: 'l', name: 'Studio Lipa d.o.o.', total: 120 },
    { id: 'm', name: 'Marko Kovač', total: 65.5 },
  ]);

  // Leto brez računov: vse 0.
  const empty = yearStats(invoices, 2027, '2026-11-20');
  expect(empty.amounts).toEqual({ issued: 0, paid: 0, open: 0, overdue: 0 });
  expect(empty.top).toEqual([]);

  expect(statsYears(invoices, 2026)).toEqual([2025, 2026]);
  expect(statsYears([], 2027)).toEqual([2027]);
});

describe('izvoz in uvoz', () => {
  const profile = {
    name: 'Janez Novak s.p.',
    address: 'Dunajska cesta 1',
    city: '1000 Ljubljana',
    taxNumber: '12345678',
    regNumber: '',
    iban: 'SI56191000000123438',
    email: '',
    vatPayer: true,
    vatRate: 22,
    defaultDueDays: 15,
  };
  const customers = [
    { id: 'c1', name: 'Čevljarstvo Žiga; "Šuštar" d.o.o.', address: 'Glavni trg 3', city: '3000 Celje', taxNumber: 'SI11111111', email: '' },
    { id: 'c2', name: 'Studio Lipa d.o.o.', address: 'Ulica 5', city: '2000 Maribor', taxNumber: '', email: '' },
  ];
  const invoices = [
    {
      id: 'i2',
      number: '2026-002',
      customerId: 'c2',
      issueDate: '2026-11-10',
      serviceDate: '2026-11-10',
      dueDate: '2026-11-25',
      paidDate: null,
      vatRate: 22,
      note: '',
      items: [{ description: 'Svetovanje', quantity: 1, unit: 'h', price: 10 }],
    },
    {
      id: 'i1',
      number: '2026-001',
      customerId: 'c1',
      issueDate: '2026-10-20',
      serviceDate: '2026-10-20',
      dueDate: '2026-11-04',
      paidDate: '2026-11-02',
      vatRate: 22,
      note: 'Hvala',
      items: [{ description: 'Izdelava spletne strani', quantity: 2, unit: 'kos', price: 1000.5 }],
    },
  ];
  const date = new Date(2026, 10, 20, 14, 5);
  const backupText = JSON.stringify(buildBackup(profile, customers, invoices, date));

  test('imena datotek z datumom in uro (US-10, US-12)', () => {
    expect(backupFileName(date)).toBe('racuni_kopija_20261120_1405.json');
    expect(csvFileName(date)).toBe('racuni_20261120_1405.csv');
  });

  test('kopija se prebere nazaj enaka (US-10)', () => {
    // Odvečna polja iz seznamov (število računov, ime stranke) ne gredo v kopijo.
    const withExtras = buildBackup(
      profile,
      customers.map((c) => ({ ...c, invoiceCount: 1 })),
      invoices.map((inv) => ({ ...inv, customerName: 'x' })),
      date
    );
    expect(JSON.stringify(withExtras)).toBe(backupText);
    expect(parseBackup(backupText)).toEqual({ profile, customers, invoices });
  });

  test('neveljavna kopija vrne napako (US-10)', () => {
    const data = JSON.parse(backupText);
    const broken = [
      'to ni JSON',
      '[]',
      JSON.stringify({ ...data, app: 'DrugaAplikacija' }),
      JSON.stringify({ ...data, version: 2 }),
      JSON.stringify({ ...data, profile: { ...profile, vatRate: '22' } }),
      JSON.stringify({ ...data, customers: [{ id: 'c1' }] }),
      // Račun s stranko, ki je v kopiji ni.
      JSON.stringify({ ...data, customers: [customers[1]] }),
      JSON.stringify({ ...data, invoices: [{ ...invoices[0], items: [] }] }),
      JSON.stringify({ ...data, invoices: [{ ...invoices[0], dueDate: '25.11.2026' }] }),
    ];
    for (const text of broken) {
      expect(() => parseBackup(text)).toThrow(BACKUP_ERROR);
    }
  });

  test('CSV za računovodjo (US-12)', () => {
    const lines = invoicesCsv(invoices, customers, '2026-11-20').split('\r\n');
    // BOM na začetku, da Excel prepozna UTF-8 in pokaže šumnike.
    expect(lines[0]).toBe('\uFEFF' + CSV_COLUMNS.join(';'));
    // Najstarejši račun prvi; polje s podpičjem in narekovaji je v narekovajih; decimalna vejica.
    expect(lines[1]).toBe(
      '2026-001;20.10.2026;20.10.2026;04.11.2026;"Čevljarstvo Žiga; ""Šuštar"" d.o.o.";SI11111111;2001,00;440,22;2441,22;Plačan;02.11.2026'
    );
    expect(lines[2]).toBe('2026-002;10.11.2026;10.11.2026;25.11.2026;Studio Lipa d.o.o.;;10,00;2,20;12,20;Odprt;');
    expect(lines[3]).toBe('');
    expect(lines).toHaveLength(4);
  });

  test('CSV brez računov ima samo imena stolpcev (US-12)', () => {
    expect(invoicesCsv([], [])).toBe('\uFEFF' + CSV_COLUMNS.join(';') + '\r\n');
  });
});
