import { useFocusEffect } from '@react-navigation/native';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Avatar, Card, Chip, EmptyState, styles } from '../components';
import { listInvoices } from '../db';
import { formatMoney, pluralSl, todayIso } from '../format';
import { statsYears, yearStats } from '../invoice';
import { colors, fonts } from '../theme';

const MONTHS = [
  'januar', 'februar', 'marec', 'april', 'maj', 'junij',
  'julij', 'avgust', 'september', 'oktober', 'november', 'december',
];
const INVOICE_FORMS = ['račun', 'računa', 'računi', 'računov'];

// Svetle barve delov na modri kartici; vsak del ima tudi napis in znesek, ne samo barve (NFR-12).
const PART_COLORS = { paid: '#7FE0A8', open: '#FFFFFF', overdue: '#FDB8B0' };
const PARTS = [
  { key: 'paid', label: 'Plačano' },
  { key: 'open', label: 'Odprto' },
  { key: 'overdue', label: 'Zapadlo' },
];

const CHART_HEIGHT = 110; // višina najvišjega stolpca v točkah

// Statistika leta (US-11): izdano s plačanim, odprtim in zapadlim, izdano po mesecih in največje stranke.
export default function StatsScreen() {
  const currentYear = Number(todayIso().slice(0, 4));
  const [invoices, setInvoices] = useState(null); // null = še nalaga
  const [year, setYear] = useState(currentYear);
  const [month, setMonth] = useState(null); // izbran mesec v grafikonu (0-11)

  useFocusEffect(
    useCallback(() => {
      listInvoices().then(setInvoices);
    }, [])
  );

  if (invoices === null) return <View style={styles.screen} />;

  const stats = yearStats(invoices, year);
  const max = Math.max(...stats.months);
  // Brez izbire je izbran zadnji mesec z zneskom.
  const selected = month ?? stats.months.findLastIndex((amount) => amount > 0);

  function selectYear(y) {
    setYear(y);
    setMonth(null);
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={local.years}>
        {statsYears(invoices, currentYear).map((y) => (
          <Chip key={y} label={String(y)} selected={y === year} onPress={() => selectYear(y)} />
        ))}
      </ScrollView>

      <View style={local.hero}>
        <Text style={local.heroLabel}>Izdano v letu {year}</Text>
        <Text style={local.heroTotal}>{formatMoney(stats.amounts.issued)}</Text>
        <Text style={local.heroLabel}>{pluralSl(stats.counts.issued, INVOICE_FORMS)}</Text>

        {/* Pas, razdeljen po deležih; flex pove, koliko prostora dobi vsak del. */}
        {stats.amounts.issued > 0 && (
          <View style={local.stack}>
            {PARTS.filter((part) => stats.amounts[part.key] > 0).map((part) => (
              <View
                key={part.key}
                style={{ flex: stats.amounts[part.key], backgroundColor: PART_COLORS[part.key] }}
              />
            ))}
          </View>
        )}
        <View style={local.parts}>
          {PARTS.map((part) => (
            <View key={part.key} style={local.part}>
              <View style={local.partHead}>
                <View style={[local.swatch, { backgroundColor: PART_COLORS[part.key] }]} />
                <Text style={local.partLabel}>{part.label}</Text>
              </View>
              <Text style={local.partAmount}>{formatMoney(stats.amounts[part.key])}</Text>
            </View>
          ))}
        </View>
      </View>

      {stats.counts.issued === 0 ? (
        <EmptyState
          title="V tem letu še ni računov."
          text="Ko izdaš prvi račun, bo tu pregled po mesecih in strankah."
        />
      ) : (
        <>
          <Text style={styles.sectionTitle}>Izdano po mesecih</Text>
          <Card>
            <View style={local.tip}>
              <Text style={styles.muted}>{MONTHS[selected]}</Text>
              <Text style={local.tipAmount}>{formatMoney(stats.months[selected])}</Text>
            </View>
            <View style={local.chart}>
              {stats.months.map((amount, index) => (
                <Pressable
                  key={index}
                  onPress={() => setMonth(index)}
                  accessibilityRole="button"
                  accessibilityLabel={`${MONTHS[index]}: ${formatMoney(amount)}`}
                  accessibilityState={{ selected: index === selected }}
                  style={local.column}
                >
                  <View
                    style={[
                      local.bar,
                      { height: (amount / max) * CHART_HEIGHT },
                      index === selected && local.barSelected,
                    ]}
                  />
                </Pressable>
              ))}
            </View>
            <View style={local.monthLabels}>
              {MONTHS.map((name, index) => (
                <Text key={name} style={[local.monthLabel, index === selected && local.monthSelected]}>
                  {name.charAt(0).toUpperCase()}
                </Text>
              ))}
            </View>
          </Card>

          <Text style={styles.sectionTitle}>Največje stranke</Text>
          <Card>
            {stats.top.map((customer) => (
              <View key={customer.id} style={local.customer}>
                <Avatar name={customer.name || '?'} size={32} />
                <View style={local.customerBody}>
                  <Text style={local.customerName} numberOfLines={1}>
                    {customer.name}
                  </Text>
                  <View style={[local.customerBar, { width: `${(customer.total / stats.top[0].total) * 100}%` }]} />
                </View>
                <Text style={local.customerAmount}>{formatMoney(customer.total)}</Text>
              </View>
            ))}
          </Card>
        </>
      )}
    </ScrollView>
  );
}

