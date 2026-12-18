import { useFocusEffect } from '@react-navigation/native';
import { useCallback, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';

import { Button, SearchField, styles } from '../components';
import { listCustomers } from '../db';
import { pluralSl } from '../format';
import { Icon } from '../icons';
import { colors, fonts, spacing } from '../theme';

// Besedilo za iskanje: male črke brez strešic, da »cebelica« najde »Čebelica«.
function searchKey(text) {
  return text
    .toLocaleLowerCase('sl')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '');
}

// Seznam strank z iskanjem po imenu (US-02).
export default function CustomersScreen({ navigation }) {
  const [customers, setCustomers] = useState(null); // null = še nalaga
  const [query, setQuery] = useState('');

  // Seznam se naloži vsakič, ko se zavihek prikaže, npr. po vrnitvi iz obrazca.
  useFocusEffect(
    useCallback(() => {
      listCustomers().then(setCustomers);
    }, [])
  );

  if (customers === null) return <View style={styles.screen} />;

  const key = searchKey(query.trim());
  const shown = customers.filter((c) => searchKey(c.name).includes(key));

  return (
    <View style={styles.screen}>
      <FlatList
        data={shown}
        keyExtractor={(c) => c.id}
        contentContainerStyle={list.content}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={
          customers.length > 0 ? (
            <SearchField value={query} onChangeText={setQuery} placeholder="Išči stranko" />
          ) : null
        }
        renderItem={({ item }) => (
          <CustomerRow customer={item} onPress={() => navigation.navigate('UrediStranko', { id: item.id })} />
        )}
        ListEmptyComponent={
          customers.length === 0 ? (
            <Empty title="Še nimaš strank" text="Dodaj prvo stranko, da ji izdaš račun." />
          ) : (
            <Empty title={`Ni strank za »${query.trim()}«`} text="Preveri črkovanje ali dodaj novo stranko." />
          )
        }
      />
      <Button title="+ Nova stranka" onPress={() => navigation.navigate('UrediStranko')} style={list.fab} />
    </View>
  );
}

// Ena vrstica: začetnica v krogu, ime, naslov in število računov.
function CustomerRow({ customer, onPress }) {
  const count = customer.invoiceCount;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [row.base, pressed && row.pressed]}
    >
      <View style={row.avatar}>
        <Text style={row.initial}>{customer.name.charAt(0).toLocaleUpperCase('sl')}</Text>
      </View>
      <View style={row.body}>
        <Text style={row.name} numberOfLines={1}>
          {customer.name}
        </Text>
        <Text style={row.address} numberOfLines={1}>
          {customer.address}, {customer.city}
        </Text>
      </View>
      {count > 0 && <Text style={row.count}>{pluralSl(count, ['račun', 'računa', 'računi', 'računov'])}</Text>}
      <Text style={row.chevron}>›</Text>
    </Pressable>
  );
}

// Prazen seznam: ikona, naslov in namig, kaj narediti.
function Empty({ title, text }) {
  return (
    <View style={empty.base}>
      <View style={empty.circle}>
        <Icon name="customers" color={colors.primary} size={32} active />
      </View>
      <Text style={empty.title}>{title}</Text>
      <Text style={[styles.muted, empty.text]}>{text}</Text>
    </View>
  );
}

const list = StyleSheet.create({
  // Spodaj prostor, da plavajoči gumb ne prekrije zadnje stranke.
  content: { padding: spacing, paddingBottom: 100 },
  fab: {
    position: 'absolute',
    right: spacing,
    bottom: spacing,
    marginBottom: 0,
    shadowColor: '#161827',
    shadowOpacity: 0.2,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 5,
  },
});

const row = StyleSheet.create({
  base: {
    minHeight: 68,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginBottom: 8,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
  },
  pressed: { backgroundColor: colors.primarySoft, borderColor: colors.primary },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primarySoft,
  },
  // Android okoli črk doda prostor za naglase (includeFontPadding), zato črka ni na sredini kroga.
  initial: {
    fontFamily: fonts.bold,
    fontSize: 17,
    lineHeight: 22,
    color: colors.primaryDark,
    textAlign: 'center',
    includeFontPadding: false,
  },
  body: { flex: 1 },
  name: { fontFamily: fonts.bold, fontSize: 16, color: colors.text },
  address: { fontFamily: fonts.regular, fontSize: 14, color: colors.muted, marginTop: 2 },
  count: { fontFamily: fonts.semibold, fontSize: 13, color: colors.muted },
  chevron: { fontFamily: fonts.medium, fontSize: 24, color: colors.borderStrong, marginTop: -2 },
});

const empty = StyleSheet.create({
  base: { alignItems: 'center', paddingTop: 48, paddingHorizontal: 24 },
  circle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primarySoft,
    marginBottom: 16,
  },
  title: { fontFamily: fonts.bold, fontSize: 18, color: colors.text, textAlign: 'center' },
  text: { textAlign: 'center', marginTop: 6 },
});
