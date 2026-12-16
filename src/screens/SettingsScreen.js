import { useFocusEffect } from '@react-navigation/native';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';

import { Button, Card, Chip, Field, styles } from '../components';
import { formatNumber } from '../format';
import { VAT_EXEMPT_NOTE } from '../invoice';
import { EMPTY_PROFILE, getProfile, saveProfile } from '../db';
import { colors, fonts } from '../theme';
import { isValidSlovenianIban, normalizeIban, slovenianIbanDigits } from '../upnQr';

const REQUIRED = ['name', 'address', 'city', 'taxNumber', 'iban'];

// Stopnje DDV v Sloveniji (splošna in znižani) in privzeti roki plačila (6.1).
const VAT_RATES = [22, 9.5, 5];
const DUE_DAYS = [8, 15, 30, 60];

// Preveri vnos in vrne napake po poljih, npr. { iban: 'IBAN ni veljaven slovenski IBAN.' }.
// Prazen objekt pomeni, da je vse v redu. V profile.iban so samo števke za »SI56«.
function validate(profile) {
  const errors = {};
  for (const key of REQUIRED) {
    if (!profile[key].trim()) errors[key] = 'Obvezen podatek';
  }
  if (!errors.iban && !isValidSlovenianIban('SI56' + profile.iban)) {
    errors.iban = 'IBAN ni veljaven slovenski IBAN.';
  }
  return errors;
}

// Nastavitve: podatki s.p., ki se izpišejo na vsakem računu in v kodi UPN QR (US-01).
export default function SettingsScreen() {
  const [profile, setProfile] = useState(EMPTY_PROFILE);
  const [errors, setErrors] = useState({});
  const [message, setMessage] = useState('');
  const [saving, setSaving] = useState(false);

  // Ob vsakem prikazu zaslona preberemo shranjene podatke (npr. po uvozu ali sinhronizaciji).
  // Pri IBAN pokažemo samo števke, ker je »SI56« izpisan pred poljem.
  useFocusEffect(
    useCallback(() => {
      getProfile().then((saved) => setProfile({ ...saved, iban: slovenianIbanDigits(saved.iban) }));
      setErrors({});
      setMessage('');
    }, [])
  );

  // Spremeni eno polje; napaka pri tem polju in sporočilo »shranjeno« izgineta.
  function change(key, value) {
    setProfile((current) => ({ ...current, [key]: value }));
    setErrors((current) => ({ ...current, [key]: undefined }));
    setMessage('');
  }

  async function save() {
    const found = validate(profile);
    setErrors(found);
    // Če je kakšna napaka, podatkov ne shranimo (US-01).
    if (Object.keys(found).length > 0) {
      setMessage('');
      return;
    }
    setSaving(true);
    await saveProfile({ ...profile, iban: 'SI56' + normalizeIban(profile.iban) });
    setSaving(false);
    setMessage('Nastavitve shranjene.');
  }

  const hasErrors = Object.values(errors).some(Boolean);

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets
    >
      {/* Razdelek »Račun in sinhronizacija« doda Anel v koraku B7. */}

      <Text style={styles.sectionTitle}>Podatki s.p.</Text>
      <Field
        label="Naziv"
        required
        error={errors.name}
        value={profile.name}
        onChangeText={(v) => change('name', v)}
        placeholder="npr. Janez Novak s.p."
        maxLength={200}
      />
      <Field
        label="Ulica in hišna številka"
        required
        error={errors.address}
        value={profile.address}
        onChangeText={(v) => change('address', v)}
        maxLength={200}
      />
      <Field
        label="Pošta in kraj"
        required
        error={errors.city}
        value={profile.city}
        onChangeText={(v) => change('city', v)}
        placeholder="npr. 1000 Ljubljana"
        maxLength={200}
      />
      <Field
        label="Davčna številka"
        required
        error={errors.taxNumber}
        value={profile.taxNumber}
        onChangeText={(v) => change('taxNumber', v)}
        keyboardType="number-pad"
        maxLength={20}
      />
      <Field
        label="Matična številka"
        value={profile.regNumber}
        onChangeText={(v) => change('regNumber', v)}
        keyboardType="number-pad"
        maxLength={20}
      />
      <Field
        label="IBAN"
        required
        error={errors.iban}
        prefix="SI56"
        value={profile.iban}
        // Brez maxLength, da je mogoče prilepiti cel IBAN; dolžino omeji slovenianIbanDigits.
        onChangeText={(v) => change('iban', slovenianIbanDigits(v))}
        placeholder="1910 0000 0123 438"
        keyboardType="number-pad"
      />
      <Field
        label="E-pošta"
        value={profile.email}
        onChangeText={(v) => change('email', v)}
        keyboardType="email-address"
        autoCapitalize="none"
        autoCorrect={false}
        maxLength={200}
      />

      <Text style={styles.sectionTitle}>DDV in plačilo</Text>
      <Card>
        {/* Cela vrstica je gumb, da je površina za dotik večja od samega stikala (NFR-11). */}
        <Pressable
          style={local.switchRow}
          onPress={() => change('vatPayer', !profile.vatPayer)}
          accessibilityRole="switch"
          accessibilityState={{ checked: profile.vatPayer }}
        >
          <Text style={local.switchLabel}>Zavezanec za DDV</Text>
          <Switch
            value={profile.vatPayer}
            onValueChange={(v) => change('vatPayer', v)}
            trackColor={{ false: colors.borderStrong, true: colors.primary }}
            thumbColor={colors.card}
            accessibilityLabel="Zavezanec za DDV"
          />
        </Pressable>

        {profile.vatPayer ? (
          <View style={local.group}>
            <Text style={local.groupLabel}>Stopnja DDV</Text>
            <View style={styles.chips}>
              {VAT_RATES.map((rate) => (
                <Chip
                  key={rate}
                  label={`${formatNumber(rate)} %`}
                  selected={profile.vatRate === rate}
                  onPress={() => change('vatRate', rate)}
                />
              ))}
            </View>
          </View>
        ) : (
          <Text style={[styles.muted, local.group]}>Na računu bo izpisano: {VAT_EXEMPT_NOTE}</Text>
        )}

        <View style={local.group}>
          <Text style={local.groupLabel}>Privzeti rok plačila</Text>
          <View style={styles.chips}>
            {DUE_DAYS.map((days) => (
              <Chip
                key={days}
                label={`${days} dni`}
                selected={profile.defaultDueDays === days}
                onPress={() => change('defaultDueDays', days)}
              />
            ))}
          </View>
        </View>
      </Card>

      <Button title="Shrani nastavitve" onPress={save} loading={saving} style={local.saveButton} />
      {hasErrors && <Text style={[styles.error, local.center]}>Popravi označena polja.</Text>}
      {message ? <Text style={local.success}>{message}</Text> : null}
    </ScrollView>
  );
}

const local = StyleSheet.create({
  saveButton: { marginTop: 8 },
  switchRow: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  switchLabel: { fontFamily: fonts.semibold, fontSize: 16, color: colors.text },
  group: { marginTop: 14 },
  groupLabel: { fontFamily: fonts.semibold, fontSize: 14, color: colors.text, marginBottom: 10 },
  success: { fontFamily: fonts.semibold, fontSize: 15, color: colors.paid, textAlign: 'center' },
  center: { textAlign: 'center' },
});
