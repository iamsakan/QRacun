// Dokumenti za stranko: PDF računa (US-05) in besedilo opomina (US-08).
// PDF je HTML z vsemi podatki in kodo UPN QR, ki ga expo-print pretvori v PDF.
// PDF nastane v začasni mapi aplikacije (Paths.cache) in pride ven le, ko ga uporabnik deli (NFR-06).

import { File, Paths } from 'expo-file-system';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';

import { daysBetween, formatDate, formatMoney, formatNumber, pluralSl, todayIso } from './format';
import { VAT_EXEMPT_NOTE, invoiceReference, invoiceTotal, invoiceTotals, lineTotal } from './invoice';
import { colors } from './theme';
import { buildUpnQr, formatIban, isValidSlovenianIban, upnQrSvg } from './upnQr';

// Stran A4 v točkah (1/72 palca): 210 × 297 mm. Privzeto bi bil ameriški format Letter.
const A4 = { width: 595, height: 842 };

// Koda UPN QR za račun kot slika SVG ali null, če IBAN ali naziv s.p. manjka (US-04).
export function invoiceQrSvg(invoice, customer, profile, size) {
  const text = buildUpnQr(invoice, customer, profile);
  return text ? upnQrSvg(text, size) : null;
}

// Besedilo, ki ga vpiše uporabnik, za varen vpis v HTML: »<« bi sicer brskalnik razumel kot oznako.
function escapeHtml(text) {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// Vrstica besedila, ki se izpiše samo, če podatek obstaja (npr. davčna številka kupca).
function optionalLine(label, value) {
  return value ? `<br>${label}${escapeHtml(value)}` : '';
}

// Celoten račun kot stran HTML.
export function invoiceHtml(invoice, customer, profile) {
  const totals = invoiceTotals(invoice.items, invoice.vatRate);
  const qr = invoiceQrSvg(invoice, customer, profile, 120);

  const rows = invoice.items
    .map(
      (item) => `
        <tr>
          <td>${escapeHtml(item.description)}</td>
          <td class="num">${formatNumber(item.quantity)} ${escapeHtml(item.unit)}</td>
          <td class="num">${formatMoney(item.price)}</td>
          <td class="num">${formatMoney(lineTotal(item))}</td>
        </tr>`
    )
    .join('');

  // Pri zavezancu za DDV vrstice Brez DDV in DDV, sicer klavzula, zakaj DDV ni obračunan.
  const vatRows =
    invoice.vatRate > 0
      ? `<div><span>Brez DDV</span><span>${formatMoney(totals.net)}</span></div>
         <div><span>DDV ${formatNumber(invoice.vatRate)} %</span><span>${formatMoney(totals.vat)}</span></div>`
      : '';
  const vatNote = invoice.vatRate > 0 ? '' : `<p class="muted">${VAT_EXEMPT_NOTE}</p>`;
  const note = invoice.note ? `<p>${escapeHtml(invoice.note)}</p>` : '';

  // Brez veljavnega IBAN-a koda ne nastane in PDF je brez okvirja za plačilo (7.2).
  const payment = qr
    ? `<div class="pay">
        ${qr}
        <div>
          <b>Plačilo z UPN QR</b><br>
          Skenirajte kodo z mobilno banko.<br>
          IBAN: ${formatIban(profile.iban)}<br>
          Sklic: ${escapeHtml(invoiceReference(invoice.number))}<br>
          Namen: Plačilo računa ${escapeHtml(invoice.number)}<br>
          Znesek: ${formatMoney(totals.total)}
        </div>
      </div>`
    : '';

  return `<!DOCTYPE html>
<html lang="sl">
<head>
<meta charset="utf-8">
<title>Račun ${escapeHtml(invoice.number)}</title>
<style>
  @page { size: A4; margin: 18mm 16mm; }
  /* Sistemska pisava, ki jo ima vsaka naprava; PDF jo shrani v datoteko. */
  body { font-family: Arial, Helvetica, sans-serif; font-size: 10.5pt; line-height: 1.45; color: #161827; margin: 0; }
  .head { display: flex; justify-content: space-between; align-items: flex-start;
          border-bottom: 2.5pt solid ${colors.primary}; padding-bottom: 10pt; margin-bottom: 16pt; }
  .seller b { font-size: 13pt; }
  h1 { margin: 0; font-size: 24pt; color: ${colors.primary}; letter-spacing: 0.5pt; text-align: right; }
  .number { text-align: right; font-weight: bold; font-size: 12pt; }
  .two { display: flex; gap: 24pt; margin-bottom: 16pt; }
  .two > div { flex: 1; }
  .label { font-size: 8pt; text-transform: uppercase; letter-spacing: 0.8pt; color: #687083; font-weight: bold; margin-bottom: 2pt; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 8pt; }
  th { font-size: 8pt; text-transform: uppercase; letter-spacing: 0.6pt; color: #687083; text-align: left;
       border-bottom: 1pt solid #8A91A3; padding: 4pt 0; }
  td { padding: 6pt 0; border-bottom: 0.5pt solid #E3E6EF; vertical-align: top; }
  th.num, td.num { text-align: right; padding-left: 10pt; white-space: nowrap; }
  .totals { margin-left: auto; width: 50%; }
  .totals div { display: flex; justify-content: space-between; padding: 2pt 0; }
  .totals .grand { font-size: 14pt; font-weight: bold; border-top: 1.5pt solid #161827; margin-top: 4pt; padding-top: 5pt; }
  .muted { color: #687083; }
  .pay { display: flex; gap: 16pt; align-items: center; border: 1pt solid #8A91A3; border-radius: 6pt;
         padding: 12pt; margin-top: 20pt; page-break-inside: avoid; }
  .pay svg { flex: none; }
  .foot { margin-top: 18pt; font-size: 8.5pt; color: #687083; text-align: center; }
</style>
</head>
<body>
  <div class="head">
    <div class="seller">
      <b>${escapeHtml(profile.name)}</b><br>
      ${escapeHtml(profile.address)}, ${escapeHtml(profile.city)}
      ${optionalLine('Davčna številka: ', profile.taxNumber)}
      ${optionalLine('Matična številka: ', profile.regNumber)}
      ${optionalLine('E-pošta: ', profile.email)}
    </div>
    <div>
      <h1>RAČUN</h1>
      <div class="number">št. ${escapeHtml(invoice.number)}</div>
    </div>
  </div>

  <div class="two">
    <div>
      <div class="label">Kupec</div>
      <b>${escapeHtml(customer.name)}</b><br>
      ${escapeHtml(customer.address)}<br>
      ${escapeHtml(customer.city)}
      ${optionalLine('Davčna številka: ', customer.taxNumber)}
    </div>
    <div>
      <div class="label">Datumi</div>
      Datum izdaje: ${formatDate(invoice.issueDate)}<br>
      Datum storitve: ${formatDate(invoice.serviceDate)}<br>
      Rok plačila: <b>${formatDate(invoice.dueDate)}</b>
    </div>
  </div>

  <table>
    <tr><th>Opis</th><th class="num">Količina</th><th class="num">Cena</th><th class="num">Znesek</th></tr>
    ${rows}
  </table>

  <div class="totals">
    ${vatRows}
    <div class="grand"><span>Za plačilo</span><span>${formatMoney(totals.total)}</span></div>
  </div>
  ${vatNote}
  ${note}
  ${payment}

  <div class="foot">Račun je izdan elektronsko in je veljaven brez podpisa in žiga.</div>
</body>
</html>`;
}

// Ime datoteke: »racun_2026-005.pdf« (US-05).
export function invoiceFileName(invoice) {
  return `racun_${invoice.number}.pdf`;
}

// Izdela PDF in odpre sistemsko okno za deljenje (e-pošta, Viber, Drive ...).
// Če uporabnik okno zapre brez izbire, se ne zgodi nič (US-05, Preklic deljenja).
export async function shareInvoicePdf(invoice, customer, profile) {
  // expo-print da datoteki naključno ime, stranka pa naj dobi »racun_2026-004.pdf«.
  // Zato vzamemo vsebino PDF-ja kot base64 in jo sami zapišemo v datoteko s pravim imenom.
  // (Premik datoteke od expo-print je Android zavrnil z »Missing 'READ' permission«, tako se mu izognemo.)
  const { base64 } = await Print.printToFileAsync({ html: invoiceHtml(invoice, customer, profile), ...A4, base64: true });
  const pdf = new File(Paths.cache, invoiceFileName(invoice));
  pdf.create({ overwrite: true });
  await pdf.write(base64, { encoding: 'base64' });
  await Sharing.shareAsync(pdf.uri, {
    mimeType: 'application/pdf',
    UTI: 'com.adobe.pdf',
    dialogTitle: `Račun ${invoice.number}`,
  });
}

// Odpre sistemski predogled tiskanja z računom na strani A4 (US-05).
export async function printInvoice(invoice, customer, profile) {
  await Print.printAsync({ html: invoiceHtml(invoice, customer, profile), ...A4 });
}

// Besedilo opomina za zapadel račun (US-08): številka, znesek, dnevi zamude, IBAN in sklic.
export function reminderText(invoice, profile, today = todayIso()) {
  const days = pluralSl(daysBetween(invoice.dueDate, today), ['dan', 'dneva', 'dnevi', 'dni']);
  const bank = isValidSlovenianIban(profile.iban)
    ? `IBAN: ${formatIban(profile.iban)}\nSklic: ${invoiceReference(invoice.number)}\nPrejemnik: ${profile.name}\n\n`
    : '';
  return (
    'Spoštovani,\n\n' +
    `opozarjamo vas, da račun št. ${invoice.number} z dne ${formatDate(invoice.issueDate)} ` +
    `v znesku ${formatMoney(invoiceTotal(invoice))} še ni poravnan. ` +
    `Rok plačila je bil ${formatDate(invoice.dueDate)}, kar pomeni ${days} zamude.\n\n` +
    'Prosimo, da znesek poravnate čim prej.\n\n' +
    bank +
    'Če ste račun medtem že plačali, se vam zahvaljujemo in to sporočilo prezrite.\n\n' +
    `Lep pozdrav,\n${profile.name}`
  );
}
