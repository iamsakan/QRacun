import { useFocusEffect } from '@react-navigation/native';
import { useCallback, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';

import { Button, Chip, EmptyState, SearchField, StatusChip, styles } from '../components';
import { listInvoices } from '../db';
import { formatDate, formatMoney, pluralSl, searchKey } from '../format';
import { invoiceStatus, invoiceTotal } from '../invoice';
import { colors, fonts, spacing } from '../theme';

// Filtri po stanju (US-07). value null pomeni vse račune.
const FILTERS = [
  { label: 'Vsi', value: null },
  { label: 'Odprti', value: 'open' },
  { label: 'Zapadli', value: 'overdue' },
  { label: 'Plačani', value: 'paid' },
];

const INVOICE_FORMS = ['račun', 'računa', 'računi', 'računov'];

// Začetni zaslon: povzetek, iskanje, filtri in seznam računov (US-06, US-07).
export default function InvoicesScreen({ navigation }) {
  const [invoices, setInvoices] = useState(null); // null = še nalaga
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState(null);

  // Ob vsakem prikazu zavihka znova preberemo račune. Znesek in stanje izračunamo tu,
  // ker se ne shranjujeta: račun postane »Zapadel« sam, ko mine rok (8.5).
  useFocusEffect(
    useCallback(() => {
      listInvoices().then((list) =>
        setInvoices(list.map((inv) => ({ ...inv, total: invoiceTotal(inv), status: invoiceStatus(inv) })))
      );
    }, [])
  );

  if (invoices === null) return <View style={styles.screen} />;

  // Povzetek: vsota in število odprtih in zapadlih računov.
  const open = invoices.filter((inv) => inv.status === 'open');
  const overdue = invoices.filter((inv) => inv.status === 'overdue');
  const sum = (list) => list.reduce((total, inv) => total + inv.total, 0);

  // Iskanje po stranki ali številki, nato filter po stanju.
  const key = searchKey(query.trim());
  const shown = invoices.filter(
    (inv) =>
      (searchKey(inv.customerName).includes(key) || inv.number.includes(key)) &&
      (filter === null || inv.status === filter)
  );

  const header =
    invoices.length > 0 ? (
      <>
        <Summary
          open={sum(open)}
          openCount={open.length}
          overdue={sum(overdue)}
          overdueCount={overdue.length}
          onOverduePress={() => setFilter('overdue')}
        />
        <SearchField value={query} onChangeText={setQuery} placeholder="Išči po stranki ali številki" />
        <View style={[styles.chips, local.filters]}>
          {FILTERS.map((f) => (
            <Chip key={f.label} label={f.label} selected={filter === f.value} onPress={() => setFilter(f.value)} />
          ))}
        </View>
      </>
    ) : null;

  return (
    <View style={styles.screen}>
      <FlatList
        data={shown}
        keyExtractor={(inv) => inv.id}
        contentContainerStyle={styles.listContent}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={header}
        renderItem={({ item }) => (
          <InvoiceRow invoice={item} onPress={() => navigation.navigate('Racun', { id: item.id })} />
        )}
        ListEmptyComponent={
          invoices.length === 0 ? (
            <EmptyState
              icon="invoices"
              title="Še nimaš računov"
              text="Izdaj prvi račun. Najprej boš izbral ali dodal stranko."
            />
          ) : (
            <EmptyState title="Ni računov za ta prikaz." text="Spremeni iskanje ali izberi drug filter." />
          )
        }
      />
      <Button title="+ Nov račun" onPress={() => navigation.navigate('UrediRacun')} style={styles.fab} />
    </View>
  );
}

// Indigo kartica s skupnim zneskom, ki ga podjetnik še pričakuje, razdeljenim na odprto in zapadlo.
// Tap na »Zapadlo« vklopi filter Zapadli.
function Summary({ open, openCount, overdue, overdueCount, onOverduePress }) {
  return (
    <View style={summary.card}>
      <Text style={summary.label}>Še pričakujem</Text>
      <Text style={summary.total}>{formatMoney(open + overdue)}</Text>
      <View style={summary.parts}>
        <View style={[summary.part, summary.open]}>
          <Text style={[summary.partLabel, summary.openText]}>Odprto</Text>
          <Text style={[summary.amount, summary.openText]}>{formatMoney(open)}</Text>
          <Text style={[summary.count, summary.openText]}>{pluralSl(openCount, INVOICE_FORMS)}</Text>
        </View>
        <Pressable
          onPress={onOverduePress}
          accessibilityRole="button"
          accessibilityLabel={`Zapadlo ${formatMoney(overdue)}, prikaži zapadle račune`}
          style={({ pressed }) => [summary.part, summary.overdue, pressed && summary.pressed]}
        >
          <Text style={[summary.partLabel, summary.overdueText]}>Zapadlo ›</Text>
          <Text style={[summary.amount, summary.overdueText]}>{formatMoney(overdue)}</Text>
          <Text style={[summary.count, summary.overdueText]}>{pluralSl(overdueCount, INVOICE_FORMS)}</Text>
        </Pressable>
      </View>
    </View>
  );
}

// Ena vrstica: barvni rob po stanju, stranka, številka in rok, znesek in oznaka stanja.
function InvoiceRow({ invoice, onPress }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [row.base, pressed && row.pressed]}
    >
      <View style={[row.bar, { backgroundColor: colors[invoice.status] }]} />
      <View style={row.body}>
        <Text style={row.customer} numberOfLines={1}>
          {invoice.customerName}
        </Text>
        <Text style={row.meta}>
          {invoice.number} · rok {formatDate(invoice.dueDate)}
        </Text>
      </View>
      <View style={row.right}>
        <Text style={row.amount}>{formatMoney(invoice.total)}</Text>
        <StatusChip status={invoice.status} />
      </View>
    </Pressable>
  );
}

