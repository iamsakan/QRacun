import { useEffect, useRef, useState } from 'react';
import { FlatList, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Avatar, Button, Card, Chip, DateField, EmptyState, Field, FormScroll, Row, SearchField, styles } from '../components';
import { getCustomer, getInvoice, getProfile, listCustomers, nextNumberFor, saveInvoice } from '../db';
import { addDays, daysBetween, formatAmount, formatMoney, formatNumber, parseNumber, searchKey, todayIso } from '../format';
import { VAT_EXEMPT_NOTE, invoiceTotals, lineTotal, validateInvoice } from '../invoice';
import { colors, fonts, spacing } from '../theme';

// Hitra izbira roka plačila, enaka kot v Nastavitvah.
const DUE_DAYS = [8, 15, 30, 60];

// Postavka v obrazcu. Količina in cena sta besedilo, ker ju uporabnik tipka (»25,50«);
// v števili ju pretvori parseNumber. key loči postavke med seboj, ko katero odstraniš.
function emptyItem(key) {
  return { key, description: '', quantity: '1', unit: 'kos', price: '' };
}

// Postavka iz obrazca -> števila za izračun in shranjevanje. Neveljavna števila štejejo kot 0.
function toNumbers(item) {
  return {
    description: item.description,
    unit: item.unit,
    quantity: parseNumber(item.quantity) || 0,
    price: parseNumber(item.price) || 0,
  };
}

// Shranjena postavka -> postavka v obrazcu (števila kot besedilo z vejico: 25.5 -> '25,50').
function toFormItem(item, key) {
  return {
    key,
    description: item.description,
    quantity: formatNumber(item.quantity),
    unit: item.unit,
    price: formatAmount(item.price),
  };
}

// Ali je besedilo število, večje od 0 (»1,5« da, »0«, »-2« in »abc« ne).
function isPositive(text) {
  return parseNumber(text) > 0;
}

