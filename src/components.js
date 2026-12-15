// Skupni gradniki, ki jih uporabljajo vsi zasloni.
// Oblika je prilagojena delu na terenu: močni robovi, velike površine za dotik (NFR-11).

import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { colors, fonts, radius, spacing } from './theme';

// Gumb. variant: 'primary' (poln indigo), 'secondary' (obrobljen) ali 'danger' (rdeč).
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
// Vse ostale lastnosti (keyboardType, placeholder, multiline ...) gredo naprej v TextInput.
export function Field({ label, required = false, error, style, ...inputProps }) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={[field.wrap, style]}>
      <Text style={field.label}>
        {label}
        {required && <Text style={field.star}> *</Text>}
      </Text>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={colors.muted}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        style={[
          field.input,
          inputProps.multiline && field.multiline,
          focused && field.focused,
          error && field.invalid,
        ]}
        {...inputProps}
      />
      {error ? <Text style={field.error}>{error}</Text> : null}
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
});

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
  text: { fontFamily: fonts.bold, fontSize: 16 },
  primaryText: { color: colors.onPrimary },
  secondaryText: { color: colors.primaryDark },
  dangerText: { color: colors.danger },
});

const field = StyleSheet.create({
  wrap: { marginBottom: 14 },
  label: { fontFamily: fonts.semibold, fontSize: 14, color: colors.text, marginBottom: 6 },
  star: { color: colors.danger },
  input: {
    minHeight: 50,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: colors.borderStrong,
    backgroundColor: colors.card,
    fontFamily: fonts.medium,
    fontSize: 16,
    color: colors.text,
  },
  multiline: { minHeight: 90, textAlignVertical: 'top' },
  focused: { borderColor: colors.primary, borderWidth: 2 },
  invalid: { borderColor: colors.danger, borderWidth: 2 },
  error: { fontFamily: fonts.semibold, fontSize: 13, color: colors.danger, marginTop: 6 },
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
  text: { fontFamily: fonts.semibold, fontSize: 14, color: colors.text },
  selectedText: { color: colors.onPrimary },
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