const local = StyleSheet.create({
  filters: { marginBottom: 14 },
});

const summary = StyleSheet.create({
  card: { backgroundColor: colors.primary, borderRadius: 18, padding: spacing, marginBottom: 14 },
  label: { fontFamily: fonts.semibold, fontSize: 14, color: colors.onPrimary, opacity: 0.85 },
  total: { fontFamily: fonts.extrabold, fontSize: 30, color: colors.onPrimary, marginTop: 2 },
  parts: { flexDirection: 'row', gap: 10, marginTop: 12 },
  part: { flex: 1, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10 },
  // Odprto v obrnjenih barvah kartice (belo z indigo besedilom), Zapadlo rdeče.
  open: { backgroundColor: colors.card },
  openText: { color: colors.primaryDark },
  overdue: { backgroundColor: colors.overdueBg },
  overdueText: { color: colors.overdue },
  pressed: { opacity: 0.85 },
  partLabel: { fontFamily: fonts.semibold, fontSize: 13 },
  amount: { fontFamily: fonts.extrabold, fontSize: 17, marginTop: 2, fontVariant: ['tabular-nums'] },
  count: { fontFamily: fonts.medium, fontSize: 12, marginTop: 1 },
});

const row = StyleSheet.create({
  base: {
    minHeight: 68,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 10,
    paddingRight: 14,
    paddingLeft: 18, // prostor za barvni rob
    marginBottom: 8,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
    overflow: 'hidden', // barvni rob sledi zaobljenim vogalom
  },
  pressed: { backgroundColor: colors.primarySoft, borderColor: colors.primary },
  bar: { position: 'absolute', left: 0, top: 0, bottom: 0, width: 5 },
  body: { flex: 1 },
  customer: { fontFamily: fonts.bold, fontSize: 16, color: colors.text },
  meta: { fontFamily: fonts.regular, fontSize: 14, color: colors.muted, marginTop: 2 },
  right: { alignItems: 'flex-end', gap: 4 },
  amount: { fontFamily: fonts.bold, fontSize: 16, color: colors.text, fontVariant: ['tabular-nums'] },
});