// Obrazec Nov račun (US-03): stranka, datumi, postavke, opomba in sproten izračun zneska.
// Isti obrazec služi za urejanje (route.params.id) in podvajanje (route.params.duplicateOf) računa (US-09).
export default function InvoiceEditScreen({ navigation, route }) {
  const id = route.params?.id;
  const duplicateOf = route.params?.duplicateOf;
  const today = todayIso();
  const [customers, setCustomers] = useState([]);
  const [customer, setCustomer] = useState(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [issueDate, setIssueDate] = useState(today);
  const [serviceDate, setServiceDate] = useState(today);
  const [dueDate, setDueDate] = useState(addDays(today, 15));
  const [vatRate, setVatRate] = useState(0);
  const [items, setItems] = useState([emptyItem(1)]);
  const [note, setNote] = useState('');
  const [number, setNumber] = useState('');
  const [saving, setSaving] = useState(false);
  const [showErrors, setShowErrors] = useState(false); // napake se pokažejo po prvem tapu »Ustvari račun«
  const nextKey = useRef(2); // naslednji key za novo postavko
  const insets = useSafeAreaInsets(); // višina sistemske vrstice na dnu zaslona

  // Ob odprtju: stranke za izbiro, privzete vrednosti iz Nastavitev in pri urejanju
  // ali podvajanju še podatki obstoječega računa.
  useEffect(() => {
    navigation.setOptions({ title: id ? 'Uredi račun' : 'Nov račun' });

    async function load() {
      const [list, profile] = await Promise.all([listCustomers(), getProfile()]);
      setCustomers(list);
      // Nov in podvojen račun: DDV iz trenutnih Nastavitev, rok = danes + privzeti rok.
      setVatRate(profile.vatPayer ? profile.vatRate : 0);
      setDueDate(addDays(today, profile.defaultDueDays));

      if (!id && !duplicateOf) return; // nov račun
      const source = await getInvoice(id ?? duplicateOf);
      if (!source) return; // račun je bil medtem izbrisan
      setItems(source.items.map((item, index) => toFormItem(item, index + 1)));
      nextKey.current = source.items.length + 1;
      setNote(source.note ?? '');

      if (id) {
        // Urejanje: vse ostane, kot je bilo, tudi stopnja DDV in številka (8.6.3).
        setCustomer(await getCustomer(source.customerId));
        setIssueDate(source.issueDate);
        setServiceDate(source.serviceDate);
        setDueDate(source.dueDate);
        setVatRate(source.vatRate);
        setNumber(source.number);
      } else {
        // Podvajanje: ista stranka, če še obstaja, in današnji datumi (US-09).
        setCustomer(list.find((c) => c.id === source.customerId) ?? null);
      }
    }
    load();
  }, [id, duplicateOf, today, navigation]);

  // Nova stranka, dodana z »+ Nova stranka« v oknu za izbiro (F7.4): osveži seznam in jo izberi.
  const newCustomerId = route.params?.newCustomerId;
  useEffect(() => {
    if (!newCustomerId) return;
    listCustomers().then((list) => {
      setCustomers(list);
      setCustomer(list.find((c) => c.id === newCustomerId) ?? null);
    });
  }, [newCustomerId]);

  // Številka, ki jo bo račun dobil; odvisna je od leta v datumu izdaje (8.6.3).
  // Pri urejanju se številka ne spremeni.
  useEffect(() => {
    if (!id) nextNumberFor(issueDate).then(setNumber);
  }, [id, issueDate]);

  // Ko se spremeni datum izdaje, se rok premakne za enako število dni,
  // datum storitve pa sledi, dokler je enak datumu izdaje.
  function changeIssueDate(date) {
    setDueDate(addDays(date, daysBetween(issueDate, dueDate)));
    if (serviceDate === issueDate) setServiceDate(date);
    setIssueDate(date);
  }

  function changeItem(key, field, value) {
    setItems((current) => current.map((item) => (item.key === key ? { ...item, [field]: value } : item)));
  }

  function addItem() {
    setItems((current) => [...current, emptyItem(nextKey.current++)]);
  }

  function removeItem(key) {
    setItems((current) => current.filter((item) => item.key !== key));
  }

  const totals = invoiceTotals(items.map(toNumbers), vatRate);
  const dueDays = daysBetween(issueDate, dueDate);

  // Napake se izračunajo ob vsakem izrisu, zato izginejo, takoj ko uporabnik popravi polje.
  const invoice = { customerId: customer?.id, issueDate, dueDate, items: items.map(toNumbers) };
  const errors = showErrors ? validateInvoice(invoice) : [];

  async function save() {
    if (validateInvoice(invoice).length > 0) {
      setShowErrors(true);
      return; // račun ne nastane
    }
    setSaving(true);
    const savedId = await saveInvoice({
      id, // pri novem in podvojenem računu undefined, zato nastane nov račun
      customerId: customer.id,
      issueDate,
      serviceDate,
      dueDate,
      vatRate,
      note,
      items: items.map(toNumbers),
    });
    if (id) {
      navigation.goBack(); // nazaj na podrobnosti, ki ob prikazu znova preberejo račun
    } else {
      // replace: obrazec zamenjajo podrobnosti, zato »nazaj« vodi na seznam računov (US-03).
      navigation.replace('Racun', { id: savedId });
    }
  }

  const footer = (
    <View style={[local.footer, { paddingBottom: Math.max(insets.bottom, spacing) }]}>
      <View style={local.footerRow}>
        <View>
          <Text style={local.footerLabel}>Za plačilo</Text>
          <Text style={local.footerTotal}>{formatMoney(totals.total)}</Text>
        </View>
        <Text style={local.footerNote}>{vatRate > 0 ? `z DDV ${formatNumber(vatRate)} %` : 'DDV ni obračunan'}</Text>
      </View>
      {errors.map((message) => (
        <Text key={message} style={[styles.error, local.footerError]}>
          {message}
        </Text>
      ))}
      <Button
        title={id ? 'Shrani spremembe' : 'Ustvari račun'}
        onPress={save}
        loading={saving}
        style={local.footerButton}
      />
    </View>
  );

  return (
    <FormScroll footer={footer}>
      <CustomerField
        customer={customer}
        error={showErrors && !customer}
        onPress={() => setPickerOpen(true)}
      />

      <View style={local.dates}>
        <View style={local.date}>
          <DateField label="Datum izdaje" value={issueDate} onChange={changeIssueDate} />
        </View>
        <View style={local.date}>
          <DateField label="Datum storitve" value={serviceDate} onChange={setServiceDate} />
        </View>
      </View>
      <DateField
        label="Rok plačila"
        value={dueDate}
        onChange={setDueDate}
        error={showErrors && dueDate < issueDate ? 'Pred datumom izdaje' : undefined}
      />
      <View style={[styles.chips, local.dueChips]}>
        {DUE_DAYS.map((days) => (
          <Chip
            key={days}
            label={`${days} dni`}
            selected={dueDays === days}
            onPress={() => setDueDate(addDays(issueDate, days))}
          />
        ))}
      </View>

      <View style={local.itemsHeader}>
        <Text style={styles.sectionTitle}>Postavke</Text>
        {number ? <Text style={styles.muted}>številka {number}</Text> : null}
      </View>
      {items.map((item, index) => (
        <ItemCard
          key={item.key}
          item={item}
          index={index}
          canRemove={items.length > 1}
          showErrors={showErrors}
          onChange={(field, value) => changeItem(item.key, field, value)}
          onRemove={() => removeItem(item.key)}
        />
      ))}
      <Pressable
        onPress={addItem}
        accessibilityRole="button"
        style={({ pressed }) => [local.addItem, pressed && local.addItemPressed]}
      >
        <Text style={local.addItemText}>+ Dodaj postavko</Text>
      </Pressable>

      {vatRate > 0 ? (
        <Card>
          <Row label="Brez DDV" value={formatMoney(totals.net)} />
          <Row label={`DDV ${formatNumber(vatRate)} %`} value={formatMoney(totals.vat)} />
          <Row label="Za plačilo" value={formatMoney(totals.total)} strong />
        </Card>
      ) : (
        <Text style={[styles.muted, local.vatNote]}>{VAT_EXEMPT_NOTE}</Text>
      )}

      <Field
        label="Opomba"
        value={note}
        onChangeText={setNote}
        placeholder="npr. Hvala za zaupanje."
        multiline
        maxLength={500}
      />

      <CustomerPicker
        visible={pickerOpen}
        customers={customers}
        selectedId={customer?.id}
        onSelect={(c) => {
          setCustomer(c);
          setPickerOpen(false);
        }}
        onClose={() => setPickerOpen(false)}
        onNew={() => {
          setPickerOpen(false);
          navigation.navigate('UrediStranko', { returnToInvoice: true });
        }}
      />
    </FormScroll>
  );
}

// Polje Stranka: izbrana stranka z začetnico in naslovom ali poziv »Izberi stranko«.
function CustomerField({ customer, error, onPress }) {
  return (
    <View style={local.fieldWrap}>
      <Text style={local.label}>
        Stranka<Text style={local.star}> *</Text>
      </Text>
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={customer ? `Stranka: ${customer.name}` : 'Izberi stranko'}
        style={({ pressed }) => [local.customerBox, pressed && local.customerPressed, error && local.customerError]}
      >
        {customer ? (
          <>
            <Avatar name={customer.name} size={36} />
            <View style={local.customerBody}>
              <Text style={local.customerName} numberOfLines={1}>
                {customer.name}
              </Text>
              <Text style={local.customerAddress} numberOfLines={1}>
                {customer.address}, {customer.city}
              </Text>
            </View>
          </>
        ) : (
          <Text style={local.customerPlaceholder}>Izberi stranko</Text>
        )}
        <Text style={local.chevron}>⌄</Text>
      </Pressable>
      {error && <Text style={local.fieldError}>Izberi stranko.</Text>}
    </View>
  );
}

// Ena postavka: opis, količina, enota, cena in znesek postavke.
function ItemCard({ item, index, canRemove, showErrors, onChange, onRemove }) {
  const total = lineTotal(toNumbers(item));
  return (
    <Card style={local.item}>
      <View style={local.itemTop}>
        <Field
          label={`Postavka ${index + 1}`}
          required
          value={item.description}
          onChangeText={(v) => onChange('description', v)}
          placeholder="Opis storitve ali izdelka"
          error={showErrors && !item.description.trim() ? 'Obvezen podatek' : undefined}
          maxLength={200}
          style={local.itemDescription}
        />
        {canRemove && (
          <Pressable
            onPress={onRemove}
            accessibilityRole="button"
            accessibilityLabel={`Odstrani postavko ${index + 1}`}
            hitSlop={4}
            style={({ pressed }) => [local.remove, pressed && local.removePressed]}
          >
            <Text style={local.removeText}>✕</Text>
          </Pressable>
        )}
      </View>
      <View style={local.itemNumbers}>
        <Field
          label="Količina"
          value={item.quantity}
          onChangeText={(v) => onChange('quantity', v)}
          keyboardType="decimal-pad"
          error={showErrors && !isPositive(item.quantity) ? 'Več od 0' : undefined}
          maxLength={10}
          style={local.quantity}
        />
        <Field
          label="Enota"
          value={item.unit}
          onChangeText={(v) => onChange('unit', v)}
          maxLength={10}
          style={local.unit}
        />
        <Field
          label="Cena €"
          value={item.price}
          onChangeText={(v) => onChange('price', v)}
          keyboardType="decimal-pad"
          placeholder="0,00"
          error={showErrors && !isPositive(item.price) ? 'Več od 0' : undefined}
          maxLength={12}
          style={local.price}
        />
      </View>
      <Text style={local.lineTotal}>
        Znesek: <Text style={local.lineTotalValue}>{formatMoney(total)}</Text>
      </Text>
    </Card>
  );
}

// Spodnje okno za izbiro stranke z iskanjem.
function CustomerPicker({ visible, customers, selectedId, onSelect, onClose, onNew }) {
  const [query, setQuery] = useState('');
  const key = searchKey(query.trim());
  const shown = customers.filter((c) => searchKey(c.name).includes(key));

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={picker.backdrop} onPress={onClose} accessibilityLabel="Zapri" />
      <View style={picker.sheet}>
        <View style={picker.header}>
          <Text style={picker.title}>Izberi stranko</Text>
          <Pressable onPress={onClose} accessibilityRole="button" hitSlop={12}>
            <Text style={picker.close}>Zapri</Text>
          </Pressable>
        </View>
        {customers.length > 0 && <SearchField value={query} onChangeText={setQuery} placeholder="Išči stranko" />}
        <FlatList
          data={shown}
          keyExtractor={(c) => c.id}
          keyboardShouldPersistTaps="handled"
          ListHeaderComponent={
            <Pressable
              onPress={onNew}
              accessibilityRole="button"
              style={({ pressed }) => [picker.row, pressed && picker.rowSelected]}
            >
              {/* Plus iz dveh črt, ker znak »+« v pisavi ni točno na sredini kroga. */}
              <View style={picker.newIcon}>
                <View style={picker.plusBar} />
                <View style={[picker.plusBar, picker.plusBarVertical]} />
              </View>
              <Text style={picker.newText}>Nova stranka</Text>
            </Pressable>
          }
          renderItem={({ item }) => {
            const selected = item.id === selectedId;
            return (
              <Pressable
                onPress={() => onSelect(item)}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                style={({ pressed }) => [picker.row, (selected || pressed) && picker.rowSelected]}
              >
                <Avatar name={item.name} size={36} />
                <View style={local.customerBody}>
                  <Text style={local.customerName} numberOfLines={1}>
                    {item.name}
                  </Text>
                  <Text style={local.customerAddress} numberOfLines={1}>
                    {item.address}, {item.city}
                  </Text>
                </View>
                {selected && <Text style={picker.check}>✓</Text>}
              </Pressable>
            );
          }}
          ListEmptyComponent={
            customers.length === 0 ? (
              <EmptyState title="Še nimaš strank" text="Dodaj prvo stranko z »Nova stranka« zgoraj." />
            ) : (
              <EmptyState title={`Ni strank za »${query.trim()}«`} text="Preveri črkovanje." />
            )
          }
        />
      </View>
    </Modal>
  );
}

