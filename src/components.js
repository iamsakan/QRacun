// Skupni gradniki, ki jih uporabljajo vsi zasloni.
// Oblika je prilagojena delu na terenu: močni robovi, velike površine za dotik (NFR-11).

import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { useHeaderHeight } from '@react-navigation/elements';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { formatDate, parseIsoDate, toIsoDate } from './format';
import { Icon } from './icons';
import { STATUS_LABELS } from './invoice';
import { colors, fonts, radius, spacing } from './theme';

// Gumb. variant: 'primary' (poln, glavna barva), 'secondary' (obrobljen) ali 'danger' (rdeč).
// loading pokaže vrtavko in onemogoči ponovni pritisk.
export function Button({ title, onPress, variant = 'primary', disabled = false, loading = false, style }) {
  const inactive = disabled || loading;
  const primary = variant === 'primary';
  return (
    <Pressable
      onPress={onPress}
      disabled={inactive}
      accessibilityRole="button"
      accessibilityState={{ disabled: inactive, busy: loading }}
      style={({ pressed }) => [
        btn.base,
        btn[variant],
        pressed && btn.pressed,
        pressed && primary && btn.primaryPressed,
        inactive && btn.inactive,
        style,
      ]}
    >
      {loading && <ActivityIndicator color={primary ? colors.onPrimary : colors.primary} />}
      <Text style={[btn.text, btn[`${variant}Text`]]}>{title}</Text>
    </Pressable>
  );
}

// Vnosno polje z oznako nad njim in sporočilom o napaki pod njim.
// prefix je stalno besedilo pred vnosom, ki ga ni mogoče izbrisati (npr. »SI56« pri IBAN).
// Vse ostale lastnosti (keyboardType, placeholder, multiline ...) gredo naprej v TextInput.
export function Field({ label, required = false, error, prefix, style, ...inputProps }) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={[field.wrap, style]}>
      <Text style={field.label}>
        {label}
        {required && <Text style={field.star}> *</Text>}
      </Text>
      {/* Rob je na okvirju, da obkroži tudi prefix. */}
      <View
        style={[
          field.box,
          inputProps.multiline && field.multilineBox,
          focused && field.focused,
          error && field.invalid,
        ]}
      >
        {prefix ? <Text style={field.prefix}>{prefix}</Text> : null}
        <TextInput
          accessibilityLabel={label}
          placeholderTextColor={colors.muted}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          style={[field.input, inputProps.multiline && field.multiline]}
          {...inputProps}
        />
      </View>
      {error ? <Text style={field.error}>{error}</Text> : null}
    </View>
  );
}

// Drsni zaslon za obrazce: polje, v katerega pišeš, ostane nad tipkovnico.
// iOS: ScrollView sam doda prostor za tipkovnico (automaticallyAdjustKeyboardInsets).
// Android: KeyboardAvoidingView zmanjša zaslon za višino tipkovnice, ScrollView pa nato
// sam podrsa do polja. headerHeight pove, koliko zaslona zavzame glava z naslovom.
// footer je neobvezna spodnja vrstica, ki se ne premika s seznamom (npr. znesek in »Ustvari račun«).
// Med tipkanjem je skrita, sicer bi nad tipkovnico zasedla skoraj ves prostor in polje ne bi bilo vidno.
export function FormScroll({ children, footer }) {
  const headerHeight = useHeaderHeight();
  const keyboardOpen = useKeyboardOpen();
  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior="padding"
      enabled={Platform.OS === 'android'}
      keyboardVerticalOffset={headerHeight}
    >
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
      >
        {children}
      </ScrollView>
      {keyboardOpen ? null : footer}
    </KeyboardAvoidingView>
  );
}

// Ali je tipkovnica odprta. Keyboard sporoči, ko se tipkovnica prikaže ali skrije;
// ob zaprtju zaslona poslušalca odstranimo (return v useEffect).
function useKeyboardOpen() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', () => setOpen(true));
    const hide = Keyboard.addListener('keyboardDidHide', () => setOpen(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  return open;
}

// Iskalno polje z ikono povečevalnega stekla (seznam strank in računov).
export function SearchField({ value, onChangeText, placeholder }) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={[field.box, field.wrap, focused && field.focused]}>
      <View style={search.icon}>
        <Icon name="search" color={focused ? colors.primary : colors.muted} size={20} />
      </View>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        accessibilityLabel={placeholder}
        placeholderTextColor={colors.muted}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        autoCorrect={false}
        returnKeyType="search"
        clearButtonMode="while-editing"
        style={[field.input, search.input]}
      />
    </View>
  );
}

