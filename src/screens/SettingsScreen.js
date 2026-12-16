import { useFocusEffect } from '@react-navigation/native';
import { useCallback, useState } from 'react';
import { ScrollView, StyleSheet, Text } from 'react-native';

import { Button, Field, styles } from '../components';
import { EMPTY_PROFILE, getProfile, saveProfile } from '../db';
import { colors, fonts } from '../theme';
import { isValidSlovenianIban, normalizeIban, slovenianIbanDigits } from '../upnQr';

const REQUIRED = ['name', 'address', 'city', 'taxNumber', 'iban'];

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

      <Button title="Shrani nastavitve" onPress={save} loading={saving} style={local.saveButton} />
      {hasErrors && <Text style={[styles.error, local.center]}>Popravi označena polja.</Text>}
      {message ? <Text style={local.success}>{message}</Text> : null}
    </ScrollView>
  );
}

const local = StyleSheet.create({
  saveButton: { marginTop: 8 },
  success: { fontFamily: fonts.semibold, fontSize: 15, color: colors.paid, textAlign: 'center' },
  center: { textAlign: 'center' },
});
