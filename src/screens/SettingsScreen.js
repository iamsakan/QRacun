import { useFocusEffect } from '@react-navigation/native';
import { useCallback, useState } from 'react';
import { ScrollView, StyleSheet, Text } from 'react-native';

import { Button, Field, styles } from '../components';
import { EMPTY_PROFILE, getProfile, saveProfile } from '../db';
import { colors, fonts } from '../theme';
import { formatIban, normalizeIban } from '../upnQr';

// Nastavitve: podatki s.p., ki se izpišejo na vsakem računu in v kodi UPN QR (US-01).
export default function SettingsScreen() {
  const [profile, setProfile] = useState(EMPTY_PROFILE);
  const [message, setMessage] = useState('');
  const [saving, setSaving] = useState(false);

  // Ob vsakem prikazu zaslona preberemo shranjene podatke (npr. po uvozu ali sinhronizaciji).
  useFocusEffect(
    useCallback(() => {
      getProfile().then((saved) => setProfile({ ...saved, iban: formatIban(saved.iban) }));
      setMessage('');
    }, [])
  );

  // Spremeni eno polje; sporočilo »shranjeno« izgine, ker podatki niso več shranjeni.
  function change(key, value) {
    setProfile((current) => ({ ...current, [key]: value }));
    setMessage('');
  }

  async function save() {
    setSaving(true);
    await saveProfile({ ...profile, iban: normalizeIban(profile.iban) });
    setSaving(false);
    setMessage('Nastavitve shranjene.');
  }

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
        value={profile.name}
        onChangeText={(v) => change('name', v)}
        placeholder="npr. Janez Novak s.p."
        maxLength={200}
      />
      <Field
        label="Ulica in hišna številka"
        required
        value={profile.address}
        onChangeText={(v) => change('address', v)}
        maxLength={200}
      />
      <Field
        label="Pošta in kraj"
        required
        value={profile.city}
        onChangeText={(v) => change('city', v)}
        placeholder="npr. 1000 Ljubljana"
        maxLength={200}
      />
      <Field
        label="Davčna številka"
        required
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
        value={profile.iban}
        onChangeText={(v) => change('iban', v)}
        placeholder="SI56 ..."
        autoCapitalize="characters"
        autoCorrect={false}
        maxLength={30}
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
      {message ? <Text style={local.success}>{message}</Text> : null}
    </ScrollView>
  );
}

const local = StyleSheet.create({
  saveButton: { marginTop: 8 },
  success: { fontFamily: fonts.semibold, fontSize: 15, color: colors.paid, textAlign: 'center' },
});