// Izbira datuma. value in onChange uporabljata obliko LLLL-MM-DD, prikazan je DD.MM.LLLL.
// Na Androidu se odpre sistemsko okno s koledarjem, na iOS koledar v spodnjem oknu.
export function DateField({ label, value, onChange, error }) {
  const [iosOpen, setIosOpen] = useState(false);

  function open() {
    if (Platform.OS === 'android') {
      DateTimePickerAndroid.open({
        value: parseIsoDate(value),
        mode: 'date',
        firstDayOfWeek: 1, // ponedeljek
        onValueChange: (event, date) => onChange(toIsoDate(date)),
      });
    } else {
      setIosOpen(true);
    }
  }

  function pickIos(event, date) {
    setIosOpen(false);
    onChange(toIsoDate(date));
  }

  return (
    <View style={field.wrap}>
      <Text style={field.label}>{label}</Text>
      <Pressable
        onPress={open}
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${formatDate(value)}`}
        style={({ pressed }) => [field.box, date.box, error && field.invalid, pressed && date.pressed]}
      >
        <Text style={date.text}>{formatDate(value)}</Text>
        <Icon name="calendar" color={colors.primary} size={22} />
      </Pressable>
      {error ? <Text style={field.error}>{error}</Text> : null}

      {Platform.OS === 'ios' && (
        <Modal visible={iosOpen} transparent animationType="slide" onRequestClose={() => setIosOpen(false)}>
          {/* Tap na zatemnjeno ozadje zapre okno. */}
          <Pressable style={date.backdrop} onPress={() => setIosOpen(false)} accessibilityLabel="Zapri" />
          <View style={date.sheet}>
            <Text style={styles.sectionTitle}>{label}</Text>
            <DateTimePicker
              value={parseIsoDate(value)}
              mode="date"
              display="inline"
              locale="sl-SI"
              themeVariant="light"
              accentColor={colors.primary}
              onValueChange={pickIos}
            />
            <Button title="Prekliči" variant="secondary" onPress={() => setIosOpen(false)} />
          </View>
        </Modal>
      )}
    </View>
  );
}

// Izbirni gumb, npr. filter »Zapadli« ali rok plačila »15 dni«.
export function Chip({ label, selected = false, onPress }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      // Gumb je visok 36, hitSlop razširi površino za dotik na 48 (NFR-11).
      hitSlop={{ top: 6, bottom: 6, left: 2, right: 2 }}
      style={({ pressed }) => [chip.base, selected && chip.selected, pressed && btn.pressed]}
    >
      <Text style={[chip.text, selected && chip.selectedText]}>{label}</Text>
    </Pressable>
  );
}

// Oznaka stanja računa. status je rezultat invoiceStatus(): 'open', 'overdue' ali 'paid'.
// Poleg barve ima vedno tudi besedilo, da stanje ni označeno samo z barvo (NFR-12).
export function StatusChip({ status }) {
  return (
    <View style={[statusStyle.base, statusStyle[status]]}>
      <Text style={[statusStyle.text, statusStyle[`${status}Text`]]}>{STATUS_LABELS[status]}</Text>
    </View>
  );
}

// Prazen seznam: ikona v svetlem krogu, naslov in namig, kaj narediti.
// icon je ime ikone iz icons.js; brez nje se izpišeta samo besedili (npr. iskanje brez zadetkov).
export function EmptyState({ icon, title, text }) {
  return (
    <View style={empty.base}>
      {icon ? (
        <View style={empty.circle}>
          <Icon name={icon} color={colors.primary} size={32} active />
        </View>
      ) : null}
      <Text style={empty.title}>{title}</Text>
      <Text style={[styles.muted, empty.text]}>{text}</Text>
    </View>
  );
}

// Začetnica stranke v svetlo modrem krogu (seznam strank, izbira stranke na računu).
export function Avatar({ name, size = 40 }) {
  return (
    <View style={[avatar.circle, { width: size, height: size, borderRadius: size / 2 }]}>
      <Text style={avatar.initial}>{name.charAt(0).toLocaleUpperCase('sl')}</Text>
    </View>
  );
}

// Bela kartica z robom, ki združi sorodne podatke.
export function Card({ children, style }) {
  return <View style={[card.base, style]}>{children}</View>;
}

// Vrstica »oznaka … vrednost«, npr. »DDV 22 %   22,00 €«. strong = večja in krepka (»Za plačilo«).
export function Row({ label, value, strong = false }) {
  return (
    <View style={row.base}>
      <Text style={[row.label, strong && row.strong]}>{label}</Text>
      <Text style={[row.value, strong && row.strong]}>{value}</Text>
    </View>
  );
}

// Skupni slogi zaslonov.
export const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing, paddingBottom: spacing * 2 },
  title: { fontFamily: fonts.extrabold, fontSize: 22, color: colors.text },
  sectionTitle: { fontFamily: fonts.bold, fontSize: 17, color: colors.text, marginTop: 8, marginBottom: 12 },
  text: { fontFamily: fonts.regular, fontSize: 15, color: colors.text },
  muted: { fontFamily: fonts.regular, fontSize: 14, color: colors.muted },
  error: { fontFamily: fonts.semibold, fontSize: 14, color: colors.danger },
  divider: { height: 1, backgroundColor: colors.border, marginVertical: 8 },
  buttons: { flexDirection: 'row', gap: 10 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  // Plavajoči gumb spodaj desno (»+ Nov račun«, »+ Nova stranka«); seznam pod njim potrebuje
  // spodnji odmik (styles.listContent), da gumb ne prekrije zadnje vrstice.
  fab: {
    position: 'absolute',
    right: spacing,
    bottom: spacing,
    marginBottom: 0,
    shadowColor: colors.text,
    shadowOpacity: 0.2,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 5,
  },
  listContent: { padding: spacing, paddingBottom: 100 },
});

// Android nad in pod črkami doda prostor za naglase (includeFontPadding), ki je pri pisavi
// Plus Jakarta Sans neenak, zato besedilo ne bi bilo na sredini gumba. Izklopimo ga in
// nastavimo višino vrstice; textAlign poravna tudi besedilo, ki se prelomi v dve vrstici.
const centeredText = { textAlign: 'center', textAlignVertical: 'center', includeFontPadding: false };

const btn = StyleSheet.create({
  base: {
    minHeight: 52,
    paddingHorizontal: 18,
    borderRadius: radius,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    marginBottom: 10,
  },
  primary: { minHeight: 56, backgroundColor: colors.primary },
  secondary: { backgroundColor: colors.card, borderWidth: 1.5, borderColor: colors.borderStrong },
  danger: { backgroundColor: colors.card, borderWidth: 1.5, borderColor: colors.danger },
  pressed: { transform: [{ scale: 0.98 }], opacity: 0.9 },
  primaryPressed: { backgroundColor: colors.primaryDark, opacity: 1 },
  inactive: { opacity: 0.45 },
  text: { ...centeredText, flexShrink: 1, fontFamily: fonts.bold, fontSize: 16, lineHeight: 22 },
  primaryText: { color: colors.onPrimary },
  secondaryText: { color: colors.primaryDark },
  dangerText: { color: colors.danger },
});

const field = StyleSheet.create({
  wrap: { marginBottom: 14 },
  label: { fontFamily: fonts.semibold, fontSize: 14, color: colors.text, marginBottom: 6 },
  star: { color: colors.danger },
  box: {
    minHeight: 50,
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: colors.borderStrong,
    backgroundColor: colors.card,
  },
  multilineBox: { alignItems: 'stretch' },
  prefix: { paddingLeft: 14, fontFamily: fonts.semibold, fontSize: 16, color: colors.muted },
  input: {
    flex: 1,
    minHeight: 47,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontFamily: fonts.medium,
    fontSize: 16,
    color: colors.text,
  },
  multiline: { minHeight: 90, textAlignVertical: 'top' },
  focused: { borderColor: colors.primary, borderWidth: 2 },
  invalid: { borderColor: colors.danger, borderWidth: 2 },
  error: { fontFamily: fonts.semibold, fontSize: 13, color: colors.danger, marginTop: 6 },
});

const search = StyleSheet.create({
  icon: { paddingLeft: 12 },
  input: { paddingLeft: 10 },
});

const date = StyleSheet.create({
  box: { justifyContent: 'space-between', paddingHorizontal: 14 },
  pressed: { borderColor: colors.primary },
  text: { fontFamily: fonts.medium, fontSize: 16, color: colors.text },
  backdrop: { flex: 1, backgroundColor: 'rgba(22, 24, 39, 0.4)' },
  sheet: {
    backgroundColor: colors.card,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: spacing,
    paddingBottom: 34, // prostor nad sistemsko vrstico na dnu iPhona
  },
});

const chip = StyleSheet.create({
  base: {
    height: 36,
    paddingHorizontal: 14,
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: colors.borderStrong,
    backgroundColor: colors.card,
    justifyContent: 'center',
  },
  selected: { backgroundColor: colors.primary, borderColor: colors.primary },
  text: { ...centeredText, fontFamily: fonts.semibold, fontSize: 14, lineHeight: 18, color: colors.text },
  selectedText: { color: colors.onPrimary },
});

const statusStyle = StyleSheet.create({
  base: { alignSelf: 'flex-start', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
  text: { ...centeredText, fontFamily: fonts.bold, fontSize: 12, lineHeight: 16 },
  open: { backgroundColor: colors.openBg },
  openText: { color: colors.open },
  overdue: { backgroundColor: colors.overdueBg },
  overdueText: { color: colors.overdue },
  paid: { backgroundColor: colors.paidBg },
  paidText: { color: colors.paid },
});

const empty = StyleSheet.create({
  base: { alignItems: 'center', paddingTop: 40, paddingHorizontal: 24 },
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

const avatar = StyleSheet.create({
  circle: { alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primarySoft },
  // Android okoli črk doda prostor za naglase (includeFontPadding), zato črka ne bi bila na sredini kroga.
  initial: {
    fontFamily: fonts.bold,
    fontSize: 17,
    lineHeight: 22,
    color: colors.primaryDark,
    textAlign: 'center',
    includeFontPadding: false,
  },
});

const card = StyleSheet.create({
  base: {
    backgroundColor: colors.card,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing,
    marginBottom: 14,
  },
});

const row = StyleSheet.create({
  base: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 12, paddingVertical: 4 },
  label: { flexShrink: 1, fontFamily: fonts.regular, fontSize: 15, color: colors.muted },
  value: { fontFamily: fonts.semibold, fontSize: 15, color: colors.text, fontVariant: ['tabular-nums'] },
  strong: { fontFamily: fonts.extrabold, fontSize: 18, color: colors.text },
});
