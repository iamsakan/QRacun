import { useFocusEffect } from '@react-navigation/native';
import { useCallback, useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Button, Card, EmptyState, Row, StatusChip, styles } from '../components';
import { deleteInvoice, getCustomer, getInvoice, setInvoicePaid } from '../db';
import { daysBetween, formatDate, formatMoney, formatNumber, pluralSl, todayIso } from '../format';
import { VAT_EXEMPT_NOTE, invoiceStatus, invoiceTotals, lineTotal } from '../invoice';
import { colors, fonts } from '../theme';

// Podrobnosti računa: kupec, stanje, postavke, zneski in datumi (US-06),
// označevanje plačila, urejanje, podvajanje in brisanje (US-09).
export default function InvoiceDetailScreen({ navigation, route }) {
  const { id } = route.params;
  // undefined = še nalaga, null = račun ne obstaja (npr. izbrisan na drugi napravi)
  const [invoice, setInvoice] = useState(undefined);
  const [customer, setCustomer] = useState(null);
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

      <Button
        title={invoice.paidDate ? 'Označi kot neplačan' : 'Označi kot plačan'}
        variant="secondary"
        onPress={togglePaid}
      />
      {message ? <Text style={local.success}>{message}</Text> : null}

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
  late: { fontFamily: fonts.semibold, fontSize: 14, color: colors.overdue, textAlign: 'right', marginBottom: 4 },
});