const local = StyleSheet.create({
  years: { gap: 8, paddingBottom: 14 },

  hero: { backgroundColor: colors.primary, borderRadius: 18, padding: 16, marginBottom: 18 },
  heroLabel: { fontFamily: fonts.semibold, fontSize: 14, color: colors.onPrimary, opacity: 0.9 },
  heroTotal: { fontFamily: fonts.extrabold, fontSize: 30, color: colors.onPrimary, marginVertical: 2 },
  stack: { flexDirection: 'row', gap: 2, height: 10, borderRadius: 5, overflow: 'hidden', marginTop: 14 },
  parts: { flexDirection: 'row', gap: 8, marginTop: 12 },
  part: { flex: 1, backgroundColor: 'rgba(255, 255, 255, 0.12)', borderRadius: 10, padding: 8 },
  partHead: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  swatch: { width: 9, height: 9, borderRadius: 2 },
  partLabel: { fontFamily: fonts.medium, fontSize: 12, color: colors.onPrimary },
  partAmount: { fontFamily: fonts.bold, fontSize: 14, color: colors.onPrimary, marginTop: 2, fontVariant: ['tabular-nums'] },

  tip: { alignItems: 'flex-end', marginBottom: 8 },
  tipAmount: { fontFamily: fonts.bold, fontSize: 17, color: colors.text, fontVariant: ['tabular-nums'] },
  chart: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    height: CHART_HEIGHT,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderStrong,
  },
  // Cel stolpec (tudi prazen del nad njim) je površina za dotik.
  column: { flex: 1, height: '100%', justifyContent: 'flex-end', paddingHorizontal: 3 },
  bar: { backgroundColor: colors.primary, borderTopLeftRadius: 4, borderTopRightRadius: 4 },
  barSelected: { backgroundColor: colors.primaryDark },
  monthLabels: { flexDirection: 'row', marginTop: 4 },
  monthLabel: { flex: 1, textAlign: 'center', fontFamily: fonts.medium, fontSize: 11, color: colors.muted },
  monthSelected: { fontFamily: fonts.extrabold, color: colors.text },

  customer: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6 },
  customerBody: { flex: 1 },
  customerName: { fontFamily: fonts.semibold, fontSize: 15, color: colors.text },
  customerBar: { height: 4, borderRadius: 2, backgroundColor: colors.primary, marginTop: 4 },
  customerAmount: { fontFamily: fonts.semibold, fontSize: 15, color: colors.text, fontVariant: ['tabular-nums'] },
});
