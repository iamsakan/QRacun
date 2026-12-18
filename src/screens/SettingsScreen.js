import { useFocusEffect } from '@react-navigation/native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Pressable, StyleSheet, Switch, Text, View } from 'react-native';

import { BACKUP_ERROR, exportBackup, exportCsv, importBackup, pickBackupFile } from '../backup';
import { Button, Card, Chip, Field, FormScroll, styles } from '../components';
import { formatDateTime, formatNumber } from '../format';
import { VAT_EXEMPT_NOTE } from '../invoice';
import { EMPTY_PROFILE, getProfile, saveProfile } from '../db';
import { getSyncState, getToken, getUserEmail, hasUnsyncedChanges, logout, subscribeSync, syncNow } from '../sync';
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

// E-pošta prijavljenega uporabnika ali null. Brez žetona uporabnik ni prijavljen,
// čeprav je e-pošta še v bazi (po poteku prijave).
async function getLoggedInEmail() {
  return (await getToken()) ? getUserEmail() : null;
}

// Razdelek »Račun in sinhronizacija« (US-13, US-14).
// onSync se pokliče po vsaki sinhronizaciji, onLogout po odjavi, da obrazec pokaže podatke iz baze.
function SyncSection({ navigation, onSync, onLogout }) {
  const [email, setEmail] = useState(undefined); // undefined: še ni prebrano iz baze
  const [sync, setSync] = useState(getSyncState);

  // Ob vsakem prikazu zaslona, npr. po vrnitvi s prijave.
  useFocusEffect(
    useCallback(() => {
      getLoggedInEmail().then(setEmail);
    }, [])
  );

  // Ko se sinhronizacija začne ali konča. Če je žeton potekel, uporabnik ni več prijavljen.
  useEffect(
    () =>
      subscribeSync((state) => {
        setSync(state);
        if (!state.syncing) {
          getLoggedInEmail().then(setEmail);
          onSync();
        }
      }),
    [onSync]
  );

  async function confirmLogout() {
    const text = (await hasUnsyncedChanges())
      ? 'Nekatere spremembe še niso na strežniku in bodo izgubljene. Podatki na tej napravi bodo izbrisani.'
      : 'Podatki na tej napravi bodo izbrisani, na strežniku ostanejo.';
    Alert.alert('Odjava', text, [
      { text: 'Prekliči', style: 'cancel' },
      { text: 'Odjava', style: 'destructive', onPress: () => logout().then(onLogout) },
    ]);
  }

  if (email === undefined) return null;

  let status = 'Sinhronizacije še ni bilo.';
  if (sync.syncing) status = 'Sinhroniziram ...';
  else if (sync.lastSync) status = `Zadnja sinhronizacija: ${formatDateTime(sync.lastSync)}`;

  return (
    <>
      <Text style={styles.sectionTitle}>Račun in sinhronizacija</Text>
      <Card>
        {email ? (
          <>
            <Text style={styles.text}>Prijavljen kot {email}</Text>
            <Text style={styles.muted}>{status}</Text>
          </>
        ) : (
          <Text style={styles.muted}>
            Brez prijave so podatki samo na tem telefonu. S prijavo se shranijo tudi na strežnik.
          </Text>
        )}
        {sync.error ? <Text style={[styles.error, local.syncError]}>{sync.error}</Text> : null}

        <View style={local.syncButtons}>
          {email ? (
            <>
              <Button title="Sinhroniziraj zdaj" variant="secondary" onPress={syncNow} disabled={sync.syncing} />
              <Button title="Odjava" variant="danger" onPress={confirmLogout} />
            </>
          ) : (
            <Button title="Prijava ali nov račun" onPress={() => navigation.navigate('Prijava')} />
          )}
        </View>
      </Card>
    </>
  );
}