const local = StyleSheet.create({
  fieldWrap: { marginBottom: 14 },
  label: { fontFamily: fonts.semibold, fontSize: 14, color: colors.text, marginBottom: 6 },
  star: { color: colors.danger },
  customerBox: {
    minHeight: 60,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: colors.borderStrong,
    backgroundColor: colors.card,
  },
  customerPressed: { borderColor: colors.primary },
  customerError: { borderColor: colors.danger, borderWidth: 2 },
  fieldError: { fontFamily: fonts.semibold, fontSize: 13, color: colors.danger, marginTop: 6 },
  customerBody: { flex: 1 },
  customerName: { fontFamily: fonts.bold, fontSize: 16, color: colors.text },
  customerAddress: { fontFamily: fonts.regular, fontSize: 13, color: colors.muted, marginTop: 1 },
  customerPlaceholder: { flex: 1, fontFamily: fonts.medium, fontSize: 16, color: colors.muted },
  chevron: { fontSize: 20, color: colors.borderStrong, marginTop: -6 },

  dates: { flexDirection: 'row', gap: 10 },
  date: { flex: 1 },
  dueChips: { marginTop: -4, marginBottom: 8 },

  itemsHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  item: { paddingBottom: 12 },
  itemTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  itemDescription: { flex: 1 },
  remove: {
    width: 44,
    height: 50,
    marginTop: 26, // pod oznako polja, poravnano z okvirjem opisa (tudi ko je pod njim napaka)
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  removePressed: { borderColor: colors.danger, backgroundColor: colors.overdueBg },
  removeText: { fontFamily: fonts.bold, fontSize: 16, color: colors.danger },
  itemNumbers: { flexDirection: 'row', gap: 8 },
  quantity: { flex: 0.9 },
  unit: { flex: 0.9 },
  price: { flex: 1.3 },
  lineTotal: { textAlign: 'right', fontFamily: fonts.semibold, fontSize: 14, color: colors.muted, marginTop: -4 },
  lineTotalValue: { color: colors.text },

  addItem: {
    minHeight: 50,
    borderRadius: 12,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: colors.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  addItemPressed: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  addItemText: { fontFamily: fonts.bold, fontSize: 15, color: colors.primaryDark, includeFontPadding: false },
  vatNote: { marginBottom: 16 },

  footer: {
    backgroundColor: colors.card,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingHorizontal: spacing,
    paddingTop: 10,
  },
  footerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', marginBottom: 10 },
  footerLabel: { fontFamily: fonts.semibold, fontSize: 13, color: colors.muted },
  footerTotal: { fontFamily: fonts.extrabold, fontSize: 24, color: colors.text, fontVariant: ['tabular-nums'] },
  footerNote: { fontFamily: fonts.medium, fontSize: 13, color: colors.muted, marginBottom: 4 },
  footerButton: { marginBottom: 0 },
  footerError: { textAlign: 'center', marginBottom: 8 },
});

const picker = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(22, 24, 39, 0.45)' },
  sheet: {
    height: '75%',
    backgroundColor: colors.card,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: spacing,
    paddingBottom: 34,
  },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  title: { fontFamily: fonts.extrabold, fontSize: 19, color: colors.text },
  close: { fontFamily: fonts.bold, fontSize: 15, color: colors.primaryDark },
  row: {
    minHeight: 60,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 10,
    borderRadius: 12,
  },
  rowSelected: { backgroundColor: colors.primarySoft },
  check: { fontFamily: fonts.extrabold, fontSize: 18, color: colors.primary },
  newIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primary,
  },
  plusBar: { position: 'absolute', width: 16, height: 2.5, borderRadius: 1.25, backgroundColor: colors.onPrimary },
  plusBarVertical: { transform: [{ rotate: '90deg' }] },
  newText: { fontFamily: fonts.bold, fontSize: 16, color: colors.primaryDark, includeFontPadding: false },
});
