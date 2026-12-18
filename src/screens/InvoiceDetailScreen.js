import { useFocusEffect } from '@react-navigation/native';
import { useCallback, useState } from 'react';
import { Alert, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { SvgXml } from 'react-native-svg';

import { Button, Card, EmptyState, Row, StatusChip, styles } from '../components';
import { deleteInvoice, getCustomer, getInvoice, getProfile, setInvoicePaid } from '../db';
import { daysBetween, formatDate, formatMoney, formatNumber, pluralSl, todayIso } from '../format';
import { VAT_EXEMPT_NOTE, invoiceReference, invoiceStatus, invoiceTotals, lineTotal } from '../invoice';
import { invoiceQrSvg, printInvoice, reminderText, shareInvoicePdf } from '../pdf';
import { colors, fonts } from '../theme';
import { formatIban } from '../upnQr';

// Podrobnosti računa: kupec, stanje, postavke, zneski in datumi (US-06),
// koda UPN QR (US-04), PDF in tiskanje (US-05), opomin (US-08),
// označevanje plačila, urejanje, podvajanje in brisanje (US-09).
export default function InvoiceDetailScreen({ navigation, route }) {
  const { id } = route.params;
  // undefined = še nalaga, null = račun ne obstaja (npr. izbrisan na drugi napravi)
  const [invoice, setInvoice] = useState(undefined);
  const [customer, setCustomer] = useState(null);
  const [profile, setProfile] = useState(null); // podatki s.p. za kodo UPN QR, PDF in opomin
  const [sharing, setSharing] = useState(false); // PDF se izdeluje
  const [message, setMessage] = useState(''); // potrditev zadnjega dejanja, npr. »Račun označen kot plačan.«

  // Ob vsakem prikazu znova preberemo račun, npr. po vrnitvi z urejanja.
  useFocusEffect(
    useCallback(() => {
      setMessage('');
      async function load() {
        const saved = await getInvoice(id);
        setInvoice(saved);
        if (!saved) return;
        setCustomer(await getCustomer(saved.customerId));
        setProfile(await getProfile());
        navigation.setOptions({ title: `Račun ${saved.number}` });
      }
      load();
    }, [id, navigation])
  );

  if (invoice === undefined) return <View style={styles.screen} />;
  if (invoice === null) {
    return (
      <View style={styles.screen}>
        <EmptyState icon="invoices" title="Račun ne obstaja več." text="Morda je bil izbrisan." />
      </View>
    );
  }

  const today = todayIso();
  // Koda UPN QR ali null, če v Nastavitvah ni veljavnega IBAN-a ali naziva s.p. (US-04).
  const qr = customer && profile ? invoiceQrSvg(invoice, customer, profile) : null;
  const status = invoiceStatus(invoice, today);
  const totals = invoiceTotals(invoice.items, invoice.vatRate);
  const daysLate = daysBetween(invoice.dueDate, today);

  // Plačan račun dobi današnji datum plačila, neplačan ga izgubi (US-06).
  async function togglePaid() {
    const paidDate = invoice.paidDate ? null : today;
    await setInvoicePaid(id, paidDate);
    setInvoice({ ...invoice, paidDate });
    setMessage(paidDate ? 'Račun označen kot plačan.' : 'Račun je spet odprt.');
  }

  // PDF nastane šele ob tapu; med izdelavo je gumb zaseden (vrtavka).
  async function sharePdf() {
    setSharing(true);
    try {
      await shareInvoicePdf(invoice, customer, profile);
    } catch (error) {
      Alert.alert('PDF ni uspel', error.message);
    } finally {
      setSharing(false);
    }
  }

  async function print() {
    try {
      await printInvoice(invoice, customer, profile);
    } catch (error) {
      Alert.alert('Tiskanje ni uspelo', error.message);
    }
  }

  // Opomin je besedilo, ki ga uporabnik pošlje po e-pošti, SMS ali Vibru (sistemsko okno za deljenje).
  function sendReminder() {
    Share.share({ title: `Opomin za račun ${invoice.number}`, message: reminderText(invoice, profile, today) });
  }

  // Brisanje zahteva potrditev v sistemskem oknu (US-09, Preklic brisanja).
  function confirmDelete() {
    Alert.alert('Izbriši račun', `Račun ${invoice.number} bo trajno izbrisan.`, [
      { text: 'Prekliči', style: 'cancel' },
      {
        text: 'Izbriši',
        style: 'destructive',
        onPress: async () => {
          await deleteInvoice(id);
          navigation.goBack();
        },
      },
    ]);
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <View style={local.header}>
        <View style={local.customer}>
          <Text style={local.customerName}>{customer?.name}</Text>
          {customer ? (
            <Text style={styles.muted}>
              {customer.address}, {customer.city}
            </Text>
          ) : null}
        </View>
        <StatusChip status={status} />
      </View>

      <Card>
        {invoice.items.map((item, index) => (
          <View key={index} style={local.item}>
            <View style={local.itemBody}>
              <Text style={styles.text}>{item.description}</Text>
              <Text style={styles.muted}>
                {formatNumber(item.quantity)} {item.unit} × {formatMoney(item.price)}
              </Text>
            </View>
            <Text style={local.itemTotal}>{formatMoney(lineTotal(item))}</Text>
          </View>
        ))}
        <View style={styles.divider} />
        {invoice.vatRate > 0 && (
          <>
            <Row label="Brez DDV" value={formatMoney(totals.net)} />
            <Row label={`DDV ${formatNumber(invoice.vatRate)} %`} value={formatMoney(totals.vat)} />
          </>
        )}
        <Row label="Za plačilo" value={formatMoney(totals.total)} strong />
      </Card>
      {invoice.vatRate > 0 ? null : <Text style={[styles.muted, local.vatNote]}>{VAT_EXEMPT_NOTE}</Text>}

      <Card>
        <Row label="Datum izdaje" value={formatDate(invoice.issueDate)} />
        <Row label="Datum storitve" value={formatDate(invoice.serviceDate)} />
        <Row label="Rok plačila" value={formatDate(invoice.dueDate)} />
        {status === 'overdue' && (
          <Text style={local.late}>{pluralSl(daysLate, ['dan', 'dneva', 'dnevi', 'dni'])} zamude</Text>
        )}
        {invoice.paidDate ? <Row label="Plačano" value={formatDate(invoice.paidDate)} /> : null}
        {invoice.note ? (
          <>
            <View style={styles.divider} />
            <Text style={styles.muted}>Opomba</Text>
            <Text style={styles.text}>{invoice.note}</Text>
          </>
        ) : null}
      </Card>

      <Card style={local.qrCard}>
        <Text style={local.qrTitle}>Plačilo z UPN QR</Text>
        {qr ? (
          <>
            <Text style={[styles.muted, local.center]}>Stranka kodo skenira z mobilno banko</Text>
            <View style={local.qr} accessible accessibilityLabel="Koda UPN QR za plačilo računa">
              <SvgXml xml={qr} width={QR_SIZE} height={QR_SIZE} />
            </View>
            <Row label="IBAN" value={formatIban(profile.iban)} />
            <Row label="Sklic" value={invoiceReference(invoice.number)} />
          </>
        ) : (
          <Text style={[styles.error, local.center]}>
            UPN QR ni na voljo. V nastavitvah vpiši veljaven IBAN in podatke s.p.
          </Text>
        )}
      </Card>

      <Button title="Pošlji PDF" onPress={sharePdf} loading={sharing} disabled={!profile} />
      <View style={styles.buttons}>
        <Button
          title={invoice.paidDate ? 'Označi kot neplačan' : 'Označi kot plačan'}
          variant="secondary"
          onPress={togglePaid}
          style={local.paid}
        />
        <Button title="Tiskanje" variant="secondary" onPress={print} disabled={!profile} style={local.half} />
      </View>
      {message ? <Text style={local.success}>{message}</Text> : null}
      {status === 'overdue' && <Button title="Pošlji opomin" variant="secondary" onPress={sendReminder} />}

      <View style={[styles.buttons, local.manage]}>
        <Button
          title="Uredi"
          variant="secondary"
          onPress={() => navigation.navigate('UrediRacun', { id })}
          style={local.half}
        />
        <Button
          title="Podvoji"
          variant="secondary"
          onPress={() => navigation.navigate('UrediRacun', { duplicateOf: id })}
          style={local.half}
        />
      </View>
      <Button title="Izbriši račun" variant="danger" onPress={confirmDelete} />
    </ScrollView>
  );
}

const QR_SIZE = 210; // velikost kode na zaslonu v točkah

const local = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, marginBottom: 14 },
  customer: { flex: 1 },
  customerName: { fontFamily: fonts.extrabold, fontSize: 20, color: colors.text, marginBottom: 2 },
  item: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, paddingVertical: 5 },
  itemBody: { flex: 1 },
  itemTotal: { fontFamily: fonts.semibold, fontSize: 15, color: colors.text, fontVariant: ['tabular-nums'] },
  vatNote: { marginTop: -6, marginBottom: 14 },
  success: { fontFamily: fonts.semibold, fontSize: 15, color: colors.paid, textAlign: 'center', marginBottom: 10 },
  manage: { marginTop: 14 },
  half: { flex: 1 },
  paid: { flex: 1.5 }, // »Označi kot neplačan« je daljši napis
  qrCard: { alignItems: 'stretch' },
  qrTitle: { fontFamily: fonts.bold, fontSize: 17, color: colors.text, textAlign: 'center' },
  center: { textAlign: 'center', marginTop: 2 },
  qr: { alignSelf: 'center', marginVertical: 12 },
  late: { fontFamily: fonts.semibold, fontSize: 14, color: colors.overdue, textAlign: 'right', marginBottom: 4 },
});