// Razdelek »Podatki«: varnostna kopija (US-10) in izvoz za računovodjo (US-12).
// onImported se pokliče po uspešnem uvozu, da obrazec pokaže uvožene podatke s.p.
function DataSection({ onImported }) {
  const [busy, setBusy] = useState(''); // kateri gumb trenutno dela: 'json', 'csv', 'import' ali ''
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  // Izvede izvoz in pokaže napako, če ne uspe. Zaprto okno za deljenje ni napaka.
  async function runExport(kind, exportFn) {
    setMessage('');
    setError('');
    setBusy(kind);
    try {
      await exportFn();
    } catch (e) {
      setError(`Izvoz ni uspel: ${e.message}`);
    }
    setBusy('');
  }

  // Izbira datoteke, potrditev in uvoz (8.2). Ob preklicu izbire se ne zgodi nič.
  async function startImport() {
    setMessage('');
    setError('');
    let text;
    try {
      text = await pickBackupFile();
    } catch {
      setError(BACKUP_ERROR);
      return;
    }
    if (text === null) return;

    Alert.alert('Uvozi podatke', 'Vsi podatki na tem telefonu bodo zamenjani s podatki iz kopije.', [
      { text: 'Prekliči', style: 'cancel' },
      { text: 'Uvozi', style: 'destructive', onPress: () => runImport(text) },
    ]);
  }

  async function runImport(text) {
    setBusy('import');
    try {
      await importBackup(text);
      setMessage('Podatki uvoženi.');
      onImported();
    } catch {
      // Neveljavna datoteka ali napaka pri zapisu: replaceAll v transakciji ne spremeni ničesar (NFR-09).
      setError(BACKUP_ERROR);
    }
    setBusy('');
  }

  return (
    <>
      <Text style={styles.sectionTitle}>Podatki</Text>
      <Card>
        <Text style={[styles.muted, local.dataText]}>
          Varnostno kopijo shrani na varno mesto (npr. Drive ali e-pošta). Z njo podatke preneseš na nov telefon.
        </Text>
        <Button
          title="Izvozi varnostno kopijo (JSON)"
          variant="secondary"
          onPress={() => runExport('json', exportBackup)}
          loading={busy === 'json'}
          disabled={busy !== ''}
        />
        <Button
          title="Uvozi varnostno kopijo"
          variant="secondary"
          onPress={startImport}
          loading={busy === 'import'}
          disabled={busy !== ''}
        />
        <Button
          title="Izvozi seznam računov (CSV)"
          variant="secondary"
          onPress={() => runExport('csv', exportCsv)}
          loading={busy === 'csv'}
          disabled={busy !== ''}
          style={local.lastButton}
        />
        {message ? <Text style={[local.success, local.dataResult]}>{message}</Text> : null}
        {error ? <Text style={[styles.error, local.dataResult]}>{error}</Text> : null}
      </Card>
    </>
  );
}

// Nastavitve: prijava ter podatki s.p., ki se izpišejo na vsakem računu in v kodi UPN QR (US-01).
export default function SettingsScreen({ navigation }) {
  const [profile, setProfile] = useState(EMPTY_PROFILE);
  const [errors, setErrors] = useState({});
  const [message, setMessage] = useState('');
  const [saving, setSaving] = useState(false);

  // Ali je v obrazcu vnos, ki še ni shranjen.
  const edited = useRef(false);

  // Prebere shranjene podatke v obrazec. Neshranjenega vnosa ne prepiše, ker se sinhronizacija
  // lahko konča, medtem ko uporabnik tipka.
  // Pri IBAN pokažemo samo števke, ker je »SI56« izpisan pred poljem.
  const loadProfile = useCallback(async () => {
    const saved = await getProfile();
    if (!edited.current) setProfile({ ...saved, iban: slovenianIbanDigits(saved.iban) });
  }, []);

  const resetForm = useCallback(() => {
    edited.current = false;
    loadProfile();
    setErrors({});
    setMessage('');
  }, [loadProfile]);

  // Ob vsakem prikazu zaslona preberemo shranjene podatke (npr. po uvozu ali sinhronizaciji).
  useFocusEffect(resetForm);

  // Spremeni eno polje; napaka pri tem polju in sporočilo »shranjeno« izgineta.
  function change(key, value) {
    edited.current = true;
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
    edited.current = false;
    setSaving(false);
    setMessage('Nastavitve shranjene.');
  }

  const hasErrors = Object.values(errors).some(Boolean);

  return (
    <FormScroll>
      <SyncSection navigation={navigation} onSync={loadProfile} onLogout={resetForm} />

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

      <DataSection onImported={resetForm} />
    </FormScroll>
  );
}

const local = StyleSheet.create({
  syncError: { marginTop: 8 },
  syncButtons: { marginTop: 14 },
  saveButton: { marginTop: 8 },
  switchRow: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  switchLabel: { fontFamily: fonts.semibold, fontSize: 16, color: colors.text },
  group: { marginTop: 14 },
  groupLabel: { fontFamily: fonts.semibold, fontSize: 14, color: colors.text, marginBottom: 10 },
  success: { fontFamily: fonts.semibold, fontSize: 15, color: colors.paid, textAlign: 'center' },
  center: { textAlign: 'center' },
  dataText: { marginBottom: 14 },
  lastButton: { marginBottom: 0 },
  dataResult: { marginTop: 12, textAlign: 'center' },
});
